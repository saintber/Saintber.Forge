// G4：A 的既有發行列範圍（冪等鍵）與 changed／candidates 的範圍限縮（設計 §4 步驟 4、§5.1、§8.1）。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { check, releaseScopes } from "../scripts/check.mjs";
import { makeWorkspace, write, commitAll } from "./helpers.mjs";

const TOOL = "projects/tool-a";

function setup() {
  const ws = makeWorkspace();
  write(ws, `${TOOL}/AGENTS.md`, "# tool-a\n");
  const base = commitAll(ws, "base");
  return { ws, base, project: path.join(ws, TOOL) };
}

const RELEASE_HEAD = "## 發行紀錄\n\n| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |\n|---|---|---|---|---|---|---|\n";
const draft = ({ status = "已確認", baseline, scope = "- `src/mine.mjs`\n", release = "" } = {}) => `# 設計

- 狀態：${status}
${baseline ? `- baseline-commit: \`${baseline}\`\n` : ""}
## 本次範圍
${scope}
## 驗證紀錄
結論：完成

## 轉換紀錄

| 日期 | 範圍 | 對應 change | 目前位置 |
|---|---|---|---|
${release}`;

test("冪等：check 輸出既有發行列的範圍與對應，可供比對；再標記同一範圍時技能據此不重複追加", () => {
  const { base, project } = setup();
  const rel = `${RELEASE_HEAD}| 2026-10-20 | 「§3 佇列上限」「§4 重試」 | 直接實作 | v | a → pending | 不影響有效規格 | |\n| 2026-10-21 | 「§6 逾時」 | 直接實作 | v | a → pending | 不影響有效規格 | |\n\n### 尚未發行（本次標記時）\n- 「§5 通知」：未實作\n`;
  write(project, "docs/proposals/feat/design.md", draft({ status: "部分已發行（見發行紀錄）", baseline: base, release: `\n${rel}` }));
  write(project, "src/mine.mjs", "export {};\n");
  const r = check({ proposal: "feat", root: project });
  assert.notEqual(r.state, "closed");
  assert.deepEqual(r.files[0].releases, [
    { scope: "「§3 佇列上限」「§4 重試」", change: "直接實作" },
    { scope: "「§6 逾時」", change: "直接實作" },
  ]);
  assert.equal(r.files[0].unreleased, 1);
});

test("冪等：沒有發行紀錄的稿 releases 為空；releaseScopes 略過表頭與分隔列、不被 fence 內的表格干擾", () => {
  assert.deepEqual(releaseScopes("# x\n\n## 發行紀錄\n\n| 日期 | 已發行範圍 | a |\n|---|---|---|\n"), []);
  assert.deepEqual(releaseScopes("# x\n\n```md\n## 發行紀錄\n| 2026-01-01 | 假的 | x |\n```\n"), []);
  const { base, project } = setup();
  write(project, "docs/proposals/f/design.md", draft({ baseline: base }));
  write(project, "src/mine.mjs", "export {};\n");
  assert.deepEqual(check({ proposal: "f", root: project }).files[0].releases, []);
});

test("限縮不誤報：同專案另一份進行中稿件的檔案與其提及路徑涵蓋的檔案，不列為本稿的設計外候選，但記在 outOfScope（不默默丟棄）", () => {
  const { base, project } = setup();
  write(project, "docs/proposals/feat/design.md", draft({ baseline: base }));
  write(project, "docs/proposals/feat/verification.md", "結論：完成\n");
  write(project, "docs/proposals/other/design.md", "# 別的\n\n- 狀態：實作中\n\n## 本次範圍\n- `src/other/`\n");
  write(project, "src/mine.mjs", "export {};\n");
  write(project, "src/other/a.mjs", "export {};\n");
  const r = check({ proposal: "feat", root: project });
  assert.ok(!r.candidates.some((c) => c.path === "src/other/a.mjs"), "別稿的檔案不誤報");
  assert.ok(!r.candidates.some((c) => c.path === "docs/proposals/other/design.md"));
  assert.ok(r.outOfScope.some((o) => o.file === "src/other/a.mjs" && /其他稿件/.test(o.reason)));
  assert.ok(r.outOfScope.some((o) => o.file === "docs/proposals/other/design.md"));
  assert.ok(r.changed.some((c) => c.file === "src/other/a.mjs"), "changed 保留完整事實");
});

test("限縮不漏報：既沒被本稿也沒被任何其他稿提及的變更檔，仍是設計外候選；本稿自己的檔案不被排除", () => {
  const { base, project } = setup();
  write(project, "docs/proposals/feat/design.md", draft({ baseline: base }));
  write(project, "docs/proposals/feat/verification.md", "結論：完成\n");
  write(project, "docs/proposals/other/design.md", "# 別的\n\n- 狀態：實作中\n\n## 本次範圍\n- `src/other/`\n");
  write(project, "src/mine.mjs", "export {};\n");
  write(project, "src/other/a.mjs", "export {};\n");
  write(project, "src/stray.mjs", "export {};\n");
  const r = check({ proposal: "feat", root: project });
  assert.ok(r.candidates.some((c) => c.path === "src/stray.mjs"), "真正的設計外檔案不能被限縮吃掉");
  assert.ok(!r.outOfScope.some((o) => o.file === "src/stray.mjs"));
  assert.ok(!r.candidates.some((c) => c.path === "src/mine.mjs"));
  assert.ok(r.changed.some((c) => c.file === "docs/proposals/feat/design.md"), "本稿自己的檔案留在 changed");
  assert.ok(!r.outOfScope.some((o) => o.file.startsWith("docs/proposals/feat/")));
});

test("限縮不漏報：其他稿提及路徑只涵蓋它自己的子路徑，不會把不相關檔案一起吃掉", () => {
  const { base, project } = setup();
  write(project, "docs/proposals/feat/design.md", draft({ baseline: base }));
  write(project, "docs/proposals/feat/verification.md", "結論：完成\n");
  write(project, "docs/proposals/other/design.md", "# 別的\n\n- 狀態：實作中\n\n## 本次範圍\n- `src/other/`\n");
  write(project, "src/other-lookalike/b.mjs", "export {};\n");
  const r = check({ proposal: "feat", root: project });
  assert.ok(r.candidates.some((c) => c.path === "src/other-lookalike/b.mjs"), "src/other/ 不涵蓋 src/other-lookalike/");
  void fs;
});
