import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const HUB_CLI = path.join(REPO_ROOT, "src", "cli.mjs");
const PROBE_CLI = path.join(REPO_ROOT, "projects", "probe", "src", "cli.mjs");

function makeTempDir(prefix) {
  const base = fs.realpathSync(os.tmpdir());
  return fs.mkdtempSync(path.join(base, prefix));
}

function runHub(args, { env = {}, cwd = REPO_ROOT } = {}) {
  const homeIndex = args.indexOf('--home');
  const configRoot = homeIndex >= 0 ? path.dirname(args[homeIndex + 1]) : isolatedConfigRoot;
  return spawnSync(process.execPath, [HUB_CLI, ...args], {
    shell: false,
    cwd,
    encoding: "utf8",
    env: { ...process.env, LOCALAPPDATA: configRoot, HOME: configRoot, ...env },
  });
}
const isolatedConfigRoot = makeTempDir('hub-config-isolation-');
test.after(() => fs.rmSync(isolatedConfigRoot, { recursive: true, force: true }));

test("A02: unsupported Node major fails before any writes with exit code 3", () => {
  const tmp = makeTempDir("hub-node-gate-");
  const homeDir = path.join(tmp, "home");
  try {
    const res = runHub(["--home", homeDir, "list"], {
      env: { SAINTBER_TEST_NODE_VERSION: "22.12.0" },
    });
    assert.equal(res.status, 3);
    assert.match(res.stderr, /saintber:/);
    assert.equal(fs.existsSync(homeDir), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("A03 & A15: list hides sample by default, --include-samples shows probe, --offline bundled unpacks and returns pong", () => {
  const tmp = makeTempDir("hub-bundled-");
  const homeDir = path.join(tmp, "hub-home");
  try {
    // list hides sample
    const l1 = runHub(["--home", homeDir, "--json", "list"]);
    assert.equal(l1.status, 0);
    const j1 = JSON.parse(l1.stdout);
    assert.equal(j1.source, "hub");
    assert.equal(j1.ok, true);
    assert.equal(j1.data.tools.length, 0);

    // list --include-samples shows probe with kind & origin
    const l2 = runHub(["--home", homeDir, "--json", "list", "--include-samples"]);
    assert.equal(l2.status, 0);
    const j2 = JSON.parse(l2.stdout);
    assert.equal(j2.data.tools.length, 1);
    assert.equal(j2.data.tools[0].toolId, "probe");
    assert.equal(j2.data.tools[0].kind, "sample");
    assert.equal(j2.data.tools[0].origin, "first-party");

    // status before cache returns unknown and does NOT download/unpack
    const st0 = runHub(["--home", homeDir, "--json", "status", "probe"]);
    assert.equal(st0.status, 0);
    const st0Json = JSON.parse(st0.stdout);
    assert.equal(st0Json.data.tools[0].state, "unknown");
    assert.equal(fs.existsSync(path.join(homeDir, "cache", "entries")), false);

    // A15: --offline without cache unpacks bundled probe asset and returns pong
    const ping = runHub(["--home", homeDir, "--offline", "probe", "ping"]);
    assert.equal(ping.status, 0);
    assert.equal(ping.stdout, "pong\n");

    // which now shows verified entry
    const wh = runHub(["--home", homeDir, "--json", "which", "probe"]);
    assert.equal(wh.status, 0);
    const whJson = JSON.parse(wh.stdout);
    assert.equal(whJson.data.state, "verified");
    assert.equal(whJson.data.runtime, "node");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("A04 & A10: probe R3 lifecycle direct vs Hub share state, Hub config isolated from probe config, --dry-run has zero side effects", () => {
  const tmp = makeTempDir("hub-probe-r3-");
  const homeDir = path.join(tmp, "hub-home");
  const probeHome = path.join(tmp, "probe-home");
  try {
    // --dry-run produces plan with zero side effects
    const dry = runHub(["--home", homeDir, "--dry-run", "--json", "install", "probe"]);
    assert.equal(dry.status, 0);
    const dryJson = JSON.parse(dry.stdout);
    assert.equal(dryJson.data.dryRun, true);
    assert.equal(fs.existsSync(homeDir), false);
    assert.equal(fs.existsSync(probeHome), false);

    // Hub install probe --yes
    const inst = runHub(["--home", homeDir, "install", "probe", "--yes"], {
      env: { PROBE_HOME: probeHome },
    });
    assert.equal(inst.status, 0);

    // Hub status --json observes installed
    const stHub = runHub(["--home", homeDir, "--json", "status", "probe"], {
      env: { PROBE_HOME: probeHome },
    });
    assert.equal(stHub.status, 0);
    assert.equal(JSON.parse(stHub.stdout).data.tools[0].state, "installed");

    // Direct probe status observes same installed state
    const stDirect = spawnSync(process.execPath, [PROBE_CLI, "status", "--json"], {
      shell: false,
      encoding: "utf8",
      env: { ...process.env, PROBE_HOME: probeHome },
    });
    assert.equal(stDirect.status, 0);
    assert.equal(JSON.parse(stDirect.stdout).state, "installed");

    // Hub config vs probe config isolation
    assert.equal(runHub(["--home", homeDir, "config", "set", "output.color", "never"]).status, 0);
    assert.equal(
      runHub(["--home", homeDir, "config", "get", "output.color"]).stdout.trim(),
      "never",
    );
    // Hub config rejects unknown tool key
    assert.equal(runHub(["--home", homeDir, "config", "set", "label", "x"]).status, 2);
    // probe config works via delegation
    assert.equal(
      runHub(["--home", homeDir, "probe", "config", "set", "label", "my-probe"], {
        env: { PROBE_HOME: probeHome },
      }).status,
      0,
    );
    assert.equal(
      runHub(["--home", homeDir, "probe", "config", "get", "label"], {
        env: { PROBE_HOME: probeHome },
      }).stdout.trim(),
      "my-probe",
    );

    // Hub upgrade maps to probe update
    const upg = runHub(["--home", homeDir, "upgrade", "probe", "--yes"], {
      env: { PROBE_HOME: probeHome },
    });
    assert.equal(upg.status, 0);

    // Hub uninstall preserves probe config and Hub cache
    const un = runHub(["--home", homeDir, "uninstall", "probe", "--yes"], {
      env: { PROBE_HOME: probeHome },
    });
    assert.equal(un.status, 0);
    assert.equal(
      runHub(["--home", homeDir, "probe", "config", "get", "label"], {
        env: { PROBE_HOME: probeHome },
      }).stdout.trim(),
      "my-probe",
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("A05 & A06: argv fidelity (quotes, spaces, backslash, unicode, --, flags) and exit code fidelity (0/1/2/4/7/42/255)", () => {
  const tmp = makeTempDir("hub-fidelity-");
  const homeDir = path.join(tmp, "hub-home");
  try {
    const complexArgs = [
      "",
      "hello world",
      'quote"inside',
      "trailing\\backslash\\",
      "繁體中文測試",
      "--help",
      "--json",
      "--",
      "--raw-arg",
      "a&b|c>d",
    ];
    const echoRes = runHub(["--home", homeDir, "--offline", "probe", "echo", ...complexArgs]);
    assert.equal(echoRes.status, 0);
    assert.deepEqual(JSON.parse(echoRes.stdout), complexArgs);

    for (const code of [0, 1, 2, 4, 7, 42, 255]) {
      const ex = runHub(["--home", homeDir, "--offline", "probe", "exit", String(code)]);
      assert.equal(ex.status, code, `expected exit code ${code}`);
    }

    // Pure delegation with --entry-version does NOT create active pointer
    const homeDir2 = path.join(tmp, "hub-home-2");
    const oneShot = runHub([
      "--home",
      homeDir2,
      "--offline",
      "--entry-version",
      "0.1.0",
      "probe",
      "ping",
    ]);
    assert.equal(oneShot.status, 0);
    assert.equal(oneShot.stdout, "pong\n");
    assert.equal(fs.existsSync(path.join(homeDir2, "cache", "active", "probe.json")), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
