import path from 'node:path';
import { ConfigError, configPaths, getConfigValue, linkSecret, parseConfigJson, readConfigSource, resolveConfig, unlinkSecret, updateConfig } from './index.mjs';

const usage = message => { throw new ConfigError('CONFIG_INVALID_TARGET', message); };

export function parseConfigArgs(args) {
  const positionals = [];
  const options = {};
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === '--') { positionals.push(...args.slice(i + 1)); break; }
    if (token === '--global' || token === '-g') {
      if (options.scope) usage('重複或互斥的組態範圍');
      options.scope = 'global';
    } else if (token === '--file') {
      if (options.scope || !args[i + 1]) usage('缺少或重複的 project 檔案');
      options.scope = 'project'; options.basePath = path.resolve(args[++i]);
    } else if (token === '--source') {
      if (options.source || !['base', 'secret'].includes(args[i + 1])) usage('來源須為 base 或 secret');
      options.source = args[++i];
    } else if (token === '--resolved' || token === '--create' || token === '--json' || token === '--dry-run') {
      const key = token.slice(2);
      if (options[key]) usage('重複的組態旗標');
      options[key] = true;
    } else if (token.startsWith('--')) usage('不支援的組態旗標');
    else positionals.push(token);
  }
  const [action = 'help', key, value] = positionals;
  const counts = { help: 0, list: 1, show: 1, path: 1, get: 2, set: 3, remove: 2, link: 3, unlink: 1 };
  if (counts[action] !== positionals.length && !(action === 'help' && positionals.length === 1)) usage('組態指令參數無效');
  if (options.resolved && (action !== 'show' || options.source)) usage('--resolved 僅適用 show 且不可指定來源');
  if (options.create && action !== 'link') usage('--create 僅適用 link');
  if (options.source && ['link', 'unlink', 'help'].includes(action)) usage('此指令不可指定來源');
  return { action, key, value, ...options };
}

export function runConfigAction({ parsed, tool, locations, validate, keyPointer, parseValue, writable, dryRun = false }) {
  const scope = parsed.scope || 'global';
  const options = { tool, locations, scope, basePath: parsed.basePath, validate };
  const action = parsed.action;
  const source = parsed.source;
  if (action === 'path') {
    const paths = configPaths(options);
    if (source === 'secret' && !paths.secret) usage('未選定 Secret 來源');
    return source ? paths[source] : paths;
  }
  if (action === 'link' || action === 'unlink') {
    const result = action === 'link' ? linkSecret({ ...options, secretsId: parsed.key, secretsName: parsed.value, create: parsed.create, dryRun }) : unlinkSecret({ ...options, dryRun });
    return { changed: result.changed, dryRun, layer: 'base', path: result.basePath, scope, warnings: result.warnings };
  }
  if (action === 'set' || action === 'remove') {
    const pointer = keyPointer(parsed.key);
    writable(pointer);
    const change = { op: action, pointer };
    if (action === 'set') change.value = parseValue(parsed.key, parsed.value);
    const layer = source ?? 'base';
    const result = updateConfig({ ...options, layer, changes: [change], dryRun });
    return { changed: result.changed, dryRun, layer, path: layer === 'base' ? result.basePath : result.secretPath, scope, warnings: result.warnings };
  }
  const snapshot = source ? readConfigSource({ ...options, source }) : resolveConfig(options);
  if (action === 'get') {
    const pointer = keyPointer(parsed.key);
    const value = getConfigValue(snapshot.value, pointer);
    if (value === undefined) usage('設定鍵尚未設定');
    const sources = Object.fromEntries(Object.entries(snapshot.sources ?? {}).filter(([key]) => key === pointer || key.startsWith(`${pointer}/`)));
    const kinds = new Set(Object.values(sources));
    return { pointer, value, source: source ?? (kinds.size === 1 ? [...kinds][0] : 'mixed'), scope, warnings: snapshot.warnings ?? [], ...(kinds.size > 1 ? { sources } : {}) };
  }
  const { value, sources, basePath, secretPath, secretsId, warnings } = snapshot;
  return { value, scope, ...(source ? { source } : { sources, basePath, secretPath, secretsId }), warnings: warnings ?? [] };
}

export function parseJsonValue(value) {
  try { return parseConfigJson(value); } catch { usage('設定值必須為合法 JSON'); }
}
