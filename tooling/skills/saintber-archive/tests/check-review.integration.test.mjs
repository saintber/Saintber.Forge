// task-7 初審修復的回歸測試：check.mjs 的 problems 優先、驗證結論判定、B 的機械事實、change ID 精確比對、B complete 條件。
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { check } from "../scripts/check.mjs";
import { archive } from "../scripts/archive.mjs";
import { adopt } from "../../../speckit/extension/scripts/adopt.mjs";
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

function setup() {
  const ws = makeWorkspace();
  write(ws, `${TOOL}/AGENTS.md`, "# tool-a\n");
  write(ws, SPEC, EFFECTIVE);
  const base = commitAll(ws, "effective");
  return { ws, base, project: path.join(ws, TOOL) };
}
const draft = ({ status = "已確認", baseline, transition = "" } = {}) => `# 設計

- 狀態：${status}
${baseline ? `- baseline-commit: \`${baseline}\`\n` : ""}
## 本次範圍
- \`src/feature.mjs\`

## 轉換紀錄

| 日期 | 範圍 | 對應 change | 目前位置 |
|---|---|---|---|
${transition}`;
const wp = (ws, change, o) => writeWorkPackage(ws, TOOL, change, o);

test("①A：baseline 缺或驗證紀錄有問題時，即使有效規格已有採納列也不得回 resumable／complete（ok=false）", () => {
  const { ws, project } = setup();
  write(project, "docs/proposals/feat/design.md", draft());
  write(ws, SPEC, EFFECTIVE.replace(LOG_HEAD, `${LOG_HEAD}| 2026-10-20 | feat | +REQ-CX-002 | 採納 | docs/proposals/feat/design.md |\n`));
  const r = check({ proposal: "feat", root: project });
  assert.equal(r.state, "needs-clarification");
  assert.equal(r.ok, false);
  assert.ok(r.problems.length >= 2);
});

test("①A：驗證紀錄寫 Not Done／未完成／失敗／只有過程 → 不是完成結論；Final Status Done 才算", () => {
  const { base, project } = setup();
  let n = 0;
  for (const body of ["結論：Not Done\n", "結論：未完成\n", "結果：測試失敗\n", "## Final Status\n- Not Done\n", "只有過程\n"]) {
    write(project, `docs/proposals/v${n}/design.md`, draft({ baseline: base }));
    write(project, `docs/proposals/v${n}/verification.md`, body);
    const r = check({ proposal: `v${n}`, root: project });
    assert.equal(r.ok, false, body);
    assert.ok(r.problems.some((p) => /驗證紀錄/.test(p)), body);
    n++;
  }
  write(project, "docs/proposals/okv/design.md", draft({ baseline: base }));
  write(project, "docs/proposals/okv/verification.md", "## Final Status\n- Done\n");
  assert.equal(check({ proposal: "okv", root: project }).ok, true);
});

test("②B：給 baseline 以來的變更檔與設計外候選；有效規格變更列入 effectiveSpecChanges", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, delta: ADD2 });
  write(project, "specs/002-x/plan.md", "實作在 `src/feature.mjs`\n");
  write(project, "src/feature.mjs", "export {};\n");
  write(project, "src/unplanned.mjs", "export {};\n");
  adopt({ projectRoot: project, change: "002-x" });
  const r = check({ change: "002-x", root: project });
  assert.equal(r.state, "ready");
  assert.ok(r.changed.some((c) => c.file === "src/unplanned.mjs"));
  assert.ok(r.candidates.some((c) => c.path === "src/unplanned.mjs"));
  assert.ok(!r.candidates.some((c) => c.path === "src/feature.mjs"));
  assert.ok(r.effectiveSpecChanges.some((c) => c.file === "docs/specifications/cap-x/spec.md"));
});

test("③change ID 精確比對：002-xyz 的列不得被當成 002-x", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, delta: ADD2 });
  adopt({ projectRoot: project, change: "002-x" });
  archive({ projectRoot: project, change: "002-x" });
  const t = (c) => draft({ status: `已轉為 change \`${c}\``, transition: `| 2026-10-10 | 整份 | ${c} | docs/proposals/ |\n` });
  write(project, "docs/proposals/other.md", t("002-xyz"));
  assert.deepEqual(check({ change: "002-x", root: project }).sources, [], "002-xyz 的稿不是 002-x 的來源");
  write(project, "docs/proposals/mine.md", t("002-x"));
  assert.deepEqual(check({ change: "002-x", root: project }).sources, ["docs/proposals/mine.md"]);
});

test("③B complete 需要發行列、狀態、章節註記與轉換列指向封存；缺任一都是 resumable", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, delta: ADD2 });
  adopt({ projectRoot: project, change: "002-x" });
  archive({ projectRoot: project, change: "002-x" });
  const row = "| 2026-10-20 | 整份 | `002-x` | v | a → pending | cap-x | |";
  const mk = ({ note = true, loc = "archive/changes/002-x/" } = {}) =>
    `# s\n\n- 狀態：已實作（結案）\n\n## 轉換紀錄\n\n| 日期 | 範圍 | 對應 change | 目前位置 |\n|---|---|---|---|\n| 2026-10-10 | 整份 | 002-x | ${loc} |\n\n## 發行紀錄\n\n| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |\n|---|---|---|---|---|---|---|\n${row}\n${note ? "\n> 已發行：2026-10-20，見「發行紀錄」第 1 列\n" : ""}`;
  write(project, "docs/proposals/s.md", mk());
  assert.equal(check({ change: "002-x", root: project }).state, "complete");
  write(project, "docs/proposals/s.md", mk({ note: false }));
  let r = check({ change: "002-x", root: project });
  assert.equal(r.state, "resumable");
  assert.match(r.resumable.missing.join(), /章節註記/);
  write(project, "docs/proposals/s.md", mk({ loc: "docs/proposals/" }));
  r = check({ change: "002-x", root: project });
  assert.equal(r.state, "resumable");
  assert.match(r.resumable.missing.join(), /目前位置/);
});
