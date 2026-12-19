// 工作包讀取與採納狀態（adopt 與 saintber-archive 共用；正本在 tooling/lifecycle/lib，以 sync.mjs 同步）
import fs from "node:fs";
import path from "node:path";
import { parseDelta, changeLogRows, deltaSummaryIds, deltaSnapshot } from "./requirements.mjs";
import { assertChangeId, within } from "./safety.mjs";

export class AdoptError extends Error {
  constructor(message, code, details) {
    super(message);
    this.name = "AdoptError";
    this.code = code;
    this.details = details;
  }
}

const read = (p) => fs.readFileSync(p, "utf8");
const lf = (t) => t.replace(/\r\n/g, "\n");

/** 讀取工作包 spec.md 開頭的 **欄位**。 */
export function field(spec, name) {
  const m = new RegExp(`^\\*\\*${name}\\*\\*\\s*[:：]\\s*(.+)$`, "mi").exec(spec);
  return m ? m[1].trim() : null;
}

/** 讀取工作包。change 先驗證格式，再組路徑。 */
export function readWorkPackage(projectRoot, change) {
  assertChangeId(change);
  const dir = within(projectRoot, "specs", change);
  if (!fs.existsSync(dir)) throw new AdoptError(`找不到工作包：specs/${change}`, "NO_CHANGE");
  const specPath = within(projectRoot, "specs", change, "spec.md");
  if (!fs.existsSync(specPath)) throw new AdoptError(`工作包沒有 spec.md：specs/${change}`, "NO_SPEC");
  const spec = read(specPath);
  const status = (field(spec, "Status") || "").split(/[\s（(]/)[0].toLowerCase();
  const baselineRaw = field(spec, "Baseline");
  const baseline = baselineRaw ? (/[0-9a-f]{7,40}/i.exec(baselineRaw) || [null])[0] : null;
  const owner = (field(spec, "Owner") || "").replace(/`/g, "").trim() || null;
  const capsRaw = field(spec, "Affected Capabilities");
  const capabilities = capsRaw
    ? capsRaw.split(/[,，、\s]+/).map((s) => s.replace(/`/g, "").trim()).filter(Boolean)
    : [];
  return { dir, specPath, spec, status, baseline, owner, capabilities };
}

/** verification.md 的 Final Status 必須是 Done（取「## Final Status」到下一個 ## 之間）。 */
export function verificationPassed(dir) {
  const p = path.join(dir, "verification.md");
  if (!fs.existsSync(p)) return { ok: false, reason: "沒有 verification.md" };
  const lines = lf(read(p)).split("\n");
  const at = lines.findIndex((l) => /^##\s*Final Status\s*$/.test(l));
  if (at < 0) return { ok: false, reason: "verification.md 沒有 ## Final Status" };
  let end = lines.length;
  for (let i = at + 1; i < lines.length; i++) if (/^##\s/.test(lines[i])) { end = i; break; }
  const section = lines.slice(at + 1, end).join("\n");
  // 只看第一個項目：「- Done」才算通過；Not Done / Blocked 一律不通過
  const first = (/^\s*-\s*(.+)$/m.exec(section) || [])[1] || "";
  if (/^\**\s*Done\b/i.test(first) && !/Not\s+Done/i.test(first)) return { ok: true };
  return { ok: false, reason: `Final Status 不是 Done（目前：${first.trim() || "空白"}）` };
}

/**
 * adopted 檢查：Affected Capabilities 的每一個有效規格都有對應本 change 的 Change Log 列，
 * 且 Requirements 欄與工作包**目前**的 Delta 相同。
 * @returns {{adopted:boolean, anyRecorded:boolean, problems:string[]}}
 */
export function adoptionState(projectRoot, wp, change) {
  const problems = [];
  let anyRecorded = false;
  const delta = parseDelta(wp.spec);
  if (delta.found && delta.errors.length) problems.push(`工作包的 Delta 格式錯誤：${delta.errors.join("; ")}`);
  if (!wp.capabilities.length) problems.push("工作包沒有 **Affected Capabilities**");
  for (const cap of wp.capabilities) {
    const f = within(projectRoot, "docs", "specifications", cap, "spec.md");
    if (!fs.existsSync(f)) {
      problems.push(`${cap}：有效規格不存在`);
      continue;
    }
    const rows = changeLogRows(fs.readFileSync(f, "utf8")).filter((r) => r.change === change);
    if (rows.length) anyRecorded = true;
    if (rows.length !== 1) {
      problems.push(`${cap}：Change Log 中 ${change} 的列數為 ${rows.length}（應為 1）`);
      continue;
    }
    const capDelta = delta.capabilities.get(cap);
    const expected = capDelta ? deltaSummaryIds(capDelta) : null;
    if (expected === null) {
      problems.push(`${cap}：工作包目前的 Delta 沒有這個 capability`);
    } else if (rows[0].requirements !== expected) {
      problems.push(`${cap}：Change Log 記錄的是「${rows[0].requirements}」，工作包目前的 Delta 是「${expected}」（adopt 之後工作包被修改過）`);
    } else if (!rows[0].snapshot) {
      // 只有 ID 清單、沒有內容快照：無法確認 requirement 內文沒被改，不能當作已採納
      problems.push(`${cap}：Change Log 的 ${change} 沒有內容快照（Snapshot 欄），無法確認採納的內容與工作包現在相同；請重新 adopt`);
    } else if (rows[0].snapshot !== deltaSnapshot(capDelta).slice(0, 16)) {
      problems.push(`${cap}：requirement ID 相同，但**內容**與採納時不同（ADDED / MODIFIED 的標題或內文，或 REMOVED 的 tombstone 被改過）。adopt 之後工作包被修改過`);
    }
  }
  return { adopted: problems.length === 0, anyRecorded, problems };
}
