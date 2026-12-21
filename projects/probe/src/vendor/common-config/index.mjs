import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

export class ConfigError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'ConfigError';
    this.code = code;
    this.details = details;
  }
}

const error = (code, message, details) => { throw new ConfigError(code, message, details); };
const own = (object, key) => Object.hasOwn(object, key);
const type = value => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
const escaped = key => key.replaceAll('~', '~0').replaceAll('/', '~1');
const child = (pointer, key) => `${pointer}/${escaped(key)}`;
const clone = value => structuredClone(value);

function inspect(value, pointer = '') {
  const kind = type(value);
  if (kind === 'number' && !Number.isFinite(value)) error('CONFIG_INVALID_FORMAT', 'JSON 數值無效', { pointer });
  if (kind === 'object' || kind === 'array') {
    if (kind === 'object' && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
      error('CONFIG_INVALID_FORMAT', 'JSON 物件無效', { pointer });
    }
    for (const [key, item] of Object.entries(value)) {
      if (forbidden.has(key)) error('CONFIG_INVALID_FORMAT', 'JSON 欄位不允許', { pointer: child(pointer, key) });
      inspect(item, child(pointer, key));
    }
  } else if (!['null', 'number', 'string', 'boolean'].includes(kind)) {
    error('CONFIG_INVALID_FORMAT', '不支援的 JSON 型別', { pointer });
  }
}

function object(value) {
  if (type(value) !== 'object') error('CONFIG_INVALID_FORMAT', '組態必須為 JSON 物件');
  inspect(value);
  return value;
}

export function parseConfigJson(raw) {
  let value;
  try { value = JSON.parse(raw); } catch { error('CONFIG_INVALID_JSON', '組態 JSON 無效'); }
  // JSON.parse accepts duplicate names. Scan the already-validated JSON tokens to reject them.
  const tokens = raw.match(/"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^\s{}\[\],:]+/g) ?? [];
  let offset = 0;
  function scan() {
    const token = tokens[offset++];
    if (token === '{') {
      const keys = new Set();
      while (tokens[offset] !== '}') {
        const key = JSON.parse(tokens[offset++]);
        if (keys.has(key)) error('CONFIG_INVALID_JSON', '組態 JSON 有重複欄位');
        keys.add(key);
        offset++; // colon
        scan();
        if (tokens[offset] === ',') offset++;
      }
      offset++;
    } else if (token === '[') {
      while (tokens[offset] !== ']') {
        scan();
        if (tokens[offset] === ',') offset++;
      }
      offset++;
    }
  }
  scan();
  inspect(value);
  return value;
}

function mark(value, pointer, source, sources) {
  if (type(value) === 'object' && Object.keys(value).length) {
    for (const [key, item] of Object.entries(value)) mark(item, child(pointer, key), source, sources);
  } else sources[pointer] = source;
  return clone(value);
}

function merge(base, secret, pointer, sources) {
  const baseType = type(base);
  const secretType = type(secret);
  if (baseType !== secretType) error('CONFIG_TYPE_CONFLICT', '組態型別衝突', { pointer, baseType, secretType });
  if (baseType !== 'object') return mark(secret, pointer, 'secret', sources);
  const result = {};
  for (const key of new Set([...Object.keys(base), ...Object.keys(secret)])) {
    const next = child(pointer, key);
    if (own(base, key) && own(secret, key)) result[key] = merge(base[key], secret[key], next, sources);
    else if (own(base, key)) result[key] = mark(base[key], next, 'base', sources);
    else result[key] = mark(secret[key], next, 'secret', sources);
  }
  if (!Object.keys(result).length) sources[pointer] = 'secret';
  return result;
}

export function mergeConfig(base, secret = null) {
  object(base);
  const sources = {};
  const value = secret === null ? mark(base, '', 'base', sources) : merge(base, object(secret), '', sources);
  return { value, sources };
}

export function resolveConfigLocations({ env = process.env, platform = process.platform, homedir = os.homedir() } = {}) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const home = typeof homedir === 'function' ? homedir() : homedir;
  const local = env.LOCALAPPDATA?.trim() || p.join(home, 'AppData', 'Local');
  if (platform === 'win32' && !p.isAbsolute(local)) error('CONFIG_INVALID_TARGET', 'LOCALAPPDATA 必須為絕對路徑');
  const root = platform === 'win32' ? p.join(local, 'saintber') : p.join(home, '.saintber');
  return { root, configPath: p.join(root, 'config.json'), secretsDir: p.join(root, 'secrets') };
}

