// V6（AGENTS.md 與設計 r9）：明確指定 B 時，專案邊界必須是「已確認的目標專案自己」，不得因該 Tool 沒有 .specify
// 而向上解析到父 Hub 的 .specify（即使 Hub 剛好有同名 change）。以 Hub／Tool fixture 驗證，並確認不建立 .specify。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { check } from "../scripts/check.mjs";
import { resolveTarget } from "../scripts/lib/target.mjs";
import { makeWorkspace, write, commitAll, writeWorkPackage, snapshotTree } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const CHECK = path.join(here, "..", "scripts", "check.mjs");

/** Hub（有 .specify，有 specs/002-x）＋已登錄但沒有 .specify 的 tool-b。 */
function hubWithBareTool() {
  const ws = makeWorkspace(); // 已含 Hub 的 .specify 與登錄的 tool-a
  const reg = JSON.parse(fs.readFileSync(path.join(ws, "workspace.json"), "utf8"));
  reg.projects.push({ id: "tool-b", path: "projects/tool-b", status: "incubating" });
  fs.writeFileSync(path.join(ws, "workspace.json"), JSON.stringify(reg));
  write(ws, "AGENTS.md", "# hub\n");
  write(ws, "projects/tool-b/AGENTS.md", "# tool-b\n");
  write(ws, "projects/tool-b/docs/governance/policy/README.md", "# p\n");
  const base = commitAll(ws, "base");
  // Hub 自己有同名 change，這是會被誤選的誘餌
  writeWorkPackage(ws, ".", "002-x", { baseline: base, status: "cancelled", verified: false, delta: "### ADDED\n#### REQ-CX-002 Second\nbody\n" });
  commitAll(ws, "hub change");
  return { ws, tool: path.join(ws, "projects/tool-b") };
}

test("V6 Hub 內 Tool：--root 指向無 .specify 的已登錄 Tool，Hub 有同名 change → 必須停止，不能解析到 hub", () => {
  const { ws, tool } = hubWithBareTool();
  assert.ok(fs.existsSync(path.join(ws, "specs/002-x")), "前提：Hub 有 002-x");
  assert.ok(!fs.existsSync(path.join(tool, ".specify")), "前提：Tool 沒有 .specify");
  assert.throws(() => resolveTarget({ change: "002-x", root: tool }), (e) => e.name === "ProjectError" && e.code === "PROJECT_INVALID");
  assert.throws(() => check({ change: "002-x", purpose: "withdrawn", root: tool }), (e) => e.code === "PROJECT_INVALID");
});

test("V6 CLI：結束碼 2、error=PROJECT_INVALID，輸出不含 project=hub 或 ready", () => {
  const { tool } = hubWithBareTool();
  const r = spawnSync(process.execPath, [CHECK, "--change", "002-x", "--purpose", "withdrawn", "--root", tool, "--json"], { cwd: tool, encoding: "utf8" });
  assert.equal(r.status, 2);
  const j = JSON.parse(r.stdout);
  assert.equal(j.ok, false);
  assert.equal(j.error, "PROJECT_INVALID");
  assert.ok(typeof j.message === "string" && j.message.length > 0);
  assert.doesNotMatch(r.stdout, /"project":\s*"hub"|"state":\s*"ready"/);
});

test("V6：停止時不建立任何檔案（Tool 沒有 .specify、Hub 內容不變）", () => {
  const { ws, tool } = hubWithBareTool();
  const before = snapshotTree(ws);
  assert.throws(() => check({ change: "002-x", root: tool }));
  assert.deepEqual(snapshotTree(ws), before);
  assert.ok(!fs.existsSync(path.join(tool, ".specify")));
});

test("V6：Tool 有自己的 .specify 時正常解析到該 Tool（不是 Hub）；從 Hub 根指定 --project 仍可用", () => {
  const { ws, tool } = hubWithBareTool();
  write(tool, ".specify/memory/constitution.md", "# c\n");
  commitAll(ws, "tool-b specify");
  const t = resolveTarget({ change: "003-y", root: tool });
  assert.equal(t.projectId, "tool-b");
  assert.equal(path.resolve(t.projectRoot), path.resolve(tool));
  const fromHub = resolveTarget({ change: "003-y", root: ws, project: "tool-b" });
  assert.equal(fromHub.projectId, "tool-b");
});

test("V6：從 Hub 根（Hub 自己有 .specify）指定 B 仍解析到 Hub；--project 指向無 .specify 的 Tool 則停止", () => {
  const { ws } = hubWithBareTool();
  assert.equal(resolveTarget({ change: "002-x", root: ws }).projectId, "hub");
  assert.throws(() => resolveTarget({ change: "002-x", root: ws, project: "tool-b" }), (e) => e.code === "PROJECT_INVALID");
});

test("V6 archive.mjs CLI：同樣不得向上解析到 Hub——Hub 的 002-x 必須原封不動，Tool 沒有 .specify 就停止", () => {
  const { ws, tool } = hubWithBareTool();
  const ARCHIVE = path.join(here, "..", "scripts", "archive.mjs");
  const before = snapshotTree(ws);
  const r = spawnSync(process.execPath, [ARCHIVE, "--change", "002-x", "--status", "cancelled", "--root", tool, "--json"], { cwd: tool, encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.equal(JSON.parse(r.stdout).error, "PROJECT_INVALID");
  assert.ok(fs.existsSync(path.join(ws, "specs/002-x/spec.md")), "Hub 的工作包沒有被封存");
  assert.ok(!fs.existsSync(path.join(ws, "archive/changes/002-x")));
  assert.deepEqual(snapshotTree(ws), before);
});
