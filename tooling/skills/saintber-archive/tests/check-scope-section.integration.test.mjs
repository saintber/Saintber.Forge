// IMPL-R3 殘留（SD2-1 複驗探針 scope-section-probes.json）：B 模式 complete 必須核對
//   (1) 發行列的「已發行範圍」落在轉換列承接的「範圍」內（正規化後比對，引號／§／編號寫法差異不誤殺）；
//   (2) 章節註記位於與該已發行範圍對應的章節標題下，不是任意章節。
// 正向案（positive）必須仍 complete。
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { check } from "../scripts/check.mjs";
import { archive } from "../scripts/archive.mjs";
import { adopt } from "../../../speckit/extension/scripts/adopt.mjs";
import { normalizeScope, scopeCovers, scopeItems } from "../scripts/lib/draft.mjs";
import { makeWorkspace, write, commitAll, writeWorkPackage } from "./helpers.mjs";

const TOOL = "projects/tool-a";
const SPEC = `${TOOL}/docs/specifications/cap-x/spec.md`;
const EFFECTIVE = `---
capability: cap-x
owner: tool-a
status: active
---

# Cap X

## Requirements

### REQ-CX-001 First
body

## Change Log
| Date | Change | Requirements | Summary | Archive |
|---|---|---|---|---|
| 2026-01-01 | 001-first | +REQ-CX-001 | init | archive/changes/001-first |
`;
const ADD2 = "### ADDED\n#### REQ-CX-002 Second\nsecond body\n";
const RH = "| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |\n|---|---|---|---|---|---|---|\n";
const TH = "| 日期 | 範圍 | 對應 change | 目前位置 |\n|---|---|---|---|\n";

function archived() {
  const ws = makeWorkspace();
  write(ws, `${TOOL}/AGENTS.md`, "# tool-a\n");
  write(ws, SPEC, EFFECTIVE);
  const base = commitAll(ws, "effective");
  const project = path.join(ws, TOOL);
  writeWorkPackage(ws, TOOL, "002-x", { baseline: base, delta: ADD2 });
  adopt({ projectRoot: project, change: "002-x" });
  archive({ projectRoot: project, change: "002-x" });
  return { ws, project };
}

/** 組稿：transitionScope 是轉換列承接的範圍；releaseScope 是發行列的已發行範圍；noteUnder 是註記放在哪個章節標題下。 */
function draft({ transitionScope = "「§3 本次功能」", releaseScope = "「§3 本次功能」", noteUnder = "3 本次功能", heading3 = "## 3 本次功能", heading9 = "## 9 另一功能" } = {}) {
  const note = "> 已發行：2026-10-19，見「發行紀錄」第 1 列\n";
  const sec = (h, key) => `${h}\n${noteUnder === key ? note : ""}\n`;
  return `# 設計\n\n- 狀態：部分已發行（見發行紀錄）\n\n${sec(heading3, "3 本次功能")}${sec(heading9, "9 另一功能")}## 轉換紀錄\n\n${TH}| 2026-10-19 | ${transitionScope} | 002-x | archive/changes/002-x/ |\n\n## 發行紀錄\n\n${RH}| 2026-10-19 | ${releaseScope} | 002-x | v | a → pending | cap-x | |\n`;
}
const run = (d) => {
  const { project } = archived();
  write(project, "docs/proposals/feat/design.md", d);
  return check({ change: "002-x", root: project });
};

test("positive：發行範圍＝承接範圍，註記在對應章節 → complete", () => {
  const r = run(draft());
  assert.equal(r.state, "complete");
  assert.equal(r.ok, true);
});

test("wrong_release_scope：發行紀錄的範圍（§9）不在轉換列承接的範圍（§3）內 → 不得 complete，列出不一致的範圍", () => {
  const r = run(draft({ releaseScope: "「§9 另一功能」" }));
  assert.notEqual(r.state, "complete");
  assert.equal(r.state, "resumable");
  const msg = r.resumable.missing.join("\n");
  assert.match(msg, /範圍不一致/);
  assert.match(msg, /§9/);
  assert.match(msg, /§3/);
});

test("wrong_annotation_section：註記放在 §9 而不是被承接的 §3 → 不得 complete，指出所在章節與應在章節", () => {
  const r = run(draft({ noteUnder: "9 另一功能" }));
  assert.notEqual(r.state, "complete");
  assert.equal(r.state, "resumable");
  const msg = r.resumable.missing.join("\n");
  assert.match(msg, /註記所在章節/);
  assert.match(msg, /9 另一功能/);
  assert.match(msg, /3 本次功能/);
});

test("註記完全不存在於對應章節（只有別的章節有）仍不放行；兩章節都有註記時，對應章節那一則成立即可", () => {
  const { project } = archived();
  const both = draft().replace("## 9 另一功能\n", "## 9 另一功能\n> 已發行：2026-10-19，見「發行紀錄」第 1 列\n");
  write(project, "docs/proposals/feat/design.md", both);
  assert.equal(check({ change: "002-x", root: project }).state, "complete", "§3 有註記就成立，§9 多一則不誤殺");
});