function toolId(tool) {
  if (typeof tool !== 'string' || tool.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tool) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9]|meta)$/.test(tool)) {
    error('CONFIG_INVALID_TARGET', '工具識別無效');
  }
  return tool;
}

function readFile(file, optional = false) {
  let raw;
  try {
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.isSymbolicLink()) error('CONFIG_IO', '組態路徑必須為一般檔案', { path: file });
    raw = fs.readFileSync(file, 'utf8');
  } catch (cause) {
    if (cause instanceof ConfigError) throw cause;
    if (cause.code === 'ENOENT' && optional) return { value: null, raw: null };
    error(cause.code === 'ENOENT' ? 'CONFIG_NOT_FOUND' : 'CONFIG_IO', '組態檔無法讀取', { path: file });
  }
  return { raw, value: object(parseConfigJson(raw)) };
}

function metadata(base) {
  const id = own(base, 'secretsId');
  const name = own(base, 'secretsName');
  if (!id && !name) return null;
  if (!id || !name || typeof base.secretsId !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(base.secretsId) || typeof base.secretsName !== 'string' || !base.secretsName.trim()) {
    error('CONFIG_INVALID_FORMAT', 'secretsId 與 secretsName 必須成對且有效');
  }
  return base.secretsId.toLowerCase();
}

function safeSecretDirectory(locations, id) {
  const root = fs.existsSync(locations.root) ? fs.realpathSync(locations.root) : locations.root;
  const dir = path.join(root, 'secrets', id);
  for (const current of [path.join(root, 'secrets'), dir]) {
    try {
      const stat = fs.lstatSync(current);
      if (!stat.isDirectory() || stat.isSymbolicLink()) error('CONFIG_IO', 'Secret 目錄不可為連結或非目錄', { path: current });
    } catch (cause) { if (cause.code !== 'ENOENT') throw cause; }
  }
  return dir;
}

function target({ tool, scope = 'global', basePath, locations = resolveConfigLocations() }) {
  toolId(tool);
  if (scope === 'global' && basePath === undefined) return { tool, scope, basePath: locations.configPath, locations };
  if (scope === 'project' && typeof basePath === 'string' && path.isAbsolute(basePath)) return { tool, scope, basePath, locations };
  error('CONFIG_INVALID_TARGET', '組態範圍或基底路徑無效');
}

function validateContainer(document, tool, file) {
  object(document);
  if (document.schemaVersion !== 1 || type(document.tools) !== 'object' || Object.keys(document).some(k => !['schemaVersion', 'tools'].includes(k))) {
    error('CONFIG_INVALID_FORMAT', `共通組態格式無效，請轉譯舊資料，例如 {"schemaVersion":1,"tools":{"${tool}":{}}}`, file ? { path: file } : {});
  }
  for (const [key, entry] of Object.entries(document.tools)) { toolId(key); object(entry); metadata(entry); }
  return document;
}

function readBase(options) {
  const t = target(options);
  const read = readFile(t.basePath, t.scope === 'global');
  let document = read.value;
  if (t.scope === 'global') {
    if (document === null) document = { schemaVersion: 1, tools: {} };
    validateContainer(document, t.tool, t.basePath);
  }
  const toolExists = t.scope === 'project' || own(document.tools, t.tool);
  const base = t.scope === 'global' ? document.tools[t.tool] ?? {} : document;
  return { ...t, document, base, baseExists: read.raw !== null, toolExists, baseRaw: read.raw, secretsId: metadata(base) };
}

function secretFile(state, id = state.secretsId) {
  return id ? path.join(safeSecretDirectory(state.locations, id), `${state.tool}.json`) : null;
}

