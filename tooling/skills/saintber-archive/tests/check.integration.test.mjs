// check.mjs（唯讀機械檢查）與 verifyArchiveReadonly 的整合測試；對應設計 §8.1、§11 的 V1–V10 中可機械驗證的部分。
// 全部在系統暫存目錄的隔離 git repo 內執行。技能「讀檔判斷」的行為不在這裡（見驗證紀錄的行為驗收）。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { check } from "../scripts/check.mjs";
import { archive, verifyArchiveReadonly } from "../scripts/archive.mjs";
import { adopt } from "../../../speckit/extension/scripts/adopt.mjs";
import { makeWorkspace, makeStandalone, write, git, commitAll, writeWorkPackage, snapshotTree, tmpDir, initRepo } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const CHECK = path.join(here, "..", "scripts", "check.mjs");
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

function setup() {
  const ws = makeWorkspace();
  write(ws, `${TOOL}/AGENTS.md`, "# tool-a\n");
  write(ws, SPEC, EFFECTIVE);
  const base = commitAll(ws, "effective");
  return { ws, base, project: path.join(ws, TOOL) };
}

const draft = ({ status = "已確認", baseline, extra = "", transition = "" } = {}) => `# 設計

- 狀態：${status}
${baseline ? `- baseline-commit: \`${baseline}\`\n` : ""}
## 本次範圍
- \`src/feature.mjs\`
- \`docs/specs/\`

## 驗收
結論：完成
${extra}
## 轉換紀錄

| 日期 | 範圍 | 對應 change | 目前位置 |
|---|---|---|---|
${transition}`;

const run = (args, cwd) => spawnSync(process.execPath, [CHECK, ...args], { cwd, encoding: "utf8" });

// ── A：稿件 ──
test("A ready：有 baseline、驗證紀錄；變更檔只列事實，設計外檔案為候選，不影響結論", () => {
  const { ws, base, project } = setup();
  write(project, "docs/proposals/feat/design.md", draft({ baseline: base }));
  write(project, "docs/proposals/feat/verification.md", "# 驗證\n\n結論：通過\n");
  write(project, "src/feature.mjs", "export {};\n");
  write(project, "src/extra.mjs", "export {};\n");
  const before = snapshotTree(ws);
  const r = check({ proposal: "feat", root: project });
  assert.equal(r.mode, "A");
  assert.equal(r.state, "ready");
  assert.equal(r.ok, true);
  assert.ok(r.changed.some((c) => c.file === "src/extra.mjs" && c.kinds.includes("untracked")));
  assert.ok(r.candidates.some((c) => c.path === "src/extra.mjs"), "設計外候選");
  assert.ok(!r.candidates.some((c) => c.path === "src/feature.mjs"));
  assert.ok(r.candidates.some((c) => c.path === "docs/specs"), "設計稿提到但不存在的路徑");
  assert.deepEqual(snapshotTree(ws), before, "唯讀：不新增或刪除任何檔案");
  assert.equal(git(ws, "diff", "--cached", "--name-only").trim(), "", "不 stage");
});

test("A：baseline 缺或不是真實 commit、驗證紀錄缺 → needs-clarification（沒有驗證紀錄就不 archive）", () => {
  const { project } = setup();
  write(project, "docs/proposals/a/design.md", draft());
  let r = check({ proposal: "a", root: project });
  assert.equal(r.state, "needs-clarification");
  assert.ok(r.problems.some((p) => /baseline-commit/.test(p)));
  assert.ok(r.problems.some((p) => /驗證紀錄/.test(p)));
  write(project, "docs/proposals/b/design.md", draft({ baseline: "deadbeefdeadbeef" }));
  write(project, "docs/proposals/b/verification.md", "# 驗證\n只有過程，沒有判定\n");
  r = check({ proposal: "b", root: project });
  assert.ok(r.problems.some((p) => /不是真實的 commit/.test(p)));
  assert.ok(r.problems.some((p) => /沒有明確的完成結論/.test(p)));
  assert.equal(r.ok, false);
});

test("A closed：已實作（結案）且沒有尚未發行項 → 拒絕再標記；部分已發行 → 仍可標記未發行範圍", () => {
  const { base, project } = setup();
  write(project, "docs/proposals/done/design.md", draft({ status: "已實作（結案）", baseline: base }));
  assert.equal(check({ proposal: "done", root: project }).state, "closed");
  const partial = draft({ status: "部分已發行（見發行紀錄）", baseline: base, extra: "\n## 發行紀錄\n\n| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |\n|---|---|---|---|---|---|---|\n| 2026-10-20 | 「§3」 | 直接實作 | v | a → pending | 不影響有效規格 | |\n\n### 尚未發行（本次標記時）\n- 「§5 通知」：未實作\n" });
  write(project, "docs/proposals/part/design.md", partial);
  write(project, "docs/proposals/part/verification.md", "結論：完成\n");
  const r = check({ proposal: "part", root: project });
  assert.notEqual(r.state, "closed");
  assert.equal(r.files[0].unreleased, 1);
});

