import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { HubError } from "../contracts/output.mjs";

export function renameWithRetrySync(src, dest, maxAttempts = 5) {
  let lastErr;
  for (let i = 0; i < maxAttempts; i += 1) {
    try {
      fs.renameSync(src, dest);
      return;
    } catch (err) {
      lastErr = err;
      if (
        process.platform === "win32" &&
        (err.code === "EPERM" || err.code === "EBUSY" || err.code === "EACCES")
      ) {
        const delay = 25 * (i + 1);
        const start = Date.now();
        while (Date.now() - start < delay) {
          // bounded backoff for Windows sharing lock
        }
        continue;
      }
      throw new HubError("HUB_IO", `原子替換失敗（${dest}）：${err.message}`);
    }
  }
  throw new HubError("HUB_IO", `原子替換重試後仍失敗（${dest}）：${lastErr?.message}`);
}

export function atomicWriteJsonFile(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpName = `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  const tmpPath = path.join(dir, tmpName);
  const content = `${JSON.stringify(data, null, 2)}\n`;
  let fd;
  try {
    fd = fs.openSync(tmpPath, "wx", 0o600);
    fs.writeFileSync(fd, content, "utf8");
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    renameWithRetrySync(tmpPath, filePath);
  } catch (err) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    if (err instanceof HubError) throw err;
    throw new HubError("HUB_IO", `寫入檔案失敗（${filePath}）：${err.message}`);
  }
}
