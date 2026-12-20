import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { runHubApp } from '../../src/app.mjs';
import { dispatchProbe } from '../../projects/probe/src/commands.mjs';

test('Hub and Probe manage only own namespace, scoped sources, and no implicit defaults', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'config-entry-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const env = { ...process.env, LOCALAPPDATA: root, HOME: root };
  const home = path.join(root, 'state');
  async function run(command, args) {
    let stdout = '', stderr = '';
    const io = { env, stdin: { isTTY: false }, stdout: { write: value => { stdout += value; } }, stderr: { write: value => { stderr += value; } } };
    const code = command === 'hub' ? await runHubApp(['--home', home, '--json', ...args], { io }) : await dispatchProbe(args, io);
    return { code, stdout, stderr };
  }
  const fixed = path.join(root, process.platform === 'win32' ? 'saintber' : '.saintber', 'config.json');
  assert.equal((await run('hub', ['config', 'get', 'network.timeoutMs'])).code, 2);
  assert.equal(fs.existsSync(fixed), false);
  assert.equal((await run('hub', ['config', '-g', 'set', 'output.color', 'never'])).code, 0);
  assert.equal((await run('probe', ['config', '--global', 'set', 'label', 'one'])).code, 0);
  assert.equal((await run('probe', ['config', 'set', 'label', 'x'.repeat(257)])).code, 2);
  assert.equal((await run('hub', ['config', '--tool', 'probe', 'show'])).code, 2);
  const show = JSON.parse((await run('hub', ['config', 'show'])).stdout).data;
  assert.deepEqual(show.value, { output: { color: 'never' } });
  assert.equal((await run('probe', ['config', 'get', 'label'])).stdout.trim(), 'one');
  const id = '018f037e-c234-48de-bc75-8a998e6d3821';
  assert.equal((await run('hub', ['config', 'link', id, 'test', '--create'])).code, 0);
  assert.equal((await run('hub', ['config', '--source', 'secret', 'set', 'output.color', 'auto'])).code, 0);
  assert.equal(JSON.parse((await run('hub', ['config', 'get', 'output.color'])).stdout).data.value, 'auto');
  assert.equal(JSON.parse((await run('hub', ['config', 'get', 'output.color', '--source', 'base'])).stdout).data.value, 'never');
  const secretRoot = path.join(path.dirname(fixed), 'secrets', id);
  fs.unlinkSync(path.join(secretRoot, 'meta.json'));
  assert.ok(JSON.parse((await run('hub', ['config', 'get', 'output.color'])).stdout).data.warnings.length);
  assert.ok(JSON.parse((await run('hub', ['config', 'set', 'output.color', 'auto'])).stdout).data.warnings.length);
  assert.ok(JSON.parse((await run('hub', ['config', 'remove', 'output.color'])).stdout).data.warnings.length);
  assert.ok(JSON.parse((await run('hub', ['config', 'unlink'])).stdout).data.warnings.length);
  const project = path.join(root, 'project.json');
  fs.writeFileSync(project, '{"output":{"color":"never"}}');
  assert.equal(JSON.parse((await run('hub', ['config', '--file', project, 'show'])).stdout).data.value.output.color, 'never');
  assert.equal((await run('probe', ['config', 'get', 'label'])).stdout.trim(), 'one');
});
