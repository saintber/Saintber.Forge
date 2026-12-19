// SD2-1 變異回饋：前置／續做證據的精確性反例。每則都要在「任意字串放行」的舊邏輯下失敗。
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { check } from "../scripts/check.mjs";
import { archive } from "../scripts/archive.mjs";
import { adopt } from "../../../speckit/extension/scripts/adopt.mjs";
import { releaseRowsFor, releaseRowNumbers, transitionRowsFor, transitionPointsToArchive, hasAnnotation } from "../scripts/lib/draft.mjs";
import { makeWorkspace, write, commitAll, writeWorkPackage } from "./helpers.mjs";

const TOOL = "projects/tool-a";
const SPEC = `${TOOL}/docs/specifications/cap-x/spec.md`;
const LOG_HEAD = "## Change Log\n| Date | Change | Requirements | Summary | Archive |\n|---|---|---|---|---|\n";
const EFFECTIVE = `---
capability: cap-x
owner: tool-a
status: active
---

# Cap X

## Requirements

### REQ-CX-001 First
body

${LOG_HEAD}| 2026-01-01 | 001-first | +REQ-CX-001 | init | archive/changes/001-first |
`;
const ADD2 = "### ADDED\n#### REQ-CX-002 Second\nsecond body\n";
const RH = "| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |\n|---|---|---|---|---|---|---|\n";
const TH = "| 日期 | 範圍 | 對應 change | 目前位置 |\n|---|---|---|---|\n";

function setup() {
  const ws = makeWorkspace();
  write(ws, `${TOOL}/AGENTS.md`, "# tool-a\n");
  write(ws, SPEC, EFFECTIVE);
  const base = commitAll(ws, "effective");
  return { ws, base, project: path.join(ws, TOOL) };
}
const draft = (base, verification) => `# 設計\n\n- 狀態：已確認\n- baseline-commit: \`${base}\`\n\n## 本次範圍\n- \`src/f.mjs\`\n\n${verification}\n\n## 轉換紀錄\n\n${TH}`;

// ── A 驗證結論：只認權威位置 ──
test("A 驗證：Final Status 是 Not Done，即使後面另一道 Gate 寫「結果：通過」也不放行", () => {
  const { base, project } = setup();
  write(project, "docs/proposals/g/design.md", draft(base, "## 驗證紀錄\n\n## Final Status\n- Not Done\n\n## Gate A\n結果：通過\n"));
  const r = check({ proposal: "g", root: project });
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /結論不是完成/.test(p)), r.problems.join());
});

test("A 驗證：Final Status 是 Done，即使另一章節有失敗字樣也以 Final Status 為準；沒有 Final Status 才取第一個結論行", () => {
  const { base, project } = setup();
  write(project, "docs/proposals/h/design.md", draft(base, "## 驗證紀錄\n\n## Final Status\n- Done\n\n## 備註\n結果：失敗的實驗已回復\n"));
  assert.equal(check({ proposal: "h", root: project }).ok, true);
  write(project, "docs/proposals/i/design.md", draft(base, "## 驗證紀錄\n結論：未完成\n結果：通過\n"));
  assert.equal(check({ proposal: "i", root: project }).ok, false, "第一個結論行（未完成）為準，後面的「通過」不能蓋過");
});

// ── B 發行列：要看「對應 change」欄 ──
test("releaseRowsFor：只在其他欄（備註）提到本 ID 不算；欄位名稱找不到也不退而求其次", () => {
  const t = `# s\n\n## 發行紀錄\n\n${RH}| 2026-10-20 | 整份 | 002-xyz | 見 002-x 的後續 | a → pending | cap-x | 參考 002-x |\n`;
  assert.deepEqual(releaseRowsFor(t, "002-x"), []);
  assert.deepEqual(releaseRowsFor(t, "002-xyz").length, 1);
  const noHeader = "# s\n\n## 發行紀錄\n\n| 日期 | 範圍 | 說明 |\n|---|---|---|\n| 2026-10-20 | 整份 | 002-x |\n";
  assert.deepEqual(releaseRowsFor(noHeader, "002-x"), [], "沒有「對應 change」欄就不算");
  assert.deepEqual(transitionRowsFor(`# s\n\n## 轉換紀錄\n\n| 日期 | 範圍 | 備註 | 目前位置 |\n|---|---|---|---|\n| 1 | 整份 | 002-x | x |\n`, "002-x"), []);
});

// ── B 補記：註記必須對得上本 change 的發行列號 ──
test("hasAnnotation（發行）：註記必須引用本 change 的發行列號；引用別列或不存在的列號不算", () => {
  const t = `# s\n\n## 發行紀錄\n\n${RH}| 2026-10-01 | 「§3」 | 001-a | v | a → p | 不影響有效規格 | |\n| 2026-10-20 | 整份 | 002-x | v | a → p | cap-x | |\n\n> 已發行：2026-10-01，見「發行紀錄」第 1 列\n`;
  const rows = releaseRowNumbers(t, "002-x");
  assert.deepEqual(rows, [2]);
  assert.equal(hasAnnotation(t, "發行", { rows }), false, "只有別的 change（第 1 列）的註記");
  assert.equal(hasAnnotation(t + "\n> 已發行：2026-10-20，見「發行紀錄」第 9 列\n", "發行", { rows }), false, "不存在的列號");
  assert.equal(hasAnnotation(t + "\n> 已發行：2026-10-20，見「發行紀錄」第 2 列\n", "發行", { rows }), true);
});

