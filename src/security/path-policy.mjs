import fs from "node:fs";
import path from "node:path";
import { HubError } from "../contracts/output.mjs";

const WINDOWS_RESERVED_NAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

export const MAX_PATH_DEPTH = 32;

export function validateArchiveEntryPath(rawPath, { allowTrailingSlash = false } = {}) {
  if (typeof rawPath !== "string" || rawPath.length === 0) {
    throw new HubError("HUB_SOURCE_INVALID", "封存路徑不可為空");
  }
  if (rawPath.includes("\0")) {
    throw new HubError("HUB_SOURCE_INVALID", "封存路徑不可包含 NUL 字元");
  }
  if (rawPath.includes("\\")) {
    throw new HubError("HUB_SOURCE_INVALID", `封存路徑不可包含反斜線：${rawPath}`);
  }
  if (rawPath.startsWith("/") || rawPath.startsWith("//")) {
    throw new HubError("HUB_SOURCE_INVALID", `封存路徑不可為絕對路徑或 UNC：${rawPath}`);
  }
  if (/^[A-Za-z]:/.test(rawPath)) {
    throw new HubError("HUB_SOURCE_INVALID", `封存路徑不可包含磁碟機代號：${rawPath}`);
  }

  let normalized = rawPath;
  if (allowTrailingSlash && normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
    if (normalized === "" || normalized === ".") {
      return "";
    }
  }
  // 允許開頭單一 "./" 但標準化後仍嚴格檢查各段
  if (normalized.startsWith("./")) {
    normalized = normalized.slice(2);
    if (normalized === "") return "";
  }

  const parts = normalized.split("/");
  if (parts.length > MAX_PATH_DEPTH) {
    throw new HubError("HUB_SOURCE_INVALID", `封存路徑過深（>${MAX_PATH_DEPTH} 層）：${rawPath}`);
  }

  for (const seg of parts) {
    if (seg === "" || seg === "." || seg === "..") {
      throw new HubError("HUB_SOURCE_INVALID", `封存路徑包含非法區段：${rawPath}`);
    }
    if (seg.includes(":")) {
      throw new HubError("HUB_SOURCE_INVALID", `封存路徑不可包含冒號（Windows ADS）：${rawPath}`);
    }
    if (seg.endsWith(".") || seg.endsWith(" ")) {
      throw new HubError("HUB_SOURCE_INVALID", `封存路徑區段不可有尾端點或空白：${rawPath}`);
    }
    // 檢查控制字元
    for (let i = 0; i < seg.length; i += 1) {
      if (seg.charCodeAt(i) < 0x20) {
        throw new HubError("HUB_SOURCE_INVALID", `封存路徑包含控制字元：${rawPath}`);
      }
    }
    const baseName = seg.split(".")[0].toUpperCase();
    if (WINDOWS_RESERVED_NAMES.has(baseName)) {
      throw new HubError("HUB_SOURCE_INVALID", `封存路徑包含 Windows 保留裝置名：${rawPath}`);
    }
  }

  return parts.join("/");
}

export function canonicalCollisionKey(posixPath) {
  return posixPath.normalize("NFC").toLowerCase();
}

export function isPathInsideRoot(rootAbs, targetAbs) {
  const rel = path.relative(rootAbs, targetAbs);
  if (rel === "") return true;
  if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    return false;
  }
  return true;
}

/**
 * 檢查從 rootAbs 到 targetAbs 的每個已存在節點皆非 symlink / junction / reparse point，
 * 且最終 realpath 位於 rootAbs 的 realpath 之內。
 */
export function assertSafeContainedPath(rootAbs, relPosix) {
  const cleanRel = validateArchiveEntryPath(relPosix);
  const rootReal = fs.realpathSync(rootAbs);
  const parts = cleanRel.split("/");
  let current = rootReal;
  for (let i = 0; i < parts.length; i += 1) {
    current = path.join(current, parts[i]);
    if (!isPathInsideRoot(rootReal, current)) {
      throw new HubError("HUB_SOURCE_INVALID", `路徑超出允許邊界：${relPosix}`);
    }
    if (fs.existsSync(current)) {
      const st = fs.lstatSync(current);
      if (st.isSymbolicLink()) {
        throw new HubError("HUB_SOURCE_INVALID", `路徑經過符號連結或 junction：${relPosix}`);
      }
      const curReal = fs.realpathSync(current);
      if (!isPathInsideRoot(rootReal, curReal)) {
        throw new HubError("HUB_SOURCE_INVALID", `realpath 超出允許邊界：${relPosix}`);
      }
    }
  }
  return current;
}

export function assertExistingFileInsideRoot(rootAbs, relPosix) {
  const target = assertSafeContainedPath(rootAbs, relPosix);
  if (!fs.existsSync(target)) {
    throw new HubError("HUB_SOURCE_INVALID", `找不到檔案：${relPosix}`);
  }
  const st = fs.lstatSync(target);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new HubError("HUB_SOURCE_INVALID", `目標不是普通檔案（或為符號連結）：${relPosix}`);
  }
  const rootReal = fs.realpathSync(rootAbs);
  const targetReal = fs.realpathSync(target);
  if (!isPathInsideRoot(rootReal, targetReal)) {
    throw new HubError("HUB_SOURCE_INVALID", `檔案 realpath 超出允許邊界：${relPosix}`);
  }
  return targetReal;
}
