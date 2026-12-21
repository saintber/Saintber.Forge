import { HubError, formatHubSuccessJson } from '../contracts/output.mjs';
import { ALLOWED_CONFIG_KEYS, coerceAndValidateKeyValue, hubConfigError, validateHubConfigObject } from '../storage/config.mjs';
import { parseJsonValue, runConfigAction } from '../vendor/common-config/cli.mjs';

function keyPointer(key) {
  if (key.startsWith('/')) return key;
  if (!ALLOWED_CONFIG_KEYS.has(key)) throw new HubError('HUB_USAGE', '不支援的 Hub 設定鍵');
  return '/' + key.replaceAll('.', '/');
}

export function runConfigCommand({ parsed, configStore, io }) {
  const { action, globals } = parsed;
  if (action === 'help') {
    io.stdout.write(globals.json ? formatHubSuccessJson('config', { allowedKeys: [...ALLOWED_CONFIG_KEYS] }) + '\n' : 'Hub 自身設定：sai config [--global|-g|--file <path>] <get|set|remove|list|show|path|link|unlink> [--source base|secret]\n');
    return 0;
  }
  let result;
  try {
    result = runConfigAction({
      parsed, tool: 'hub', locations: configStore.locations, validate: validateHubConfigObject,
      keyPointer, parseValue: (key, raw) => key.startsWith('/') ? parseJsonValue(raw) : coerceAndValidateKeyValue(key, raw),
      writable: pointer => { if (pointer === '/schemaVersion') throw new HubError('HUB_USAGE', 'schemaVersion 為唯讀'); },
      dryRun: globals.dryRun,
    });
  } catch (err) { throw hubConfigError(err); }
  if (globals.json) io.stdout.write(formatHubSuccessJson('config', result) + '\n');
  else if (action === 'get' && (typeof result.value !== 'object' || result.value === null)) {
    io.stdout.write(String(result.value) + '\n');
    for (const warning of result.warnings ?? []) io.stderr.write(`${warning}\n`);
  }
  else io.stdout.write(JSON.stringify(result, null, 2) + '\n');
  return 0;
}
