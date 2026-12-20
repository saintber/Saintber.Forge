import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('../../', import.meta.url));
const source = path.join(root, 'packages/common-config');
const files = ['index.mjs', 'cli.mjs', 'package.json', 'README.md', 'CHANGELOG.md', 'LICENSE'];
const destinations = ['src/vendor/common-config', 'projects/probe/src/vendor/common-config'];
const check = process.argv.includes('--check');
const content = new Map(files.map(name => [name, fs.readFileSync(path.join(source, name))]));
content.set('manifest.json', Buffer.from(`${JSON.stringify(Object.fromEntries([...content].map(([name, data]) => [name, createHash('sha256').update(data).digest('hex')])), null, 2)}\n`));
for (const dest of destinations) {
  const dir = path.join(root, dest);
  if (!check) fs.mkdirSync(dir, { recursive: true });
  for (const [name, data] of content) {
    const target = path.join(dir, name);
    if (check) {
      if (!fs.existsSync(target) || !fs.readFileSync(target).equals(data)) throw new Error(`Shared vendor 過期：${dest}/${name}`);
    } else fs.writeFileSync(target, data);
  }
  if (fs.readdirSync(dir).some(name => !content.has(name))) throw new Error(`Shared vendor 有意外檔案：${dest}`);
}
