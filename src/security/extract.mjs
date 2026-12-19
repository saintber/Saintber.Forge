import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { HubError } from "../contracts/output.mjs";
import {
  assertSafeContainedPath,
  canonicalCollisionKey,
  isPathInsideRoot,
  validateArchiveEntryPath,
} from "./path-policy.mjs";

export const EXTRACT_LIMITS = Object.freeze({
  MAX_ARCHIVE_BYTES: 100 * 1024 * 1024, // 100 MiB
  MAX_TOTAL_UNCOMPRESSED_BYTES: 500 * 1024 * 1024, // 500 MiB
  MAX_SINGLE_FILE_BYTES: 100 * 1024 * 1024, // 100 MiB
  MAX_FILES: 10_000,
  MAX_COMPRESSION_RATIO: 100,
  RATIO_CHECK_MIN_BYTES: 1 * 1024 * 1024,
});

function readNullTerminatedString(buf, start, length) {
  let end = start;
  const max = start + length;
  while (end < max && buf[end] !== 0) {
    end += 1;
  }
  return buf.subarray(start, end).toString("utf8");
}

function parseOctalField(buf, start, length) {
  const raw = readNullTerminatedString(buf, start, length).trim();
  if (raw === "") return 0;
  if (!/^[0-7]+$/.test(raw)) {
    throw new HubError("HUB_SOURCE_INVALID", `tar header 八進位欄位無效：${raw}`);
  }
  return Number.parseInt(raw, 8);
}

function verifyTarHeaderChecksum(block) {
  const stored = parseOctalField(block, 148, 8);
  let sum = 0;
  for (let i = 0; i < 512; i += 1) {
    sum += i >= 148 && i < 156 ? 0x20 : block[i];
  }
  if (sum !== stored) {
    throw new HubError("HUB_SOURCE_INVALID", "tar header 校驗和無效");
  }
}

function isZeroBlock(block) {
  for (let i = 0; i < 512; i += 1) {
    if (block[i] !== 0) return false;
  }
  return true;
}

function parsePaxRecords(buf) {
  const records = {};
  let offset = 0;
  while (offset < buf.length) {
    const spaceIdx = buf.indexOf(0x20, offset);
    if (spaceIdx === -1) break;
    const lenStr = buf.subarray(offset, spaceIdx).toString("ascii");
    const recLen = Number.parseInt(lenStr, 10);
    if (!Number.isFinite(recLen) || recLen <= 0 || offset + recLen > buf.length) {
      throw new HubError("HUB_SOURCE_INVALID", "PAX 擴充標頭長度無效");
    }
    const line = buf.subarray(spaceIdx + 1, offset + recLen - 1).toString("utf8");
    const eqIdx = line.indexOf("=");
    if (eqIdx !== -1) {
      const key = line.slice(0, eqIdx);
      const value = line.slice(eqIdx + 1);
      if (key.startsWith("GNU.sparse.")) {
        throw new HubError("HUB_SOURCE_INVALID", `封存內禁止 PAX sparse 檔案（${key}）`);
      }
      records[key] = value;
    }
    offset += recLen;
  }
  return records;
}

export function safeGunzipWithLimits(gzipBuffer, limits = EXTRACT_LIMITS) {
  if (!Buffer.isBuffer(gzipBuffer)) {
    throw new HubError("HUB_SOURCE_INVALID", "封存資料必須為 Buffer");
  }
  if (gzipBuffer.length > limits.MAX_ARCHIVE_BYTES) {
    throw new HubError("HUB_SOURCE_INVALID", `壓縮檔超過大小上限（>${limits.MAX_ARCHIVE_BYTES} bytes）`);
  }
  const gunzip = zlib.createGunzip();
  const chunks = [];
  let totalOut = 0;

  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      gunzip.destroy();
      reject(err);
    };

    gunzip.on("data", (chunk) => {
      totalOut += chunk.length;
      if (totalOut > limits.MAX_TOTAL_UNCOMPRESSED_BYTES) {
        fail(new HubError("HUB_SOURCE_INVALID", "解壓總量超過上限（疑似 tar bomb）"));
        return;
      }
      if (
        totalOut > limits.RATIO_CHECK_MIN_BYTES &&
        gzipBuffer.length > 0 &&
        totalOut / gzipBuffer.length > limits.MAX_COMPRESSION_RATIO
      ) {
        fail(new HubError("HUB_SOURCE_INVALID", "壓縮比超過安全上限（疑似 tar bomb）"));
        return;
      }
      chunks.push(chunk);
    });
    gunzip.on("error", (err) => {
      fail(new HubError("HUB_SOURCE_INVALID", `gzip 解壓失敗：${err.message}`));
    });
    gunzip.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks, totalOut));
    });
    gunzip.end(gzipBuffer);
  });
}

