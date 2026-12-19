// 目標解析（saintber-archive 專用；設計 §8.1.1）
//   B（--change）：沿用 resolveProject，需要 .specify/，報錯就停止，不退回 Hub。
//   A（--proposal）：不要求 .specify/；以 workspace.json 登錄或 AGENTS.md＋docs/ 找專案根，不退回 Hub。
import fs from "node:fs";
import path from "node:path";
import { resolveProject, findWorkspaceRoot, readWorkspace, registeredRoot, ProjectError } from "./project.mjs";
import { within, assertNoLinks } from "./safety.mjs";

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const same = (a, b) => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);

function nearestGovernedRoot(start) {
  let cur = path.resolve(start);
  for (;;) {
    if (isFile(path.join(cur, "AGENTS.md")) && isDir(path.join(cur, "docs"))) return cur;
    const up = path.dirname(cur);
    if (up === cur) return null;
    cur = up;
  }
}

/** A 模式：回傳 { projectRoot, projectId, mode }。 */
export function resolveProposalProject({ root = process.cwd(), project } = {}) {
  const start = path.resolve(root);
  const wsRoot = findWorkspaceRoot(start);
  if (project) {
    const asPath = path.resolve(start, project);
    if (isDir(asPath) && isFile(path.join(asPath, "AGENTS.md")) && isDir(path.join(asPath, "docs")) && !wsRoot) {
      return { projectRoot: asPath, projectId: path.basename(asPath), mode: "standalone" };
    }
    if (!wsRoot) throw new ProjectError(`找不到指定的專案：${project}（找不到 workspace.json）`, "PROJECT_INVALID");
    const reg = readWorkspace(wsRoot).projects.find((p) => p.id === project);
    if (!reg) throw new ProjectError(`workspace.json 沒有登錄專案：${project}`, "PROJECT_NOT_REGISTERED");
    const projectRoot = registeredRoot(wsRoot, reg);
    if (!isDir(projectRoot)) throw new ProjectError(`專案 ${project} 的目錄不存在：${projectRoot}`, "PROJECT_INVALID");
    return { projectRoot, projectId: reg.id, mode: "workspace" };
  }
  const candidate = nearestGovernedRoot(start);
  if (!candidate) throw new ProjectError(`從 ${start} 往上找不到含 AGENTS.md 與 docs/ 的專案目錄`, "PROJECT_INVALID");
  if (wsRoot) {
    const ws = readWorkspace(wsRoot);
    const reg = ws.projects.find((p) => { try { return same(registeredRoot(wsRoot, p), candidate); } catch { return false; } });
    if (!reg) throw new ProjectError(`目錄 ${candidate} 沒有登錄在 ${path.join(wsRoot, "workspace.json")}，不退回 Hub`, "PROJECT_NOT_REGISTERED");
    return { projectRoot: candidate, projectId: reg.id, mode: "workspace" };
  }
  return { projectRoot: candidate, projectId: path.basename(candidate), mode: "standalone" };
}

/**
 * 解析目標專案。
 * @param {{change?:string, proposal?:string, root?:string, project?:string}} o
 */
export function resolveTarget({ change, proposal, root = process.cwd(), project } = {}) {
  if (change && proposal) throw new ProjectError("--change 與 --proposal 不能同時指定", "USAGE");
  if (!change && !proposal) throw new ProjectError("必須指定 --proposal <topic|路徑> 或 --change <NNN-name>", "USAGE");
  if (change) {
    // 先確認「已確認的專案邊界」：目標專案本身（以 AGENTS.md＋docs/ 與 workspace.json 登錄決定），而不是任何往上找得到的 .specify。
    // 目標專案自己沒有 .specify/ 就停止；不得因此向上解析到父 Hub（即使 Hub 剛好有同名 change）。resolveProject 本身不改。
    const confirmed = resolveProposalProject({ root, project });
    if (!isDir(path.join(confirmed.projectRoot, ".specify"))) {
      throw new ProjectError(`目標專案 ${confirmed.projectId}（${confirmed.projectRoot}）沒有自己的 .specify/；明確指定 B 時停止，不向上解析到其他專案，也不降級為 A`, "PROJECT_INVALID");
    }
    const r = resolveProject({ project: confirmed.projectRoot, cwd: path.resolve(root) });
    if (path.resolve(r.projectRoot).toLowerCase() !== path.resolve(confirmed.projectRoot).toLowerCase()) {
      throw new ProjectError(`解析結果 ${r.projectRoot} 與已確認的專案 ${confirmed.projectRoot} 不一致，停止`, "PROJECT_INVALID");
    }
    return { mode: "B", projectRoot: r.projectRoot, projectId: r.projectId };
  }
  const r = resolveProposalProject({ root, project });
  return { mode: "A", projectRoot: r.projectRoot, projectId: r.projectId };
}

/** 把 topic 或路徑解析成專案內的稿件檔案清單（越界與 symlink 檢查）。 */
export function resolveProposalFiles(projectRoot, proposal) {
  const proposals = within(projectRoot, "docs", "proposals");
  const looksPath = /[\/]/.test(proposal) || proposal.endsWith(".md");
  const abs = looksPath ? path.resolve(projectRoot, proposal) : null;
  const rel = (p) => path.relative(projectRoot, p).split(path.sep).join("/");
  const out = { files: [], problems: [], topic: null };
  if (abs) {
    within(projectRoot, rel(abs));
    assertNoLinks(projectRoot, abs);
    if (isFile(abs)) { out.files.push(abs); out.topic = path.basename(abs, ".md") === "intent" || path.basename(abs, ".md") === "design" ? path.basename(path.dirname(abs)) : path.basename(abs, ".md"); }
    else if (isDir(abs)) { out.topic = path.basename(abs); for (const n of ["intent.md", "design.md"]) if (isFile(path.join(abs, n))) out.files.push(path.join(abs, n)); }
  } else {
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(proposal)) throw new ProjectError(`topic 名稱不合法：${proposal}`, "USAGE");
    out.topic = proposal;
    const single = within(projectRoot, "docs", "proposals", `${proposal}.md`);
    const dir = within(projectRoot, "docs", "proposals", proposal);
    assertNoLinks(projectRoot, single);
    assertNoLinks(projectRoot, dir);
    if (isFile(single)) out.files.push(single);
    if (isDir(dir)) for (const n of ["intent.md", "design.md"]) if (isFile(path.join(dir, n))) out.files.push(path.join(dir, n));
    if (isFile(single) && out.files.length > 1) out.problems.push(`同時有合併稿 docs/proposals/${proposal}.md 與目錄主稿 docs/proposals/${proposal}/`);
  }
  for (const f of out.files) {
    const rf = rel(f);
    if (!rf.startsWith("docs/proposals/")) out.problems.push(`稿件不在 docs/proposals/ 內：${rf}`);
  }
  void proposals;
  return out;
}
