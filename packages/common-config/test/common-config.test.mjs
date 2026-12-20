import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mergeConfig, parseConfigJson, resolveConfig, resolveConfigLocations, updateConfig, readConfigSource, linkSecret, unlinkSecret, translateLegacyConfig, translateLegacyFile } from '../index.mjs';

const id = '018f037e-c234-48de-bc75-8a998e6d3821';
const values = [null, true, 's', 1, [1], { k: 1 }];

test('all JSON types, recursively strict; arrays replace as a whole', () => {
  for (let i = 0; i < values.length; i++) {
    for (let j = 0; j < values.length; j++) {
      const base = { nested: { x: values[i] } };
      const secret = { nested: { x: values[j] } };
      if (i === j) assert.deepEqual(mergeConfig(base, secret).value, secret);
      else assert.throws(() => mergeConfig(base, secret), { code: 'CONFIG_TYPE_CONFLICT' });
    }
  }
  assert.deepEqual(mergeConfig({ x: 1, a: [1] }, { x: 1.5, a: ['x', null] }).value, { x: 1.5, a: ['x', null] });
  assert.deepEqual(mergeConfig({}, null).sources, { '': 'base' });
  assert.deepEqual(mergeConfig({}, {}).sources, { '': 'secret' });
  assert.throws(() => mergeConfig(JSON.parse('{"__proto__": {}}')), { code: 'CONFIG_INVALID_FORMAT' });
  assert.deepEqual(mergeConfig({ 'x/y': 1 }, null).sources, { '/x~1y': 'base' });
  assert.throws(() => parseConfigJson('{"a":1,"a":2}'), { code: 'CONFIG_INVALID_JSON' });
  assert.throws(() => parseConfigJson('{"a":1e999}'), { code: 'CONFIG_INVALID_FORMAT' });
});

test('global/project choice, Secret sources, atomic writes and missing read-only', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'common-config-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const locations = resolveConfigLocations({ platform: process.platform, env: { LOCALAPPDATA: dir }, homedir: dir });
  const opts = { tool: 'hub', locations };
  assert.deepEqual(resolveConfig(opts).sources, {});
  assert.equal(fs.existsSync(locations.root), false);
  updateConfig({ ...opts, layer: 'base', changes: [{ op: 'set', pointer: '/x', value: 1 }], dryRun: true });
  assert.equal(fs.existsSync(locations.root), false);
  updateConfig({ ...opts, layer: 'base', changes: [{ op: 'set', pointer: '/x', value: 1 }] });
  updateConfig({ ...opts, tool: 'probe', layer: 'base', changes: [{ op: 'set', pointer: '/x', value: 'other' }] });
  assert.equal(resolveConfig(opts).value.x, 1);
  assert.equal(resolveConfig({ ...opts, tool: 'probe' }).value.x, 'other');
  linkSecret({ ...opts, secretsId: id, secretsName: 'local', create: true });
  updateConfig({ ...opts, layer: 'secret', changes: [{ op: 'set', pointer: '/x', value: 2 }] });
  assert.equal(resolveConfig(opts).value.x, 2);
  assert.equal(resolveConfig(opts).sources['/x'], 'secret');
  assert.equal(readConfigSource({ ...opts, source: 'base' }).value.x, 1);
  const raw = fs.readFileSync(locations.configPath, 'utf8');
  assert.throws(() => updateConfig({ ...opts, layer: 'base', changes: [{ op: 'set', pointer: '/x', value: 'bad' }] }), { code: 'CONFIG_TYPE_CONFLICT' });
  assert.equal(fs.readFileSync(locations.configPath, 'utf8'), raw);
  const project = path.join(dir, 'project.json');
  fs.writeFileSync(project, '{"x":9}');
  assert.deepEqual(resolveConfig({ ...opts, scope: 'project', basePath: project }).value, { x: 9 });
  unlinkSecret(opts);
  assert.equal(resolveConfig(opts).value.x, 1);
  assert.throws(() => readConfigSource({ ...opts, source: 'secret' }), { code: 'CONFIG_INVALID_TARGET' });
});

