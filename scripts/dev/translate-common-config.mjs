// One-time development conversion. No normal config read calls this script.
import { translateLegacyFile } from '../../packages/common-config/index.mjs';
import { validateHubConfigObject } from '../../src/storage/config.mjs';
import { validateConfigEntry } from '../../projects/probe/src/config.mjs';

const [tool, sourceArg, targetArg, mode] = process.argv.slice(2);
if (!['hub', 'probe'].includes(tool) || !sourceArg || !targetArg || (mode !== undefined && mode !== '--write')) {
  process.stderr.write('用法：node scripts/dev/translate-common-config.mjs <hub|probe> <舊檔> <新共通檔> [--write]\n');
  process.exitCode = 2;
} else {
  try {
    const validate = tool === 'hub' ? validateHubConfigObject : value => {
      for (const [key, entry] of Object.entries(value)) {
        if (key === 'schemaVersion' && entry === 1) continue;
        if (!validateConfigEntry(key, entry).ok) throw new Error('Probe 舊欄位無效');
      }
    };
    const result = translateLegacyFile({ tool, source: sourceArg, target: targetArg, validate, dryRun: mode !== '--write' });
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch {
    process.stderr.write('舊組態轉譯失敗；請檢查格式、目的地衝突及備份檔。\n');
    process.exitCode = 1;
  }
}
