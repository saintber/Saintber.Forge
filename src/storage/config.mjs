import fs from "node:fs";
import path from "node:path";
import { HubError } from "../contracts/output.mjs";
import { assertAllowedKeys, isPlainObject, parseStrictJson } from "../contracts/schema.mjs";
import { atomicWriteJsonFile } from "./atomic.mjs";

export const DEFAULT_HUB_CONFIG = Object.freeze({
  schemaVersion: 1,
  network: { timeoutMs: 30000 },
  status: { timeoutMs: 5000 },
  output: { color: "auto" },
  runtimePaths: {},
});

const TOP_KEYS = new Set(["schemaVersion", "network", "status", "output", "runtimePaths"]);

export const ALLOWED_CONFIG_KEYS = new Set([
  "schemaVersion",
  "network.timeoutMs",
  "status.timeoutMs",
  "output.color",
  "runtimePaths.node",
  "runtimePaths.npmCli",
  "runtimePaths.git",
]);

function coerceAndValidateKeyValue(key, rawValue) {
  if (!ALLOWED_CONFIG_KEYS.has(key)) {
    throw new HubError("HUB_USAGE", `不支援的 Hub 設定鍵：${key}`);
  }
  if (key === "schemaVersion") {
    throw new HubError("HUB_USAGE", "schemaVersion 為唯讀欄位，不可修改");
  }
  if (key === "network.timeoutMs") {
    const num = typeof rawValue === "number" ? rawValue : Number(rawValue);
    if (!Number.isInteger(num) || num < 1000 || num > 120000) {
      throw new HubError("HUB_USAGE", "network.timeoutMs 必須為 1000–120000 的整數");
    }
    return num;
  }
  if (key === "status.timeoutMs") {
    const num = typeof rawValue === "number" ? rawValue : Number(rawValue);
    if (!Number.isInteger(num) || num < 100 || num > 60000) {
      throw new HubError("HUB_USAGE", "status.timeoutMs 必須為 100–60000 的整數");
    }
    return num;
  }
  if (key === "output.color") {
    if (rawValue !== "auto" && rawValue !== "never") {
      throw new HubError("HUB_USAGE", 'output.color 僅支援 "auto" 或 "never"');
    }
    return rawValue;
  }
  if (key === "runtimePaths.node" || key === "runtimePaths.npmCli" || key === "runtimePaths.git") {
    if (typeof rawValue !== "string" || !path.isAbsolute(rawValue)) {
      throw new HubError("HUB_USAGE", `${key} 必須為已存在的絕對路徑`);
    }
    if (!fs.existsSync(rawValue)) {
      throw new HubError("HUB_USAGE", `${key} 指定的路徑不存在：${rawValue}`);
    }
    const st = fs.statSync(rawValue);
    if (!st.isFile()) {
      throw new HubError("HUB_USAGE", `${key} 指定的路徑必須為檔案：${rawValue}`);
    }
    return fs.realpathSync(rawValue);
  }
  throw new HubError("HUB_USAGE", `不支援的 Hub 設定鍵：${key}`);
}

