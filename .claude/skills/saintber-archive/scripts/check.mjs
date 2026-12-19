#!/usr/bin/env node
// saintber-archive 的唯讀機械檢查（設計 §8.1）。只提供事實與候選清單，不下「是否違背」的結論。
//
// 用法：node check.mjs (--proposal <topic|路徑> | --change <NNN-name>) [--purpose released|withdrawn] [--root <dir>] [--project <id>] [--json]
//
// 唯讀：不寫檔、不 stage／commit、不呼叫 adopt 或 archive()。
// 結束碼：0 = 可進行（ready／resumable／complete）；2 = 已知拒絕或需釐清（closed／needs-clarification）；其他 = 未預期錯誤。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveTarget, resolveProposalFiles } from "./lib/target.mjs";
import { ProjectError } from "./lib/project.mjs";
import { GitError, repoRoot } from "./lib/git.mjs";
import { SafetyError, assertChangeId, within, assertNoLinks } from "./lib/safety.mjs";
import { readWorkPackage, verificationPassed, adoptionState, AdoptError } from "./lib/workpackage.mjs";
import { changeLogRows } from "./lib/requirements.mjs";
import { draftStatus, statusKind, releaseRowsFor, withdrawRowsFor, transitionRowsFor, unreleasedItems, hasAnnotation, sectionBody, findSection, releaseRowNumbers, transitionPointsToArchive, sectionRows, scopeEvidence, releasedScopes, annotationSections, annotationEvidence } from "./lib/draft.mjs";
import { verifyArchiveReadonly, recordedArchiveStatus } from "./archive.mjs";

export class CheckError extends Error {
  constructor(message, code, details) {
    super(message);
    this.name = "CheckError";
    this.code = code;
    this.details = details;
  }
}

const read = (p) => fs.readFileSync(p, "utf8");
const isFile = (p) => {
  try { return fs.statSync(p).isFile(); } catch { return false; }
};
const isDir = (p) => {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
};
const relOf = (root, p) => path.relative(root, p).split(path.sep).join("/");

function git(cwd, args) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    throw new GitError(`git ${args.join(" ")} 失敗：${(e.stderr || e.message).toString().trim()}`, "GIT_FAILED");
  }
}

/** baseline 是否為真實 commit。 */
function isCommit(cwd, sha) {
  try {
    git(cwd, ["cat-file", "-e", `${sha}^{commit}`]);
    return true;
  } catch {
    return false;
  }
}

/** 變更檔清單（只列事實）：baseline..HEAD 已提交、staged、unstaged、untracked；限定專案目錄。 */
export function changedFiles(projectRoot, baseline) {
  const top = repoRoot(projectRoot);
  const prefix = relOf(top, projectRoot);
  const scope = prefix ? [prefix] : ["."];
  const out = new Map();
  const add = (kind, text) => {
    for (const f of text.split("\n").map((s) => s.trim()).filter(Boolean)) {
      const rel = prefix && f.startsWith(prefix + "/") ? f.slice(prefix.length + 1) : f;
      if (!out.has(rel)) out.set(rel, new Set());
      out.get(rel).add(kind);
    }
  };
  if (baseline) add("committed", git(top, ["diff", "--name-only", baseline, "HEAD", "--", ...scope]));
  add("staged", git(top, ["diff", "--cached", "--name-only", "--", ...scope]));
  add("unstaged", git(top, ["diff", "--name-only", "--", ...scope]));
  add("untracked", git(top, ["ls-files", "--others", "--exclude-standard", "--", ...scope]));
  return [...out].map(([file, kinds]) => ({ file, kinds: [...kinds] })).sort((a, b) => a.file.localeCompare(b.file));
}

