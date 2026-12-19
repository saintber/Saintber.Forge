import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ensurePrivateDir } from "./home.mjs";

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

export function acquireEntryLease(leasesDir, toolId, digest) {
  const toolLeaseDir = path.join(leasesDir, toolId);
  ensurePrivateDir(toolLeaseDir);
  const token = crypto.randomBytes(12).toString("hex");
  const leaseFile = path.join(toolLeaseDir, `${digest}.${process.pid}.${token}.lease.json`);
  const payload = {
    toolId,
    digest,
    pid: process.pid,
    token,
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(leaseFile, JSON.stringify(payload), { flag: "wx", mode: 0o600 });

  return {
    leaseFile,
    release() {
      try {
        fs.unlinkSync(leaseFile);
      } catch {
        // ignore
      }
    },
  };
}

export function hasActiveLease(leasesDir, toolId, digest) {
  const toolLeaseDir = path.join(leasesDir, toolId);
  if (!fs.existsSync(toolLeaseDir)) return false;
  const entries = fs.readdirSync(toolLeaseDir);
  for (const name of entries) {
    if (!name.startsWith(`${digest}.`) || !name.endsWith(".lease.json")) {
      continue;
    }
    const full = path.join(toolLeaseDir, name);
    try {
      const data = JSON.parse(fs.readFileSync(full, "utf8"));
      if (data && Number.isInteger(data.pid) && isProcessAlive(data.pid)) {
        return true;
      }
      // 清理死亡進程留下的 lease
      try {
        fs.unlinkSync(full);
      } catch {
        // ignore
      }
    } catch {
      // 保守起見若無法解析則視為可能活躍
      return true;
    }
  }
  return false;
}
