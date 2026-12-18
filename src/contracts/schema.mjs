import { HubError } from "./output.mjs";

export const ID_TOKEN_RE = /^[a-z][a-z0-9-]*$/;
export const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
export const INTEGRITY_RE =
  /^(sha256-[A-Za-z0-9+/]{43}=|sha512-[A-Za-z0-9+/]{86}==|sha256:[0-9a-f]{64})$/;
export const COMMIT_RE = /^([0-9a-f]{40}|[0-9a-f]{64})$/;
export const SUPPORTED_PLATFORMS = new Set(["win32-x64", "linux-x64", "linux-arm64"]);
export const MAX_JSON_FILE_BYTES = 1 * 1024 * 1024;
export const MAX_CATALOG_BYTES = 4 * 1024 * 1024;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * 嚴格 JSON 解析：拒絕重複 key 與原型污染 key，並施加大小上限。
 */
export function parseStrictJson(text, { maxBytes = MAX_JSON_FILE_BYTES, label = "JSON" } = {}) {
  if (typeof text !== "string") {
    throw new HubError("HUB_SOURCE_INVALID", `${label} 必須為字串`);
  }
  const bytes = Buffer.byteLength(text, "utf8");
  if (bytes > maxBytes) {
    throw new HubError("HUB_SOURCE_INVALID", `${label} 超過大小上限（${bytes} > ${maxBytes} bytes）`);
  }
  let pos = 0;
  const len = text.length;

  function skipWs() {
    while (pos < len) {
      const ch = text.charCodeAt(pos);
      if (ch === 0x20 || ch === 0x09 || ch === 0x0a || ch === 0x0d) {
        pos += 1;
      } else {
        break;
      }
    }
  }

  function parseString() {
    if (text[pos] !== '"') {
      throw new HubError("HUB_SOURCE_INVALID", `${label} 語法錯誤（位置 ${pos}）`);
    }
    const start = pos;
    pos += 1;
    while (pos < len) {
      const ch = text[pos];
      if (ch === "\\") {
        pos += 2;
        continue;
      }
      if (ch === '"') {
        pos += 1;
        return JSON.parse(text.slice(start, pos));
      }
      if (ch.charCodeAt(0) < 0x20) {
        throw new HubError("HUB_SOURCE_INVALID", `${label} 字串含未跳脫控制字元`);
      }
      pos += 1;
    }
    throw new HubError("HUB_SOURCE_INVALID", `${label} 字串未閉合`);
  }

  function parseValue() {
    skipWs();
    if (pos >= len) {
      throw new HubError("HUB_SOURCE_INVALID", `${label} 非預期結尾`);
    }
    const ch = text[pos];
    if (ch === "{") return parseObject();
    if (ch === "[") return parseArray();
    if (ch === '"') return parseString();
    if (ch === "t") {
      if (text.slice(pos, pos + 4) === "true") {
        pos += 4;
        return true;
      }
      throw new HubError("HUB_SOURCE_INVALID", `${label} 無效字面值`);
    }
    if (ch === "f") {
      if (text.slice(pos, pos + 5) === "false") {
        pos += 5;
        return false;
      }
      throw new HubError("HUB_SOURCE_INVALID", `${label} 無效字面值`);
    }
    if (ch === "n") {
      if (text.slice(pos, pos + 4) === "null") {
        pos += 4;
        return null;
      }
      throw new HubError("HUB_SOURCE_INVALID", `${label} 無效字面值`);
    }
    if (ch === "-" || (ch >= "0" && ch <= "9")) {
      const slice = text.slice(pos);
      const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(slice);
      if (!m) {
        throw new HubError("HUB_SOURCE_INVALID", `${label} 無效數字`);
      }
      pos += m[0].length;
      const num = Number(m[0]);
      if (!Number.isFinite(num)) {
        throw new HubError("HUB_SOURCE_INVALID", `${label} 數字超出範圍`);
      }
      return num;
    }
    throw new HubError("HUB_SOURCE_INVALID", `${label} 非預期字元 '${ch}'（位置 ${pos}）`);
  }

  function parseArray() {
    pos += 1; // '['
    const arr = [];
    skipWs();
    if (text[pos] === "]") {
      pos += 1;
      return arr;
    }
    while (pos < len) {
      arr.push(parseValue());
      skipWs();
      if (text[pos] === ",") {
        pos += 1;
        continue;
      }
      if (text[pos] === "]") {
        pos += 1;
        return arr;
      }
      throw new HubError("HUB_SOURCE_INVALID", `${label} 陣列語法錯誤（位置 ${pos}）`);
    }
    throw new HubError("HUB_SOURCE_INVALID", `${label} 陣列未閉合`);
  }

  function parseObject() {
    pos += 1; // '{'
    const obj = Object.create(null);
    const seen = new Set();
    skipWs();
    if (text[pos] === "}") {
      pos += 1;
      return { ...obj };
    }
    while (pos < len) {
      skipWs();
      const key = parseString();
      if (FORBIDDEN_KEYS.has(key)) {
        throw new HubError("HUB_SOURCE_INVALID", `${label} 包含禁止的原型污染鍵：${key}`);
      }
      if (seen.has(key)) {
        throw new HubError("HUB_SOURCE_INVALID", `${label} 包含重複鍵：${key}`);
      }
      seen.add(key);
      skipWs();
      if (text[pos] !== ":") {
        throw new HubError("HUB_SOURCE_INVALID", `${label} 物件缺少 ':'（位置 ${pos}）`);
      }
      pos += 1;
      obj[key] = parseValue();
      skipWs();
      if (text[pos] === ",") {
        pos += 1;
        continue;
      }
      if (text[pos] === "}") {
        pos += 1;
        return Object.assign({}, obj);
      }
      throw new HubError("HUB_SOURCE_INVALID", `${label} 物件語法錯誤（位置 ${pos}）`);
    }
    throw new HubError("HUB_SOURCE_INVALID", `${label} 物件未閉合`);
  }

  const result = parseValue();
  skipWs();
  if (pos !== len) {
    throw new HubError("HUB_SOURCE_INVALID", `${label} 結尾存在多餘字元`);
  }
  return result;
}

export function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

export function assertAllowedKeys(obj, allowed, context) {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      throw new HubError("HUB_SOURCE_INVALID", `${context} 包含未允許的欄位：${key}`);
    }
  }
}

export function isValidRelativePosixPath(p) {
  if (typeof p !== "string" || p.length === 0) return false;
  if (p.includes("\0") || p.includes("\\")) return false;
  if (p.startsWith("/") || /^[A-Za-z]:/.test(p)) return false;
  const parts = p.split("/");
  for (const part of parts) {
    if (part === "" || part === "." || part === "..") return false;
  }
  return true;
}

export function isValidHttpsUrl(raw) {
  if (typeof raw !== "string") return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    if (u.username || u.password) return false;
    if (u.hash) return false;
    if (!u.hostname) return false;
    return true;
  } catch {
    return false;
  }
}
