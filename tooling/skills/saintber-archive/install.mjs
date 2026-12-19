import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const sourceDir = path.dirname(fileURLToPath(import.meta.url));
// Git may convert tracked text to CRLF on checkout; that is not a local edit.
const sha = text => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
const NAME = 'saintber-archive';
const registryPath = `.agents/skills/${NAME}/installation.json`;
const skillPaths = [`.agents/skills/${NAME}/SKILL.md`, `.claude/skills/${NAME}/SKILL.md`];
const geminiPath = `.gemini/commands/${NAME}.toml`;
const scriptRoots = [`.agents/skills/${NAME}/`, `.claude/skills/${NAME}/`];
const allowedKey = key => typeof key === 'string' && !key.split('/').includes('..') && !key.includes('\\') && (key === geminiPath || scriptRoots.some(root => key.startsWith(root + 'SKILL.md') || key.startsWith(root + 'scripts/')));

/** scripts/ 下要隨技能安裝的檔案（不含 tests/）；相對於技能目錄。 */
export function scriptFiles(dir = sourceDir) {
  const out = [];
  const walk = (current, prefix) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw new Error(`LINK_SOURCE: ${prefix}${entry.name}`);
      if (entry.isDirectory()) walk(path.join(current, entry.name), `${prefix}${entry.name}/`);
      else if (entry.name.endsWith('.mjs')) out.push(`${prefix}${entry.name}`);
    }
  };
  const root = path.join(dir, 'scripts');
  if (fs.existsSync(root)) walk(root, 'scripts/');
  return out.sort();
}

export function outputs(source, scripts = new Map(scriptFiles().map(rel => [rel, fs.readFileSync(path.join(sourceDir, rel), 'utf8')]))) {
  const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!frontmatter || !new RegExp(`^name: ${NAME}$`, 'm').test(frontmatter[1]) || !/^description: .+/m.test(frontmatter[1])) throw new Error('INVALID_SKILL');
  const body = source.slice(frontmatter[0].length).trim();
  if (body.includes("'''") || body.includes('!{') || body.includes('@{') || body.includes('{{args}}')) throw new Error('UNSAFE_GEMINI_TEMPLATE');
  const gemini = `# Generated from tooling/skills/${NAME}/SKILL.md; edit the source and reinstall.\ndescription = "採納與封存：標記已發行範圍、封存工作包、偵測實作偏離"\nprompt = '''\n${body}\n\n使用者本次的輸入：\n{{args}}\n'''\n`;
  const result = new Map([[skillPaths[0], source], [skillPaths[1], source], [geminiPath, gemini]]);
  for (const [rel, content] of scripts) for (const root of scriptRoots) result.set(`${root}${rel}`, content);
  return result;
}