/** 設計稿中提到的路徑（反引號內含 / 或副檔名者）。 */
export function mentionedPaths(text) {
  const set = new Set();
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const v = m[1].trim().replace(/\\/g, "/").replace(/^\.\//, "");
    if (/^[\w@.\-/*]+$/.test(v) && (v.includes("/") || /\.\w{1,6}$/.test(v))) set.add(v.replace(/\/+$/, ""));
  }
  return [...set];
}
const coveredBy = (file, mentions) => mentions.some((m) => file === m || file.startsWith(m + "/") || (m.endsWith("/*") && file.startsWith(m.slice(0, -1))));

/** 稿件「發行紀錄」各列的已發行範圍與對應 change／實作（冪等鍵：對應＋來源角色＋範圍；來源角色即該稿本身）。 */
export function releaseScopes(text) {
  return sectionRows(text, "發行紀錄").map((r) => ({ scope: r[1] ?? "", change: r[2] ?? "" }));
}

/** 同專案其他稿件（不含本稿）提及的路徑；用來把它們涵蓋的變更檔從本稿的設計外候選排除。 */
function otherDraftMentions(projectRoot, ownFiles) {
  const own = new Set(ownFiles.map((f) => path.resolve(f)));
  const out = [];
  const walk = (d, depth) => {
    if (!isDir(d) || depth > 2) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (e.name.endsWith(".md") && !own.has(path.resolve(p))) out.push(...mentionedPaths(read(p)));
    }
  };
  walk(path.join(projectRoot, "docs", "proposals"), 0);
  return out;
}

/** 驗證紀錄：docs/proposals/<topic>/verification.md，或稿件內「驗證紀錄」章節；必須有結論。 */
function verificationRecord(projectRoot, files, topic) {
  const candidates = [];
  if (topic) {
    for (const d of [`docs/proposals/${topic}`, `docs/proposals/${topic}-delivery`]) {
      const f = path.join(projectRoot, d, "verification.md");
      if (isFile(f)) candidates.push({ path: relOf(projectRoot, f), text: read(f) });
    }
  }
  for (const f of files) {
    const t = read(f);
    // 驗證紀錄章節：與章節分類同一個標題正規化（帶編號、括號、冒號、任何等級都辨識；「驗證流程設計」不是）；內文含其子章節（例如 Final Status）
    // Final Status 常是與驗證紀錄同級的章節（## 驗證紀錄 之後的 ## Final Status），所以候選文字一併帶入它，不論它是子章節還是同級章節。
    const body = sectionBody(t, "驗證紀錄");
    if (body) {
      const fsBody = sectionBody(t, "Final Status");
      const fsHead = findSection(t, "Final Status");
      const text = body.join("\n") + (fsBody && fsHead ? "\n## Final Status\n" + fsBody.join("\n") : "");
      candidates.push({ path: `${relOf(projectRoot, f)}（驗證紀錄章節）`, text });
    }
  }
  if (!candidates.length) return { ok: false, reason: "沒有驗證紀錄（verification.md 或稿件的「驗證紀錄」章節）" };
  // 結論只認權威位置，不是「任一行放行」：優先 ## Final Status 區段的第一個項目；沒有該區段才取第一個「結論／結果：」行。
  // 其他章節（例如另一道 Gate 的「結果：通過」）不得蓋過 Final Status。
  const negative = /Not\s+Done|未完成|未通過|不通過|失敗|Blocked|阻塞/i;
  const positive = /(完成|通過|Done)/i;
  const conclusionOf = (text) => {
    const lines = text.replace(/\r\n/g, "\n").split("\n");
    // Final Status 區段：與章節分類同一個標題正規化（任何等級、帶編號／括號／冒號都辨識）
    const fs = sectionBody(text, "Final Status");
    if (fs !== null) {
      const first = fs.find((l) => /^\s*[-*]\s+\S/.test(l));
      return { found: true, text: first === undefined ? "" : first.replace(/^\s*[-*]\s+/, "").trim() };
    }
    const line = lines.find((l) => /^\s*(?:[-*]\s*)?\**(結論|結果)\**\s*[:：]/.test(l));
    return line === undefined ? { found: false, text: "" } : { found: true, text: line.replace(/^[^:：]*[:：]/, "").trim() };
  };
  const verdict = (text) => { const k = conclusionOf(text); return k.found && positive.test(k.text) && !negative.test(k.text); };
  const hit = candidates.find((cnd) => verdict(cnd.text));
  if (hit) return { ok: true, path: hit.path };
  const bad = candidates.find((cnd) => conclusionOf(cnd.text).found);
  return { ok: false, reason: bad ? "驗證紀錄的結論不是完成（" + JSON.stringify(conclusionOf(bad.text).text) + "）：" + bad.path : "驗證紀錄沒有明確的完成結論：" + candidates.map((cnd) => cnd.path).join("、") };
}

function baselineOf(files) {
  for (const f of files) {
    const m = /baseline-commit[`*\s:：|]+`?([0-9a-f]{7,40})/i.exec(read(f));
    if (m) return m[1];
  }
  return null;
}

/** 儲存格是否指向 topicRel（docs/proposals/<topic>）本身或其下檔案；feat-extra 不得被當成 feat。 */
function pathRefersTo(cell, topicRel) {
  const esc = topicRel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[^A-Za-z0-9._-])" + esc + "(\\.md)?($|[/\\s`),;)])").test(String(cell).replace(/\\/g, "/"));
}

/** 有效規格的 Change Log 中，Archive 欄或 change 欄指向本稿的列（A 的採納證據）。 */
function adoptionRowsPointingTo(projectRoot, topicRel) {
  const specs = path.join(projectRoot, "docs", "specifications");
  const rows = [];
  if (!isDir(specs)) return rows;
  for (const cap of fs.readdirSync(specs, { withFileTypes: true })) {
    if (!cap.isDirectory()) continue;
    const f = path.join(specs, cap.name, "spec.md");
    if (!isFile(f)) continue;
    for (const r of changeLogRows(read(f))) if (pathRefersTo(r.archive, topicRel) || pathRefersTo(r.change, topicRel)) rows.push({ capability: cap.name, ...r });
  }
  return rows;
}

/** A：稿件角度的狀態。 */
function checkProposal({ projectRoot, proposal, purpose }) {
  const res = resolveProposalFiles(projectRoot, proposal);
  const problems = [...res.problems];
  const candidates = [];
  if (!res.files.length) problems.push(`NO_PROPOSAL：找不到稿件：${proposal}`);
  if (problems.length) return { state: "needs-clarification", problems, candidates, files: [] };
  const perFile = res.files.map((f) => {
    const t = read(f);
    const st = draftStatus(t);
    return { file: relOf(projectRoot, f), status: st, kind: statusKind(st), unreleased: unreleasedItems(t).length, releases: releaseScopes(t), text: t };
  });
  const files = perFile.map(({ text, ...rest }) => rest);

  if (purpose === "withdrawn") {
    const closed = perFile.every((p) => p.kind === "withdrawn");
    return { state: closed ? "closed" : "ready", problems: closed ? ["稿件已是撤回狀態"] : [], candidates, files };
  }

  // 已整份結案：狀態為已實作（結案）且沒有尚未發行項；舊稿沒有發行紀錄也視為已結案（D6）
  const closedAll = perFile.every((p) => (p.kind === "released" && p.unreleased === 0) || p.kind === "withdrawn");
  if (closedAll) return { state: "closed", problems: ["CLOSED：稿件已整份結案，不再追加發行紀錄"], candidates, files };

  const sources = perFile.filter((p) => p.kind !== "released" && p.kind !== "withdrawn");
  const baseline = baselineOf(res.files);
  if (!baseline) problems.push("NO_BASELINE：稿件沒有 baseline-commit 記錄");
  else if (!isCommit(projectRoot, baseline)) problems.push(`BASELINE_INVALID：baseline-commit ${baseline} 不是真實的 commit`);
  const ver = verificationRecord(projectRoot, res.files, res.topic);
  if (!ver.ok) problems.push("NOT_VERIFIED：" + ver.reason);

  let changed = [];
  const outOfScope = [];
  if (baseline && isCommit(projectRoot, baseline)) {
    changed = changedFiles(projectRoot, baseline);
    const design = perFile.find((p) => /design\.md$/.test(p.file)) || perFile[0];
    const mentions = mentionedPaths(design.text);
    for (const m of mentions) {
      if (/\*/.test(m)) continue;
      if (!fs.existsSync(path.join(projectRoot, m))) candidates.push({ kind: "設計稿提到但不存在的路徑", path: m });
    }
    // 範圍限縮（設計 §8.1「限定本專案與本次目標範圍」）：changed 保留完整事實；
    // 屬於其他稿件的檔案（其他稿自己的 docs/proposals 檔案、或被其他稿提及路徑涵蓋）不列為本稿的設計外候選，改記在 outOfScope，不默默丟棄。
    const others = otherDraftMentions(projectRoot, res.files);
    const mineRel = res.files.map((f) => relOf(projectRoot, f));
    const isMine = (f) => mineRel.includes(f) || f.startsWith(`docs/proposals/${res.topic}/`);
    for (const c of changed) {
      if (c.file.startsWith("docs/proposals/")) {
        if (!isMine(c.file)) outOfScope.push({ file: c.file, reason: "其他稿件" });
        continue;
      }
      if (coveredBy(c.file, mentions)) continue;
      if (coveredBy(c.file, others)) { outOfScope.push({ file: c.file, reason: "被其他稿件提及的路徑涵蓋" }); continue; }
      candidates.push({ kind: "變更檔未被設計稿路徑提及（候選設計外內容）", path: c.file });
    }
  }

  // 續做：有效規格已有指向本稿的採納列，但稿件缺發行列／狀態／註記
  const adopted = adoptionRowsPointingTo(projectRoot, `docs/proposals/${res.topic}`);
  if (adopted.length) {
    // baseline／驗證紀錄有問題時，不得宣稱可續做或已完成（發行事實的前提不成立）
    if (problems.length) return { state: "needs-clarification", problems, candidates, files, changed, outOfScope, adoption: adopted };
    const missing = [];
    for (const p of sources) {
      if (!/^##\s+發行紀錄/m.test(p.text)) missing.push(`${p.file}：發行紀錄`);
      if (p.kind !== "released" && p.kind !== "partial") missing.push(`${p.file}：狀態`);
      if (!hasAnnotation(p.text, "發行", { rows: p.releases.map((_, n) => n + 1) })) missing.push(`${p.file}：章節註記（需引用實際存在的發行列號）`);
    }
    return missing.length
      ? { state: "resumable", problems, candidates, files, changed, outOfScope, resumable: { missing }, adoption: adopted }
      : { state: "complete", problems, candidates, files, changed, outOfScope, adoption: adopted };
  }
  const effectiveSpecChanges = changed.filter((c) => c.file.startsWith("docs/specifications/"));
  return { state: problems.length ? "needs-clarification" : "ready", problems, candidates, files, changed, outOfScope, effectiveSpecChanges };
}

/** 尋找轉換紀錄對應本 change 的來源稿。 */
function findSources(projectRoot, change) {
  const sources = [];
  const walk = (d, depth) => {
    if (!isDir(d) || depth > 2) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (e.name.endsWith(".md") && !/verification\.md$/.test(e.name)) {
        const t = read(p);
        if (transitionRowsFor(t, change).length) sources.push({ file: relOf(projectRoot, p), text: t });
      }
    }
  };
  walk(path.join(projectRoot, "docs", "proposals"), 0);
  return sources;
}

/** B：工作包或封存角度的狀態。 */
function checkChange({ projectRoot, change, purpose }) {
  assertChangeId(change);
  const problems = [];
  const candidates = [];
  const specDir = within(projectRoot, "specs", change);
  const target = within(projectRoot, "archive", "changes", change);
  assertNoLinks(projectRoot, specDir);
  assertNoLinks(projectRoot, target);
  const specExists = isDir(specDir);
  const archiveExists = isDir(target);
  const sources = findSources(projectRoot, change);
  const names = sources.map((s) => s.file);

  if (archiveExists && !specExists) {
    const rec = recordedArchiveStatus(target);
    const integrity = verifyArchiveReadonly(target, { change, status: rec ?? undefined });
    if (integrity.length) return { state: "needs-clarification", problems: [`TARGET_INCOMPLETE：封存完整性驗證失敗：${integrity.join("；")}`], candidates, sources: names };
    const missing = [];
    for (const s of sources) {
      if (rec !== "adopted") {
        if (!withdrawRowsFor(s.text, change).length) missing.push(`${s.file}：撤回／取消紀錄`);
        else if (!hasAnnotation(s.text, "取消", { change })) missing.push(`${s.file}：章節註記（已取消，需提到本 change）`);
        if (!transitionPointsToArchive(s.text, change)) missing.push(`${s.file}：轉換紀錄的目前位置未指向 archive/changes/${change}/`);
      } else {
        if (!releaseRowsFor(s.text, change).length) missing.push(`${s.file}：發行紀錄`);
        if (!["released", "partial"].includes(statusKind(draftStatus(s.text)))) missing.push(`${s.file}：狀態`);
        if (!hasAnnotation(s.text, "發行", { rows: releaseRowNumbers(s.text, change) })) missing.push(`${s.file}：章節註記（需引用本 change 的發行列號）`);
        if (!transitionPointsToArchive(s.text, change)) missing.push(`${s.file}：轉換紀錄的目前位置未指向 archive/changes/${change}/`);
        // 範圍核對（逐項）：本 change 承接的每個範圍都要有發行證據（缺發行範圍），發行的每個範圍都要在承接範圍內（範圍不一致）。
        const ev = scopeEvidence(s.text, change);
        if (ev === null) missing.push(`${s.file}：轉換紀錄沒有本 change 的「範圍」欄，無法核對發行範圍`);
        else {
          for (const c of ev.contradictions ?? []) missing.push(`${s.file}：尚未發行與發行事實矛盾：稿內「尚未發行」列出 ${JSON.stringify(c.text)}，但它屬於本 change 承接並已發行的範圍（他 change 承接或未被承接的範圍才可保持尚未發行）`);
          for (const u of ev.uncovered) {
            if (u.unreleased) missing.push(`${s.file}：稿內標示尚未發行：${JSON.stringify(u.item)}（轉換紀錄承接「整份」，不得在仍有尚未發行項目時 complete）`);
            else if (u.reason && u.item !== "整份") missing.push(`${s.file}：整份承接未被涵蓋：稿內章節 ${JSON.stringify(u.item)} 沒有對應的發行紀錄列（轉換紀錄承接「整份」，需發行「整份」或涵蓋所有章節）`);
            else missing.push(`${s.file}：缺發行範圍：轉換紀錄承接的 ${JSON.stringify(u.item)} 沒有對應的發行紀錄列`);
          }
          for (const x of ev.excess) missing.push(`${s.file}：範圍不一致：發行紀錄第 ${x.row} 列的已發行範圍 ${JSON.stringify(x.item)} 不在轉換紀錄承接的範圍 ${JSON.stringify(ev.transitionedText)} 內`);
        }
        // 章節核對（逐範圍，發行列號／範圍／所在章節綁成同一份證據）：每個已發行範圍的對應章節都要有註記，且註記引用涵蓋該範圍的發行列
        const heldNotes = annotationSections(s.text, releasedScopes(s.text, change).map((x) => x.value));
        for (const g of annotationEvidence(s.text, change)) {
          const rows = g.expectedRows.map((n) => `第 ${n} 列`).join("、");
          if (g.kind === "missing") {
            const elsewhere = heldNotes.found.length && g.heading ? `；註記所在章節不對：註記在 ${heldNotes.found.map((x) => JSON.stringify(x)).join("、")}` : "";
            missing.push(`${s.file}：缺章節註記：${JSON.stringify(g.heading ?? g.item)}（範圍 ${JSON.stringify(g.item)}）應有引用發行紀錄${rows}的註記${elsewhere}，應在 ${JSON.stringify(g.heading ?? g.item)} 下`);
          } else {
            missing.push(`${s.file}：列號不符：${JSON.stringify(g.heading)} 章節的註記引用第 ${g.actualRows.join("、")} 列，應為${rows}（範圍 ${JSON.stringify(g.item)}）`);
          }
        }
      }
    }
    return missing.length
      ? { state: "resumable", problems, candidates, archiveStatus: rec, sources: names, resumable: { missing } }
      : { state: "complete", problems, candidates, archiveStatus: rec, sources: names };
  }
  if (archiveExists && specExists) {
    return { state: "needs-clarification", problems: [`INCONSISTENT：specs/${change} 與 archive/changes/${change} 同時存在（封存層不一致）`], candidates, sources: names };
  }
  if (!specExists) {
    return { state: "needs-clarification", problems: [`NO_CHANGE：找不到工作包 specs/${change}，也沒有封存 archive/changes/${change}`], candidates, sources: names };
  }

  const wp = readWorkPackage(projectRoot, change);
  const st = adoptionState(projectRoot, wp, change);
  if (purpose === "withdrawn") {
    if (st.anyRecorded) return { state: "needs-clarification", error: "STATUS_CONFLICT", problems: [`${change} 已被記錄在有效規格的 Change Log，不能以 cancelled／superseded 封存`], candidates, sources: names };
    return { state: "ready", problems, candidates, sources: names, noSourceDraft: names.length === 0 };
  }
  const v = verificationPassed(wp.dir);
  if (!v.ok) problems.push(`NOT_VERIFIED：${v.reason}`);
  if (!wp.baseline) problems.push("NO_BASELINE：spec.md 沒有 Baseline commit");
  else if (!isCommit(projectRoot, wp.baseline)) problems.push(`BASELINE_INVALID：baseline ${wp.baseline} 不是真實的 commit`);
  const adoption = { adopted: st.adopted, anyRecorded: st.anyRecorded, problems: st.problems };
  // 機械事實（設計 §8.1，兩流程都給）：baseline 以來的變更檔，以及未被工作包（spec／plan／tasks）提及路徑的候選設計外內容
  let changed = [];
  if (wp.baseline && isCommit(projectRoot, wp.baseline)) {
    changed = changedFiles(projectRoot, wp.baseline);
    const docs = ["spec.md", "plan.md", "tasks.md"].map((n) => path.join(specDir, n)).filter(isFile).map(read).join("\n");
    const mentions = mentionedPaths(docs);
    for (const m of mentions) {
      if (/\*/.test(m)) continue;
      if (!fs.existsSync(path.join(projectRoot, m))) candidates.push({ kind: "工作包提到但不存在的路徑", path: m });
    }
    for (const c of changed) {
      if (c.file.startsWith("specs/") || c.file.startsWith("docs/") || c.file.startsWith("archive/")) continue;
      if (!coveredBy(c.file, mentions)) candidates.push({ kind: "變更檔未被工作包文件的路徑提及（候選設計外內容）", path: c.file });
    }
  }
  const effectiveSpecChanges = changed.filter((c) => c.file.startsWith("docs/specifications/"));
  if (problems.length) return { state: "needs-clarification", problems, candidates, sources: names, adoption, changed, effectiveSpecChanges };
  // 已有採納紀錄但與工作包不一致：停止，不自行重採納
  if (!st.adopted && st.anyRecorded) return { state: "needs-clarification", problems: st.problems, candidates, sources: names, adoption, changed, effectiveSpecChanges };
  return { state: "ready", problems, candidates, sources: names, adoption, changed, effectiveSpecChanges, noSourceDraft: names.length === 0 };
}

export function check({ change, proposal, purpose, root = process.cwd(), project } = {}) {
  if (purpose !== undefined && !["released", "withdrawn"].includes(purpose)) throw new CheckError("--purpose 必須是 released 或 withdrawn", "USAGE");
  const t = resolveTarget({ change, proposal, root, project });
  const p = purpose ?? "released";
  const r = t.mode === "B" ? checkChange({ projectRoot: t.projectRoot, change, purpose: p }) : checkProposal({ projectRoot: t.projectRoot, proposal, purpose: p });
  const ok = ["ready", "resumable", "complete"].includes(r.state);
  const problems = r.problems ?? [];
  const out = { ok, mode: t.mode, target: change ?? proposal, project: t.projectId, purpose: p, ...r, candidates: r.candidates ?? [], problems };
  // 設計 §8.1.2：已知拒絕（closed／needs-clarification）也要有 error 與 message（沿用封存腳本 { ok:false, error, message } 的形狀）
  if (!ok) {
    const coded = /^([A-Z][A-Z_]+)：/.exec(problems[0] ?? "");
    out.error = r.error ?? (r.state === "closed" ? "CLOSED" : coded ? coded[1] : "NEEDS_CLARIFICATION");
    out.message = problems.length ? problems.join("；") : r.state === "closed" ? "已結案" : "需要釐清";
  }
  return out;
}

function parseArgs(argv) {
  const a = { json: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--json") a.json = true;
    else if (k === "--proposal") a.proposal = argv[++i];
    else if (k === "--change") a.change = argv[++i];
    else if (k === "--purpose") a.purpose = argv[++i];
    else if (k === "--root") a.root = argv[++i];
    else if (k === "--project") a.project = argv[++i];
    else throw new CheckError(`未知的參數：${k}`, "USAGE");
  }
  return a;
}

function main() {
  const json = process.argv.includes("--json");
  try {
    const a = parseArgs(process.argv.slice(2));
    const r = check(a);
    console.log(json ? JSON.stringify(r, null, 2) : `${r.ok ? "可進行" : "不可進行"}：${r.state}（模式 ${r.mode}，目標 ${r.target}）${r.problems.length ? "\n  " + r.problems.join("\n  ") : ""}`);
    process.exit(r.ok ? 0 : 2);
  } catch (e) {
    if (e instanceof CheckError || e instanceof ProjectError || e instanceof GitError || e instanceof SafetyError || e instanceof AdoptError) {
      const msg = { ok: false, error: e.code ?? "ERROR", message: e.message, details: e.details };
      if (json) console.log(JSON.stringify(msg, null, 2));
      else console.error(`錯誤（${msg.error}）：${e.message}`);
      process.exit(2);
    }
    throw e;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
