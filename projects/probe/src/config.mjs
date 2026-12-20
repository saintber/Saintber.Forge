import { ConfigError, resolveConfig, resolveConfigLocations, updateConfig } from "./vendor/common-config/index.mjs";
import { parseJsonValue, runConfigAction } from "./vendor/common-config/cli.mjs";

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

function validateProbeConfig(config) {
  if (config.schemaVersion !== undefined && config.schemaVersion !== 1) throw new Error('schemaVersion 無效');
  for (const [key, value] of Object.entries(config)) {
    if (['schemaVersion', 'secretsId', 'secretsName'].includes(key)) continue;
    const check = validateConfigEntry(key, value);
    if (!check.ok) throw new Error(check.error);
  }
}

function options(env) {
  return { tool: 'probe', locations: resolveConfigLocations({ env, homedir: process.platform === 'win32' ? env.USERPROFILE : env.HOME }), validate: validateProbeConfig };
}

export function readProbeConfig(env = process.env) {
  try {
    const result = resolveConfig(options(env));
    return { ok: true, exists: result.toolExists, config: result.value };
  } catch (err) { return { ok: false, error: err.message }; }
}

export function writeProbeConfig(env, config) {
  return updateConfig({ ...options(env), layer: 'base', changes: [{ op: 'set', pointer: '/label', value: config.label }] });
}

export function runProbeConfig(parsed, env = process.env) {
  return runConfigAction({
    ...options(env), parsed,
    keyPointer: key => { if (key.startsWith('/')) return key; if (key === 'label') return '/label'; throw new ConfigError('CONFIG_INVALID_TARGET', '不支援的設定鍵'); },
    parseValue: (key, value) => {
      if (key.startsWith('/')) return parseJsonValue(value);
      const check = validateConfigEntry(key, value);
      if (!check.ok) throw new ConfigError('CONFIG_INVALID_TARGET', check.error);
      return value;
    },
    writable: pointer => { if (pointer === '/schemaVersion') throw new ConfigError('CONFIG_INVALID_TARGET', 'schemaVersion 為唯讀'); },
    dryRun: Boolean(parsed['dry-run']),
  });
}
