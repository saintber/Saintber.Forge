import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { packProbeEntry } from "../../scripts/pack-entry.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROBE_ROOT = path.resolve(__dirname, "../..");
const CLI_PATH = path.join(PROBE_ROOT, "src", "cli.mjs");

function makeTempDir(prefix) {
  const base = fs.realpathSync(os.tmpdir());
  return fs.mkdtempSync(path.join(base, prefix));
}

function runProbe(args, { env = {} } = {}) {
  const index = args.indexOf('--data-dir');
  const configRoot = index >= 0 ? path.dirname(args[index + 1]) : isolatedConfigRoot;
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    shell: false,
    encoding: "utf8",
    env: { ...process.env, LOCALAPPDATA: configRoot, HOME: configRoot, ...env },
  });
}
const isolatedConfigRoot = makeTempDir('probe-config-isolation-');
test.after(() => fs.rmSync(isolatedConfigRoot, { recursive: true, force: true }));

test("probe lifecycle: status -> install (--plan/--apply-plan) -> config -> update -> uninstall", () => {
  const tmp = makeTempDir("probe-int-");
  const dataDir = path.join(tmp, "data");
  try {
    // 1. not-installed status
    const s0 = runProbe(["--data-dir", dataDir, "status", "--json"]);
    assert.equal(s0.status, 0);
    assert.equal(JSON.parse(s0.stdout).state, "not-installed");

    // 2. update before install rejected
    const u0 = runProbe(["--data-dir", dataDir, "update", "--yes"]);
    assert.notEqual(u0.status, 0);

    // 3. install --plan --json is read-only
    const p1 = runProbe(["--data-dir", dataDir, "install", "--plan", "--json"]);
    assert.equal(p1.status, 0);
    const plan = JSON.parse(p1.stdout);
    assert.equal(plan.operation, "install");
    assert.equal(fs.existsSync(path.join(dataDir, "marker.json")), false);

    // 4. apply-plan without approve-plan fails with 4
    const planFile = path.join(tmp, "install-plan.json");
    fs.writeFileSync(planFile, JSON.stringify(plan));
    const aFail = runProbe(["--data-dir", dataDir, "install", "--apply-plan", planFile]);
    assert.equal(aFail.status, 4);

    // 5. apply-plan with approve-plan succeeds
    const aOk = runProbe([
      "--data-dir",
      dataDir,
      "install",
      "--apply-plan",
      planFile,
      "--approve-plan",
      plan.planDigest,
    ]);
    assert.equal(aOk.status, 0);

    // 6. status installed
    const s1 = runProbe(["--data-dir", dataDir, "status", "--json"]);
    assert.equal(s1.status, 0);
    assert.equal(JSON.parse(s1.stdout).state, "installed");

    // 7. config set / get / list
    assert.equal(runProbe(["--data-dir", dataDir, "config", "set", "label", "hello"]).status, 0);
    const cg = runProbe(["--data-dir", dataDir, "config", "get", "label"]);
    assert.equal(cg.status, 0);
    assert.equal(cg.stdout.trim(), "hello");

    // 8. update --plan & --apply-plan preserves label
    const up = runProbe(["--data-dir", dataDir, "update", "--plan", "--json"]);
    assert.equal(up.status, 0);
    const uPlan = JSON.parse(up.stdout);
    const uPlanFile = path.join(tmp, "update-plan.json");
    fs.writeFileSync(uPlanFile, JSON.stringify(uPlan));
    const ua = runProbe([
      "--data-dir",
      dataDir,
      "update",
      "--apply-plan",
      uPlanFile,
      "--approve-plan",
      uPlan.planDigest,
    ]);
    assert.equal(ua.status, 0);
    assert.equal(runProbe(["--data-dir", dataDir, "config", "get", "label"]).stdout.trim(), "hello");

    // 9. stranger file + config preserved on uninstall
    const stranger = path.join(dataDir, "keep-me.txt");
    fs.writeFileSync(stranger, "user-data");
    const un = runProbe(["--data-dir", dataDir, "uninstall", "--yes"]);
    assert.equal(un.status, 0);
    assert.equal(fs.existsSync(path.join(dataDir, "marker.json")), false);
    assert.equal(fs.existsSync(path.join(tmp, process.platform === 'win32' ? 'saintber' : '.saintber', "config.json")), true);
    assert.equal(fs.existsSync(stranger), true);

    // 10. doctor ok
    const doc = runProbe(["--data-dir", dataDir, "doctor", "--json"]);
    assert.equal(doc.status, 0);
    assert.equal(JSON.parse(doc.stdout).ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("probe standalone copy can pack and run outside parent repo (A14)", () => {
  const tmp = makeTempDir("probe-standalone-");
  const copyDir = path.join(tmp, "probe-copy");
  try {
    fs.cpSync(PROBE_ROOT, copyDir, { recursive: true });
    const packed = packProbeEntry({
      probeRoot: copyDir,
      outFile: path.join(tmp, "probe-entry-0.1.0.tgz"),
    });
    assert.ok(fs.existsSync(packed.outFile));
    assert.match(packed.integrity, /^sha256-[A-Za-z0-9+/]{43}=$/);

    const res = spawnSync(process.execPath, [path.join(copyDir, "src", "cli.mjs"), "ping"], {
      shell: false,
      encoding: "utf8",
    });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, "pong\n");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
