import fs from "node:fs";
import { atomicWriteJson, configPath } from "./state.mjs";

export const ALLOWED_CONFIG_KEYS = new Set(["label"]);
export const MAX_LABEL_LENGTH = 256;

export function validateConfigEntry(key, value) {
  if (!ALLOWED_CONFIG_KEYS.has(key)) {
    return { ok: false, error: `不支援的設定鍵：${key}（僅支援 label）` };
  }
  if (typeof value !== "string") {
    return { ok: false, error: `設定值必須為字串：${key}` };
  }
  if (value.length > MAX_LABEL_LENGTH) {
    return { ok: false, error: `label 長度不可超過 ${MAX_LABEL_LENGTH} 字元` };
  }
  return { ok: true };
}

export function readProbeConfig(dataDir) {
  const file = configPath(dataDir);
  if (!fs.existsSync(file)) {
    return { ok: true, exists: false, config: { schemaVersion: 1 } };
  }
  try {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || parsed.schemaVersion !== 1) {
      return { ok: false, exists: true, error: "config.json 格式無效" };
    }
    for (const key of Object.keys(parsed)) {
      if (key === "schemaVersion") continue;
      const check = validateConfigEntry(key, parsed[key]);
      if (!check.ok) {
        return { ok: false, exists: true, error: check.error };
      }
    }
    return { ok: true, exists: true, config: parsed };
  } catch (err) {
    return { ok: false, exists: true, error: `config.json 無法解析: ${err.message}` };
  }
}

export function writeProbeConfig(dataDir, config) {
  const next = { schemaVersion: 1 };
  if (config.label !== undefined) {
    const check = validateConfigEntry("label", config.label);
    if (!check.ok) {
      throw Object.assign(new Error(check.error), { exitCode: 2 });
    }
    next.label = config.label;
  }
  atomicWriteJson(configPath(dataDir), next);
  return next;
}
