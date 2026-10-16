// 從 hub 擴充的 hardening 測試按案例搬來的 archive 相關案例（只改 import 路徑；案例內容不變）。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { adopt } from "../../../speckit/extension/scripts/adopt.mjs";
import { archive } from "../scripts/archive.mjs";
import { makeWorkspace, write, git, commitAll, writeWorkPackage, tmpDir } from "./helpers.mjs";

const TOOL = "projects/tool-a";
const SPEC = `${TOOL}/docs/specifications/cap-x/spec.md`;
const INDEX = `${TOOL}/docs/specifications/README.md`;

const EFFECTIVE = `---
capability: cap-x
owner: tool-a
status: active
last-adopted: 001-first
---

# Cap X

## Requirements

### REQ-CX-001 First
first body

\`\`\`md
### REQ-CX-009 Fenced（只是範例文字，不是 requirement）
example
\`\`\`

## Change Log
| Date | Change | Requirements | Summary | Archive |
|---|---|---|---|---|
| 2026-01-01 | 001-first | +REQ-CX-001 | init | archive/changes/001-first |
`;

const ADD2 = "### ADDED\n#### REQ-CX-002 Second\nsecond body\n";

function setup({ index } = {}) {
  const ws = makeWorkspace();
  write(ws, SPEC, EFFECTIVE);
  if (index !== undefined) write(ws, INDEX, index);
  const base = commitAll(ws, "effective");
  return { ws, base, project: path.join(ws, TOOL) };
}
const wp = (ws, change, o) => writeWorkPackage(ws, TOOL, change, o);
const code = (c) => (e) => e.code === c;

// ── R10：adopt 之後內容被改動 ──
test("R10：adopt 後工作包的 Delta 內文被改動 → archive 拒絕（snapshot 不符，視為未採納）", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, delta: ADD2 });
  adopt({ projectRoot: project, change: "002-x" });
  const f = path.join(project, "specs/002-x/spec.md");
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("second body", "TAMPERED body"));
  assert.throws(() => archive({ projectRoot: project, change: "002-x" }), code("NOT_ADOPTED"));
  assert.ok(fs.existsSync(path.join(project, "specs/002-x")), "工作包不動");
});

test("R11：docs/intent/<change> 是指向專案外的 junction → archive 拒絕且不刪外部檔案", (t) => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, status: "cancelled", delta: ADD2 });
  const outside = tmpDir("hubext-out-");
  write(outside, "keep.md", "外部檔案");
  fs.mkdirSync(path.join(project, "docs/intent"), { recursive: true });
  try {
    fs.symlinkSync(outside, path.join(project, "docs/intent/002-x"), "junction");
  } catch (e) {
    return t.skip(`無法建立 junction/symlink：${e.code}`);
  }
  assert.throws(() => archive({ projectRoot: project, change: "002-x", status: "cancelled" }), code("UNSAFE_PATH"));
  assert.ok(fs.existsSync(path.join(outside, "keep.md")), "外部檔案完好");
  assert.ok(fs.existsSync(path.join(project, "specs/002-x/spec.md")), "工作包不動");
});


// ── R11：archive 重試與部分失敗 ──
function archivedThenSourceBack() {
  const s = setup();
  wp(s.ws, "002-x", { baseline: s.base, delta: ADD2 });
  write(s.ws, `${TOOL}/docs/intent/002-x/intent.md`, "# intent\n");
  adopt({ projectRoot: s.project, change: "002-x" });
  archive({ projectRoot: s.project, change: "002-x" });
  return s;
}

test("R11：封存完成後來源又出現 → 不重複封存、不默默刪除（SOURCE_NOT_REMOVED）", () => {
  const { ws, base, project } = archivedThenSourceBack();
  wp(ws, "002-x", { baseline: base, delta: ADD2 });
  write(ws, `${TOOL}/docs/intent/002-x/intent.md`, "# intent\n");
  const a = fs.readFileSync(path.join(project, "archive/changes/002-x/work/spec.md"), "utf8");
  fs.writeFileSync(path.join(project, "specs/002-x/spec.md"), a); // 與封存相同
  assert.throws(() => archive({ projectRoot: project, change: "002-x" }), (e) => ["SOURCE_NOT_REMOVED", "TARGET_DIFFERS"].includes(e.code));
  assert.ok(fs.existsSync(path.join(project, "specs/002-x/spec.md")), "來源不被默默刪除");
});

