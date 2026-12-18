import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { HubError } from "../contracts/output.mjs";
import { ensurePrivateDir } from "../storage/home.mjs";

const HELPER_SOURCE = `
import { spawnSync } from "node:child_process";

const [, , nodeExec, npmCli, ...npmArgs] = process.argv;
const res = spawnSync(nodeExec, [npmCli, ...npmArgs], {
  shell: false,
  stdio: "inherit",
});
if (res.error) {
  process.stderr.write("saintber-npm-helper: " + res.error.message + "\\n");
  process.exitCode = 6;
} else {
  process.exitCode = res.status ?? 1;
}
`;

/**
 * 隔離 Helper（§8.2）：僅依賴 Node builtins，複製至 Hub 明確持有的暫存位置後執行，
 * 避免更新或移除舊套件根目錄時發生模組延遲載入失敗。
 */
export function runIsolatedNpmHelper({
  stagingDir,
  nodeExecPath,
  npmCliPath,
  npmArgs,
  env = process.env,
}) {
  ensurePrivateDir(stagingDir);
  const helperFile = path.join(stagingDir, `npm-helper-${crypto.randomBytes(6).toString("hex")}.mjs`);
  fs.writeFileSync(helperFile, HELPER_SOURCE, { mode: 0o600 });

  try {
    const res = spawnSync(nodeExecPath, [helperFile, nodeExecPath, npmCliPath, ...npmArgs], {
      shell: false,
      stdio: "inherit",
      env,
    });
    if (res.error) {
      throw new HubError("HUB_IO", `執行隔離 npm helper 失敗：${res.error.message}`);
    }
    if (res.status !== 0) {
      throw new HubError(
        "HUB_IO",
        `npm 操作失敗（exit=${res.status}）；請依先前提示的復原指引手動檢查或重裝 saintber`,
        { npmExitCode: res.status },
      );
    }
  } finally {
    try {
      fs.unlinkSync(helperFile);
    } catch {
      // ignore
    }
  }
}