test("正規化不誤殺：引號、§、編號、全形空白、標題寫法差異都視為同一範圍", () => {
  for (const [t, rel, h] of [
    ["「§3 本次功能」", "§3 本次功能", "## §3 本次功能"],
    ["§3 本次功能", "「§3 本次功能」", "## 3. 本次功能"],
    ["『§3　本次功能』", "「§3 本次功能」", "## 3 本次功能"],
    ["\"§3 本次功能\"", "「§3 本次功能」", "### 3 本次功能"],
  ]) {
    const r = run(draft({ transitionScope: t, releaseScope: rel, heading3: h }));
    assert.equal(r.state, "complete", `${t} / ${rel} / ${h}`);
  }
});

test("整份：承接「整份」時發行範圍都落在其內，但只發行 §3 不足以涵蓋整份（task-13 R3-B1 改正）；發行範圍為「整份」而承接只有部分 → 不一致", () => {
  // 原本把「承接整份、發行只有 §3」斷言為 complete，是錯誤正例：§9 沒被涵蓋。整份承接要發行「整份」或涵蓋所有章節。
  const partial = run(draft({ transitionScope: "整份", releaseScope: "「§3 本次功能」" }));
  assert.equal(partial.state, "resumable");
  assert.match(partial.resumable.missing.join("\n"), /整份承接未被涵蓋[^\n]*9 另一功能/);
  assert.equal(run(draft({ transitionScope: "整份", releaseScope: "整份" })).state, "complete", "整份承接＋整份發行才是完整涵蓋");
  const r = run(draft({ transitionScope: "「§3 本次功能」", releaseScope: "整份" }));
  assert.equal(r.state, "resumable");
  assert.match(r.resumable.missing.join(), /範圍不一致/);
});

test("本 change 承接兩個範圍、只發行其中一個 → 不得 complete，列出缺發行的那個範圍（原本誤把它固定為 complete，已改正；task-10）", () => {
  const r = run(draft({ transitionScope: "「§3 本次功能」「§9 另一功能」", releaseScope: "「§3 本次功能」" }));
  assert.equal(r.state, "resumable");
  assert.match(r.resumable.missing.join("\n"), /缺發行範圍[^\n]*§9/);
});

test("normalizeScope／scopeCovers 單元：引號、§、編號、空白；整份；多範圍", () => {
  assert.equal(normalizeScope("「§3 本次功能」"), normalizeScope("§3　本次功能"));
  assert.notEqual(normalizeScope("「§3 本次功能」"), normalizeScope("「§9 另一功能」"));
  assert.equal(scopeCovers("「§3 本次功能」「§9 另一功能」", "「§9 另一功能」"), true);
  assert.equal(scopeCovers("「§3 本次功能」", "「§9 另一功能」"), false);
  assert.equal(scopeCovers("整份", "「§9 另一功能」"), true);
  assert.equal(scopeCovers("「§3 本次功能」", "整份"), false);
  assert.equal(scopeCovers("", "「§3」"), false, "承接範圍空白不放行");
});

test("邊界：只有編號的範圍（「§3」「§30」）不被正規化成空白；§3 不等於 §30", () => {
  assert.deepEqual(scopeItems("「§3」「§30」").length, 2);
  assert.equal(scopeCovers("「§3」", "「§30」"), false);
  assert.equal(scopeCovers("「§3」「§30」", "「§30」"), true);
  assert.equal(scopeCovers("「§3」", "「§3」"), true);
});

test("邊界：標題文字不同的範圍不因子字串而視為相同（通知 ≠ 通知設定）；編號相同但標題寫法不同仍視為同一章", () => {
  assert.equal(scopeCovers("「通知」", "「通知設定」"), false);
  assert.equal(scopeCovers("「通知設定」", "「通知」"), false);
  assert.equal(scopeCovers("「§3 通知」", "「§3 通知」"), true);
  assert.equal(scopeCovers("「§3」", "「§3 通知」"), true, "承接只寫編號、發行寫編號＋標題：編號相同視為同一章");
  assert.equal(scopeCovers("「§3 通知」", "「§3」"), true);
  assert.equal(scopeCovers("「§3 通知」", "「§4 通知」"), false, "標題相同但編號不同不是同一章");
});

test("範圍不是章節標題（需求項目／能力名）時，沒有可核對的章節 → 退回「有發行註記即可」，不誤殺", () => {
  const d = draft({ transitionScope: "「REQ-CX-002」", releaseScope: "「REQ-CX-002」" });
  assert.equal(run(d).state, "complete");
});

test("範圍對應到標題、但該標題下沒有註記，註記在別處（需求項目以外的章節）→ 仍擋下", () => {
  const r = run(draft({ noteUnder: "9 另一功能" }).replace("見「發行紀錄」第 1 列", "見「發行紀錄」第 1 列"));
  assert.equal(r.state, "resumable");
  assert.match(r.resumable.missing.join(), /註記所在章節不對/);
});