/**
 * 解析 tar Buffer 並於寫入磁碟前完成全部安全檢查，然後寫出至全新 stagingDir。
 */
export async function safeExtractTgzToDir(gzipBuffer, stagingDir, limits = EXTRACT_LIMITS) {
  const tarBuffer = await safeGunzipWithLimits(gzipBuffer, limits);
  const entries = parseAndValidateTarBuffer(tarBuffer, limits);

  fs.mkdirSync(stagingDir, { recursive: true });
  const rootReal = fs.realpathSync(stagingDir);

  const createdFiles = [];
  const createdDirs = new Set();

  for (const entry of entries) {
    if (entry.type === "dir") {
      if (!entry.path) continue;
      const destDir = assertSafeContainedPath(rootReal, entry.path);
      ensureParentDirs(rootReal, destDir, createdDirs);
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { mode: 0o755 });
        createdDirs.add(path.relative(rootReal, destDir).split(path.sep).join("/"));
      }
      continue;
    }

    const destFile = assertSafeContainedPath(rootReal, entry.path);
    if (!isPathInsideRoot(rootReal, destFile)) {
      throw new HubError("HUB_SOURCE_INVALID", `解包目的路徑逃逸：${entry.path}`);
    }
    ensureParentDirs(rootReal, path.dirname(destFile), createdDirs);

    const fileMode = (entry.mode & 0o111) !== 0 ? 0o755 : 0o644;
    const fd = fs.openSync(destFile, "wx", fileMode);
    try {
      if (entry.data.length > 0) {
        fs.writeFileSync(fd, entry.data);
      }
    } finally {
      fs.closeSync(fd);
    }
    const finalReal = fs.realpathSync(destFile);
    if (!isPathInsideRoot(rootReal, finalReal)) {
      throw new HubError("HUB_SOURCE_INVALID", `解包後檔案 realpath 逃逸：${entry.path}`);
    }
    createdFiles.push(entry.path);
  }

  return {
    rootReal,
    files: createdFiles,
    dirs: Array.from(createdDirs),
  };
}

function ensureParentDirs(rootReal, targetDir, createdDirs) {
  if (targetDir === rootReal) return;
  const rel = path.relative(rootReal, targetDir);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new HubError("HUB_SOURCE_INVALID", `目錄超出邊界：${targetDir}`);
  }
  const parts = rel.split(path.sep);
  let cur = rootReal;
  for (const part of parts) {
    cur = path.join(cur, part);
    if (fs.existsSync(cur)) {
      const st = fs.lstatSync(cur);
      if (st.isSymbolicLink() || !st.isDirectory()) {
        throw new HubError("HUB_SOURCE_INVALID", `父路徑非目錄或為符號連結：${part}`);
      }
    } else {
      fs.mkdirSync(cur, { mode: 0o755 });
      createdDirs.add(path.relative(rootReal, cur).split(path.sep).join("/"));
    }
  }
}

