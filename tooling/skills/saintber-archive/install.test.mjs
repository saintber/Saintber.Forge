import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { install, outputs, scriptFiles } from './install.mjs';

const source = fs.readFileSync(new URL('./SKILL.md', import.meta.url), 'utf8');
const sourceDir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const targets = [...outputs(source).keys()];
const entryTargets = targets.filter(file => /SKILL\.md$|\.toml$/.test(file));
const scriptTargets = targets.filter(file => /\/scripts\//.test(file));

function removeTemporary(directory) {
  const root = path.resolve(directory);
  const relative = path.relative(path.resolve(os.tmpdir()), root);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || !/^saintber-archive-(install|outside)-/.test(path.basename(root)) || fs.lstatSync(root).isSymbolicLink()) throw new Error('UNSAFE_TEST_CLEANUP');
  fs.rmSync(root, { recursive: true, force: true });
}
const fixture = callback => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'saintber-archive-install-'));
  fs.mkdirSync(path.join(root, 'docs/governance/policy'), { recursive: true });
  fs.writeFileSync(path.join(root, 'AGENTS.md'), 'fixture governance');
  fs.writeFileSync(path.join(root, 'docs/governance/policy/README.md'), 'fixture policies');
  try { return callback(root); } finally { removeTemporary(root); }
};

test('all three agent entries share one source, scripts are managed, and repeat installation changes nothing', () => fixture(root => {
  const first = install(root, source);
  assert.ok(first.entries.every(item => item.action === 'created'));
  assert.equal(first.entries.length, targets.length);
  assert.equal(fs.readFileSync(path.join(root, entryTargets[0]), 'utf8'), source);
  assert.equal(fs.readFileSync(path.join(root, entryTargets[1]), 'utf8'), source);
  const toml = fs.readFileSync(path.join(root, entryTargets[2]), 'utf8');
  assert.ok(toml.includes(source.split(/^---\r?\n[\s\S]*?\r?\n---\r?\n/)[1].trim()));
  assert.ok(toml.includes('{{args}}'));
  assert.ok(!toml.includes('!{') && !toml.includes('@{'));
  const registry = fs.readFileSync(path.join(root, '.agents/skills/saintber-archive/installation.json'), 'utf8');
  assert.ok(install(root, source).entries.every(item => item.action === 'unchanged'));
  assert.equal(fs.readFileSync(path.join(root, '.agents/skills/saintber-archive/installation.json'), 'utf8'), registry);
}));

test('scripts and lib ship with the skill and tests do not', () => {
  const files = scriptFiles();
  for (const required of ['scripts/archive.mjs', 'scripts/check.mjs', 'scripts/lib/workpackage.mjs', 'scripts/lib/target.mjs', 'scripts/lib/draft.mjs']) assert.ok(files.includes(required), required);
  assert.ok(files.every(file => !file.includes('tests/')));
  assert.ok(scriptTargets.length === files.length * 2);
});

test('source upgrade updates only managed content and keeps upstream skills', () => fixture(root => {
  install(root, source);
  const upstream = path.join(root, '.agents/skills/speckit-specify');
  fs.mkdirSync(upstream, { recursive: true });
  fs.writeFileSync(path.join(upstream, 'SKILL.md'), 'upstream content');
  const updated = source + '\nUpdated archive guidance.\n';
  const result = install(root, updated).entries;
  assert.equal(result.filter(item => item.action === 'updated').length, entryTargets.length);
  assert.ok(result.filter(item => scriptTargets.includes(item.path)).every(item => item.action === 'unchanged'));
  assert.equal(fs.readFileSync(path.join(upstream, 'SKILL.md'), 'utf8'), 'upstream content');
}));

test('archive installation and upgrade preserve independently managed intent and design skills', () => fixture(root => {
  const others = ['.agents/skills/saintber-intent/SKILL.md', '.agents/skills/saintber-intent/installation.json', '.claude/skills/saintber-design/SKILL.md', '.gemini/commands/saintber-design.toml', '.agents/skills/speckit-hub-adopt/SKILL.md'];
  for (const relative of others) {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `independent artifact: ${relative}`);
  }
  const before = others.map(relative => fs.readFileSync(path.join(root, relative), 'utf8'));
  install(root, source);
  install(root, source + '\nUpdated archive guidance.\n');
  assert.deepEqual(others.map(relative => fs.readFileSync(path.join(root, relative), 'utf8')), before);
}));

test('a CRLF checkout can upgrade managed entries while preserving real local edits', () => fixture(root => {
  install(root, source);
  for (const relative of targets) {
    const file = path.join(root, relative);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\r?\n/g, '\r\n'));
  }
  const updated = source + '\nRevised archive guidance.\n';
  const result = install(root, updated).entries;
  assert.equal(result.filter(item => item.action === 'updated').length, targets.length - scriptTargets.length + scriptTargets.length);
  assert.ok(install(root, updated).entries.every(item => item.action === 'unchanged'));
  fs.appendFileSync(path.join(root, entryTargets[0]), '\r\nactual local edit');
  assert.throws(() => install(root, updated + '\nFurther guidance.\n'), /LOCAL_CHANGES/);
}));

