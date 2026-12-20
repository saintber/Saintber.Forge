import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { runHubApp } from "../../src/app.mjs";
import { safeExtractTgzToDir } from "../../src/security/extract.mjs";
import { acquireVerifiedEntry, readActivePointer } from "../../src/entry/acquire.mjs";
import { resolveHubHome } from "../../src/storage/home.mjs";
import { createConsentStore } from "../../src/storage/trust.mjs";
import { resolveDescriptor } from "../../src/catalog/resolve.mjs";
import { verifySelfFilesInventory } from "../../src/npm/resolve-owner.mjs";
import { acquireEntryLease } from "../../src/storage/lease.mjs";
import { computeDependencyPlanDigest } from "../../src/contracts/plan.mjs";
import { packAndSyncProbeEntry } from "../../scripts/release/pack-entry.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const isolatedConfigRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'security-config-'));
test.after(() => fs.rmSync(isolatedConfigRoot, { recursive: true, force: true }));

function makeTempDir(prefix) {
  const base = fs.realpathSync(os.tmpdir());
  return fs.mkdtempSync(path.join(base, prefix));
}

function makeIo() {
  let out = "";
  let err = "";
  const stdout = new Writable({
    write(chunk, _enc, cb) {
      out += chunk.toString("utf8");
      cb();
    },
  });
  const stderr = new Writable({
    write(chunk, _enc, cb) {
      err += chunk.toString("utf8");
      cb();
    },
  });
  return {
    io: { stdin: { isTTY: false }, stdout, stderr, env: { ...process.env, LOCALAPPDATA: isolatedConfigRoot, HOME: isolatedConfigRoot } },
    getOut: () => out,
    getErr: () => err,
  };
}

function makeTarHeader(name, size, typeChar = "0") {
  const header = Buffer.alloc(512, 0);
  Buffer.from(name, "utf8").copy(header, 0);
  header.write("0000644\0", 100, 8, "ascii");
  header.write("0000000\0", 108, 8, "ascii");
  header.write("0000000\0", 116, 8, "ascii");
  header.write(size.toString(8).padStart(11, "0") + "\0", 124, 12, "ascii");
  header.write("00000000000\0", 136, 12, "ascii");
  header.fill(0x20, 148, 156);
  header[156] = typeChar.charCodeAt(0);
  header.write("ustar\0", 257, 6, "ascii");
  header.write("00", 263, 2, "ascii");
  let sum = 0;
  for (let i = 0; i < 512; i += 1) sum += header[i];
  header.write(sum.toString(8).padStart(6, "0"), 148, 6, "ascii");
  header[154] = 0;
  header[155] = 0x20;
  return header;
}

function makeTgzFromEntries(entries) {
  const chunks = [];
  for (const e of entries) {
    const data = e.data ? Buffer.from(e.data) : Buffer.alloc(0);
    chunks.push(makeTarHeader(e.name, data.length, e.type || "0"));
    if (data.length > 0) {
      chunks.push(data);
      const pad = (512 - (data.length % 512)) % 512;
      if (pad > 0) chunks.push(Buffer.alloc(pad, 0));
    }
  }
  chunks.push(Buffer.alloc(1024, 0));
  return zlib.gzipSync(Buffer.concat(chunks), { level: 9, mtime: 0 });
}