test('selected Secret original GUID, final validation only, and busy lock preserve originals', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'common-config-guard-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const locations = resolveConfigLocations({ platform: process.platform, env: { LOCALAPPDATA: dir }, homedir: dir });
  const opts = { tool: 'hub', locations };
  updateConfig({ ...opts, layer: 'base', changes: [{ op: 'set', pointer: '/a', value: 1 }] });
  linkSecret({ ...opts, secretsId: id, secretsName: 'test', create: true });
  const id2 = '018f037e-c234-48de-bc75-8a998e6d3822';
  updateConfig({ ...opts, layer: 'secret', changes: [{ op: 'set', pointer: '/b', value: 2 }, { op: 'set', pointer: '/secretsId', value: id2 }], validate: config => { assert.equal(config.a, 1); assert.equal(config.b, 2); } });
  const result = resolveConfig(opts);
  assert.equal(result.secretsId, id);
  assert.equal(result.value.secretsId, id2);
  const old = fs.readFileSync(locations.configPath, 'utf8');
  assert.throws(() => updateConfig({ ...opts, layer: 'base', changes: [{ op: 'remove', pointer: '/a' }], validate: config => assert.equal(config.a, 1) }), { code: 'CONFIG_VALIDATION_FAILED' });
  fs.writeFileSync(`${locations.configPath}.lock`, 'busy');
  assert.throws(() => updateConfig({ ...opts, layer: 'base', changes: [{ op: 'set', pointer: '/a', value: 3 }] }), { code: 'CONFIG_BUSY' });
  assert.equal(fs.readFileSync(locations.configPath, 'utf8'), old);
});

test('link --create repairs missing Secret for unchanged metadata, with metadata committed before Secret', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'common-config-link-repair-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const locations = resolveConfigLocations({ platform: process.platform, env: { LOCALAPPDATA: dir }, homedir: dir });
  const opts = { tool: 'hub', locations };
  linkSecret({ ...opts, secretsId: id, secretsName: 'test', create: true });
  const secretPath = resolveConfig(opts).secretPath;
  const metaPath = path.join(path.dirname(secretPath), 'meta.json');
  fs.unlinkSync(secretPath);
  fs.unlinkSync(metaPath);
  assert.throws(() => resolveConfig(opts), { code: 'CONFIG_NOT_FOUND' });
  const skipped = resolveConfig({ ...opts, skipSecret: true });
  assert.equal(skipped.secret, null);
  assert.equal(skipped.secretPath, null);
  assert.ok(Object.values(skipped.sources).every(source => source === 'base'));
  const before = fs.readFileSync(locations.configPath, 'utf8');
  const dry = linkSecret({ ...opts, secretsId: id, secretsName: 'test', create: true, dryRun: true });
  assert.equal(dry.changed, true);
  assert.equal(fs.existsSync(secretPath), false);
  assert.equal(fs.existsSync(metaPath), false);
  let observedMeta = false;
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => {
    if (to === secretPath) observedMeta = fs.existsSync(metaPath);
    return rename(from, to);
  };
  try {
    const result = linkSecret({ ...opts, secretsId: id, secretsName: 'test', create: true });
    assert.equal(result.changed, true);
    assert.equal(observedMeta, true);
    assert.equal(fs.readFileSync(locations.configPath, 'utf8'), before);
    assert.deepEqual(resolveConfig(opts).secret, {});
    assert.equal(linkSecret({ ...opts, secretsId: id, secretsName: 'test', create: true }).changed, false);
    fs.unlinkSync(secretPath);
    fs.unlinkSync(metaPath);
    observedMeta = false;
    updateConfig({ ...opts, layer: 'secret', changes: [{ op: 'set', pointer: '/x', value: 1 }] });
    assert.equal(observedMeta, true);
  } finally { fs.renameSync = rename; }
});