test("R11：重試時封存的 inputs 與來源不同 → TARGET_DIFFERS，不覆蓋", () => {
  const { ws, base, project } = archivedThenSourceBack();
  const aw = fs.readFileSync(path.join(project, "archive/changes/002-x/work/spec.md"), "utf8");
  write(ws, `${TOOL}/specs/002-x/spec.md`, aw);
  write(ws, `${TOOL}/docs/intent/002-x/intent.md`, "# 不同的 intent\n");
  assert.throws(() => archive({ projectRoot: project, change: "002-x" }), code("TARGET_DIFFERS"));
  assert.equal(fs.readFileSync(path.join(project, "archive/changes/002-x/inputs/intent.md"), "utf8"), "# intent\n");
});

test("R11：feature.json 指向 specs/002-xyz 時，封存 002-x 不得清掉它（精確比對）", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, status: "cancelled", delta: ADD2 });
  write(project, ".specify/feature.json", JSON.stringify({ feature_directory: "specs/002-xyz" }));
  const r = archive({ projectRoot: project, change: "002-x", status: "cancelled" });
  assert.equal(r.clearedContext, false);
  assert.ok(fs.existsSync(path.join(project, ".specify/feature.json")));
});

test("R11：寫入封存之後、刪除之前來源被修改 → SOURCE_CHANGED，修改保留、封存移除", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, status: "cancelled", delta: ADD2 });
  const src = path.join(project, "specs/002-x/spec.md");
  assert.throws(
    () => archive({ projectRoot: project, change: "002-x", status: "cancelled", faultInjection: (p) => { if (p === "after-copy") fs.appendFileSync(src, "\n使用者在封存期間的新修改\n"); } }),
    code("SOURCE_CHANGED"),
  );
  assert.match(fs.readFileSync(src, "utf8"), /使用者在封存期間的新修改/);
  assert.ok(!fs.existsSync(path.join(project, "archive/changes/002-x")), "本次建立的封存被移除");
  assert.ok(!fs.existsSync(path.join(project, ".specify/tmp/archive-002-x")), "暫存區清掉");
});

test("R11：部分刪除後失敗 → 已刪除的來源檔案從快照還原", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, status: "cancelled", delta: ADD2 });
  write(ws, `${TOOL}/specs/002-x/plan.md`, "# plan\n");
  write(ws, `${TOOL}/specs/002-x/tasks.md`, "# tasks\n");
  let n = 0;
  assert.throws(
    () => archive({ projectRoot: project, change: "002-x", status: "cancelled", faultInjection: (p) => { if (p === "after-remove-file" && ++n === 2) throw new Error("boom"); } }),
    code("APPLY_FAILED"),
  );
  for (const f of ["spec.md", "plan.md", "tasks.md", "verification.md"]) {
    assert.ok(fs.existsSync(path.join(project, "specs/002-x", f)), `${f} 已還原`);
  }
  assert.ok(!fs.existsSync(path.join(project, "archive/changes/002-x")));
});

test("R11：活動上下文無法清除／解析 → 封存成功但回報 warning，不假裝成功", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, status: "cancelled", delta: ADD2 });
  write(project, ".specify/feature.json", "{ not json");
  const r = archive({ projectRoot: project, change: "002-x", status: "cancelled" });
  assert.equal(r.ok, true);
  assert.equal(r.clearedContext, false);
  assert.match(r.warning, /feature\.json/);
});


// ── R13：重試時驗證完整快照（manifest）──
function cancelledArchive() {
  const s = setup();
  wp(s.ws, "002-retry", { baseline: s.base, status: "cancelled", delta: ADD2 });
  write(s.ws, `${TOOL}/docs/intent/002-retry/intent.md`, "# intent\n");
  write(s.ws, `${TOOL}/specs/002-retry/plan.md`, "# plan\n");
  const r = archive({ projectRoot: s.project, change: "002-retry", status: "cancelled", date: "2026-10-07" });
  assert.equal(r.ok, true);
  return { ...s, dir: path.join(s.project, "archive/changes/002-retry") };
}
const retry = (p) => archive({ projectRoot: p, change: "002-retry", status: "cancelled", date: "2026-10-07" });

test("R13：完整封存重試 → alreadyArchived（基準）", () => {
  const { project } = cancelledArchive();
  assert.equal(retry(project).alreadyArchived, true);
});

test("R13：封存後 inputs/intent.md 被刪 → 重試拒絕，不宣稱已完成（Codex 探針）", () => {
  const { project, dir } = cancelledArchive();
  fs.rmSync(path.join(dir, "inputs/intent.md"));
  assert.throws(() => retry(project), (e) => e.code === "TARGET_INCOMPLETE" && /缺檔：inputs\/intent\.md/.test(e.message));
});

test("R13：work/ 的非 spec 檔被刪 → 拒絕", () => {
  const { project, dir } = cancelledArchive();
  fs.rmSync(path.join(dir, "work/plan.md"));
  assert.throws(() => retry(project), (e) => e.code === "TARGET_INCOMPLETE");
});

