import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { parseStrictJson } from "../../src/contracts/schema.mjs";
import { validateToolStatusJson } from "../../src/contracts/status.mjs";
import { computeDependencyPlanDigest, validateDependencyPlan } from "../../src/contracts/plan.mjs";
import { validateCatalog } from "../../src/catalog/validate.mjs";
import { resolveDescriptor } from "../../src/catalog/resolve.mjs";
import { computeTrustTuple } from "../../src/catalog/trust-tuple.mjs";
import { parseIntegrity, normalizeIntegrity } from "../../src/security/integrity.mjs";
import { validateArchiveEntryPath } from "../../src/security/path-policy.mjs";
import { parseAndValidateTarBuffer } from "../../src/security/extract.mjs";
import { assertNotRevoked } from "../../src/security/revocation.mjs";
import { checkNodeMajorGate } from "../../src/cli.mjs";
import { HubError } from "../../src/contracts/output.mjs";

const VALID_SHA256_SRI = `sha256-${crypto.createHash("sha256").update("test").digest("base64")}`;

function makeTarHeader(name, size = 0, typeChar = "0") {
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

test("parseStrictJson rejects duplicate keys and prototype pollution keys", () => {
  assert.throws(
    () => parseStrictJson('{"a":1,"a":2}'),
    (err) => err instanceof HubError && err.code === "HUB_SOURCE_INVALID",
  );
  assert.throws(
    () => parseStrictJson('{"__proto__":{"polluted":true}}'),
    (err) => err instanceof HubError && err.code === "HUB_SOURCE_INVALID",
  );
  assert.deepEqual(parseStrictJson('{"ok":true,"n":42}'), { ok: true, n: 42 });
});

test("integrity parsing normalizes sha256 hex to SRI and rejects SHA-1", () => {
  const hex = crypto.createHash("sha256").update("abc").digest("hex");
  const expectedSri = `sha256-${Buffer.from(hex, "hex").toString("base64")}`;
  assert.equal(normalizeIntegrity(`sha256:${hex}`), expectedSri);
  assert.equal(parseIntegrity(expectedSri).algorithm, "sha256");
  assert.throws(() => parseIntegrity("sha1-2jmj7l5rSw0yVb/vlWAYkK/YBwk="));
});

test("catalog validation enforces bundled first-party-only, no url, no local-dev in release", () => {
  const baseCatalog = {
    schemaVersion: 1,
    catalogVersion: "0.1.0",
    tools: [
      {
        toolId: "probe",
        commandPrefix: ["probe"],
        kind: "sample",
        origin: "first-party",
        publisher: "saintber",
        description: "desc",
        homepage: "https://example.invalid/probe",
        defaultVersion: "0.1.0",
        versions: {
          "0.1.0": {
            invocationVersion: 1,
            platforms: ["win32-x64", "linux-x64", "linux-arm64"],
            source: {
              type: "bundled",
              asset: "assets/probe-entry-0.1.0.tgz",
              integrity: VALID_SHA256_SRI,
              manifestPath: "saintber.project.json",
            },
          },
        },
      },
    ],
  };
  assert.ok(validateCatalog(baseCatalog));

  // third-party declaring bundled must fail
  const badBundled = structuredClone(baseCatalog);
  badBundled.tools[0].origin = "third-party";
  assert.throws(() => validateCatalog(badBundled), (e) => e.code === "HUB_SOURCE_INVALID");

  // bundled with url must fail (additionalProperties: false)
  const badBundledUrl = structuredClone(baseCatalog);
  badBundledUrl.tools[0].versions["0.1.0"].source.url = "https://example.invalid/x.tgz";
  assert.throws(() => validateCatalog(badBundledUrl), (e) => e.code === "HUB_SOURCE_INVALID");

  // local-dev forbidden in release catalog
  const badLocal = structuredClone(baseCatalog);
  badLocal.tools[0].versions["0.1.0"].source = {
    type: "local-dev",
    workspaceProjectId: "probe",
    manifestPath: "saintber.project.json",
  };
  assert.throws(() => validateCatalog(badLocal), (e) => e.code === "HUB_SOURCE_INVALID");
});

test("trust tuple changes when any security-relevant field changes", () => {
  const baseTool = {
    toolId: "ext",
    commandPrefix: ["ext"],
    kind: "product",
    origin: "third-party",
    publisher: "org-a",
    description: "ext",
    homepage: "https://example.invalid/ext",
    defaultVersion: "1.0.0",
    versions: {
      "1.0.0": {
        invocationVersion: 1,
        platforms: ["win32-x64", "linux-x64", "linux-arm64"],
        source: {
          type: "release",
          url: "https://example.invalid/ext-1.0.0.tgz",
          integrity: VALID_SHA256_SRI,
          manifestPath: "saintber.project.json",
        },
      },
    },
  };
  const d1 = resolveDescriptor(baseTool, { platformKey: "win32-x64" });
  const t1 = computeTrustTuple(d1).token;

  const d2 = { ...d1, publisher: "org-b" };
  assert.notEqual(computeTrustTuple(d2).token, t1);

  const d3 = { ...d1, commandPrefix: ["ext-new"] };
  assert.notEqual(computeTrustTuple(d3).token, t1);

  const d4 = { ...d1, entryVersion: "1.0.1" };
  assert.notEqual(computeTrustTuple(d4).token, t1);
});

test("revocation check blocks revoked descriptor", () => {
  assert.throws(
    () =>
      assertNotRevoked({
        toolId: "bad",
        entryVersion: "1.0.0",
        revoked: { reason: "CVE-2026-0001", advisoryUrl: "https://example.invalid/adv" },
      }),
    (e) => e.code === "HUB_SOURCE_INVALID",
  );
});

test("path policy and tar parser reject traversal, links, ADS, reserved names, and collisions", () => {
  for (const bad of [
    "../escape.txt",
    "a/../../b.txt",
    "/etc/passwd",
    "//server/share/a",
    "C:/Windows/win.ini",
    "a\\b.txt",
    "file.txt:ads",
    "CON.txt",
    "dir/NUL",
    "trailing-dot.",
    "trailing-space ",
  ]) {
    assert.throws(() => validateArchiveEntryPath(bad), `should reject: ${bad}`);
  }

  // Symlink in tar rejected
  const symlinkTar = Buffer.concat([makeTarHeader("link.mjs", 0, "2"), Buffer.alloc(1024, 0)]);
  assert.throws(() => parseAndValidateTarBuffer(symlinkTar), (e) => e.code === "HUB_SOURCE_INVALID");

  // Case collision in tar rejected
  const colTar = Buffer.concat([
    makeTarHeader("src/File.mjs", 0, "0"),
    makeTarHeader("src/file.mjs", 0, "0"),
    Buffer.alloc(1024, 0),
  ]);
  assert.throws(() => parseAndValidateTarBuffer(colTar), (e) => e.code === "HUB_SOURCE_INVALID");

  // PAX GNU.sparse.* rejected
  const sparsePaxLine = "22 GNU.sparse.major=1\n";
  const sparsePaxBuf = Buffer.from(sparsePaxLine, "utf8");
  const sparsePaxPad = Buffer.alloc((512 - (sparsePaxBuf.length % 512)) % 512, 0);
  const sparseTar = Buffer.concat([
    makeTarHeader("PaxHeader", sparsePaxBuf.length, "x"),
    sparsePaxBuf,
    sparsePaxPad,
    makeTarHeader("data.bin", 0, "0"),
    Buffer.alloc(1024, 0),
  ]);
  assert.throws(() => parseAndValidateTarBuffer(sparseTar), (e) => e.code === "HUB_SOURCE_INVALID");
});

test("status JSON, dependency plan, and Node 24 gate validators", () => {
  assert.equal(validateToolStatusJson({ schemaVersion: 1, state: "installed" }).ok, true);
  assert.equal(validateToolStatusJson({ schemaVersion: 1, state: "bogus" }).ok, false);

  const basePlan = {
    schemaVersion: 1,
    toolId: "demo",
    toolVersion: "1.0.0",
    operation: "install",
    targetSummary: "demo",
    steps: [
      { id: "s1", summary: "tool step", scope: "tool", reversible: true, requiresSeparateApproval: false },
    ],
    preconditionsDigest: "a".repeat(64),
    expiresAt: "2026-12-31T00:00:00.000Z",
  };
  const plan = { ...basePlan, planDigest: computeDependencyPlanDigest(basePlan) };
  assert.equal(validateDependencyPlan(plan).ok, true);

  assert.equal(checkNodeMajorGate("24.19.0").ok, true);
  assert.equal(checkNodeMajorGate("22.11.0").ok, false);
  assert.equal(checkNodeMajorGate("25.0.0").ok, false);
});