export function validateHubConfigObject(obj) {
  if (!isPlainObject(obj)) {
    throw new HubError("HUB_SOURCE_INVALID", "Hub config.json 必須為物件");
  }
  assertAllowedKeys(obj, TOP_KEYS, "hub-config");
  if (obj.schemaVersion !== 1) {
    throw new HubError("HUB_SOURCE_INVALID", "Hub config schemaVersion 必須為 1");
  }
  if (obj.network !== undefined) {
    if (!isPlainObject(obj.network)) throw new HubError("HUB_SOURCE_INVALID", "config.network 必須為物件");
    assertAllowedKeys(obj.network, new Set(["timeoutMs"]), "hub-config.network");
    if (obj.network.timeoutMs !== undefined) {
      const n = obj.network.timeoutMs;
      if (!Number.isInteger(n) || n < 1000 || n > 120000) {
        throw new HubError("HUB_SOURCE_INVALID", "config.network.timeoutMs 超出範圍");
      }
    }
  }
  if (obj.status !== undefined) {
    if (!isPlainObject(obj.status)) throw new HubError("HUB_SOURCE_INVALID", "config.status 必須為物件");
    assertAllowedKeys(obj.status, new Set(["timeoutMs"]), "hub-config.status");
    if (obj.status.timeoutMs !== undefined) {
      const n = obj.status.timeoutMs;
      if (!Number.isInteger(n) || n < 100 || n > 60000) {
        throw new HubError("HUB_SOURCE_INVALID", "config.status.timeoutMs 超出範圍");
      }
    }
  }
  if (obj.output !== undefined) {
    if (!isPlainObject(obj.output)) throw new HubError("HUB_SOURCE_INVALID", "config.output 必須為物件");
    assertAllowedKeys(obj.output, new Set(["color"]), "hub-config.output");
    if (obj.output.color !== undefined && obj.output.color !== "auto" && obj.output.color !== "never") {
      throw new HubError("HUB_SOURCE_INVALID", "config.output.color 無效");
    }
  }
  if (obj.runtimePaths !== undefined) {
    if (!isPlainObject(obj.runtimePaths)) {
      throw new HubError("HUB_SOURCE_INVALID", "config.runtimePaths 必須為物件");
    }
    assertAllowedKeys(obj.runtimePaths, new Set(["node", "npmCli", "git"]), "hub-config.runtimePaths");
    for (const k of ["node", "npmCli", "git"]) {
      if (obj.runtimePaths[k] !== undefined && (typeof obj.runtimePaths[k] !== "string" || !path.isAbsolute(obj.runtimePaths[k]))) {
        throw new HubError("HUB_SOURCE_INVALID", `config.runtimePaths.${k} 必須為絕對路徑`);
      }
    }
  }
  return obj;
}

export function createConfigStore(configFile) {
  function readRaw() {
    if (!fs.existsSync(configFile)) {
      return { schemaVersion: 1 };
    }
    const text = fs.readFileSync(configFile, "utf8");
    const parsed = parseStrictJson(text, { label: "config.json" });
    return validateHubConfigObject(parsed);
  }

  function read() {
    const raw = readRaw();
    return {
      schemaVersion: 1,
      network: { timeoutMs: raw.network?.timeoutMs ?? DEFAULT_HUB_CONFIG.network.timeoutMs },
      status: { timeoutMs: raw.status?.timeoutMs ?? DEFAULT_HUB_CONFIG.status.timeoutMs },
      output: { color: raw.output?.color ?? DEFAULT_HUB_CONFIG.output.color },
      runtimePaths: { ...(raw.runtimePaths || {}) },
    };
  }

  function get(key) {
    if (!ALLOWED_CONFIG_KEYS.has(key)) {
      throw new HubError("HUB_USAGE", `不支援的 Hub 設定鍵：${key}`);
    }
    const cfg = read();
    if (key === "schemaVersion") return cfg.schemaVersion;
    const [section, field] = key.split(".");
    return cfg[section]?.[field];
  }

  function set(key, rawValue) {
    const validatedValue = coerceAndValidateKeyValue(key, rawValue);
    const raw = readRaw();
    const [section, field] = key.split(".");
    if (!raw[section]) raw[section] = {};
    raw[section][field] = validatedValue;
    atomicWriteJsonFile(configFile, raw);
    return validatedValue;
  }

  function remove(key) {
    if (!ALLOWED_CONFIG_KEYS.has(key)) {
      throw new HubError("HUB_USAGE", `不支援的 Hub 設定鍵：${key}`);
    }
    if (key === "schemaVersion") {
      throw new HubError("HUB_USAGE", "schemaVersion 為唯讀欄位，不可移除");
    }
    const raw = readRaw();
    const [section, field] = key.split(".");
    let removed = false;
    if (raw[section] && Object.prototype.hasOwnProperty.call(raw[section], field)) {
      delete raw[section][field];
      if (Object.keys(raw[section]).length === 0) {
        delete raw[section];
      }
      removed = true;
      atomicWriteJsonFile(configFile, raw);
    }
    return removed;
  }

  return {
    path: configFile,
    read,
    validate: coerceAndValidateKeyValue,
    get,
    set,
    remove,
    list: read,
  };
}