function metaWarnings(state, secretPath) {
  if (!secretPath) return [];
  try {
    const { value } = readFile(path.join(path.dirname(secretPath), 'meta.json'));
    if (value.schemaVersion !== 1 || value.secretsName !== state.base.secretsName) return ['Secret metadata 名稱或格式不一致'];
    return [];
  } catch { return ['Secret metadata 無法讀取']; }
}

function finish(state, secret, secretPath, validate, warnings = []) {
  const { value, sources } = mergeConfig(state.base, secret);
  metadata(value);
  if (!state.toolExists && !Object.keys(value).length && secret === null) delete sources[''];
  if (validate) {
    try { validate(value); } catch { error('CONFIG_VALIDATION_FAILED', '有效組態驗證失敗'); }
  }
  return { value, sources, scope: state.scope, base: clone(state.base), secret: clone(secret), basePath: state.basePath, baseExists: state.baseExists, toolExists: state.toolExists, secretPath, secretsId: state.secretsId, warnings };
}

export function resolveConfig(options) {
  const state = readBase(options);
  const secretPath = options.skipSecret ? null : secretFile(state);
  const secret = secretPath ? readFile(secretPath).value : null;
  return finish(state, secret, secretPath, options.validate, metaWarnings(state, secretPath));
}

export function readConfigSource(options) {
  const state = readBase(options);
  if (options.source === 'base') return { value: clone(state.base), source: 'base', scope: state.scope, path: state.basePath, exists: state.toolExists && state.baseExists };
  if (options.source !== 'secret' || options.skipSecret || !state.secretsId) error('CONFIG_INVALID_TARGET', '未選定 Secret 來源');
  const secretPath = secretFile(state);
  return { value: readFile(secretPath).value, source: 'secret', scope: state.scope, path: secretPath, exists: true, warnings: metaWarnings(state, secretPath) };
}

export function listConfig(options) {
  return options.source ? readConfigSource(options) : resolveConfig(options);
}

export function configPaths(options) {
  const t = target(options);
  if (!fs.existsSync(t.basePath)) return { base: { path: t.basePath, exists: false }, secret: null };
  const state = readBase(options);
  const file = options.skipSecret ? null : secretFile(state);
  return { base: { path: t.basePath, exists: true }, secret: file ? { path: file, exists: fs.existsSync(file) } : null };
}

function pointerParts(pointer) {
  if (typeof pointer !== 'string' || !pointer.startsWith('/') || /~(?![01])/.test(pointer)) error('CONFIG_INVALID_TARGET', '欄位路徑必須為 JSON Pointer');
  const parts = pointer.slice(1).split('/').map(s => s.replaceAll('~1', '/').replaceAll('~0', '~'));
  if (parts.some(k => forbidden.has(k) || k === '-')) error('CONFIG_INVALID_TARGET', '欄位路徑無效');
  return parts;
}

export function getConfigValue(value, pointer) {
  let node = value;
  for (const key of pointerParts(pointer)) {
    if (type(node) !== 'object' || !own(node, key)) return undefined;
    node = node[key];
  }
  return node;
}

function applyChanges(value, changes) {
  const next = clone(value);
  let changed = false;
  for (const change of changes) {
    const parts = pointerParts(change.pointer);
    const key = parts.pop();
    let node = next;
    for (const part of parts) {
      if (!own(node, part)) {
        if (change.op === 'remove') { node = null; break; }
        node[part] = {};
      }
      if (type(node[part]) !== 'object') error('CONFIG_INVALID_TARGET', '欄位路徑須經過物件', { pointer: change.pointer });
      node = node[part];
    }
    if (change.op === 'remove') {
      if (node && own(node, key)) { delete node[key]; changed = true; }
    } else if (change.op === 'set') {
      inspect(change.value, change.pointer);
      if (!own(node, key) || JSON.stringify(node[key]) !== JSON.stringify(change.value)) { node[key] = clone(change.value); changed = true; }
    } else error('CONFIG_INVALID_TARGET', '未知組態變更操作');
  }
  return { value: next, changed };
}

function writeAtomic(file, value) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  let fd;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fd = fs.openSync(temporary, 'wx', 0o600);
    fs.writeFileSync(fd, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd); fd = undefined;
    fs.renameSync(temporary, file);
  } catch { error('CONFIG_IO', '組態原子寫入失敗', { path: file }); }
  finally {
    if (fd !== undefined) fs.closeSync(fd);
    try { fs.unlinkSync(temporary); } catch { /* temporary may already be renamed */ }
  }
}