test("A 續做（V2 的機械面）：有效規格已有指向本稿的列但稿件未標記 → resumable；補齊後 complete", () => {
  const { ws, base, project } = setup();
  write(project, "docs/proposals/feat/design.md", draft({ baseline: base }));
  write(project, "docs/proposals/feat/verification.md", "結論：完成\n");
  write(ws, SPEC, EFFECTIVE.replace("## Change Log\n| Date | Change | Requirements | Summary | Archive |\n|---|---|---|---|---|\n", "## Change Log\n| Date | Change | Requirements | Summary | Archive |\n|---|---|---|---|---|\n| 2026-10-20 | feat | +REQ-CX-002 | 採納 | docs/proposals/feat/design.md |\n"));
  let r = check({ proposal: "feat", root: project });
  assert.equal(r.state, "resumable");
  assert.ok(r.resumable.missing.some((m) => /發行紀錄/.test(m)));
  assert.equal(r.ok, true, "resumable 結束碼 0");
  assert.ok(r.changed.some((c) => c.file === "docs/specifications/cap-x/spec.md"), "有效規格的變更只列事實");
  const full = draft({ status: "已實作（結案）", baseline: base, extra: "\n## 發行紀錄\n\n| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |\n|---|---|---|---|---|---|---|\n| 2026-10-20 | 整份 | feat | v | a → pending | cap-x | |\n\n> 已發行：2026-10-20，見「發行紀錄」第 1 列\n" });
  write(project, "docs/proposals/feat/design.md", full.replace("已實作（結案）", "部分已發行（見發行紀錄）"));
  r = check({ proposal: "feat", root: project });
  assert.equal(r.state, "complete", JSON.stringify(r.resumable));
});

test("A：未採納就沒有採納證據；採納被拒時稿件不被檢查腳本改動（唯讀）", () => {
  const { ws, base, project } = setup();
  write(project, "docs/proposals/feat/design.md", draft({ baseline: base }));
  write(project, "docs/proposals/feat/verification.md", "結論：完成\n");
  const f = path.join(project, "docs/proposals/feat/design.md");
  const before = fs.readFileSync(f, "utf8");
  const r = check({ proposal: "feat", root: project });
  assert.equal(r.adoption, undefined);
  assert.equal(fs.readFileSync(f, "utf8"), before);
  assert.equal(git(ws, "status", "--porcelain", "-uall").includes("design.md"), true, "稿件原本就是未提交；檢查沒有再改它");
});

test("路徑越界：--proposal 指向專案外或含 .. → 拒絕", () => {
  const { ws, project } = setup();
  const outside = tmpDir("hubext-out-");
  write(outside, "x.md", "- 狀態：草稿\n");
  assert.throws(() => check({ proposal: path.relative(project, path.join(outside, "x.md")), root: project }), (e) => e.name === "SafetyError");
  assert.throws(() => check({ proposal: "../escape", root: project }), (e) => ["USAGE", "SafetyError"].includes(e.code) || e.name === "SafetyError");
  void ws;
});

test("symlink／junction 的 topic 目錄 → 拒絕", (t) => {
  const { project } = setup();
  const outside = tmpDir("hubext-out-");
  write(outside, "design.md", "- 狀態：草稿\n");
  fs.mkdirSync(path.join(project, "docs/proposals"), { recursive: true });
  try {
    fs.symlinkSync(outside, path.join(project, "docs/proposals/linked"), "junction");
  } catch (e) {
    return t.skip(`無法建立 junction/symlink：${e.code}`);
  }
  assert.throws(() => check({ proposal: "linked", root: project }), (e) => e.code === "UNSAFE_PATH");
});