for (const target of [entryTargets[0], entryTargets[2], scriptTargets[0]]) {
  test(`local edits in ${target} block the entire upgrade without touching other entries`, () => fixture(root => {
    install(root, source);
    fs.appendFileSync(path.join(root, target), '\nuser local edit');
    const snapshots = targets.map(file => fs.readFileSync(path.join(root, file), 'utf8'));
    assert.throws(() => install(root, source + '\nnew source\n'), /LOCAL_CHANGES/);
    assert.deepEqual(targets.map(file => fs.readFileSync(path.join(root, file), 'utf8')), snapshots);
  }));
}

test('unmanaged destination is preserved and no other agent entry is created', () => fixture(root => {
  fs.mkdirSync(path.join(root, '.gemini/commands'), { recursive: true });
  fs.writeFileSync(path.join(root, entryTargets[2]), 'unmanaged command');
  assert.throws(() => install(root, source), /LOCAL_CHANGES/);
  assert.equal(fs.readFileSync(path.join(root, entryTargets[2]), 'utf8'), 'unmanaged command');
  assert.ok(!fs.existsSync(path.join(root, entryTargets[0])));
}));

test('a script that the new source no longer ships is removed only when untouched', () => fixture(root => {
  const scripts = new Map([['scripts/a.mjs', 'export const a = 1;\n'], ['scripts/b.mjs', 'export const b = 1;\n']]);
  install(root, source, scripts);
  const only = new Map([['scripts/a.mjs', 'export const a = 1;\n']]);
  const result = install(root, source, only).entries;
  assert.equal(result.filter(item => item.action === 'removed').length, 2);
  assert.ok(!fs.existsSync(path.join(root, '.claude/skills/saintber-archive/scripts/b.mjs')));
  install(root, source, scripts);
  fs.appendFileSync(path.join(root, '.claude/skills/saintber-archive/scripts/b.mjs'), '// local');
  assert.throws(() => install(root, source, only), /LOCAL_CHANGES/);
}));

test('missing governance does not initialize Spec Kit or create agent directories', () => fixture(root => {
  fs.unlinkSync(path.join(root, 'AGENTS.md'));
  assert.throws(() => install(root, source), /MISSING_PROJECT_GOVERNANCE/);
  assert.ok(!fs.existsSync(path.join(root, '.agents')));
  assert.ok(!fs.existsSync(path.join(root, '.specify')));
}));

test('registry cannot redirect writes to arbitrary destinations', () => fixture(root => {
  install(root, source);
  const registry = path.join(root, '.agents/skills/saintber-archive/installation.json');
  for (const key of ['../../outside', '.agents/skills/saintber-archive/../../../escape', 'docs/governance/policy/README.md']) {
    fs.writeFileSync(registry, JSON.stringify({ schemaVersion: 1, hashes: { [key]: 'a'.repeat(64) } }));
    assert.throws(() => install(root, source), /INVALID_INSTALLATION_REGISTRY/, key);
  }
}));

test('symlinked or junction agent directories are rejected without writing outside the project', () => fixture(root => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'saintber-archive-outside-'));
  try {
    fs.symlinkSync(outside, path.join(root, '.gemini'), process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(() => install(root, source), /LINK_PATH/);
    assert.deepEqual(fs.readdirSync(outside), []);
    assert.ok(!fs.existsSync(path.join(root, '.agents')));
  } finally { removeTemporary(outside); }
}));

test('broken symlink destinations are rejected rather than treated as new files', () => fixture(root => {
  fs.symlinkSync(path.join(root, 'missing-directory'), path.join(root, '.gemini'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => install(root, source), /LINK_PATH/);
}));

test('Gemini template refuses unintended file/shell interpolation and literal delimiter injection', () => {
  for (const fragment of ['!{echo secret}', '@{private-file}', "'''", '{{args}}']) assert.throws(() => outputs(source + fragment), /UNSAFE_GEMINI_TEMPLATE/);
});

test('non-directory target is rejected before writing', () => fixture(root => {
  const file = path.join(root, 'not-a-directory');
  fs.writeFileSync(file, 'keep');
  assert.throws(() => install(file, source), /INVALID_PROJECT_DIRECTORY/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'keep');
}));

test('V5：只安裝 saintber-archive 的專案可從入口旁執行 check.mjs 與 archive.mjs，不回指 Hub checkout', () => fixture(root => {
  install(root, source);
  const installed = path.join(root, '.claude/skills/saintber-archive/scripts');
  // 安裝後的 scripts 完全自足：沒有任何 import 指向安裝目錄之外
  const seen = [];
  const walk = dir => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, entry.name); if (entry.isDirectory()) walk(p); else seen.push(p); } };
  walk(installed);
  for (const file of seen) {
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      const resolved = path.resolve(path.dirname(file), m[1]);
      assert.ok(resolved.startsWith(installed), `${file} imports outside the installed skill: ${m[1]}`);
      assert.ok(fs.existsSync(resolved), `${file} imports missing file: ${m[1]}`);
    }
  }
  // 沒有 .specify/ 的專案：B 明確指定必須停止（結束碼 2），不是靜默當 A
  let status = 0;
  try { execFileSync(process.execPath, [path.join(installed, 'check.mjs'), '--change', '001-x', '--root', root, '--json'], { stdio: 'pipe' }); } catch (error) { status = error.status; }
  assert.equal(status, 2);
  assert.ok(!fs.existsSync(path.join(root, '.specify')));
  void sourceDir;
}));
