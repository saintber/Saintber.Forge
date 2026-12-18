import test from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { dispatchProbe, parseExitCodeArg } from "../../src/commands.mjs";
import { validateConfigEntry } from "../../src/config.mjs";
import { buildProbePlan, computePreconditionsDigest, validatePlanForApply } from "../../src/plan.mjs";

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
    io: { stdin: { isTTY: false }, stdout, stderr, env: {} },
    getOut: () => out,
    getErr: () => err,
  };
}

test("probe ping outputs pong\\n and returns 0", async () => {
  const { io, getOut } = makeIo();
  const code = await dispatchProbe(["ping"], io);
  assert.equal(code, 0);
  assert.equal(getOut(), "pong\n");
});

test("probe echo preserves empty string, spaces, quotes, unicode, and flags", async () => {
  const { io, getOut } = makeIo();
  const args = ["", "hello world", 'a"b', "繁體中文", "--json", "--", "--help"];
  const code = await dispatchProbe(["echo", ...args], io);
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(getOut()), args);
});

test("probe exit validates 0..255 decimal integer strictly", async () => {
  assert.deepEqual(parseExitCodeArg("0"), { ok: true, code: 0 });
  assert.deepEqual(parseExitCodeArg("42"), { ok: true, code: 42 });
  assert.deepEqual(parseExitCodeArg("255"), { ok: true, code: 255 });
  assert.equal(parseExitCodeArg("-1").ok, false);
  assert.equal(parseExitCodeArg("256").ok, false);
  assert.equal(parseExitCodeArg("01").ok, false);
  assert.equal(parseExitCodeArg("3.14").ok, false);
  assert.equal(parseExitCodeArg("abc").ok, false);

  const { io } = makeIo();
  assert.equal(await dispatchProbe(["exit", "7"], io), 7);
  assert.equal(await dispatchProbe(["exit", "999"], io), 2);
});

test("probe run defaults to ping and rejects recursive run", async () => {
  const r1 = makeIo();
  assert.equal(await dispatchProbe(["run"], r1.io), 0);
  assert.equal(r1.getOut(), "pong\n");

  const r2 = makeIo();
  assert.equal(await dispatchProbe(["run", "echo", "hi"], r2.io), 0);
  assert.deepEqual(JSON.parse(r2.getOut()), ["hi"]);

  const r3 = makeIo();
  assert.equal(await dispatchProbe(["run", "run"], r3.io), 2);
});

test("probe subcommand --data-dir rejects relative path cleanly with exit code 2", async () => {
  const { io, getErr } = makeIo();
  const code = await dispatchProbe(["status", "--data-dir", "relative/dir"], io);
  assert.equal(code, 2);
  assert.match(getErr(), /絕對路徑/);
});

test("probe config validation enforces allowlist and max length", () => {
  assert.equal(validateConfigEntry("label", "ok").ok, true);
  assert.equal(validateConfigEntry("label", "a".repeat(256)).ok, true);
  assert.equal(validateConfigEntry("label", "a".repeat(257)).ok, false);
  assert.equal(validateConfigEntry("secret", "nope").ok, false);
});

test("probe plan digest, expiry, and preconditions validation", () => {
  const now = new Date("2026-12-18T00:00:00.000Z");
  const plan = buildProbePlan({
    operation: "install",
    dataDir: "/abs/probe",
    markerState: { status: "missing" },
    now,
    ttlMs: 60_000,
  });
  const pre = computePreconditionsDigest({
    operation: "install",
    dataDir: "/abs/probe",
    markerStatus: "missing",
    currentVersion: null,
  });
  assert.equal(plan.preconditionsDigest, pre);
  assert.equal(
    validatePlanForApply({
      plan,
      expectedOperation: "install",
      currentPreconditionsDigest: pre,
      approvePlanToken: plan.planDigest,
      now: new Date("2026-12-18T00:00:30.000Z"),
    }).ok,
    true,
  );
  // expired
  assert.equal(
    validatePlanForApply({
      plan,
      expectedOperation: "install",
      currentPreconditionsDigest: pre,
      approvePlanToken: plan.planDigest,
      now: new Date("2026-12-18T00:02:00.000Z"),
    }).ok,
    false,
  );
  // wrong approve token -> exitCode 4
  const badAuth = validatePlanForApply({
    plan,
    expectedOperation: "install",
    currentPreconditionsDigest: pre,
    approvePlanToken: "wrong",
    now: new Date("2026-12-18T00:00:30.000Z"),
  });
  assert.equal(badAuth.ok, false);
  assert.equal(badAuth.exitCode, 4);
});