// ── 目標解析（§8.1.1） ──
test("A 不要求 .specify/：位於 Hub 內、沒有 .specify 的已登錄 Tool 解析到該 Tool，不向上誤選 Hub，也不建立 .specify", () => {
  const ws = makeWorkspace();
  write(ws, "AGENTS.md", "# hub\n");
  const reg = JSON.parse(fs.readFileSync(path.join(ws, "workspace.json"), "utf8"));
  reg.projects.push({ id: "tool-b", path: "projects/tool-b", status: "incubating" });
  fs.writeFileSync(path.join(ws, "workspace.json"), JSON.stringify(reg));
  write(ws, "projects/tool-b/AGENTS.md", "# tool-b\n");
  write(ws, "projects/tool-b/docs/proposals/p.md", "- 狀態：草稿\n");
  commitAll(ws, "tool-b");
  const r = check({ proposal: "p", root: path.join(ws, "projects/tool-b") });
  assert.equal(r.project, "tool-b");
  assert.equal(r.mode, "A");
  assert.ok(!fs.existsSync(path.join(ws, "projects/tool-b/.specify")), "不建立 .specify");
  assert.ok(!r.files.some((f) => f.file.startsWith("projects/")), "沒有用到 Hub 的稿件路徑");
});

test("standalone A：沒有 workspace.json 與 .specify 也能解析", () => {
  const root = makeStandalone();
  fs.rmSync(path.join(root, ".specify"), { recursive: true });
  write(root, "AGENTS.md", "# standalone\n");
  write(root, "docs/proposals/p.md", "- 狀態：草稿\n");
  initRepo(root);
  commitAll(root, "init");
  const r = check({ proposal: "p", root });
  assert.equal(r.mode, "A");
  assert.equal(r.state, "needs-clarification");
});

test("V6：明確指定 B（--change）但專案沒有 .specify/ → 停止，不當 A 靜默處理", () => {
  const root = makeStandalone();
  fs.rmSync(path.join(root, ".specify"), { recursive: true });
  write(root, "AGENTS.md", "# standalone\n");
  initRepo(root);
  commitAll(root, "init");
  assert.throws(() => check({ change: "002-x", root }), (e) => e.name === "ProjectError");
  const r = run(["--change", "002-x", "--root", root, "--json"], root);
  assert.equal(r.status, 2);
  assert.equal(JSON.parse(r.stdout).ok, false);
});

test("--change 與 --proposal 不能同時給；都沒給也拒絕", () => {
  const { project } = setup();
  assert.throws(() => check({ change: "002-x", proposal: "p", root: project }), (e) => e.code === "USAGE");
  assert.throws(() => check({ root: project }), (e) => e.code === "USAGE");
});

// ── B：工作包與封存 ──
const wp = (ws, change, o) => writeWorkPackage(ws, TOOL, change, o);
const sourceDraft = (change, extra = "", status = `已轉為 change \`${change}\``) => draft({ status, extra, transition: `| 2026-10-10 | 整份 | ${change} | docs/proposals/ |\n` });

test("V1：取消／被取代的工作包無 verification.md、未 Done → ready（豁免驗證與 baseline）；有效規格已記錄則 STATUS_CONFLICT", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, status: "cancelled", verified: false, delta: ADD2 });
  fs.rmSync(path.join(project, "specs/002-x/verification.md"));
  const r = check({ change: "002-x", purpose: "withdrawn", root: project });
  assert.equal(r.state, "ready");
  assert.equal(r.problems.length, 0);
  // 同一個工作包當作 released 就不行
  assert.equal(check({ change: "002-x", root: project }).state, "needs-clarification");
  // 有效規格已記錄本 change → STATUS_CONFLICT
  wp(ws, "003-y", { baseline: base, delta: "### ADDED\n#### REQ-CX-003 Third\nbody\n" });
  adopt({ projectRoot: project, change: "003-y" });
  const c = check({ change: "003-y", purpose: "withdrawn", root: project });
  assert.equal(c.state, "needs-clarification");
  assert.equal(c.error, "STATUS_CONFLICT");
});

test("V4：工作包含 Not Done 的 Delta → 不可進行（NOT_VERIFIED）", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, verified: false, delta: ADD2 });
  const r = check({ change: "002-x", root: project });
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /NOT_VERIFIED/.test(p)));
});

test("V8：已先 adopt 且 adoptionState 通過 → ready 且回報已採納（不重 adopt）；採納後工作包被改 → needs-clarification", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, delta: ADD2 });
  let r = check({ change: "002-x", root: project });
  assert.equal(r.state, "ready");
  assert.equal(r.adoption.adopted, false);
  adopt({ projectRoot: project, change: "002-x" });
  r = check({ change: "002-x", root: project });
  assert.equal(r.state, "ready");
  assert.equal(r.adoption.adopted, true, "已採納：直接封存，不重 adopt");
  const f = path.join(project, "specs/002-x/spec.md");
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("second body", "TAMPERED"));
  r = check({ change: "002-x", root: project });
  assert.equal(r.state, "needs-clarification");
  assert.ok(r.problems.length > 0);
});

