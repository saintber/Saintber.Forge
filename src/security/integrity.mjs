import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { HubError } from "../contracts/output.mjs";

export function parseIntegrity(raw) {
  if (typeof raw !== "string") {
    throw new HubError("HUB_SOURCE_INVALID", "integrity 必須為字串");
  }
  const sha256HexMatch = /^sha256:([0-9a-f]{64})$/.exec(raw);
  if (sha256HexMatch) {
    const buf = Buffer.from(sha256HexMatch[1], "hex");
    return {
      algorithm: "sha256",
      digestBuffer: buf,
      sri: `sha256-${buf.toString("base64")}`,
    };
  }
  const sriMatch = /^(sha256|sha512)-([A-Za-z0-9+/]+=*)$/.exec(raw);
  if (sriMatch) {
    const algorithm = sriMatch[1];
    const expectedLen = algorithm === "sha256" ? 32 : 64;
    const buf = Buffer.from(sriMatch[2], "base64");
    if (buf.length !== expectedLen || buf.toString("base64") !== sriMatch[2]) {
      throw new HubError("HUB_SOURCE_INVALID", `無效的 ${algorithm} SRI 摘要：${raw}`);
    }
    return {
      algorithm,
      digestBuffer: buf,
      sri: `${algorithm}-${buf.toString("base64")}`,
    };
  }
  throw new HubError("HUB_SOURCE_INVALID", `不支援或無效的 integrity 格式：${raw}`);
}

export function normalizeIntegrity(raw) {
  return parseIntegrity(raw).sri;
}

export function computeBufferIntegrity(buffer, algorithm = "sha256") {
  const hash = crypto.createHash(algorithm).update(buffer).digest();
  return `${algorithm}-${hash.toString("base64")}`;
}

export function computeSha256Hex(bufferOrString) {
  return crypto.createHash("sha256").update(bufferOrString).digest("hex");
}

export function verifyBufferIntegrity(buffer, expectedIntegrity) {
  const parsed = parseIntegrity(expectedIntegrity);
  const actual = crypto.createHash(parsed.algorithm).update(buffer).digest();
  if (actual.length !== parsed.digestBuffer.length || !crypto.timingSafeEqual(actual, parsed.digestBuffer)) {
    throw new HubError("HUB_SOURCE_INVALID", `完整性雜湊驗證失敗（預期 ${parsed.sri}）`, {
      expected: parsed.sri,
      actual: `${parsed.algorithm}-${actual.toString("base64")}`,
    });
  }
  return parsed.sri;
}

/**
 * Git treeIntegrity 正規化演算法（§6.2）：
 * 遍歷 entryRoot 內普通檔案（不含 .git，拒 symlink/hardlink/特殊檔案，檔名禁含 NUL），
 * 按 UTF-8 相對路徑 bytes 排序後，以 path + NUL + executable-bit(0/1) + NUL + decimal-byte-length + NUL + file-bytes 串接計算 SHA-256。
 */
export function computeDirectoryTreeIntegrity(entryRoot, algorithm = "sha256") {
  const files = [];

  function walk(absDir, relPrefix) {
    const entries = fs.readdirSync(absDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === ".git") {
        continue;
      }
      if (entry.name.includes("\0")) {
        throw new HubError("HUB_SOURCE_INVALID", "檔案名稱不可包含 NUL 字元");
      }
      const absPath = path.join(absDir, entry.name);
      const st = fs.lstatSync(absPath);
      if (st.isSymbolicLink()) {
        throw new HubError("HUB_SOURCE_INVALID", `entryRoot 內禁止符號連結：${relPrefix}${entry.name}`);
      }
      if (st.isDirectory()) {
        walk(absPath, `${relPrefix}${entry.name}/`);
        continue;
      }
      if (!st.isFile()) {
        throw new HubError("HUB_SOURCE_INVALID", `entryRoot 內禁止特殊檔案：${relPrefix}${entry.name}`);
      }
      if (st.nlink > 1) {
        throw new HubError("HUB_SOURCE_INVALID", `entryRoot 內禁止硬連結：${relPrefix}${entry.name}`);
      }
      const relPosix = `${relPrefix}${entry.name}`;
      const execBit = process.platform !== "win32" && (st.mode & 0o111) !== 0 ? "1" : "0";
      files.push({ relPosix, absPath, execBit });
    }
  }

  walk(entryRoot, "");
  files.sort((a, b) => Buffer.compare(Buffer.from(a.relPosix, "utf8"), Buffer.from(b.relPosix, "utf8")));

  const hash = crypto.createHash(algorithm);
  for (const f of files) {
    const bytes = fs.readFileSync(f.absPath);
    hash.update(Buffer.from(f.relPosix, "utf8"));
    hash.update(Buffer.from([0]));
    hash.update(Buffer.from(f.execBit, "ascii"));
    hash.update(Buffer.from([0]));
    hash.update(Buffer.from(String(bytes.length), "ascii"));
    hash.update(Buffer.from([0]));
    hash.update(bytes);
  }
  return `${algorithm}-${hash.digest("base64")}`;
}

export function computeTreeEntriesIntegrity(entries, algorithm = "sha256") {
  const sorted = [...entries].sort((a, b) =>
    Buffer.compare(Buffer.from(a.relPosix, "utf8"), Buffer.from(b.relPosix, "utf8")),
  );
  const hash = crypto.createHash(algorithm);
  for (const item of sorted) {
    if (item.relPosix.includes("\0")) {
      throw new HubError("HUB_SOURCE_INVALID", "tree 路徑不可包含 NUL");
    }
    const bytes = Buffer.isBuffer(item.bytes) ? item.bytes : Buffer.from(item.bytes);
    const execBit = item.executable ? "1" : "0";
    hash.update(Buffer.from(item.relPosix, "utf8"));
    hash.update(Buffer.from([0]));
    hash.update(Buffer.from(execBit, "ascii"));
    hash.update(Buffer.from([0]));
    hash.update(Buffer.from(String(bytes.length), "ascii"));
    hash.update(Buffer.from([0]));
    hash.update(bytes);
  }
  return `${algorithm}-${hash.digest("base64")}`;
}
