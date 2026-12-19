// IMPL-R3 第二輪（SD2-1 extended-probes.json）：本 change 承接多個範圍時，complete 必須「逐範圍」齊全，
// 且「發行列號、範圍、所在章節」是同一份證據。缺項要逐項列在 resumable.missing，不是只回一個錯誤。
// 區分：本 change 承接卻漏補（不得 complete）≠ 來源稿另有「未由本 change 承接」的範圍（合法部分發行，仍可 complete）。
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
const note = (n) => `> 已發行：2026-10-19，見「發行紀錄」第 ${n} 列\n`;
const relRow = (scope) => `| 2026-10-19 | ${scope} | 002-x | v | a → pending | cap-x | |\n`;
const trRow = (scope) => `| 2026-10-19 | ${scope} | 002-x | archive/changes/002-x/ |\n`;

/** transition／release：列陣列；notes：{ "3 本次功能": 列號|null, "9 另一功能": 列號|null }；headings 可覆寫。 */
function draft({ transition, release, notes, h3 = "## 3 本次功能", h9 = "## 9 另一功能", extra = "" }) {
  const sec = (h, key) => `${h}\n${notes[key] ? note(notes[key]) : ""}\n`;
  return `# 設計\n\n- 狀態：部分已發行（見發行紀錄）\n\n${sec(h3, "3")}${sec(h9, "9")}${extra}## 轉換紀錄\n\n${TH}${transition.map(trRow).join("")}\n## 發行紀錄\n\n${RH}${release.map(relRow).join("")}`;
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

// ── 5 個反例：必須不得 complete ──
test("R3-1 multi_missing_release_scope9：一列轉換承接 §3＋§9，發行只記 §3 → 不得 complete，列出缺 §9 的發行範圍", () => {
  const r = run(draft({ transition: [`${S3}${S9}`], release: [S3], notes: { 3: 1, 9: null } }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /缺發行範圍[^\n]*§9/);
});

test("R3-1 multi_separate_transition_rows_missing_release9：兩列轉換分別承接 §3、§9，發行只記 §3 → 不得 complete", () => {
  const r = run(draft({ transition: [S3, S9], release: [S3], notes: { 3: 1, 9: null } }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /缺發行範圍[^\n]*§9/);
});

test("R3-2 multi_missing_annotation_scope9：一列發行含 §3＋§9，只有 §3 有註記 → 不得 complete，指出 §9 缺註記", () => {
  const r = run(draft({ transition: [`${S3}${S9}`], release: [`${S3}${S9}`], notes: { 3: 1, 9: null } }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /缺章節註記："9 另一功能"/);
  assert.doesNotMatch(missing(r), /缺章節註記："3 本次功能"/, "§3 有註記，不應列為缺項（缺的章節是冒號後第一個引號內的名稱）");
  assert.equal(r.resumable.missing.filter((x) => /缺章節註記/.test(x)).length, 1, "只缺 §9 一項");
});

test("R3-2 multi_separate_release_rows_missing_note9：兩列發行分別記 §3、§9，只有 §3 有第 1 列註記，§9 缺第 2 列註記 → 不得 complete", () => {
  const r = run(draft({ transition: [`${S3}${S9}`], release: [S3, S9], notes: { 3: 1, 9: null } }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /缺章節註記[^\n]*9 另一功能[^\n]*第 2 列/);
});

test("R3-3 multi_wrong_row_per_section：§3 應引用發行第 1 列、§9 應引用第 2 列，實際對調 → 不得 complete，兩章各列一項", () => {
  const r = run(draft({ transition: [`${S3}${S9}`], release: [S3, S9], notes: { 3: 2, 9: 1 } }));
  assert.equal(r.state, "resumable");
  const m = missing(r);
  assert.match(m, /列號不符[^\n]*3 本次功能[^\n]*第 2 列[^\n]*應為第 1 列/);
  assert.match(m, /列號不符[^\n]*9 另一功能[^\n]*第 1 列[^\n]*應為第 2 列/);
});

test("缺項逐項列出：兩個範圍都缺發行與註記 → missing 清單有多項，不是只回一個錯誤", () => {
  const r = run(draft({ transition: [`${S3}${S9}`], release: ["「§1 別處」"], notes: { 3: null, 9: null } }));
  assert.equal(r.state, "resumable");
  const lines = r.resumable.missing.filter((x) => /缺發行範圍/.test(x));
  assert.equal(lines.length, 2, r.resumable.missing.join("\n"));
});

// ── 正向控制：必須仍 complete ──
test("控制：合併列完整多範圍（一列發行含 §3＋§9，兩章都引用第 1 列）→ complete", () => {
  assert.equal(run(draft({ transition: [`${S3}${S9}`], release: [`${S3}${S9}`], notes: { 3: 1, 9: 1 } })).state, "complete");
});

test("控制：分列完整多範圍（兩列轉換、兩列發行，§3 引用第 1 列、§9 引用第 2 列）→ complete", () => {
  assert.equal(run(draft({ transition: [S3, S9], release: [S3, S9], notes: { 3: 1, 9: 2 } })).state, "complete");
});

test("控制：一列轉換承接兩項、兩列發行、註記各引用涵蓋自己的那一列 → complete", () => {
  assert.equal(run(draft({ transition: [`${S3}${S9}`], release: [S3, S9], notes: { 3: 1, 9: 2 } })).state, "complete");
});

test("控制（合法部分發行）：來源稿另有『未由本 change 承接』的範圍（§9 沒被本 change 承接、也沒發行）→ 仍 complete", () => {
  const r = run(draft({ transition: [S3], release: [S3], notes: { 3: 1, 9: null } }));
  assert.equal(r.state, "complete", missing(r));
});

test("負例保留：發行額外超出承接範圍（承接 §3，發行 §3＋§9）→ 不得 complete（原範圍不一致）", () => {
  const r = run(draft({ transition: [S3], release: [`${S3}${S9}`], notes: { 3: 1, 9: 1 } }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /範圍不一致/);
});

// ── 4 種格式差異（正規化不得誤殺）──
test("控制：no_quotes_number_dot——無引號、「3.」編號、標題「3. 本次功能」→ complete", () => {
  const d = draft({ transition: ["§3 本次功能"], release: ["3. 本次功能"], notes: { 3: 1, 9: null }, h3: "## 3. 本次功能" });
  assert.equal(run(d).state, "complete");
});

test("控制：fullwidth——全形空白與全形編號 → complete", () => {
  const d = draft({ transition: ["『§３　本次功能』"], release: ["「§3 本次功能」"], notes: { 3: 1, 9: null }, h3: "## 3 本次功能" });
  assert.equal(run(d).state, "complete");
});

test("控制：number_only_to_title——承接只寫編號、發行寫編號＋標題 → complete", () => {
  const d = draft({ transition: ["「§3」"], release: ["「§3 本次功能」"], notes: { 3: 1, 9: null } });
  assert.equal(run(d).state, "complete");
});

test("控制：single_quotes_to_section_heading——單引號範圍、章節標題為 §3 本次功能 → complete", () => {
  const d = draft({ transition: ["'§3 本次功能'"], release: ["'§3 本次功能'"], notes: { 3: 1, 9: null }, h3: "## §3 本次功能" });
  assert.equal(run(d).state, "complete");
});