test("V9：沒有任何來源稿 → ready 並標示 noSourceDraft（與 V7 的矛盾情況分流由技能判斷）", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, delta: ADD2 });
  adopt({ projectRoot: project, change: "002-x" });
  const r = check({ change: "002-x", root: project });
  assert.equal(r.noSourceDraft, true);
  assert.deepEqual(r.sources, []);
});

test("V3：封存完成後只更新一份來源稿就中斷 → resumable 且列出缺項；補齊後 complete；封存不被檢查修改", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, delta: ADD2 });
  adopt({ projectRoot: project, change: "002-x" });
  archive({ projectRoot: project, change: "002-x" });
  write(project, "docs/proposals/intent-t/intent.md", sourceDraft("002-x"));
  write(project, "docs/proposals/intent-t/design.md", sourceDraft("002-x"));
  const archiveDir = path.join(project, "archive/changes/002-x");
  const treeBefore = snapshotTree(archiveDir);
  const shaBefore = fs.readFileSync(path.join(archiveDir, "archive.md"), "utf8");
  let r = check({ change: "002-x", root: project });
  assert.equal(r.state, "resumable");
  assert.equal(r.ok, true);
  assert.equal(r.resumable.missing.length >= 2, true, "兩份稿都缺");
  // 只補一份：另一份仍是缺項
  const rel = "| 2026-10-20 | 整份 | `002-x` | v | a → pending | cap-x | |";
  write(project, "docs/proposals/intent-t/intent.md", `# i\n\n- 狀態：已實作（結案）\n\n## 轉換紀錄\n\n| 日期 | 範圍 | 對應 change | 目前位置 |\n|---|---|---|---|\n| 2026-10-10 | 整份 | 002-x | archive/changes/002-x/ |\n\n## 發行紀錄\n\n| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |\n|---|---|---|---|---|---|---|\n${rel}\n\n> 已發行：2026-10-20，見「發行紀錄」第 1 列\n`);
  r = check({ change: "002-x", root: project });
  assert.equal(r.state, "resumable");
  const files = [...new Set(r.resumable.missing.map((m) => m.split("：")[0]))];
  assert.deepEqual(files, ["docs/proposals/intent-t/design.md"], "缺項只來自還沒補記的 design.md，已補的 intent.md 不得出現");
  assert.ok(r.resumable.missing.length >= 2, "design.md 缺多項時逐項列出");
  write(project, "docs/proposals/intent-t/design.md", fs.readFileSync(path.join(project, "docs/proposals/intent-t/intent.md"), "utf8"));
  r = check({ change: "002-x", root: project });
  assert.equal(r.state, "complete");
  assert.deepEqual(snapshotTree(archiveDir), treeBefore);
  assert.equal(fs.readFileSync(path.join(archiveDir, "archive.md"), "utf8"), shaBefore, "封存不被修改");
});

test("V3 的封存層：封存被竄改、或 specs/ 與封存同時存在 → needs-clarification，不處理", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, delta: ADD2 });
  adopt({ projectRoot: project, change: "002-x" });
  archive({ projectRoot: project, change: "002-x" });
  const w = path.join(project, "archive/changes/002-x/work/spec.md");
  fs.appendFileSync(w, "\nTAMPER\n");
  let r = check({ change: "002-x", root: project });
  assert.equal(r.state, "needs-clarification");
  assert.match(r.problems.join(), /完整性驗證失敗/);
  fs.writeFileSync(w, fs.readFileSync(w, "utf8").replace("\nTAMPER\n", ""));
  fs.mkdirSync(path.join(project, "specs/002-x"), { recursive: true });
  r = check({ change: "002-x", root: project });
  assert.match(r.problems.join(), /同時存在/);
});

