import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { HubError } from "../contracts/output.mjs";
import { ensurePrivateDir } from "./home.mjs";

export const DEFAULT_LOCK_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 50;

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    if (err.code === "EPERM") return true;
    return false;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function acquireToolLock(locksDir, toolId, { timeoutMs = DEFAULT_LOCK_TIMEOUT_MS } = {}) {
  ensurePrivateDir(locksDir);
  const lockFile = path.join(locksDir, `${toolId}.lock.json`);
  const token = crypto.randomBytes(16).toString("hex");
  const payload = {
    token,
    pid: process.pid,
    startId: `${process.pid}-${process.hrtime.bigint().toString()}`,
    createdAt: new Date().toISOString(),
  };

  const deadline = Date.now() + timeoutMs;

  while (true) {
    try {
      const fd = fs.openSync(lockFile, "wx", 0o600);
      try {
        fs.writeFileSync(fd, JSON.stringify(payload), "utf8");
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      return {
        lockFile,
        token,
        release() {
          try {
            const raw = fs.readFileSync(lockFile, "utf8");
            const current = JSON.parse(raw);
            if (current && current.token === token) {
              fs.unlinkSync(lockFile);
            }
          } catch {
            // already removed or unreadable; never blindly delete someone else's lock
          }
        },
      };
    } catch (err) {
      if (err.code !== "EEXIST") {
        throw new HubError("HUB_IO", `無法建立鎖檔（${lockFile}）：${err.message}`);
      }
      // 檢查是否為已死亡進程留下的 stale lock（不得僅憑時間判斷）
      try {
        const existing = JSON.parse(fs.readFileSync(lockFile, "utf8"));
        if (existing && Number.isInteger(existing.pid) && !isProcessAlive(existing.pid)) {
          try {
            fs.unlinkSync(lockFile);
            continue;
          } catch {
            // another process may have removed it
          }
        }
      } catch {
        // lock file might be mid-write; wait and retry
      }

      if (Date.now() >= deadline) {
        throw new HubError(
          "HUB_BUSY",
          `工具 ${toolId} 的操作鎖定逾時（${timeoutMs}ms），請稍後重試或執行 sai doctor 檢查`,
          { toolId, lockFile },
        );
      }
      await sleep(POLL_INTERVAL_MS);
    }
  }
}
