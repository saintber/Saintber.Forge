import fs from "node:fs";
import path from "node:path";
import { computeSha256Hex } from "../security/integrity.mjs";
import {
  assertSafeContainedPath,
  isPathInsideRoot,
  validateArchiveEntryPath,
} from "../security/path-policy.mjs";
import { atomicWriteJsonFile } from "./atomic.mjs";

export const INVENTORY_FILENAME = ".saintber-inventory.json";

export function buildEntryInventory(entryRoot, transactionToken) {
  const rootReal = fs.realpathSync(entryRoot);
  const files = [];
  const dirs = [];

  function walk(absDir, relPrefix) {
    const items = fs.readdirSync(absDir, { withFileTypes: true });
    for (const item of items) {
      if (relPrefix === "" && item.name === INVENTORY_FILENAME) continue;
      const absPath = path.join(absDir, item.name);
      const st = fs.lstatSync(absPath);
      const relPosix = `${relPrefix}${item.name}`;
      if (st.isSymbolicLink()) {
        continue;
      }
      if (st.isDirectory()) {
        dirs.push(relPosix);
        walk(absPath, `${relPosix}/`);
      } else if (st.isFile()) {
        const bytes = fs.readFileSync(absPath);
        files.push({
          path: relPosix,
          sha256: computeSha256Hex(bytes),
          size: bytes.length,
        });
      }
    }
  }

  walk(rootReal, "");
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  dirs.sort((a, b) => b.split("/").length - a.split("/").length || (a < b ? -1 : 1));

  return {
    schemaVersion: 1,
    transactionToken,
    createdAt: new Date().toISOString(),
    files,
    dirs,
  };
}

export function writeEntryInventory(entryRoot, inventory) {
  const filePath = path.join(entryRoot, INVENTORY_FILENAME);
  atomicWriteJsonFile(filePath, inventory);
}

export function readEntryInventory(entryRoot) {
  const filePath = path.join(entryRoot, INVENTORY_FILENAME);
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.files)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function verifyEntryInventory(entryRoot) {
  const inv = readEntryInventory(entryRoot);
  if (!inv) {
    return { ok: false, reason: "缺少或損壞的 ownership inventory" };
  }
  const rootReal = fs.realpathSync(entryRoot);
  for (const item of inv.files) {
    const cleanRel = validateArchiveEntryPath(item.path);
    const absPath = path.join(rootReal, ...cleanRel.split("/"));
    if (!isPathInsideRoot(rootReal, absPath) || !fs.existsSync(absPath)) {
      return { ok: false, reason: `遺失檔案：${item.path}` };
    }
    const st = fs.lstatSync(absPath);
    if (st.isSymbolicLink() || !st.isFile()) {
      return { ok: false, reason: `檔案異常（非普通檔案或為連結）：${item.path}` };
    }
    const actualHash = computeSha256Hex(fs.readFileSync(absPath));
    if (actualHash !== item.sha256) {
      return { ok: false, reason: `檔案雜湊已變更：${item.path}` };
    }
  }
  return { ok: true, inventory: inv };
}

/**
 * 嚴格遵守 R11「所有權不向子孫繼承」的單一入口清理：
 * 只刪除 inventory 中內容仍相符的普通檔案，以及因此清空的目錄。
 * 遇陌生檔案、已修改檔案、symlink 或 junction 一律保留並列出。
 */
export function cleanOwnedEntryDir(entryDir) {
  const report = {
    entryDir,
    removedFiles: [],
    preserved: [],
    fullyRemoved: false,
  };

  if (!fs.existsSync(entryDir)) {
    report.fullyRemoved = true;
    return report;
  }

  const inv = readEntryInventory(entryDir);
  if (!inv) {
    report.preserved.push({ path: entryDir, reason: "missing-or-invalid-inventory" });
    return report;
  }

  const rootReal = fs.realpathSync(entryDir);
  const ownedSet = new Set(inv.files.map((f) => f.path));

  // 1. 檢查並只刪除內容未修改的 owned 檔案（逐層驗證路徑無 symlink / junction）
  for (const item of inv.files) {
    let cleanRel;
    try {
      cleanRel = validateArchiveEntryPath(item.path);
    } catch {
      report.preserved.push({ path: item.path, reason: "invalid-path" });
      continue;
    }
    let absPath;
    try {
      absPath = assertSafeContainedPath(rootReal, cleanRel);
    } catch {
      report.preserved.push({ path: cleanRel, reason: "symlink-preserved" });
      continue;
    }
    if (!isPathInsideRoot(rootReal, absPath) || !fs.existsSync(absPath)) {
      continue;
    }
    const st = fs.lstatSync(absPath);
    if (st.isSymbolicLink()) {
      report.preserved.push({ path: cleanRel, reason: "symlink-preserved" });
      continue;
    }
    if (!st.isFile()) {
      report.preserved.push({ path: cleanRel, reason: "non-file-preserved" });
      continue;
    }
    const actualHash = computeSha256Hex(fs.readFileSync(absPath));
    if (actualHash !== item.sha256) {
      report.preserved.push({ path: cleanRel, reason: "modified-file-preserved" });
      continue;
    }
    fs.unlinkSync(absPath);
    report.removedFiles.push(cleanRel);
  }

  // 2. 掃描殘留陌生檔案或 link（絕不刪除）
  function scanRemnants(absDir, relPrefix) {
    const items = fs.readdirSync(absDir, { withFileTypes: true });
    for (const item of items) {
      if (relPrefix === "" && item.name === INVENTORY_FILENAME) continue;
      const absPath = path.join(absDir, item.name);
      const relPosix = `${relPrefix}${item.name}`;
      const st = fs.lstatSync(absPath);
      if (st.isSymbolicLink()) {
        report.preserved.push({ path: relPosix, reason: "symlink-preserved" });
      } else if (st.isDirectory()) {
        scanRemnants(absPath, `${relPosix}/`);
      } else if (!ownedSet.has(relPosix)) {
        report.preserved.push({ path: relPosix, reason: "unowned-file-preserved" });
      }
    }
  }
  scanRemnants(rootReal, "");

  // 3. 由深到淺移除已清空的 owned 目錄（逐層驗證路徑無 symlink / junction）
  const dirsSorted = [...(inv.dirs || [])].sort(
    (a, b) => b.split("/").length - a.split("/").length,
  );
  for (const relDir of dirsSorted) {
    try {
      const cleanRel = validateArchiveEntryPath(relDir);
      const absDir = assertSafeContainedPath(rootReal, cleanRel);
      if (!isPathInsideRoot(rootReal, absDir) || !fs.existsSync(absDir)) continue;
      const st = fs.lstatSync(absDir);
      if (st.isSymbolicLink() || !st.isDirectory()) continue;
      if (fs.readdirSync(absDir).length === 0) {
        fs.rmdirSync(absDir);
      }
    } catch {
      // non-empty, symlink/junction, or protected; keep
    }
  }

  // 4. 若僅剩 inventory 檔且無保留項，移除 inventory 與入口目錄
  const remaining = fs.readdirSync(rootReal);
  if (report.preserved.length === 0 && remaining.every((n) => n === INVENTORY_FILENAME)) {
    const invPath = path.join(rootReal, INVENTORY_FILENAME);
    if (fs.existsSync(invPath)) fs.unlinkSync(invPath);
    try {
      fs.rmdirSync(rootReal);
      report.fullyRemoved = true;
    } catch {
      // ignore
    }
  }

  return report;
}
