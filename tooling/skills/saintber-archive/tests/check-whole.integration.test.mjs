// IMPL-R3 第三輪（SD2-1 review-sd2-r3b.md R3-B1／R3-B2）：轉換列承接「整份」時的覆蓋與重複列。
//   R3-B1：整份承接必須有可證明完整涵蓋的發行證據（發行「整份」，或發行列涵蓋稿內所有章節範圍）；
//          只記子範圍 → resumable 並列出缺項；稿內有明確「尚未發行」標示時不得 complete。
//          與「§9 未由本 change 承接」的合法部分發行（承接的是 §3，不是整份）不同。
//   R3-B2：同一 change、同一來源稿、同一範圍（含「整份」）的重複發行列，證據關聯與一般範圍一致（合併列號集合，命中其一即可）。
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { check } from "../scripts/check.mjs";
import { archive } from "../scripts/archive.mjs";
import { adopt } from "../../../speckit/extension/scripts/adopt.mjs";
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
const S3 = "「§3 本次功能」";
const S9 = "「§9 另一功能」";
const note = (n) => `> 已發行：2026-10-20，見「發行紀錄」第 ${n} 列\n`;
const rel = (scope, change = "002-x") => `| 2026-10-20 | ${scope} | ${change} | v | a → pending | cap-x | |\n`;
const tr = (scope, change = "002-x", loc = "archive/changes/002-x/") => `| 2026-10-20 | ${scope} | ${change} | ${loc} |\n`;

/** 稿：兩個內容章節（§3、§9）；notes 為 { "3": 列號|null, "9": 列號|null, top: 列號|null（全稿任意處的註記，放在轉換紀錄之前） }。 */
function draft({ transition, release, notes = {}, unreleased = "" }) {
  const sec = (h, key) => `${h}\n${notes[key] ? note(notes[key]) : ""}\n`;
  // 「整份」的註記沿用 SD2-1 探針的位置：放在發行紀錄表之後（全稿任意處，不屬於 §3／§9）
  return `# 設計\n\n- 狀態：部分已發行（見發行紀錄）\n\n${sec("## 3 本次功能", "3")}${sec("## 9 另一功能", "9")}## 轉換紀錄\n\n${TH}${transition}\n## 發行紀錄\n\n${RH}${release}${notes.top ? "\n" + note(notes.top) : ""}${unreleased}`;
}
function run(d) {
  const ws = makeWorkspace();
  write(ws, `${TOOL}/AGENTS.md`, "# tool-a\n");
  write(ws, SPEC, EFFECTIVE);
  const base = commitAll(ws, "effective");
  const project = path.join(ws, TOOL);
  writeWorkPackage(ws, TOOL, "002-x", { baseline: base, delta: ADD2 });
  adopt({ projectRoot: project, change: "002-x" });
  archive({ projectRoot: project, change: "002-x" });
  write(project, "docs/proposals/feat/design.md", d);
  return check({ change: "002-x", root: project });
}
const missing = (r) => (r.resumable?.missing ?? []).join("\n");

// ── R3-B1 ──
test("R3-B1 whole_transition_partial_release：承接「整份」、發行只記 §3（§9 沒補）→ 不得 complete，列出整份未被涵蓋的缺項", () => {
  const r = run(draft({ transition: tr("整份"), release: rel(S3), notes: { 3: 1 } }));
  assert.equal(r.state, "resumable");
  assert.equal(r.ok, true, "resumable 結束碼 0");
  assert.match(missing(r), /整份承接未被涵蓋：稿內章節 "9 另一功能" 沒有對應的發行紀錄列/);
  assert.doesNotMatch(missing(r), /整份承接未被涵蓋：稿內章節 "3 本次功能"/, "§3 有發行列，不應列為缺項");
});

test("R3-B1 whole_transition_explicit_unreleased_scope9：承接「整份」，稿內明確寫「### 尚未發行」＋「§9：未實作，未發行」→ 不得 complete", () => {
  const r = run(draft({ transition: tr("整份"), release: rel(S3), notes: { 3: 1 }, unreleased: "\n### 尚未發行\n- 「§9 另一功能」：未實作，未發行\n" }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /尚未發行[^\n]*§9/);
});

test("R3-B1：承接「整份」、發行也只寫整份以外的子範圍但稿內有尚未發行標示（即使發行涵蓋所有章節）→ 仍不得 complete", () => {
  const r = run(draft({ transition: tr("整份"), release: rel(`${S3}${S9}`), notes: { 3: 1, 9: 1 }, unreleased: "\n### 尚未發行\n- 「§9 另一功能」：未實作，未發行\n" }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /尚未發行/);
});

test("控制 whole_scope_complete：承接與發行都寫「整份」，全稿有引用該發行列的註記 → complete", () => {
  assert.equal(run(draft({ transition: tr("整份"), release: rel("整份"), notes: { top: 1 } })).state, "complete");
});

test("控制：承接「整份」、發行列涵蓋稿內所有章節範圍（§3＋§9），兩章註記各引用涵蓋它的發行列 → complete", () => {
  assert.equal(run(draft({ transition: tr("整份"), release: rel(`${S3}${S9}`), notes: { 3: 1, 9: 1 } })).state, "complete");
});

test("控制：承接「整份」、發行分兩列涵蓋所有章節（§3 第 1 列、§9 第 2 列）、註記各自引用 → complete", () => {
  assert.equal(run(draft({ transition: tr("整份"), release: rel(S3) + rel(S9), notes: { 3: 1, 9: 2 } })).state, "complete");
});

test("保留（合法部分發行）：本 change 承接的是 §3（不是整份），§9 未由本 change 承接、也沒發行 → 仍 complete", () => {
  assert.equal(run(draft({ transition: tr(S3), release: rel(S3), notes: { 3: 1 } })).state, "complete");
});

test("保留（合法部分發行）：§9 由另一個 change 承接 → 本 change 仍 complete", () => {
  assert.equal(run(draft({ transition: tr(S3) + tr(S9, "003-other", "specs/003-other/"), release: rel(S3), notes: { 3: 1 } })).state, "complete");
});

// ── R3-B2 ──
test("R3-B2 whole_same_scope_duplicate_rows：承接與發行都是「整份」，發行有內容相同的兩列、註記只引用第 1 列 → 同範圍證據足夠，complete", () => {
  assert.equal(run(draft({ transition: tr("整份"), release: rel("整份") + rel("整份"), notes: { top: 1 } })).state, "complete");
});

test("R3-B2：同上、註記只引用第 2 列也 complete；對照一般範圍（§3 重複列）行為一致", () => {
  assert.equal(run(draft({ transition: tr("整份"), release: rel("整份") + rel("整份"), notes: { top: 2 } })).state, "complete");
  assert.equal(run(draft({ transition: tr(S3), release: rel(S3) + rel(S3), notes: { 3: 2 } })).state, "complete");
});

test("R3-B2 負例保留：整份的註記沒有有效列號（引用不存在的第 7 列）→ 不得 complete", () => {
  const r = run(draft({ transition: tr("整份"), release: rel("整份") + rel("整份"), notes: { top: 7 } }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /缺章節註記/);
});

test("R3-B2 負例保留：整份的註記引用的是其他 change 的發行列 → 不得 complete", () => {
  const r = run(draft({ transition: tr("整份"), release: rel("整份", "003-other") + rel("整份"), notes: { top: 1 } }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /缺章節註記/);
});

test("R3-B2：整份完全沒有任何註記 → 不得 complete", () => {
  const r = run(draft({ transition: tr("整份"), release: rel("整份"), notes: {} }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /缺章節註記/);
});