function withLocks(files, operation) {
  const held = [];
  try {
    for (const file of [...new Set(files.filter(Boolean))].sort()) {
      const lock = `${file}.lock`;
      fs.mkdirSync(path.dirname(lock), { recursive: true, mode: 0o700 });
      let fd;
      try { fd = fs.openSync(lock, 'wx', 0o600); } catch (cause) { error(cause.code === 'EEXIST' ? 'CONFIG_BUSY' : 'CONFIG_IO', '組態寫入鎖無法取得', { path: lock }); }
      held.push(lock);
      fs.closeSync(fd);
    }
    return operation();
  } finally { for (const lock of held.reverse()) fs.unlinkSync(lock); }
}

function confirmUnchanged(file, raw) {
  const current = readFile(file, true);
  if (current.raw !== raw) error('CONFIG_BUSY', '組態已被其他程序修改', { path: file });
}

function createMeta(state, file) {
  const meta = path.join(path.dirname(file), 'meta.json');
  try {
    const fd = fs.openSync(meta, 'wx', 0o600);
    try { fs.writeFileSync(fd, `${JSON.stringify({ schemaVersion: 1, secretsName: state.base.secretsName })}\n`); } finally { fs.closeSync(fd); }
  } catch (cause) { if (cause.code !== 'EEXIST') return ['Secret metadata 無法建立']; }
  return [];
}

function plan(options, state) {
  const oldSecretPath = options.skipSecret ? null : secretFile(state);
  const oldWarnings = metaWarnings(state, oldSecretPath);
  let base = state.base;
  if (options.layer === 'base') {
    const changed = applyChanges(base, options.changes);
    base = changed.value;
    state = { ...state, base, secretsId: metadata(base) };
    const file = options.skipSecret ? null : secretFile(state);
    const secretRead = file ? readFile(file, options.createSecret === true) : { raw: null, value: null };
    const secret = file ? secretRead.value ?? {} : null;
    const previousWarnings = oldSecretPath !== file ? oldWarnings : [];
    const result = finish(state, secret, file, options.validate, [...new Set([...previousWarnings, ...metaWarnings(state, file)])]);
    const createSecret = Boolean(file && secretRead.raw === null);
    return { state, result, changed: changed.changed || createSecret, writeTarget: changed.changed, file: state.basePath, document: state.scope === 'global' ? { ...state.document, tools: { ...state.document.tools, [state.tool]: base } } : base, secretRead, secretPath: file, oldSecretPath, previousWarnings, createSecret };
  }
  if (options.layer !== 'secret' || !oldSecretPath || options.skipSecret) error('CONFIG_INVALID_TARGET', '未選定 Secret 寫入來源');
  const secretRead = readFile(oldSecretPath, true);
  const changed = applyChanges(secretRead.value ?? {}, options.changes);
  if (secretRead.value === null && !changed.changed) error('CONFIG_NOT_FOUND', 'Secret 不存在', { path: oldSecretPath });
  const result = finish(state, changed.value, oldSecretPath, options.validate, metaWarnings(state, oldSecretPath));
  return { state, result, changed: changed.changed, writeTarget: changed.changed, file: oldSecretPath, document: changed.value, secretRead, secretPath: oldSecretPath, oldSecretPath, previousWarnings: [] };
}