test("R13：封存內多出檔案 → 拒絕", () => {
  const { project, dir } = cancelledArchive();
  fs.writeFileSync(path.join(dir, "work/extra.md"), "x");
  assert.throws(() => retry(project), (e) => e.code === "TARGET_INCOMPLETE" && /多出/.test(e.message));
});

test("R13：封存內檔案內容被改 → 拒絕", () => {
  const { project, dir } = cancelledArchive();
  fs.appendFileSync(path.join(dir, "work/spec.md"), "\n竄改\n");
  assert.throws(() => retry(project), (e) => e.code === "TARGET_INCOMPLETE" && /內容被改/.test(e.message));
});

test("R13：archive.md 的 metadata（baseline / 日期）被改 → 拒絕", () => {
  const { project, dir } = cancelledArchive();
  const f = path.join(dir, "archive.md");
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("2026-10-07", "1999-01-01"));
  assert.throws(() => retry(project), (e) => e.code === "TARGET_INCOMPLETE" && /metadata/.test(e.message));
});

test("R13：沒有 Manifest 的封存（手寫或舊格式）→ 不視為已完成", () => {
  const { project, dir } = cancelledArchive();
  const f = path.join(dir, "archive.md");
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").split("## Manifest")[0]);
  assert.throws(() => retry(project), code("TARGET_INCOMPLETE"));
});


// ── R13：回復不覆蓋並行新增；封存身份驗證 ──
test("R13：回復時來源位置被外部重建為新內容 → 保留新內容、保留暫存快照、ROLLBACK_INCOMPLETE（Codex 探針）", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, status: "cancelled", delta: ADD2 });
  write(ws, `${TOOL}/specs/002-x/plan.md`, "# plan\n");
  // listFiles 依字母排序：plan.md 先被刪 → 在它被刪之後重建它，再於下一個檔案之後失敗
  const specFile = path.join(project, "specs/002-x/plan.md");
  let n = 0;
  assert.throws(
    () => archive({ projectRoot: project, change: "002-x", status: "cancelled", faultInjection: (p) => {
      if (p !== "after-remove-file") return;
      n++;
      if (n === 1) fs.writeFileSync(specFile, "NEW USER CONTENT"); // 剛刪掉的檔案被使用者重建
      if (n === 2) throw new Error("boom");
    } }),
    code("ROLLBACK_INCOMPLETE"),
  );
  assert.equal(fs.readFileSync(specFile, "utf8"), "NEW USER CONTENT", "新內容不得被舊快照覆蓋");
  assert.ok(fs.existsSync(path.join(project, ".specify/tmp/archive-002-x/work/spec.md")), "完整快照保留供手動還原");
});

test("R13：把合法封存複製成另一個 change 的目錄 → 以該 change 重試被拒絕（身份不符）", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-retry", { baseline: base, status: "cancelled", delta: ADD2 });
  archive({ projectRoot: project, change: "002-retry", status: "cancelled", date: "2026-10-07" });
  fs.cpSync(path.join(project, "archive/changes/002-retry"), path.join(project, "archive/changes/003-other"), { recursive: true });
  assert.throws(
    () => archive({ projectRoot: project, change: "003-other", status: "cancelled" }),
    (e) => e.code === "TARGET_INCOMPLETE" && /不是 003-other/.test(e.message),
  );
});

test("R13：寫入後的封存驗證不過 → 停止刪除來源，來源完好、封存被移除", () => {
  const { ws, base, project } = setup();
  wp(ws, "002-x", { baseline: base, status: "cancelled", delta: ADD2 });
  const target = path.join(project, "archive/changes/002-x");
  assert.throws(
    () => archive({ projectRoot: project, change: "002-x", status: "cancelled", faultInjection: (p) => {
      if (p === "after-copy") fs.rmSync(path.join(target, "work/verification.md")); // 寫入後封存缺檔
    } }),
    (e) => ["VERIFY_FAILED", "APPLY_FAILED"].includes(e.code),
  );
  assert.ok(fs.existsSync(path.join(project, "specs/002-x/spec.md")), "來源不得被刪");
  assert.ok(!fs.existsSync(target), "不留下無法重試的封存");
});

// ── R11：路徑與 ID 安全（archive 部分；adopt 部分留在 hub 擴充的 hardening 測試）──
test("R11：change ID 含路徑穿越 → archive 拒絕，不碰任何檔案", () => {
  const { ws, project } = setup();
  for (const bad of ["../escape", "..", "002/x", "002-X", "a\\b", ""]) {
    assert.throws(() => archive({ projectRoot: project, change: bad }), (e) => ["INVALID_ID", "USAGE"].includes(e.code), `archive ${bad}`);
  }
  assert.equal(git(ws, "status", "--porcelain").trim(), "");
});
