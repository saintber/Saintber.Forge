import test from 'node:test';
import assert from 'node:assert/strict';
import { launchArgs, geminiSystemDefaults } from '../lib/providers.mjs';
import { geminiDefaultsCommand } from '../lib/herdr.mjs';

test('Claude and Codex use one-entry effort settings, and omissions preserve native defaults', () => {
  assert.deepEqual(launchArgs({ cli: 'claude' }, { model: 'claude-opus-5', thinking: { effort: 'high' } }), {
    kind: 'claude', args: ['--model', 'claude-opus-5', '--effort', 'high'],
  });
  assert.deepEqual(launchArgs({ cli: 'claude' }, { model: 'claude-opus-5' }), {
    kind: 'claude', args: ['--model', 'claude-opus-5'],
  });
  assert.deepEqual(launchArgs({ cli: 'codex' }, { model: 'gpt-6.1-sol', thinking: { effort: 'xhigh' } }), {
    kind: 'codex', args: ['-m', 'gpt-6.1-sol', '--config', 'model_reasoning_effort="xhigh"'],
  });
  assert.deepEqual(launchArgs({ cli: 'codex' }, { model: 'gpt-6.1-sol' }), {
    kind: 'codex', args: ['-m', 'gpt-6.1-sol'],
  });
});

test('Gemini level and token budget become exact model overrides without touching other settings', () => {
  assert.deepEqual(geminiSystemDefaults({ model: 'gemini-3-pro-preview', thinking: { level: 'high' } }), {
    modelConfigs: { overrides: [{ match: { model: 'gemini-3-pro-preview' }, modelConfig: { generateContentConfig: { thinkingConfig: { thinkingLevel: 'HIGH' } } } }] },
  });
  assert.deepEqual(geminiSystemDefaults({ model: 'gemini-2.5-pro', thinking: { budgetTokens: 8192 } }), {
    modelConfigs: { overrides: [{ match: { model: 'gemini-2.5-pro' }, modelConfig: { generateContentConfig: { thinkingConfig: { thinkingBudget: 8192 } } } }] },
  });
  assert.equal(geminiSystemDefaults({ model: 'gemini-3-pro-preview' }), null);
});

test('Gemini environment commands quote supported shells and fail closed for unsafe paths', () => {
  assert.equal(geminiDefaultsCommand('pwsh', 'C:\\Work Space\\team\\settings.json'), "$env:GEMINI_CLI_SYSTEM_DEFAULTS_PATH = 'C:\\Work Space\\team\\settings.json'");
  assert.equal(geminiDefaultsCommand('bash', '/tmp/team settings.json'), "export GEMINI_CLI_SYSTEM_DEFAULTS_PATH='/tmp/team settings.json'");
  assert.equal(geminiDefaultsCommand('cmd', 'C:\\Work Space\\team\\settings.json'), 'set "GEMINI_CLI_SYSTEM_DEFAULTS_PATH=C:\\Work Space\\team\\settings.json"');
  assert.throws(() => geminiDefaultsCommand('fish', '/tmp/settings.json'), /GEMINI_SHELL_UNSUPPORTED/);
  assert.throws(() => geminiDefaultsCommand('cmd', 'C:\\100%\\settings.json'), /UNSAFE_FOR_CMD/);
});