test("hasAnnotation（取消）：必須提到本 change；別的 change 的取消註記不算", () => {
  const t = "# s\n\n> 已取消：2026-10-22，change 006-other，見「撤回／取消紀錄」\n";
  assert.equal(hasAnnotation(t, "取消", { change: "006-notify" }), false);
  assert.equal(hasAnnotation(t + "\n> 已取消：2026-10-22，change 006-notify，見「撤回／取消紀錄」\n", "取消", { change: "006-notify" }), true);
});

// ── B 補記：目前位置必須是本 change 的封存位置 ──
test("transitionPointsToArchive：指向別的 change 的封存、舊 specs 連結、不是 archive/changes/<本 change> 都不算", () => {
  const row = (loc) => `# s\n\n## 轉換紀錄\n\n${TH}| 2026-10-10 | 整份 | 002-x | ${loc} |\n`;
  assert.equal(transitionPointsToArchive(row("archive/changes/002-x/"), "002-x"), true);
  assert.equal(transitionPointsToArchive(row("`archive/changes/002-x`"), "002-x"), true);
  assert.equal(transitionPointsToArchive(row("archive/changes/003-other/"), "002-x"), false, "別的 change 的封存");
  assert.equal(transitionPointsToArchive(row("archive/changes/002-xyz/"), "002-x"), false, "002-xyz 不是 002-x");
  assert.equal(transitionPointsToArchive(row("specs/002-x/"), "002-x"), false, "舊 specs 連結");
  assert.equal(transitionPointsToArchive(row("docs/proposals/"), "002-x"), false);
});

test("B check：註記列號對錯、位置指向別的 change 時為 resumable；全對才 complete", () => {
  const { ws, base, project } = setup();
  writeWorkPackage(ws, TOOL, "002-x", { baseline: base, delta: ADD2 });
  adopt({ projectRoot: project, change: "002-x" });
  archive({ projectRoot: project, change: "002-x" });
  const mk = ({ loc = "archive/changes/002-x/", note = "第 2 列" } = {}) =>
    `# s\n\n- 狀態：已實作（結案）\n\n## 轉換紀錄\n\n${TH}| 2026-10-10 | 整份 | 002-x | ${loc} |\n\n## 發行紀錄\n\n${RH}| 2026-10-01 | 「§3」 | 001-a | v | a → p | 不影響有效規格 | |\n| 2026-10-20 | 整份 | \`002-x\` | v | a → p | cap-x | |\n\n> 已發行：2026-10-20，見「發行紀錄」${note}\n`;
  write(project, "docs/proposals/s.md", mk());
  assert.equal(check({ change: "002-x", root: project }).state, "complete");
  write(project, "docs/proposals/s.md", mk({ note: "第 1 列" }));
  let r = check({ change: "002-x", root: project });
  assert.equal(r.state, "resumable");
  assert.match(r.resumable.missing.join(), /發行列號/);
  write(project, "docs/proposals/s.md", mk({ loc: "archive/changes/003-other/" }));
  r = check({ change: "002-x", root: project });
  assert.equal(r.state, "resumable");
  assert.match(r.resumable.missing.join(), /未指向 archive\/changes\/002-x/);
});

// ── A 採納路徑邊界 ──
test("A 採納路徑：Change Log 指向 docs/proposals/feat-extra 不得被當成 feat 的採納證據；指向 feat 才是", () => {
  const { ws, base, project } = setup();
  write(project, "docs/proposals/feat/design.md", draft(base, "## 驗證紀錄\n結論：完成\n"));
  write(ws, SPEC, EFFECTIVE.replace(LOG_HEAD, `${LOG_HEAD}| 2026-10-20 | feat-extra | +REQ-CX-002 | 採納 | docs/proposals/feat-extra/design.md |\n`));
  let r = check({ proposal: "feat", root: project });
  assert.equal(r.state, "ready", "feat-extra 的採納列不是 feat 的");
  assert.equal(r.adoption, undefined);
  write(ws, SPEC, EFFECTIVE.replace(LOG_HEAD, `${LOG_HEAD}| 2026-10-20 | feat | +REQ-CX-002 | 採納 | docs/proposals/feat/design.md |\n`));
  r = check({ proposal: "feat", root: project });
  assert.equal(r.state, "resumable", "指向 feat 才是續做證據");
  assert.ok(Array.isArray(r.adoption) && r.adoption.length === 1);
});

test("A 續做：部分已發行的稿，章節註記引用不存在的發行列號 → resumable；引用實際列號 → complete", () => {
  const { ws, base, project } = setup();
  const body = (note) => `# 設計\n\n- 狀態：部分已發行（見發行紀錄）\n- baseline-commit: \`${base}\`\n\n## 驗證紀錄\n結論：完成\n\n## 轉換紀錄\n\n${TH}\n## 發行紀錄\n\n${RH}| 2026-10-20 | 「§3」 | 直接實作 | v | a → p | cap-x | |\n\n> 已發行：2026-10-20，見「發行紀錄」${note}\n\n### 尚未發行（本次標記時）\n- 「§5」：未實作\n`;
  write(ws, SPEC, EFFECTIVE.replace(LOG_HEAD, `${LOG_HEAD}| 2026-10-20 | feat | +REQ-CX-002 | 採納 | docs/proposals/feat/design.md |\n`));
  write(project, "docs/proposals/feat/design.md", body("第 7 列"));
  let r = check({ proposal: "feat", root: project });
  assert.equal(r.state, "resumable");
  assert.match(r.resumable.missing.join(), /發行列號/);
  write(project, "docs/proposals/feat/design.md", body("第 1 列"));
  r = check({ proposal: "feat", root: project });
  assert.equal(r.state, "complete");
});
