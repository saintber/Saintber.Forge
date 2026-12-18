import fs from "node:fs";
import path from "node:path";
import { EXIT_CODES, formatHubSuccessJson } from "../contracts/output.mjs";
import { acquireToolLock } from "../storage/lock.mjs";
import { hasActiveLease } from "../storage/lease.mjs";
import { cleanOwnedEntryDir } from "../storage/inventory.mjs";
import { activePointerPath, readActivePointer } from "../entry/acquire.mjs";

export async function runCacheCleanCommand({ parsed, home, io }) {
  const { globals, tool } = parsed;

  if (!fs.existsSync(home.entriesDir)) {
    const empty = { cleaned: [], skippedActive: [], preserved: [] };
    if (globals.json) {
      io.stdout.write(`${formatHubSuccessJson("cache-clean", empty)}\n`);
    } else {
      io.stdout.write("快取目錄尚無任何入口可清理（注意：cache clean 不等於 uninstall，亦不刪除同意收據與設定）。\n");
    }
    return 0;
  }

  const toolIds = tool
    ? [tool.toolId]
    : fs
        .readdirSync(home.entriesDir)
        .filter((name) => {
          try {
            return fs.lstatSync(path.join(home.entriesDir, name)).isDirectory();
          } catch {
            return false;
          }
        });

  const cleaned = [];
  const skippedActive = [];
  const preserved = [];

  for (const toolId of toolIds) {
    const toolDir = path.join(home.entriesDir, toolId);
    if (!fs.existsSync(toolDir)) continue;

    // 縱深防禦：先對 entries/<toolId> 本身做 lstat，若為 symlink / junction 一律保留不穿透
    const toolDirStat = fs.lstatSync(toolDir);
    if (toolDirStat.isSymbolicLink() || !toolDirStat.isDirectory()) {
      preserved.push({
        toolId,
        path: toolDir,
        reason: toolDirStat.isSymbolicLink() ? "symlink-preserved" : "unexpected-entry-node",
      });
      continue;
    }

    if (globals.dryRun) {
      const digests = fs.readdirSync(toolDir);
      for (const digest of digests) {
        const inUse = hasActiveLease(home.leasesDir, toolId, digest);
        if (inUse) {
          skippedActive.push({ toolId, digest, reason: "active-lease" });
        } else {
          cleaned.push({ toolId, digest, dryRun: true });
        }
      }
      continue;
    }

    const lock = await acquireToolLock(home.locksDir, toolId);
    try {
      const lockedToolStat = fs.lstatSync(toolDir);
      if (lockedToolStat.isSymbolicLink() || !lockedToolStat.isDirectory()) {
        preserved.push({
          toolId,
          path: toolDir,
          reason: lockedToolStat.isSymbolicLink() ? "symlink-preserved" : "unexpected-entry-node",
        });
        continue;
      }
      const digests = fs.readdirSync(toolDir);
      const activePtr = readActivePointer(home, toolId);

      for (const digest of digests) {
        const entryDir = path.join(toolDir, digest);
        const st = fs.lstatSync(entryDir);
        if (st.isSymbolicLink() || !st.isDirectory()) {
          preserved.push({ toolId, path: entryDir, reason: "unexpected-entry-node" });
          continue;
        }
        if (hasActiveLease(home.leasesDir, toolId, digest)) {
          skippedActive.push({ toolId, digest, reason: "active-lease" });
          continue;
        }

        const res = cleanOwnedEntryDir(entryDir);
        cleaned.push({
          toolId,
          digest,
          removedFiles: res.removedFiles.length,
          fullyRemoved: res.fullyRemoved,
        });
        if (res.preserved.length > 0) {
          for (const p of res.preserved) {
            preserved.push({ toolId, digest, ...p });
          }
        }
        if (res.fullyRemoved && activePtr && activePtr.digest === digest) {
          try {
            fs.unlinkSync(activePointerPath(home, toolId));
          } catch {
            // ignore
          }
        }
      }

      // 若工具目錄已完全清空則移除
      try {
        if (fs.existsSync(toolDir) && fs.readdirSync(toolDir).length === 0) {
          fs.rmdirSync(toolDir);
        }
      } catch {
        // ignore
      }
    } finally {
      lock.release();
    }
  }

  const data = {
    dryRun: globals.dryRun,
    cleaned,
    skippedActive,
    preserved,
  };

  if (globals.json) {
    io.stdout.write(`${formatHubSuccessJson("cache-clean", data)}\n`);
  } else {
    io.stdout.write(
      `cache clean ${globals.dryRun ? "(dry-run) " : ""}完成：處理 ${cleaned.length} 個入口、跳過使用中 ${skippedActive.length} 個、保留未持有／已修改項 ${preserved.length} 個。\n`,
    );
    for (const s of skippedActive) {
      io.stdout.write(`  [SKIPPED-ACTIVE] ${s.toolId}@${s.digest} (${s.reason})\n`);
    }
    for (const p of preserved) {
      io.stdout.write(`  [PRESERVED] ${p.toolId}: ${p.path} (${p.reason})\n`);
    }
  }

  return skippedActive.length > 0 ? EXIT_CODES.HUB_BUSY : EXIT_CODES.OK;
}