test("A11: malicious tar (traversal, symlink, PAX escape, tar bomb) rejected before boundary writes; sentinel untouched", async () => {
  const tmp = makeTempDir("hub-malicious-tar-");
  const sentinel = path.join(tmp, "sentinel.txt");
  fs.writeFileSync(sentinel, "DO-NOT-TOUCH");
  const staging = path.join(tmp, "staging");

  try {
    // 1. ../ traversal
    const badTraversal = makeTgzFromEntries([{ name: "../sentinel.txt", data: "pwned" }]);
    await assert.rejects(
      () => safeExtractTgzToDir(badTraversal, staging),
      (e) => e.code === "HUB_SOURCE_INVALID",
    );
    assert.equal(fs.readFileSync(sentinel, "utf8"), "DO-NOT-TOUCH");

    // 2. symlink entry
    const badSymlink = makeTgzFromEntries([{ name: "evil-link", type: "2" }]);
    await assert.rejects(
      () => safeExtractTgzToDir(badSymlink, staging),
      (e) => e.code === "HUB_SOURCE_INVALID",
    );

    // 3. PAX path override escape
    const paxLine = "22 path=../sentinel.txt\n";
    const paxBuf = Buffer.from(paxLine, "utf8");
    const badPax = makeTgzFromEntries([
      { name: "PaxHeader", type: "x", data: paxBuf },
      { name: "innocent.txt", type: "0", data: "pwned" },
    ]);
    await assert.rejects(
      () => safeExtractTgzToDir(badPax, staging),
      (e) => e.code === "HUB_SOURCE_INVALID",
    );
    assert.equal(fs.readFileSync(sentinel, "utf8"), "DO-NOT-TOUCH");

    // 4. High compression ratio tar bomb (2 MiB zeros -> tiny gzip)
    const zeroBlob = Buffer.alloc(2 * 1024 * 1024, 0);
    const bombTgz = makeTgzFromEntries([{ name: "zeros.bin", data: zeroBlob }]);
    await assert.rejects(
      () => safeExtractTgzToDir(bombTgz, staging),
      (e) => e.code === "HUB_SOURCE_INVALID",
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("A15 negative: tampered bundled asset hash or path escape rejected with exit code 5", async () => {
  const tmp = makeTempDir("hub-bundled-neg-");
  const fakePkgRoot = path.join(tmp, "pkg");
  const homeDir = path.join(tmp, "home");
  try {
    fs.mkdirSync(path.join(fakePkgRoot, "assets"), { recursive: true });
    fs.writeFileSync(path.join(fakePkgRoot, "package.json"), JSON.stringify({ name: "saintber", version: "0.1.0" }));
    fs.writeFileSync(path.join(fakePkgRoot, "assets", "probe-entry-0.1.0.tgz"), "tampered-bytes");

    const catalogPath = path.join(tmp, "catalog.json");
    const realCatalog = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "catalog", "index.json"), "utf8"),
    );
    fs.writeFileSync(catalogPath, JSON.stringify(realCatalog));

    const { io } = makeIo();
    const code = await runHubApp(["--home", homeDir, "--offline", "probe", "ping"], {
      io,
      catalogPath,
      hubPackageRoot: fakePkgRoot,
    });
    assert.equal(code, 5);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("A07 & A08: third-party requires exact tuple consent (--yes cannot bypass), tuple change re-prompts, revoked blocks even when cached", async () => {
  const tmp = makeTempDir("hub-third-party-");
  const homeDir = path.join(tmp, "home");
  const home = resolveHubHome({ homeArg: homeDir });
  const consentStore = createConsentStore(home.receiptsFile);

  try {
    const thirdPartyTool = {
      toolId: "ext-tool",
      commandPrefix: ["ext-tool"],
      kind: "product",
      origin: "third-party",
      publisher: "third-org",
      description: "third party tool",
      homepage: "https://example.invalid/ext",
      defaultVersion: "1.0.0",
      versions: {
        "1.0.0": {
          invocationVersion: 1,
          platforms: ["win32-x64", "linux-x64", "linux-arm64"],
          source: {
            type: "release",
            url: "https://example.invalid/ext-1.0.0.tgz",
            integrity: `sha256-${crypto.createHash("sha256").update("v1").digest("base64")}`,
            manifestPath: "saintber.project.json",
          },
        },
      },
    };

    const catalogPath = path.join(tmp, "catalog.json");
    fs.writeFileSync(
      catalogPath,
      JSON.stringify({ schemaVersion: 1, catalogVersion: "0.1.0", tools: [thirdPartyTool] }),
    );

    // 1. Even with --yes and --non-interactive, missing --accept-source returns 4 (HUB_CONSENT_REQUIRED)
    const r1 = makeIo();
    const code1 = await runHubApp(
      ["--home", homeDir, "--yes", "--non-interactive", "--offline", "ext-tool", "ping"],
      { io: r1.io, catalogPath, hubPackageRoot: REPO_ROOT },
    );
    assert.equal(code1, 4);
    // Zero receipts written before consent
    assert.equal(fs.existsSync(home.receiptsFile), false);

    // 2. With exact --accept-source token, consent is recorded (then offline fails with 6, proving consent passed)
    const desc1 = resolveDescriptor(thirdPartyTool);
    const r2 = makeIo();
    const code2 = await runHubApp(
      [
        "--home",
        homeDir,
        "--non-interactive",
        "--offline",
        "--accept-source",
        desc1.tupleToken,
        "ext-tool",
        "ping",
      ],
      { io: r2.io, catalogPath, hubPackageRoot: REPO_ROOT },
    );
    assert.equal(code2, 6);
    assert.equal(consentStore.hasConsent(desc1.tupleToken), true);

    // 3. Publisher changes -> new tuple -> requires consent again (returns 4)
    const changedTool = structuredClone(thirdPartyTool);
    changedTool.publisher = "new-org";
    fs.writeFileSync(
      catalogPath,
      JSON.stringify({ schemaVersion: 1, catalogVersion: "0.1.1", tools: [changedTool] }),
    );
    const r3 = makeIo();
    const code3 = await runHubApp(
      ["--home", homeDir, "--non-interactive", "--offline", "ext-tool", "ping"],
      { io: r3.io, catalogPath, hubPackageRoot: REPO_ROOT },
    );
    assert.equal(code3, 4);

    // 4. Revoked version blocked with 5 even if consent was previously granted
    const revokedTool = structuredClone(thirdPartyTool);
    revokedTool.versions["1.0.0"].revoked = {
      reason: "critical vulnerability",
      advisoryUrl: "https://example.invalid/advisory/1",
    };
    fs.writeFileSync(
      catalogPath,
      JSON.stringify({ schemaVersion: 1, catalogVersion: "0.1.2", tools: [revokedTool] }),
    );
    const r4 = makeIo();
    const code4 = await runHubApp(
      [
        "--home",
        homeDir,
        "--yes",
        "--accept-source",
        desc1.tupleToken,
        "ext-tool",
        "ping",
      ],
      { io: r4.io, catalogPath, hubPackageRoot: REPO_ROOT },
    );
    assert.equal(code4, 5);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("A09: system dependency plan requires separate --approve-system-plan; --yes or plan-only token has zero side effects", async () => {
  const tmp = makeTempDir("hub-sys-plan-");
  const fixtureToolDir = path.join(tmp, "sys-fixture");
  const stateDir = path.join(tmp, "state");
  const wsDir = path.join(tmp, "ws");
  const homeDir = path.join(tmp, "home");

  try {
    fs.mkdirSync(path.join(fixtureToolDir, "src"), { recursive: true });
    fs.mkdirSync(stateDir, { recursive: true });
    fs.mkdirSync(wsDir, { recursive: true });

    // Minimal independent fixture tool implementing dependencyPlan: 1 with a system step
    const fixtureCli = `
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const args = process.argv.slice(2);
const stateDir = process.env.SYS_FIXTURE_STATE;
const marker = path.join(stateDir, "tool-step.txt");
const sysMarker = path.join(stateDir, "system-step.txt");

function canonical(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
}

function makePlan() {
  const base = {
    schemaVersion: 1,
    toolId: "sys-fixture",
    toolVersion: "1.0.0",
    operation: "install",
    targetSummary: "init tool + install system package",
    steps: [
      { id: "tool-init", summary: "write tool file", scope: "tool", reversible: true, requiresSeparateApproval: false },
      { id: "sys-pkg", summary: "install system dep", scope: "system", reversible: false, requiresSeparateApproval: true },
    ],
    preconditionsDigest: crypto.createHash("sha256").update("pre-1").digest("hex"),
    expiresAt: new Date(Date.now() + 600000).toISOString(),
  };
  return { ...base, planDigest: crypto.createHash("sha256").update(canonical(base)).digest("hex") };
}

if (args[0] === "install" && args.includes("--plan")) {
  process.stdout.write(JSON.stringify(makePlan()) + "\\n");
  process.exit(0);
}
if (args[0] === "install" && args.includes("--apply-plan")) {
  const planPath = args[args.indexOf("--apply-plan") + 1];
  const approvePlan = args.includes("--approve-plan") ? args[args.indexOf("--approve-plan") + 1] : null;
  const approveSys = args.includes("--approve-system-plan") ? args[args.indexOf("--approve-system-plan") + 1] : null;
  const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
  if (approvePlan !== plan.planDigest || approveSys !== plan.planDigest) {
    process.stderr.write("missing separate system approval\\n");
    process.exit(4);
  }
  fs.writeFileSync(marker, "applied");
  fs.writeFileSync(sysMarker, "applied");
  process.exit(0);
}
// Normal install with --yes MUST NOT bypass system approval
if (args[0] === "install") {
  process.stderr.write("system step requires separate approval\\n");
  process.exit(4);
}
`;
    fs.writeFileSync(path.join(fixtureToolDir, "src", "cli.mjs"), fixtureCli);
    fs.writeFileSync(
      path.join(fixtureToolDir, "saintber.project.json"),
      JSON.stringify({
        schemaVersion: 1,
        invocationVersion: 1,
        toolId: "sys-fixture",
        version: "1.0.0",
        commandPrefix: ["sys-fixture"],
        kind: "product",
        origin: "first-party",
        description: "system plan fixture",
        entrypoint: { runtime: "node", file: "src/cli.mjs", args: [] },
        operations: ["install", "configure", "run"],
        runtimeRequirements: { node: ["24"] },
        platforms: ["win32-x64", "linux-x64", "linux-arm64"],
        capabilities: { dependencyPlan: 1, nonInteractive: true },
      }),
    );

    // Put fixture inside workspace dir for --dev-workspace
    const wsFixtureDir = path.join(wsDir, "sys-fixture");
    fs.cpSync(fixtureToolDir, wsFixtureDir, { recursive: true });
    fs.writeFileSync(
      path.join(wsDir, "workspace.json"),
      JSON.stringify({
        schemaVersion: 1,
        workspace: "test",
        projects: [{ id: "sys-fixture", path: "sys-fixture", status: "active", owner: "test" }],
      }),
    );

    const prevEnv = process.env.SYS_FIXTURE_STATE;
    process.env.SYS_FIXTURE_STATE = stateDir;
    try {
      // 1. General --yes rejected with 4, zero side effects
      const rYes = makeIo();
      const cYes = await runHubApp(
        ["--home", homeDir, "--dev-workspace", wsDir, "install", "sys-fixture", "--yes"],
        { io: rYes.io, hubPackageRoot: REPO_ROOT },
      );
      assert.equal(cYes, 4);
      assert.equal(fs.existsSync(path.join(stateDir, "tool-step.txt")), false);
      assert.equal(fs.existsSync(path.join(stateDir, "system-step.txt")), false);

      // 2. Build plan directly via fixture and verify plan-only token fails with 4 and zero partial writes
      const basePlan = {
        schemaVersion: 1,
        toolId: "sys-fixture",
        toolVersion: "1.0.0",
        operation: "install",
        targetSummary: "init tool + install system package",
        steps: [
          { id: "tool-init", summary: "write tool file", scope: "tool", reversible: true, requiresSeparateApproval: false },
          { id: "sys-pkg", summary: "install system dep", scope: "system", reversible: false, requiresSeparateApproval: true },
        ],
        preconditionsDigest: crypto.createHash("sha256").update("pre-1").digest("hex"),
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      };
      const plan = { ...basePlan, planDigest: computeDependencyPlanDigest(basePlan) };
      const planFile = path.join(tmp, "sys-plan.json");
      fs.writeFileSync(planFile, JSON.stringify(plan));

      const rPartial = makeIo();
      const cPartial = await runHubApp(
        [
          "--home",
          homeDir,
          "--dev-workspace",
          wsDir,
          "install",
          "sys-fixture",
          "--apply-plan",
          planFile,
          "--approve-plan",
          plan.planDigest,
        ],
        { io: rPartial.io, hubPackageRoot: REPO_ROOT },
      );
      assert.equal(cPartial, 4);
      assert.equal(fs.existsSync(path.join(stateDir, "tool-step.txt")), false);

      // 3. Both exact tokens succeed
      const rBoth = makeIo();
      const cBoth = await runHubApp(
        [
          "--home",
          homeDir,
          "--dev-workspace",
          wsDir,
          "install",
          "sys-fixture",
          "--apply-plan",
          planFile,
          "--approve-plan",
          plan.planDigest,
          "--approve-system-plan",
          plan.planDigest,
        ],
        { io: rBoth.io, hubPackageRoot: REPO_ROOT },
      );
      assert.equal(cBoth, 0);
      assert.equal(fs.existsSync(path.join(stateDir, "tool-step.txt")), true);
      assert.equal(fs.existsSync(path.join(stateDir, "system-step.txt")), true);
    } finally {
      if (prevEnv === undefined) delete process.env.SYS_FIXTURE_STATE;
      else process.env.SYS_FIXTURE_STATE = prevEnv;
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("A12: failure injection preserves active, cache clean preserves stranger/modified files and skips active lease (exit 7)", async () => {
  const tmp = makeTempDir("hub-recovery-");
  const homeDir = path.join(tmp, "home");
  const home = resolveHubHome({ homeArg: homeDir });
  const consentStore = createConsentStore(home.receiptsFile);

  try {
    const catalog = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "catalog", "index.json"), "utf8"),
    );
    const descriptor = resolveDescriptor(catalog.tools[0]);

    // 1. Failure injected at after-extract leaves no active and cleans staging
    await assert.rejects(() =>
      acquireVerifiedEntry({
        descriptor,
        home,
        hubConfig: {},
        consentStore,
        hubPackageRoot: REPO_ROOT,
        offline: true,
        injectFailureAt: "after-extract",
      }),
    );
    assert.equal(readActivePointer(home, "probe"), null);

    // 2. Normal acquire succeeds
    const verified = await acquireVerifiedEntry({
      descriptor,
      home,
      hubConfig: {},
      consentStore,
      hubPackageRoot: REPO_ROOT,
      offline: true,
    });
    assert.ok(readActivePointer(home, "probe"));

    // 3. While lease is active, cache clean skips entry and returns 7
    const rBusy = makeIo();
    const busyCode = await runHubApp(["--home", homeDir, "--json", "cache", "clean", "probe"], {
      io: rBusy.io,
      hubPackageRoot: REPO_ROOT,
    });
    assert.equal(busyCode, 7);
    assert.equal(JSON.parse(rBusy.getOut()).data.skippedActive.length, 1);

    // Release lease, plant a stranger file in cached entry dir
    verified.lease.release();
    const strangerFile = path.join(verified.entryRoot, "stranger.txt");
    fs.writeFileSync(strangerFile, "user-created");

    const rClean = makeIo();
    const cleanCode = await runHubApp(["--home", homeDir, "--json", "cache", "clean", "probe"], {
      io: rClean.io,
      hubPackageRoot: REPO_ROOT,
    });
    assert.equal(cleanCode, 0);
    // Stranger file MUST be preserved (R11 ownership does not inherit to descendants)
    assert.equal(fs.existsSync(strangerFile), true);
    assert.ok(JSON.parse(rClean.getOut()).data.preserved.length >= 1);

    // Verify active lease helper cleanly handles own lease
    const extraLease = acquireEntryLease(home.leasesDir, "probe", verified.digest);
    extraLease.release();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("A13 & A14: self-files.json detects tampering/unowned files, and non-global self-update/self-uninstall returns 3", async () => {
  const tmp = makeTempDir("hub-self-");
  const pkgCopy = path.join(tmp, "pkg");
  const homeDir = path.join(tmp, "home");

  try {
    // Copy only files listed in manifest/self-files.json + manifest/self-files.json itself
    const selfManifest = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "manifest", "self-files.json"), "utf8"),
    );
    for (const f of selfManifest.files) {
      const src = path.join(REPO_ROOT, ...f.path.split("/"));
      const dst = path.join(pkgCopy, ...f.path.split("/"));
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }
    fs.mkdirSync(path.join(pkgCopy, "manifest"), { recursive: true });
    fs.copyFileSync(
      path.join(REPO_ROOT, "manifest", "self-files.json"),
      path.join(pkgCopy, "manifest", "self-files.json"),
    );

    // Clean copy verifies OK
    assert.equal(verifySelfFilesInventory(pkgCopy).ok, true);

    // Planting unowned file fails verification
    const rogue = path.join(pkgCopy, "rogue.txt");
    fs.writeFileSync(rogue, "unowned");
    const badUnowned = verifySelfFilesInventory(pkgCopy);
    assert.equal(badUnowned.ok, false);
    assert.equal(badUnowned.unowned.length, 1);
    fs.unlinkSync(rogue);

    // Tampering a tracked file fails verification
    fs.appendFileSync(path.join(pkgCopy, "README.md"), "\ntampered\n");
    const badHash = verifySelfFilesInventory(pkgCopy);
    assert.equal(badHash.ok, false);
    assert.equal(badHash.mismatches.length, 1);

    // --dry-run self-update / self-uninstall does NOT invoke npm or network (returns 0)
    const rDryUp = makeIo();
    assert.equal(
      await runHubApp(["--home", homeDir, "--dry-run", "--json", "self-update"], {
        io: rDryUp.io,
        hubPackageRoot: REPO_ROOT,
      }),
      0,
    );
    assert.equal(JSON.parse(rDryUp.getOut()).data.dryRun, true);

    const rDryUn = makeIo();
    assert.equal(
      await runHubApp(["--home", homeDir, "--dry-run", "--json", "self-uninstall"], {
        io: rDryUn.io,
        hubPackageRoot: REPO_ROOT,
      }),
      0,
    );
    assert.equal(JSON.parse(rDryUn.getOut()).data.dryRun, true);

    // Non-dry-run self-update / self-uninstall from non-global local repo returns 3 (HUB_UNSUPPORTED)
    const rUp = makeIo();
    assert.equal(
      await runHubApp(["--home", homeDir, "--non-interactive", "self-update"], {
        io: rUp.io,
        hubPackageRoot: REPO_ROOT,
      }),
      3,
    );
    const rUn = makeIo();
    assert.equal(
      await runHubApp(["--home", homeDir, "--non-interactive", "self-uninstall"], {
        io: rUn.io,
        hubPackageRoot: REPO_ROOT,
      }),
      3,
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("B1 regression: cache clean refuses to follow junction/symlink replacing entry subdir and protects external target", async () => {
  const tmp = makeTempDir("hub-b1-junction-");
  const homeDir = path.join(tmp, "home");
  const externalDir = path.join(tmp, "external-target");
  const externalCli = path.join(externalDir, "cli.mjs");
  const externalSentinel = path.join(externalDir, "sentinel.txt");
  const home = resolveHubHome({ homeArg: homeDir });
  const consentStore = createConsentStore(home.receiptsFile);

  try {
    fs.mkdirSync(externalDir, { recursive: true });
    fs.writeFileSync(externalSentinel, "EXTERNAL-UNTOUCHED");

    const catalog = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "catalog", "index.json"), "utf8"),
    );
    const descriptor = resolveDescriptor(catalog.tools[0]);
    const verified = await acquireVerifiedEntry({
      descriptor,
      home,
      hubConfig: {},
      consentStore,
      hubPackageRoot: REPO_ROOT,
      offline: true,
    });
    verified.lease.release();

    // Copy original src/cli.mjs to externalDir so even hash matches if traversed!
    const origCli = path.join(verified.entryRoot, "src", "cli.mjs");
    fs.copyFileSync(origCli, externalCli);

    // Replace <entry>/src with a junction (Windows) or dir symlink (POSIX) pointing to externalDir
    const entrySrcDir = path.join(verified.entryRoot, "src");
    fs.rmSync(entrySrcDir, { recursive: true, force: true });
    fs.symlinkSync(externalDir, entrySrcDir, process.platform === "win32" ? "junction" : "dir");

    const rClean = makeIo();
    const code = await runHubApp(["--home", homeDir, "--json", "cache", "clean", "probe"], {
      io: rClean.io,
      hubPackageRoot: REPO_ROOT,
    });
    assert.equal(code, 0);
    // External target files MUST remain completely intact
    assert.equal(fs.existsSync(externalCli), true);
    assert.equal(fs.readFileSync(externalSentinel, "utf8"), "EXTERNAL-UNTOUCHED");
    const out = JSON.parse(rClean.getOut()).data;
    assert.ok(out.preserved.some((p) => p.reason === "symlink-preserved"));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("B2, B3 & dry-run/uninstall/upgrade-active regressions", async () => {
  const tmp = makeTempDir("hub-b2-b3-");
  const homeDir = path.join(tmp, "home");

  try {
    // B2: info outputs source asset/url and integrity in both JSON and human output
    const rInfoJson = makeIo();
    assert.equal(
      await runHubApp(["--home", homeDir, "--json", "info", "probe"], {
        io: rInfoJson.io,
        hubPackageRoot: REPO_ROOT,
      }),
      0,
    );
    const infoData = JSON.parse(rInfoJson.getOut()).data;
    assert.equal(infoData.source.type, "bundled");
    assert.equal(infoData.source.asset, "assets/probe-entry-0.1.0.tgz");
    assert.match(infoData.source.integrity, /^sha256-/);

    const rInfoHuman = makeIo();
    assert.equal(
      await runHubApp(["--home", homeDir, "info", "probe"], {
        io: rInfoHuman.io,
        hubPackageRoot: REPO_ROOT,
      }),
      0,
    );
    assert.match(rInfoHuman.getOut(), /integrity: sha256-/);

    // Dry-run list --installed does not execute tool
    const rListDry = makeIo();
    assert.equal(
      await runHubApp(["--home", homeDir, "--dry-run", "--json", "list", "--include-samples", "--installed"], {
        io: rListDry.io,
        hubPackageRoot: REPO_ROOT,
      }),
      0,
    );
    const listData = JSON.parse(rListDry.getOut()).data;
    assert.equal(listData.tools[0].installState, "unknown");
    assert.equal(listData.tools[0].reason, "dry-run");

    // uninstall with --entry-version does NOT create active pointer when no active exists
    const homeDirUn = path.join(tmp, "home-un");
    const rUn = makeIo();
    const unCode = await runHubApp(
      ["--home", homeDirUn, "--offline", "--entry-version", "0.1.0", "uninstall", "probe", "--yes"],
      { io: rUn.io, hubPackageRoot: REPO_ROOT },
    );
    assert.equal(unCode, 0);
    assert.equal(fs.existsSync(path.join(homeDirUn, "cache", "active", "probe.json")), false);

    // B3: packAndSyncProbeEntry preserves other tools, catalogVersion, and revoked fields
    const fakeRepo = path.join(tmp, "fake-repo");
    fs.mkdirSync(path.join(fakeRepo, "catalog"), { recursive: true });
    fs.cpSync(path.join(REPO_ROOT, "projects", "probe"), path.join(fakeRepo, "projects", "probe"), {
      recursive: true,
    });
    const seedCatalog = {
      schemaVersion: 1,
      catalogVersion: "1.2.3",
      tools: [
        {
          toolId: "other-tool",
          commandPrefix: ["other"],
          kind: "product",
          origin: "third-party",
          publisher: "other-org",
          description: "keep me",
          homepage: "https://example.invalid/other",
          defaultVersion: "1.0.0",
          versions: {
            "1.0.0": {
              invocationVersion: 1,
              platforms: ["win32-x64"],
              revoked: { reason: "keep-revoked", advisoryUrl: "https://example.invalid/adv" },
              source: {
                type: "release",
                url: "https://example.invalid/other.tgz",
                integrity: `sha256-${crypto.createHash("sha256").update("x").digest("base64")}`,
                manifestPath: "saintber.project.json",
              },
            },
          },
        },
      ],
    };
    fs.writeFileSync(path.join(fakeRepo, "catalog", "index.json"), JSON.stringify(seedCatalog, null, 2));
    packAndSyncProbeEntry({ repoRoot: fakeRepo });
    const updatedCatalog = JSON.parse(
      fs.readFileSync(path.join(fakeRepo, "catalog", "index.json"), "utf8"),
    );
    assert.equal(updatedCatalog.catalogVersion, "1.2.3");
    assert.equal(updatedCatalog.tools.length, 2);
    const other = updatedCatalog.tools.find((t) => t.toolId === "other-tool");
    assert.equal(other.versions["1.0.0"].revoked.reason, "keep-revoked");

    // Defense-in-depth 1: malformed existing catalog/index.json throws and is NOT overwritten
    const brokenRaw = "{ broken-json";
    fs.writeFileSync(path.join(fakeRepo, "catalog", "index.json"), brokenRaw);
    assert.throws(() => packAndSyncProbeEntry({ repoRoot: fakeRepo }), /無法解析既有 catalog/);
    assert.equal(fs.readFileSync(path.join(fakeRepo, "catalog", "index.json"), "utf8"), brokenRaw);

    const invalidToolsRaw = JSON.stringify({ schemaVersion: 1, tools: "not-an-array" });
    fs.writeFileSync(path.join(fakeRepo, "catalog", "index.json"), invalidToolsRaw);
    assert.throws(() => packAndSyncProbeEntry({ repoRoot: fakeRepo }), /缺少 tools 陣列/);
    assert.equal(
      fs.readFileSync(path.join(fakeRepo, "catalog", "index.json"), "utf8"),
      invalidToolsRaw,
    );

    // Defense-in-depth 2: cache clean <tool> rejects symlink/junction on entries/<toolId> itself
    const homeDirLink = path.join(tmp, "home-tool-link");
    const extTarget = path.join(tmp, "ext-tool-target");
    const extKeep = path.join(extTarget, "keep.txt");
    fs.mkdirSync(extTarget, { recursive: true });
    fs.writeFileSync(extKeep, "DO-NOT-DELETE");
    const entriesParent = path.join(homeDirLink, "cache", "entries");
    fs.mkdirSync(entriesParent, { recursive: true });
    fs.symlinkSync(
      extTarget,
      path.join(entriesParent, "probe"),
      process.platform === "win32" ? "junction" : "dir",
    );

    const rLinkClean = makeIo();
    assert.equal(
      await runHubApp(["--home", homeDirLink, "--json", "cache", "clean", "probe"], {
        io: rLinkClean.io,
        hubPackageRoot: REPO_ROOT,
      }),
      0,
    );
    assert.equal(fs.readFileSync(extKeep, "utf8"), "DO-NOT-DELETE");
    const linkCleanData = JSON.parse(rLinkClean.getOut()).data;
    assert.ok(linkCleanData.preserved.some((p) => p.reason === "symlink-preserved"));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