test("V10 的機械面：取消的封存、來源稿已部分發行但沒有「撤回／取消紀錄」 → resumable 並列缺項；有紀錄 → complete", () => {
  const { ws, base, project } = setup();
  wp(ws, "006-notify", { baseline: base, status: "cancelled", delta: ADD2 });
  archive({ projectRoot: project, change: "006-notify", status: "cancelled" });
  const partialSource = `# 稿\n\n- 狀態：部分已發行（見發行紀錄）\n\n## 轉換紀錄\n\n| 日期 | 範圍 | 對應 change | 目前位置 |\n|---|---|---|---|\n| 2026-10-10 | 「§5 通知」 | 006-notify | archive/changes/006-notify/ |\n\n## 發行紀錄\n\n| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |\n|---|---|---|---|---|---|---|\n| 2026-10-01 | 「§3」 | 直接實作 | v | a → pending | 不影響有效規格 | |\n`;
  write(project, "docs/proposals/mixed.md", partialSource);
  let r = check({ change: "006-notify", root: project });
  assert.equal(r.state, "resumable");
  assert.match(r.resumable.missing.join(), /撤回／取消紀錄/);
  assert.equal(r.archiveStatus, "cancelled");
  write(project, "docs/proposals/mixed.md", partialSource + "\n> 已取消：2026-10-22，change 006-notify，見「撤回／取消紀錄」\n\n## 撤回／取消紀錄\n\n| 日期 | 被取消範圍 | 對應 change | 原因 | 封存位置 | 取代者 |\n|---|---|---|---|---|---|\n| 2026-10-22 | 「§5 通知」 | `006-notify` | 需求取消 | `archive/changes/006-notify/` | — |\n");
  r = check({ change: "006-notify", root: project });
  assert.equal(r.state, "complete");
});

test("舊封存（含 Manifest）仍通過唯讀驗證；沒有 Manifest 的封存被拒絕", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, status: "cancelled", delta: ADD2 });
  archive({ projectRoot: project, change: "002-x", status: "cancelled" });
  const dir = path.join(project, "archive/changes/002-x");
  assert.deepEqual(verifyArchiveReadonly(dir, { change: "002-x", status: "cancelled" }), []);
  fs.writeFileSync(path.join(dir, "archive.md"), "# Archive Record: 002-x\n\n| 項目 | 內容 |\n|---|---|\n| 狀態 | `cancelled` |\n");
  assert.ok(verifyArchiveReadonly(dir, { change: "002-x", status: "cancelled" }).length > 0);
  assert.ok(verifyArchiveReadonly(path.join(project, "archive/changes/nope"), {}).length > 0);
});

test("verifyArchiveReadonly 與 archive() 內部驗證逐案一致，且呼叫後目標與來源不變", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, status: "cancelled", delta: ADD2 });
  write(ws, `${TOOL}/docs/intent/002-x/intent.md`, "# intent\n");
  archive({ projectRoot: project, change: "002-x", status: "cancelled" });
  const dir = path.join(project, "archive/changes/002-x");
  const retry = () => { try { archive({ projectRoot: project, change: "002-x", status: "cancelled" }); return "ok"; } catch (e) { return e.code; } };
  const cases = [
    ["完整", () => {}, "ok", true],
    ["inputs 被刪", () => fs.rmSync(path.join(dir, "inputs/intent.md")), "TARGET_INCOMPLETE", false],
    ["復原後再多一個檔案", () => { fs.writeFileSync(path.join(dir, "inputs/intent.md"), "# intent\n"); fs.writeFileSync(path.join(dir, "work/extra.md"), "x"); }, "TARGET_INCOMPLETE", false],
  ];
  for (const [name, mutate, code, clean] of cases) {
    mutate();
    const before = snapshotTree(dir);
    const hashes = before.map((f) => fs.readFileSync(path.join(dir, f), "utf8"));
    const problems = verifyArchiveReadonly(dir, { change: "002-x", status: "cancelled" });
    assert.equal(problems.length === 0, clean, name);
    assert.equal(retry(), code, name);
    assert.deepEqual(snapshotTree(dir), before, `${name}：不改動目標`);
    assert.deepEqual(before.map((f) => fs.readFileSync(path.join(dir, f), "utf8")), hashes);
  }
});

test("CLI：結束碼 0／2 與 --json 形狀（ok、mode、state、problems、candidates）", () => {
  const { ws, base, project } = setup();
  write(project, "docs/proposals/feat/design.md", draft({ baseline: base }));
  write(project, "docs/proposals/feat/verification.md", "結論：完成\n");
  let r = run(["--proposal", "feat", "--root", project, "--json"], project);
  assert.equal(r.status, 0);
  const j = JSON.parse(r.stdout);
  assert.deepEqual(["ok", "mode", "state", "problems", "candidates"].filter((k) => !(k in j)), []);
  write(project, "docs/proposals/done.md", draft({ status: "已實作（結案）" }));
  r = run(["--proposal", "done", "--root", project, "--json"], project);
  assert.equal(r.status, 2);
  assert.equal(JSON.parse(r.stdout).state, "closed");
  r = run(["--proposal", "nope", "--root", project, "--json"], project);
  assert.equal(r.status, 2);
  r = run(["--bogus"], project);
  assert.equal(r.status, 2);
  void ws;
});