export function parseAndValidateTarBuffer(tarBuffer, limits = EXTRACT_LIMITS) {
  if (tarBuffer.length % 512 !== 0) {
    throw new HubError("HUB_SOURCE_INVALID", "tar 檔案大小不是 512 位元組的倍數");
  }
  const entries = [];
  const seenExact = new Set();
  const seenCanonical = new Set();
  let fileCount = 0;
  let totalFileBytes = 0;

  let offset = 0;
  let nextPax = null;
  let globalPax = {};
  let nextLongName = null;

  while (offset + 512 <= tarBuffer.length) {
    const header = tarBuffer.subarray(offset, offset + 512);
    offset += 512;

    if (isZeroBlock(header)) {
      // end of archive
      break;
    }

    verifyTarHeaderChecksum(header);

    const typeByte = header[156];
    const typeChar = typeByte === 0 ? "0" : String.fromCharCode(typeByte);
    let size = parseOctalField(header, 124, 12);
    const mode = parseOctalField(header, 100, 8);
    const nameField = readNullTerminatedString(header, 0, 100);
    const prefixField = readNullTerminatedString(header, 345, 155);
    let rawName = prefixField ? `${prefixField}/${nameField}` : nameField;

    const paxMerged = nextPax ? { ...globalPax, ...nextPax } : { ...globalPax };
    for (const paxKey of Object.keys(paxMerged)) {
      if (paxKey.startsWith("GNU.sparse.")) {
        throw new HubError("HUB_SOURCE_INVALID", `封存內禁止 PAX sparse 檔案（${paxKey}）`);
      }
    }
    if (paxMerged.size !== undefined) {
      const paxSize = Number.parseInt(paxMerged.size, 10);
      if (!Number.isFinite(paxSize) || paxSize < 0) {
        throw new HubError("HUB_SOURCE_INVALID", "PAX size 無效");
      }
      size = paxSize;
    }

    const paddedSize = Math.ceil(size / 512) * 512;
    if (offset + paddedSize > tarBuffer.length) {
      throw new HubError("HUB_SOURCE_INVALID", "tar entry 資料截斷");
    }
    const payload = tarBuffer.subarray(offset, offset + size);
    offset += paddedSize;

    // PAX 擴充標頭
    if (typeChar === "x") {
      nextPax = parsePaxRecords(payload);
      continue;
    }
    if (typeChar === "g") {
      globalPax = { ...globalPax, ...parsePaxRecords(payload) };
      continue;
    }
    // GNU LongName
    if (typeChar === "L") {
      nextLongName = payload.toString("utf8").replace(/\0+$/, "");
      continue;
    }

    if (nextLongName !== null) {
      rawName = nextLongName;
      nextLongName = null;
    }
    if (paxMerged.path !== undefined) {
      rawName = paxMerged.path;
    }
    nextPax = null;

    // 嚴格拒收 link / device / fifo / sparse / 未知類型
    if (typeChar === "1" || typeChar === "2") {
      throw new HubError("HUB_SOURCE_INVALID", `封存內禁止符號連結或硬連結：${rawName}`);
    }
    if (typeChar === "3" || typeChar === "4" || typeChar === "6" || typeChar === "S") {
      throw new HubError("HUB_SOURCE_INVALID", `封存內禁止特殊檔案（type=${typeChar}）：${rawName}`);
    }
    if (typeChar !== "0" && typeChar !== "5") {
      throw new HubError("HUB_SOURCE_INVALID", `封存內含不支援的項目類型（type=${typeChar}）：${rawName}`);
    }

    if (typeChar === "5") {
      const cleanDir = validateArchiveEntryPath(rawName, { allowTrailingSlash: true });
      if (cleanDir) {
        entries.push({ type: "dir", path: cleanDir, mode });
      }
      continue;
    }

    // 普通檔案
    fileCount += 1;
    if (fileCount > limits.MAX_FILES) {
      throw new HubError("HUB_SOURCE_INVALID", `封存檔案數超過上限（>${limits.MAX_FILES}）`);
    }
    if (size > limits.MAX_SINGLE_FILE_BYTES) {
      throw new HubError("HUB_SOURCE_INVALID", `封存單檔超過上限（>${limits.MAX_SINGLE_FILE_BYTES} bytes）`);
    }
    totalFileBytes += size;
    if (totalFileBytes > limits.MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new HubError("HUB_SOURCE_INVALID", `封存解壓總量超過上限（>${limits.MAX_TOTAL_UNCOMPRESSED_BYTES} bytes）`);
    }

    const cleanPath = validateArchiveEntryPath(rawName, { allowTrailingSlash: false });
    if (seenExact.has(cleanPath)) {
      throw new HubError("HUB_SOURCE_INVALID", `封存包含重複檔案路徑：${cleanPath}`);
    }
    const colKey = canonicalCollisionKey(cleanPath);
    if (seenCanonical.has(colKey)) {
      throw new HubError("HUB_SOURCE_INVALID", `封存包含大小寫或 Unicode 碰撞路徑：${cleanPath}`);
    }
    seenExact.add(cleanPath);
    seenCanonical.add(colKey);

    entries.push({
      type: "file",
      path: cleanPath,
      mode,
      data: payload,
    });
  }

  return entries;
}