function checkPath(root, relative, file = true) {
  const parts = relative.split('/');
  let current = root;
  for (let index = 0; index < parts.length; index++) {
    current = path.join(current, parts[index]);
    if (!fs.existsSync(current)) {
      // Broken symlinks must not look like missing paths.
      try { fs.lstatSync(current); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    }
    let stat;
    try { stat = fs.lstatSync(current); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (stat.isSymbolicLink()) throw new Error(`LINK_PATH: ${relative}`);
    const last = index === parts.length - 1;
    if (last && file ? !stat.isFile() : !stat.isDirectory()) throw new Error(`INVALID_PATH_TYPE: ${relative}`);
  }
  return path.join(root, ...parts);
}

const read = file => {
  try { return fs.readFileSync(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
};

export function install(projectDirectory, source = fs.readFileSync(path.join(sourceDir, 'SKILL.md'), 'utf8'), scripts) {
  const root = path.resolve(projectDirectory);
  if (!fs.existsSync(root) || !fs.lstatSync(root).isDirectory() || fs.lstatSync(root).isSymbolicLink()) throw new Error('INVALID_PROJECT_DIRECTORY');
  const canonical = fs.realpathSync(root);
  const normalize = value => process.platform === 'win32' ? value.toLowerCase() : value;
  if (normalize(canonical) !== normalize(root)) throw new Error('LINK_PROJECT_DIRECTORY');
  // No Spec Kit dependency; explicit local governance establishes the target.
  for (const required of ['AGENTS.md', 'docs/governance/policy/README.md']) {
    if (read(checkPath(root, required)) === null) throw new Error(`MISSING_PROJECT_GOVERNANCE: ${required}`);
  }
  const wanted = scripts ? outputs(source, scripts) : outputs(source);
  const registryFile = checkPath(root, registryPath);
  const registryBefore = read(registryFile);
  let prior = { schemaVersion: 1, hashes: {} };
  if (registryBefore !== null) {
    try { prior = JSON.parse(registryBefore); } catch { throw new Error('INVALID_INSTALLATION_REGISTRY'); }
    if (prior.schemaVersion !== 1 || !prior.hashes || typeof prior.hashes !== 'object' || Array.isArray(prior.hashes) || Object.keys(prior.hashes).some(key => !allowedKey(key)) || Object.values(prior.hashes).some(value => typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value))) throw new Error('INVALID_INSTALLATION_REGISTRY');
  }
  const pending = [];
  // Check every destination before any mutation; refuse unmanaged/local edits.
  for (const [relative, content] of wanted) {
    const file = checkPath(root, relative);
    const before = read(file);
    if (before !== null && before !== content && (!prior.hashes[relative] || sha(before) !== prior.hashes[relative])) throw new Error(`LOCAL_CHANGES: ${relative}`);
    pending.push({ relative, file, before, content });
  }
  // Managed files that the new source no longer ships: remove only when untouched.
  const stale = [];
  for (const [relative, hash] of Object.entries(prior.hashes)) {
    if (wanted.has(relative)) continue;
    const file = checkPath(root, relative);
    const before = read(file);
    if (before === null) continue;
    if (sha(before) !== hash) throw new Error(`LOCAL_CHANGES: ${relative}`);
    stale.push({ relative, file, before });
  }
  const result = [];
  for (const item of pending) {
    checkPath(root, item.relative);
    if (read(item.file) !== item.before) throw new Error(`CONCURRENT_CHANGE: ${item.relative}`);
    if (item.before === item.content) { result.push({ path: item.relative, action: 'unchanged' }); continue; }
    fs.mkdirSync(path.dirname(item.file), { recursive: true });
    fs.writeFileSync(item.file, item.content, { encoding: 'utf8', flag: item.before === null ? 'wx' : 'w' });
    result.push({ path: item.relative, action: item.before === null ? 'created' : 'updated' });
  }
  for (const item of stale) {
    checkPath(root, item.relative);
    if (read(item.file) !== item.before) throw new Error(`CONCURRENT_CHANGE: ${item.relative}`);
    fs.rmSync(item.file);
    result.push({ path: item.relative, action: 'removed' });
  }
  const next = JSON.stringify({ schemaVersion: 1, hashes: Object.fromEntries([...wanted].map(([relative, content]) => [relative, sha(content)])) }, null, 2) + '\n';
  checkPath(root, registryPath);
  if (read(registryFile) !== registryBefore) throw new Error('CONCURRENT_REGISTRY_CHANGE');
  if (registryBefore !== next) {
    fs.mkdirSync(path.dirname(registryFile), { recursive: true });
    fs.writeFileSync(registryFile, next, { encoding: 'utf8', flag: registryBefore === null ? 'wx' : 'w' });
  }
  return { projectDirectory: root, entries: result };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log(`node tooling/skills/${NAME}/install.mjs --project-dir <project-root>\nInstall only ${NAME} (SKILL.md plus scripts/ and scripts/lib/) for Codex, Claude and Gemini; preserve local edits.`);
  } else if (args.length === 2 && args[0] === '--project-dir') {
    try { console.log(JSON.stringify(install(args[1]), null, 2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
  } else {
    console.error(`Usage: node tooling/skills/${NAME}/install.mjs --project-dir <project-root>`);
    process.exitCode = 1;
  }
}
