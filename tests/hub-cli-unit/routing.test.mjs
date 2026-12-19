import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { buildPrefixTrie } from "../../src/routing/prefix-trie.mjs";
import { parseArgv } from "../../src/routing/parse.mjs";
import { isReservedFirstToken } from "../../src/routing/reserved.mjs";
import { EXIT_CODES, HubError } from "../../src/contracts/output.mjs";

const SAMPLE_TOOLS = [
  { toolId: "probe", commandPrefix: ["probe"], kind: "sample", origin: "first-party" },
  { toolId: "alpha-one", commandPrefix: ["alpha", "one"], kind: "product", origin: "first-party" },
  { toolId: "alpha-two", commandPrefix: ["alpha", "two"], kind: "product", origin: "third-party" },
];

test("reserved tokens reject Hub verbs and self-* prefixes", () => {
  for (const tok of [
    "help",
    "list",
    "info",
    "install",
    "upgrade",
    "uninstall",
    "status",
    "doctor",
    "config",
    "cache",
    "which",
    "profile",
    "alias",
    "completion",
    "?",
    "self-update",
    "self-move",
    "self-custom",
  ]) {
    assert.equal(isReservedFirstToken(tok), true, `expected reserved: ${tok}`);
  }
  assert.equal(isReservedFirstToken("probe"), false);
  assert.equal(isReservedFirstToken("forge-explorer"), false);
});

test("prefix trie rejects duplicate, ancestor/descendant overlap, and reserved prefix", () => {
  assert.throws(
    () =>
      buildPrefixTrie([
        { toolId: "a", commandPrefix: ["foo"] },
        { toolId: "b", commandPrefix: ["foo"] },
      ]),
    (err) => err instanceof HubError && err.code === "HUB_SOURCE_INVALID",
  );
  assert.throws(
    () =>
      buildPrefixTrie([
        { toolId: "a", commandPrefix: ["foo"] },
        { toolId: "b", commandPrefix: ["foo", "bar"] },
      ]),
    (err) => err instanceof HubError && err.code === "HUB_SOURCE_INVALID",
  );
  assert.throws(
    () =>
      buildPrefixTrie([
        { toolId: "a", commandPrefix: ["foo", "bar"] },
        { toolId: "b", commandPrefix: ["foo"] },
      ]),
    (err) => err instanceof HubError && err.code === "HUB_SOURCE_INVALID",
  );
  assert.throws(
    () => buildPrefixTrie([{ toolId: "bad", commandPrefix: ["install"] }]),
    (err) => err instanceof HubError && err.code === "HUB_SOURCE_INVALID",
  );
});

test("parseArgv preserves raw argv slice and handles -- boundary correctly", () => {
  const trie = buildPrefixTrie(SAMPLE_TOOLS);

  // Global flags before tool prefix; tool flags after prefix preserved verbatim
  const r1 = parseArgv(["--offline", "probe", "echo", "--json", "--", "--raw-flag"], trie);
  assert.equal(r1.kind, "delegate");
  assert.equal(r1.globals.offline, true);
  assert.equal(r1.globals.json, false);
  assert.equal(r1.tool.toolId, "probe");
  assert.deepEqual(r1.toolArgs, ["echo", "--json", "--", "--raw-flag"]);

  // -- terminates Hub options; tool's own -- preserved
  const r2 = parseArgv(["--", "probe", "echo", "--", "--raw"], trie);
  assert.equal(r2.kind, "delegate");
  assert.deepEqual(r2.toolArgs, ["echo", "--", "--raw"]);

  // Pure classification group shows group-help
  const r3 = parseArgv(["alpha"], trie);
  assert.equal(r3.kind, "hub");
  assert.equal(r3.command, "group-help");
  assert.equal(r3.tools.length, 2);

  // Multi-token prefix
  const r4 = parseArgv(["alpha", "one", "custom-subcmd", "--foo"], trie);
  assert.equal(r4.kind, "delegate");
  assert.equal(r4.tool.toolId, "alpha-one");
  assert.deepEqual(r4.toolArgs, ["custom-subcmd", "--foo"]);
});

test("parseArgv enforces convenience verb rules and unsupported reserved verbs", () => {
  const trie = buildPrefixTrie(SAMPLE_TOOLS);

  // install / upgrade / uninstall without tool name rejected with HUB_USAGE (2)
  for (const verb of ["install", "upgrade", "uninstall"]) {
    assert.throws(
      () => parseArgv([verb], trie),
      (err) => err instanceof HubError && err.exitCode === EXIT_CODES.HUB_USAGE,
    );
  }

  // --json rejected for live delegation and install, allowed with --dry-run
  assert.throws(
    () => parseArgv(["--json", "probe", "ping"], trie),
    (err) => err instanceof HubError && err.exitCode === EXIT_CODES.HUB_USAGE,
  );
  const dryJson = parseArgv(["--json", "--dry-run", "probe", "ping"], trie);
  assert.equal(dryJson.kind, "delegate");
  assert.equal(dryJson.globals.json, true);
  assert.equal(dryJson.globals.dryRun, true);

  // --accept-source rejects 'all' or wildcards
  assert.throws(
    () => parseArgv(["--accept-source", "all", "probe", "ping"], trie),
    (err) => err instanceof HubError && err.exitCode === EXIT_CODES.HUB_USAGE,
  );

  // --entry-version rejects range or latest
  assert.throws(
    () => parseArgv(["--entry-version", "latest", "probe", "ping"], trie),
    (err) => err instanceof HubError && err.exitCode === EXIT_CODES.HUB_USAGE,
  );

  // Unimplemented reserved verbs return HUB_UNSUPPORTED (3)
  for (const verb of ["profile", "alias", "completion", "self-move", "?"]) {
    assert.throws(
      () => parseArgv([verb], trie),
      (err) => err instanceof HubError && err.exitCode === EXIT_CODES.HUB_UNSUPPORTED,
    );
  }

  // --home requires absolute path
  assert.throws(
    () => parseArgv(["--home", "relative/path", "list"], trie),
    (err) => err instanceof HubError && err.exitCode === EXIT_CODES.HUB_USAGE,
  );
  const absHome = path.resolve("abs-home-test");
  const okHome = parseArgv(["--home", absHome, "list", "--include-samples"], trie);
  assert.equal(okHome.globals.home, absHome);
  assert.equal(okHome.options.includeSamples, true);
});
