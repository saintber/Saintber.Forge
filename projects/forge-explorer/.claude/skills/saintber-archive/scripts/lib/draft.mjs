// 稿件（需求分析／設計稿）的唯讀解析（saintber-archive 專用；設計 §6、§9）
const lf = (t) => t.replace(/\r\n/g, "\n");

/** 標頭「狀態」行的內容；找不到回傳 null。 */
export function draftStatus(text) {
  const m = /^[-*]?\s*狀態\s*[:：]\s*(.+)$/m.exec(lf(text));
  return m ? m[1].trim() : null;
}

/** 狀態歸類：released（已實作（結案））、partial、converted、withdrawn、other。 */
export function statusKind(status) {
  if (!status) return "other";
  if (/^部分已發行/.test(status)) return "partial";
  if (/^已實作（結案）/.test(status)) return "released";
  if (/^已轉為\s*change/.test(status)) return "converted";
  if (/^已撤回/.test(status)) return "withdrawn";
  return "other";
}

/** 取出「## <title>」區段的表格資料列（略過表頭與分隔列），回傳各列的儲存格陣列。 */
export function sectionRows(text, title) {
  const lines = lf(text).split("\n");
  const rows = [];
  let inSec = false;
  let fence = false;
  for (const l of lines) {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    if (fence) continue;
    if (/^##\s+/.test(l)) { inSec = l.replace(/^##\s+/, "").trim() === title; continue; }
    if (!inSec || !l.startsWith("|")) continue;
    const cells = l.split("|").slice(1, -1).map((c) => c.trim());
    if (!cells.length || /^:?-+:?$/.test(cells[0].replace(/\s/g, "")) || cells[0] === "日期") continue;
    rows.push(cells);
  }
  return rows;
}

/** 「### 尚未發行」下的項目（以 `- ` 開頭的行）。 */
export function unreleasedItems(text) {
  const lines = lf(text).split("\n");
  const items = [];
  let inSec = false;
  for (const l of lines) {
    if (/^#{2,3}\s+/.test(l)) { inSec = /^#{2,3}\s+尚未發行/.test(l); continue; }
    if (inSec && /^\s*[-*]\s+\S/.test(l)) items.push(l.replace(/^\s*[-*]\s+/, "").trim());
  }
  return items;
}

/** 該節的表頭儲存格（節內第一個表格列）。 */
function sectionHeader(text, title) {
  const lines = lf(text).split("\n");
  let inSec = false;
  let fence = false;
  for (const l of lines) {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    if (fence) continue;
    if (/^##\s+/.test(l)) { inSec = l.replace(/^##\s+/, "").trim() === title; continue; }
    if (inSec && l.startsWith("|")) return l.split("|").slice(1, -1).map((c) => c.trim());
  }
  return [];
}

/** 以表頭名稱定位「對應 change」欄；找不到該欄就視為沒有（不退而求其次掃全列，其他欄提到本 ID 不算）。 */
const changeColumn = (text, title) => sectionHeader(text, title).findIndex((h) => /對應\s*change/i.test(h));
function rowsByChangeColumn(text, title, change) {
  const idx = changeColumn(text, title);
  if (idx < 0) return [];
  return sectionRows(text, title).filter((r) => r[idx] !== undefined && cellHasChange(r[idx], change));
}

/** 儲存格是否以「完整 ID」提到 change：`002-x` 不得匹配 `002-xyz`（前後不能接 change ID 字元）。 */
export function cellHasChange(cell, change) {
  const esc = change.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9-])${esc}($|[^a-z0-9-])`, "i").test(cell);
}

export const transitionRowsFor = (text, change) => rowsByChangeColumn(text, "轉換紀錄", change);
export const releaseRowsFor = (text, change) => rowsByChangeColumn(text, "發行紀錄", change);
export const withdrawRowsFor = (text, change) => rowsByChangeColumn(text, "撤回／取消紀錄", change);

/** 發行紀錄中對應該 change 的列號（1 起算，對應註記「第 N 列」）。 */
export function releaseRowNumbers(text, change) {
  const idx = changeColumn(text, "發行紀錄");
  if (idx < 0) return [];
  return sectionRows(text, "發行紀錄").map((r, n) => (r[idx] !== undefined && cellHasChange(r[idx], change) ? n + 1 : 0)).filter(Boolean);
}

/** 轉換紀錄中本 change 的列，「目前位置」欄是否指向 archive/changes/<change> 本身（不是別的 change 或其他位置）。 */
export function transitionPointsToArchive(text, change) {
  const loc = sectionHeader(text, "轉換紀錄").findIndex((h) => /目前位置/.test(h));
  if (loc < 0) return false;
  const want = "archive/changes/" + change;
  return transitionRowsFor(text, change).some((r) => (r[loc] ?? "").replace(/\\/g, "/").replace(/`/g, "").split(/\s+/).some((tok) => tok.replace(/\/+$/, "") === want));
}

/**
 * 章節註記（`> 已發行：…` 或 `> 已取消：…`）。發行：傳 rows 時，註記必須引用其中某一列號（「第 N 列」），
 * 不能只要有任意已發行註記；取消：傳 change 時，註記必須提到本 change。
 */
export function hasAnnotation(text, kind, { rows, change } = {}) {
  const lines = lf(text).split("\n").filter((l) => /^>\s*已(發行|取消)：/.test(l) && l.includes("已" + kind + "："));
  if (kind === "發行" && rows) return lines.some((l) => { const m = /第\s*(\d+)\s*列/.exec(l); return m !== null && rows.includes(Number(m[1])); });
  if (kind === "取消" && change) return lines.some((l) => cellHasChange(l, change));
  return lines.length > 0;
}
