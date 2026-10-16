#!/usr/bin/env node
// 把 tooling/lifecycle/lib/ 的共用程式碼複製到兩個來源樹（hub 擴充、saintber-archive 技能）。
//   node tooling/lifecycle/sync.mjs          複製（覆寫副本）
//   node tooling/lifecycle/sync.mjs --check  唯讀比對檔案集合與內容；有差異結束碼 1
// 只處理 lib/ 下的共用清單；adopt 專用的 spec-index.mjs、archive 專用的 target.mjs 不在清單內。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..");
export const SOURCE = path.join(here, "lib");
export const COPIES = [
  path.join(repo, "tooling", "speckit", "extension", "scripts", "lib"),
  path.join(repo, "tooling", "skills", "saintber-archive", "scripts", "lib"),
];
export const SHARED = ["git.mjs", "markdown.mjs", "project.mjs", "requirements.mjs", "safety.mjs", "workpackage.mjs"];

const lf = (buf) => buf.toString("utf8").replace(/\r\n/g, "\n");

/** 回傳差異清單；空陣列代表一致。copies 內只比對共用清單；正本多出清單外的檔案也算差異。 */
export function check(source = SOURCE, copies = COPIES, shared = SHARED) {
  const problems = [];
  const actual = fs.existsSync(source) ? fs.readdirSync(source).filter((f) => f.endsWith(".mjs")).sort() : [];
  const want = [...shared].sort();
  if (actual.join() !== want.join()) problems.push(`正本檔案集合與共用清單不同：正本 [${actual}]，清單 [${want}]`);
  for (const dir of copies) {
    for (const f of shared) {
      const src = path.join(source, f);
      const dst = path.join(dir, f);
      if (!fs.existsSync(dst)) { problems.push(`缺檔：${dst}`); continue; }
      if (fs.existsSync(src) && lf(fs.readFileSync(src)) !== lf(fs.readFileSync(dst))) problems.push(`內容不同：${dst}`);
    }
    if (fs.existsSync(dir)) {
      // 副本目錄內的清單外檔案只允許該單位自己的專用檔
      for (const f of fs.readdirSync(dir)) {
        if (shared.includes(f)) continue;
        if (!OWN[path.relative(repo, dir).split(path.sep).join("/")]?.includes(f)) problems.push(`多出的檔案：${path.join(dir, f)}`);
      }
    }
  }
  return problems;
}
const OWN = {
  "tooling/speckit/extension/scripts/lib": ["spec-index.mjs"],
  "tooling/skills/saintber-archive/scripts/lib": ["target.mjs", "draft.mjs"],
};

function main() {
  if (process.argv.includes("--check")) {
    const p = check();
    if (p.length) { console.error(`共用 lib 不一致：\n  ${p.join("\n  ")}`); process.exit(1); }
    console.log("共用 lib 一致");
    return;
  }
  for (const dir of COPIES) {
    fs.mkdirSync(dir, { recursive: true });
    for (const f of SHARED) fs.copyFileSync(path.join(SOURCE, f), path.join(dir, f));
  }
  console.log(`已同步 ${SHARED.length} 個檔案到 ${COPIES.length} 個來源樹`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
