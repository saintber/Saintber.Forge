// V5：只安裝 hub 擴充（不含 saintber-archive）時，擴充的 scripts/（含 lib/）自足，可載入並執行 context／adopt。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpDir } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.join(here, "..", "scripts");

test("V5：把 scripts/ 單獨複製到沒有 Hub checkout 的位置，context 與 adopt 仍可載入執行；沒有 archive 腳本、不 import 技能目錄", () => {
  const dest = tmpDir("hubext-iso-");
  fs.cpSync(scripts, path.join(dest, "scripts"), { recursive: true });
  assert.ok(!fs.existsSync(path.join(dest, "scripts", "archive.mjs")), "archive 已隨技能搬走");
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(path.join(dest, "scripts"))) {
    for (const m of fs.readFileSync(f, "utf8").matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      const resolved = path.resolve(path.dirname(f), m[1]);
      assert.ok(resolved.startsWith(path.join(dest, "scripts")), `${f} → ${m[1]} 指向安裝目錄之外`);
      assert.ok(fs.existsSync(resolved), `${f} → ${m[1]} 不存在`);
    }
  }
  for (const s of ["context.mjs", "adopt.mjs"]) {
    const r = spawnSync(process.execPath, [path.join(dest, "scripts", s), "--help"], { encoding: "utf8", cwd: dest });
    assert.doesNotMatch(r.stderr, /ERR_MODULE_NOT_FOUND|Cannot find module|SyntaxError/, `${s}：${r.stderr}`);
  }
});
