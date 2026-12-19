// IMPL-R5：設計 §8.1.2——已知拒絕（closed／needs-clarification／檢查未通過）的 --json 輸出一律含 error 與 message，
// 結束碼 2；可進行的結果（ready／resumable／complete）結束碼 0 且沒有 error。以 CLI 實際執行驗證。
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { makeWorkspace, write, commitAll, writeWorkPackage } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const CHECK = path.join(here, "..", "scripts", "check.mjs");
const TOOL = "projects/tool-a";

function setup() {
  const ws = makeWorkspace();
  write(ws, `${TOOL}/AGENTS.md`, "# tool-a\n");
  const base = commitAll(ws, "base");
  return { ws, base, project: path.join(ws, TOOL) };
}
const run = (cwd, ...args) => {
  const r = spawnSync(process.execPath, [CHECK, ...args, "--json"], { cwd, encoding: "utf8" });
  return { code: r.status, json: JSON.parse(r.stdout) };
};
const draft = (status, base, verification = "## 驗證紀錄\n結論：完成\n") =>
  `# 設計\n\n- 狀態：${status}\n${base ? `- baseline-commit: \`${base}\`\n` : ""}\n${verification}\n## 轉換紀錄\n\n| 日期 | 範圍 | 對應 change | 目前位置 |\n|---|---|---|---|\n`;

function assertRefusal(r, error) {
  assert.equal(r.code, 2);
  assert.equal(r.json.ok, false);
  assert.equal(typeof r.json.error, "string");
  assert.ok(r.json.error.length > 0);
  assert.equal(typeof r.json.message, "string");
  assert.ok(r.json.message.length > 0);
  if (error) assert.equal(r.json.error, error);
}

test("closed：已整份結案 → 結束碼 2、error=CLOSED、message 非空", () => {
  const { base, project } = setup();
  write(project, "docs/proposals/done/design.md", draft("已實作（結案）", base));
  const r = run(project, "--proposal", "done");
  assertRefusal(r, "CLOSED");
  assert.equal(r.json.state, "closed");
});

test("缺稿：找不到稿件 → needs-clarification、error=NO_PROPOSAL", () => {
  const { project } = setup();
  const r = run(project, "--proposal", "nope");
  assertRefusal(r, "NO_PROPOSAL");
  assert.equal(r.json.state, "needs-clarification");
  assert.match(r.json.message, /nope/);
});

test("NOT_VERIFIED：A 驗證結論不是完成、B 工作包 Not Done → error=NOT_VERIFIED，message 含原因", () => {
  const { ws, base, project } = setup();
  write(project, "docs/proposals/a/design.md", draft("已確認", base, "## 驗證紀錄\n\n## Final Status\n- Not Done\n"));
  const a = run(project, "--proposal", "a");
  assertRefusal(a, "NOT_VERIFIED");
  assert.match(a.json.message, /結論不是完成/);
  writeWorkPackage(ws, TOOL, "002-x", { baseline: base, verified: false, delta: "### ADDED\n#### REQ-CX-002 Second\nbody\n" });
  commitAll(ws, "wp");
  const b = run(project, "--change", "002-x");
  assertRefusal(b, "NOT_VERIFIED");
  assert.match(b.json.message, /Not Done/);
});

test("缺 baseline：error=NO_BASELINE；baseline 不是真實 commit：error=BASELINE_INVALID", () => {
  const { project } = setup();
  write(project, "docs/proposals/nb/design.md", draft("已確認", null));
  assertRefusal(run(project, "--proposal", "nb"), "NO_BASELINE");
  write(project, "docs/proposals/bi/design.md", draft("已確認", "deadbeefdeadbeef"));
  assertRefusal(run(project, "--proposal", "bi"), "BASELINE_INVALID");
});

test("B：沒有工作包也沒有封存 → NO_CHANGE；STATUS_CONFLICT 沿用既有代碼", () => {
  const { project } = setup();
  assertRefusal(run(project, "--change", "009-none"), "NO_CHANGE");
});

test("例外路徑（無專案、參數錯誤）維持原本的 error／message／結束碼 2", () => {
  const { project } = setup();
  const r = run(project, "--proposal", "x", "--purpose", "bogus");
  assertRefusal(r, "USAGE");
});

test("可進行的結果（ready）結束碼 0，且沒有 error／message", () => {
  const { base, project } = setup();
  write(project, "docs/proposals/ok/design.md", draft("已確認", base));
  const r = run(project, "--proposal", "ok");
  assert.equal(r.code, 0);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.state, "ready");
  assert.ok(!("error" in r.json));
  assert.ok(!("message" in r.json));
});

test("STATUS_CONFLICT：取消用途但有效規格已記錄本 change → error=STATUS_CONFLICT、message 非空", () => {
  const ws = makeWorkspace();
  write(ws, `${TOOL}/AGENTS.md`, "# tool-a\n");
  write(ws, `${TOOL}/docs/specifications/cap-x/spec.md`, "---\ncapability: cap-x\nowner: tool-a\nstatus: active\n---\n\n# Cap X\n\n## Requirements\n\n### REQ-CX-001 First\nbody\n\n## Change Log\n| Date | Change | Requirements | Summary | Archive | Snapshot |\n|---|---|---|---|---|---|\n| 2026-01-01 | 002-x | +REQ-CX-001 | init | archive/changes/002-x | abcdef0123456789 |\n");
  const base = commitAll(ws, "base");
  const project = path.join(ws, TOOL);
  writeWorkPackage(ws, TOOL, "002-x", { baseline: base, delta: "### ADDED\n#### REQ-CX-001 First\nbody\n" });
  commitAll(ws, "wp");
  const r = run(project, "--change", "002-x", "--purpose", "withdrawn");
  assertRefusal(r, "STATUS_CONFLICT");
});
