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

function makeTempDir(prefix) {
  const base = fs.realpathSync(os.tmpdir());
  return fs.mkdtempSync(path.join(base, prefix));
}

test("Platform: Hub handles spaces & Traditional Chinese paths and ignores fake node/npm.cmd in cwd", () => {
  const tmp = makeTempDir("hub-plat-");
  const unicodeCwd = path.join(tmp, "測試 目錄 with spaces");
  const unicodeHome = path.join(tmp, "家目錄 測試");
  fs.mkdirSync(unicodeCwd, { recursive: true });
  // Place decoy fake commands in cwd to prove PATH/cwd shadowing cannot hijack execution
  fs.writeFileSync(path.join(unicodeCwd, "node.cmd"), "@echo HIJACKED\r\n@exit /b 99\r\n");
  fs.writeFileSync(path.join(unicodeCwd, "npm.cmd"), "@echo HIJACKED\r\n@exit /b 99\r\n");

  try {
    const res = spawnSync(
      process.execPath,
      [HUB_CLI, "--home", unicodeHome, "--offline", "probe", "ping"],
      {
        shell: false,
        cwd: unicodeCwd,
        encoding: "utf8",
        env: { ...process.env, LOCALAPPDATA: tmp, HOME: tmp },
      },
    );
    assert.equal(res.status, 0);
    assert.equal(res.stdout, "pong\n");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