test('changed GUID between planning and locking reacquires once and repeated changes stop busy', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'common-config-relock-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const locations = resolveConfigLocations({ platform: process.platform, env: { LOCALAPPDATA: dir }, homedir: dir });
  const opts = { tool: 'hub', locations };
  const id2 = '018f037e-c234-48de-bc75-8a998e6d3822';
  linkSecret({ ...opts, secretsId: id, secretsName: 'one', create: true });
  const one = resolveConfig(opts).secretPath;
  linkSecret({ ...opts, secretsId: id2, secretsName: 'two', create: true });
  const two = resolveConfig(opts).secretPath;
  linkSecret({ ...opts, secretsId: id, secretsName: 'one' });
  function switchGuid(next, name) {
    const raw = JSON.parse(fs.readFileSync(locations.configPath, 'utf8'));
    raw.tools.hub.secretsId = next; raw.tools.hub.secretsName = name;
    fs.writeFileSync(locations.configPath, JSON.stringify(raw));
  }
  let validations = 0;
  updateConfig({ ...opts, layer: 'secret', changes: [{ op: 'set', pointer: '/x', value: 2 }], validate() {
    if (++validations === 1) switchGuid(id2, 'two');
  } });
  assert.equal(JSON.parse(fs.readFileSync(two, 'utf8')).x, 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(one, 'utf8')), {});
  assert.equal(fs.existsSync(`${one}.lock`), false);
  assert.equal(fs.existsSync(`${two}.lock`), false);
  validations = 0;
  assert.throws(() => updateConfig({ ...opts, layer: 'secret', changes: [{ op: 'set', pointer: '/x', value: 3 }], validate() {
    if (++validations === 1) switchGuid(id, 'one');
    else if (validations === 3) switchGuid(id2, 'two');
  } }), { code: 'CONFIG_BUSY' });
  assert.equal(JSON.parse(fs.readFileSync(two, 'utf8')).x, 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(one, 'utf8')), {});
  assert.equal(fs.existsSync(`${locations.configPath}.lock`), false);
  assert.equal(fs.existsSync(`${one}.lock`), false);
  assert.equal(fs.existsSync(`${two}.lock`), false);
});

test('explicit legacy conversion preserves other namespace and detects conflict', () => {
  const existing = { schemaVersion: 1, tools: { probe: { label: 'old' } } };
  assert.deepEqual(translateLegacyConfig({ tool: 'hub', legacy: { network: { timeoutMs: 30000 } }, existing }), { schemaVersion: 1, tools: { probe: { label: 'old' }, hub: { network: { timeoutMs: 30000 } } } });
  assert.throws(() => translateLegacyConfig({ tool: 'probe', legacy: { label: 'new' }, existing }), { code: 'CONFIG_BUSY' });
  for (const invalid of [
    { ...existing, unexpected: true },
    { schemaVersion: 1, tools: { '../escape': {} } },
    { schemaVersion: 1, tools: { probe: [] } },
    { schemaVersion: 1, tools: { probe: { secretsId: id } } },
  ]) assert.throws(() => translateLegacyConfig({ tool: 'hub', legacy: {}, existing: invalid }));
});

test('legacy file conversion uses common locks, validates entire destination, and retries without replacing backups', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'common-config-convert-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const source = path.join(dir, 'legacy.json');
  const target = path.join(dir, 'config.json');
  fs.writeFileSync(source, '{"label":"one"}');
  fs.writeFileSync(target, '{"schemaVersion":1,"tools":{},"unknown":true}');
  const invalid = fs.readFileSync(target, 'utf8');
  assert.throws(() => translateLegacyFile({ tool: 'probe', source, target, dryRun: false }), { code: 'CONFIG_INVALID_FORMAT' });
  assert.throws(() => resolveConfig({ tool: 'probe', locations: { root: dir, configPath: target, secretsDir: path.join(dir, 'secrets') } }), { code: 'CONFIG_INVALID_FORMAT' });
  assert.equal(fs.readFileSync(target, 'utf8'), invalid);
  fs.writeFileSync(target, '{"schemaVersion":1,"tools":{}}');
  fs.writeFileSync(`${target}.lock`, 'busy');
  assert.throws(() => translateLegacyFile({ tool: 'probe', source, target, dryRun: false }), { code: 'CONFIG_BUSY' });
  assert.equal(fs.existsSync(`${source}.lock`), false);
  fs.unlinkSync(`${target}.lock`);
  const first = translateLegacyFile({ tool: 'probe', source, target, dryRun: false });
  assert.equal(first.changed, true);
  assert.equal(fs.existsSync(first.backup), true);
  assert.equal(translateLegacyFile({ tool: 'probe', source, target, dryRun: false }).changed, false);
  fs.writeFileSync(source, '{"network":{"timeoutMs":30000}}');
  const second = translateLegacyFile({ tool: 'hub', source, target, dryRun: false });
  assert.equal(second.changed, true);
  assert.notEqual(first.backup, second.backup);
  assert.equal(fs.existsSync(first.backup), true);
  assert.equal(fs.existsSync(second.backup), true);
  const same = path.join(dir, 'same.json');
  fs.writeFileSync(same, '{"label":"two"}');
  assert.equal(translateLegacyFile({ tool: 'probe', source: same, target: same, dryRun: false }).changed, true);
  assert.equal(translateLegacyFile({ tool: 'probe', source: same, target: same, dryRun: false }).changed, false);
});
