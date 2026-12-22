import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveTrustedNpmCli, verifyNpmGlobalOwnership } from "../../src/npm/resolve-owner.mjs";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

test("Windows npm ownership accepts drive-letter case differences and rejects either redirected shim", {
  skip: process.platform !== "win32",
}, (t) => {
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), "hub-self-owner-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const prefix = path.join(tmp, "global prefix 測試");
  const { npmCliPath } = resolveTrustedNpmCli();
  const env = {
    ...process.env,
    npm_config_prefix: prefix,
    npm_config_cache: path.join(tmp, "cache"),
    npm_config_offline: "true",
  };
  function npm(args) {
    const result = spawnSync(process.execPath, [npmCliPath, ...args], {
      env,
      encoding: "utf8",
      cwd: tmp,
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }

  // 使用真正的 npm pack/install 產生標準 shim，完全隔離於開發者的 global prefix。
  const [packed] = JSON.parse(npm(["pack", repoRoot, "--ignore-scripts", "--json"]));
  npm(["install", "--global", "--prefix", prefix, "--ignore-scripts", path.join(tmp, packed.filename)]);
  const globalRoot = npm(["root", "-g", "--prefix", prefix]);
  const packageRoot = path.join(globalRoot, "saintber");
  assert.match(packageRoot, /^[a-z]:\\/i);
  const verify = (root) => verifyNpmGlobalOwnership({ packageRoot: root, env });
  for (const drive of [packageRoot[0].toUpperCase(), packageRoot[0].toLowerCase()]) {
    assert.equal(verify(drive + packageRoot.slice(1)).packageRoot, fs.realpathSync.native(packageRoot));
  }

  for (const bin of ["saintber.cmd", "sai.cmd"]) {
    const shim = path.join(prefix, bin);
    const original = fs.readFileSync(shim, "utf8");
    const redirected = original.replace(/node_modules\\saintber\\src\\cli\.mjs/gi, "node_modules\\other\\src\\cli.mjs");
    assert.notEqual(redirected, original);
    const otherEntry = path.join(globalRoot, "other", "src", "cli.mjs");
    fs.mkdirSync(path.dirname(otherEntry), { recursive: true });
    fs.writeFileSync(otherEntry, "// unrelated entry\n");
    // 正確路徑出現在註解中也不能掩蓋實際執行目標。
    fs.writeFileSync(shim, `REM "%dp0%\\node_modules\\saintber\\src\\cli.mjs" %*\r\n${redirected}`);
    assert.throws(() => verify(packageRoot), { code: "HUB_UNSUPPORTED", message: /shim 指向非預期/ });
    fs.writeFileSync(shim, original);
    assert.equal(verify(packageRoot).packageRoot, fs.realpathSync.native(packageRoot));
  }
});