export function updateConfig(options) {
  if (!Array.isArray(options.changes) || !options.changes.length) error('CONFIG_INVALID_TARGET', '未指定組態變更');
  const retry = Symbol('retry');
  for (let attempt = 0; attempt < 2; attempt++) {
    const initial = plan(options, readBase(options));
    if (options.dryRun || !initial.changed) return { ...initial.result, changed: initial.changed };
    const result = withLocks([initial.state.basePath, initial.oldSecretPath, initial.secretPath], () => {
      const current = plan(options, readBase(options));
      if (current.oldSecretPath !== initial.oldSecretPath || current.secretPath !== initial.secretPath) return retry;
      if (!current.changed) return { ...current.result, changed: false };
      confirmUnchanged(current.state.basePath, current.state.baseRaw);
      if (current.secretPath) confirmUnchanged(current.secretPath, current.secretRead.raw);
      const creatingSecret = current.createSecret || (options.layer === 'secret' && current.secretRead.raw === null);
      if (creatingSecret) current.result.warnings.push(...createMeta(current.state, current.secretPath));
      if (current.createSecret) writeAtomic(current.secretPath, {});
      if (current.writeTarget) writeAtomic(current.file, current.document);
      return {
        ...current.result,
        baseExists: options.layer === 'base' ? true : current.result.baseExists,
        toolExists: options.layer === 'base' ? true : current.result.toolExists,
        warnings: [...new Set([...current.previousWarnings, ...metaWarnings(current.state, current.secretPath), ...current.result.warnings.filter(warning => warning === 'Secret metadata 無法建立')])],
        changed: true,
      };
    });
    if (result !== retry) return result;
  }
  error('CONFIG_BUSY', 'Secret 定位反覆變更');
}

export function linkSecret(options) {
  return updateConfig({ ...options, layer: 'base', createSecret: options.create === true, changes: [{ op: 'set', pointer: '/secretsId', value: options.secretsId }, { op: 'set', pointer: '/secretsName', value: options.secretsName }] });
}

export function unlinkSecret(options) {
  return updateConfig({ ...options, layer: 'base', changes: [{ op: 'remove', pointer: '/secretsId' }, { op: 'remove', pointer: '/secretsName' }] });
}

/** One-time, explicitly invoked conversion; never used by normal reads. */
export function translateLegacyConfig({ tool, legacy, existing = { schemaVersion: 1, tools: {} }, validate }) {
  toolId(tool);
  object(legacy);
  metadata(legacy);
  validateContainer(existing, tool);
  if (validate) {
    try { validate(legacy); } catch { error('CONFIG_VALIDATION_FAILED', '舊組態驗證失敗'); }
  }
  if (own(existing.tools, tool) && !isDeepStrictEqual(existing.tools[tool], legacy)) error('CONFIG_BUSY', '目的工具組態已存在且不同');
  return { ...clone(existing), tools: { ...clone(existing.tools), [tool]: clone(legacy) } };
}

/** Explicit one-time conversion of legacy files, with the normal config writer lock protocol. */
export function translateLegacyFile({ tool, source, target: destination, validate, dryRun = true }) {
  toolId(tool);
  const sourcePath = path.resolve(source);
  const targetPath = path.resolve(destination);
  const same = process.platform === 'win32' ? sourcePath.toLowerCase() === targetPath.toLowerCase() : sourcePath === targetPath;
  function prepare() {
    const original = readFile(sourcePath);
    if (same && own(original.value, 'tools')) {
      const current = validateContainer(original.value, tool, sourcePath);
      if (!own(current.tools, tool)) error('CONFIG_INVALID_TARGET', '共通檔沒有指定工具命名空間');
      return { original, destination: original, next: current, changed: false };
    }
    const current = same ? original : readFile(targetPath, true);
    const existing = same ? undefined : current.value ?? undefined;
    const next = translateLegacyConfig({ tool, legacy: original.value, existing, validate });
    return { original, destination: current, next, changed: same || !isDeepStrictEqual(next, current.value) };
  }
  const initial = prepare();
  const result = (changed, backup = null) => ({ tool, source: sourcePath, target: targetPath, dryRun, changed, backup });
  if (dryRun || !initial.changed) return result(initial.changed);
  return withLocks(same ? [targetPath] : [sourcePath, targetPath], () => {
    const current = prepare();
    if (!current.changed) return result(false);
    confirmUnchanged(sourcePath, current.original.raw);
    if (!same) confirmUnchanged(targetPath, current.destination.raw);
    let backup = null;
    if (current.destination.raw !== null) {
      backup = `${targetPath}.legacy-backup.${randomUUID()}`;
      try { fs.copyFileSync(targetPath, backup, fs.constants.COPYFILE_EXCL); }
      catch { error('CONFIG_IO', '無法建立舊組態備份', { path: backup }); }
    }
    writeAtomic(targetPath, current.next);
    return result(true, backup);
  });
}
