// 稿件（需求分析／設計稿）的唯讀解析（saintber-archive 專用；設計 §6、§9）
const lf = (t) => t.replace(/\r\n/g, "\n");

/** 標頭「狀態」行的內容；找不到回傳 null。 */
export function draftStatus(text) {
  // 行首可有清單符號與粗體／斜體符號（- 狀態：、**狀態**：）；冒號全形或半形（NFKC 後比對，取原文內容）
  const lines = lf(text).split("\n");
  for (const l of lines) {
    const m = /^[-*]?\s*[*_]{0,2}\s*狀態\s*[*_]{0,2}\s*:\s*(.+)$/.exec(l.normalize("NFKC"));
    if (m) return lf(l).replace(/^[-*]?\s*[*_]{0,2}\s*狀態\s*[*_]{0,2}\s*[:：]\s*/, "").trim() || m[1].trim();
  }
  return null;
}

/** 狀態歸類：released（已實作（結案））、partial、converted、withdrawn、other。括號全形或半形都辨識。 */
export function statusKind(status) {
  if (!status) return "other";
  const s = String(status).normalize("NFKC");
  if (/^部分已發行/.test(s)) return "partial";
  if (/^已實作\s*\(\s*結案\s*\)/.test(s)) return "released";
  if (/^已轉為\s*change/.test(s)) return "converted";
  if (/^已撤回/.test(s)) return "withdrawn";
  return "other";
}

/**
 * 標題是否就是指定名稱的區段：與 classifyHeading 同一個正規化（去編號、§、全形、結尾括號與冒號），再完整比對。
 * 「## 5 發行紀錄：」「## 發行紀錄（本次）」都等於「發行紀錄」；「發行紀錄格式」不等於。
 */
export function headingIs(heading, name) {
  const title = parseScope(stripTrailingDecor(heading)).title.trim();
  return title === parseScope(name).title.trim().replace(/／/g, "/");
}

/**
 * 這一行是不是章節註記（kind 為「發行」或「取消」）：「>」後可有空白；冒號全形或半形，冒號前可有空白（NFKC 後比對）。
 * 註記辨識只有這一個函式，hasAnnotation 與 sectionsWithNotes 共用，避免兩處寫法不一致。
 */
export function isAnnotationLine(line, kind) {
  return new RegExp("^>\\s*已" + kind + "\\s*:").test(String(line ?? "").normalize("NFKC"));
}

/**
 * 在文字中找第一個「名稱等於 name 的章節標題」（任何等級 #～######，與 classifyHeading 同一個正規化），
 * 回傳 { index, level }（index 是行號，從 0 起）；找不到回傳 null。fence 內不算。
 */
export function findSection(text, name) {
  const lines = lf(text).split("\n");
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) fence = !fence;
    if (fence) continue;
    const h = /^(#{1,6})\s+(.+)$/.exec(lines[i]);
    if (h && headingIs(h[2], name)) return { index: i, level: h[1].length };
  }
  return null;
}

/** 章節內文：從標題下一行到下一個「同級或更高級」標題之前（子章節屬於本章）。回傳行陣列。 */
export function sectionBody(text, name) {
  const found = findSection(text, name);
  if (!found) return null;
  const lines = lf(text).split("\n");
  let end = lines.length;
  for (let i = found.index + 1; i < lines.length; i++) {
    const h = /^(#{1,6})\s+/.exec(lines[i]);
    if (h && h[1].length <= found.level) { end = i; break; }
  }
  return lines.slice(found.index + 1, end);
}

/** 發行／轉換／撤回紀錄三個「紀錄」區段（含帶編號、括號、冒號的寫法）：它們下面的註記不是內容章節的證據。 */
export const isRecordSection = (heading) => ["發行紀錄", "轉換紀錄", "撤回／取消紀錄"].some((n) => headingIs(heading, n));

/** 取出「## <title>」區段的表格資料列（略過表頭與分隔列），回傳各列的儲存格陣列。 */
export function sectionRows(text, title) {
  const lines = lf(text).split("\n");
  const rows = [];
  let inSec = false;
  let fence = false;
  for (const l of lines) {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    if (fence) continue;
    if (/^##\s+/.test(l)) { inSec = headingIs(l.replace(/^##\s+/, ""), title); continue; }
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
    if (/^#{2,3}\s+/.test(l)) { inSec = classifyHeading(l.replace(/^#+\s+/, "")) === "admin" && /^尚未發行/.test(parseScope(l.replace(/^#+\s+/, "")).title); continue; }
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
    if (/^##\s+/.test(l)) { inSec = headingIs(l.replace(/^##\s+/, ""), title); continue; }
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
  const lines = lf(text).split("\n").filter((l) => isAnnotationLine(l, kind));
  if (kind === "發行" && rows) return lines.some((l) => { const m = /第\s*(\d+)\s*列/.exec(l); return m !== null && rows.includes(Number(m[1])); });
  if (kind === "取消" && change) return lines.some((l) => cellHasChange(l, change));
  return lines.length > 0;
}


// ── 範圍與章節的正規化比對（IMPL-R3 殘留）──

/** 把範圍項目或章節標題拆成 { num, title }：去掉引號與標題符號（#）、§、全形／多餘空白，前導編號（3、3.、3-1、第3節）取為 num，其餘為 title（轉小寫）。純編號時 title 為空。 */
export function parseScope(s) {
  const x = String(s ?? "").normalize("NFKC").replace(/[「」『』"'“”‘’`]/g, "").replace(/^\s*#+\s*/, "").replace(/§/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const m = /^(?:第\s*)?(\d+(?:[.\-]\d+)*)\s*[.、)）:：節章]?\s*(.*)$/.exec(x);
  return m ? { num: m[1], title: m[2].trim() } : { num: "", title: x };
}

/** 正規化成可比較的字串：「編號|標題」。 */
export function normalizeScope(s) {
  const p = parseScope(s);
  return p.num + "|" + p.title;
}

/** 兩個範圍項目（或章節標題）是否指同一處：有編號就比編號（兩邊都有編號時必須相同），標題兩邊都有時必須完全相同；其中一邊沒有編號時只比標題。 */
export function sameScope(a, b) {
  const x = parseScope(a);
  const y = parseScope(b);
  if (x.num && y.num && x.num !== y.num) return false;
  if (x.title && y.title) return x.title === y.title;
  if (x.num && y.num) return true;
  return false;
}

/** 範圍欄位拆成個別項目（保留原字串）：優先取成對引號內的項目；沒有引號就整欄當一項。「整份」獨立成一項。 */
export function scopeItems(cell) {
  const s = String(cell ?? "").normalize("NFKC").trim();
  if (/^整份$/.test(s.replace(/[「」『』"'“”]/g, "").trim())) return ["整份"];
  const quoted = [...s.matchAll(/[「『"“]([^「」『』"“”]+)[」』"”]/g)].map((m) => m[1].trim()).filter(Boolean);
  if (quoted.length) return quoted;
  return s ? [s] : [];
}

/** 承接範圍（轉換列）是否涵蓋發行範圍（發行列）：整份涵蓋一切；發行「整份」只有承接也是整份才成立；其餘逐項比對（sameScope）。承接為空不放行。 */
export function scopeCovers(transitionScope, releaseScope) {
  const t = scopeItems(transitionScope);
  const r = scopeItems(releaseScope);
  if (!t.length || !r.length) return false;
  if (t.includes("整份")) return true;
  if (r.includes("整份")) return false;
  return r.every((item) => t.some((x) => sameScope(x, item)));
}
/** 某欄位（以表頭名稱定位）的值，限本 change 的列。 */
function columnValues(text, title, columnPattern, change) {
  const hdr = sectionHeader(text, title);
  const col = hdr.findIndex((h) => columnPattern.test(h));
  const chg = changeColumn(text, title);
  if (col < 0 || chg < 0) return [];
  return sectionRows(text, title)
    .map((r, n) => ({ row: n + 1, change: r[chg], value: r[col] }))
    .filter((r) => r.change !== undefined && cellHasChange(r.change, change))
    .map(({ row, value }) => ({ row, value: value ?? "" }));
}

/** 本 change 的轉換列承接的範圍（「範圍」欄）與發行列的已發行範圍（「已發行範圍」欄）。 */
export const transitionScopes = (text, change) => columnValues(text, "轉換紀錄", /^範圍$/, change);
export const releasedScopes = (text, change) => columnValues(text, "發行紀錄", /已發行範圍/, change);

/** 一個欄位值拆成項目，並保留是來自哪一列：[{ row, item }]（item 為原字串；「整份」獨立成一項）。 */
function itemsWithRows(entries) {
  return entries.flatMap(({ row, value }) => scopeItems(value).map((item) => ({ row, item })));
}

/**
 * 本 change 的範圍證據（逐項）：
 *   transitioned：所有轉換列承接的範圍項目；released：所有發行列的已發行範圍項目（含所在列號）。
 *   uncovered：承接了卻沒有任何發行證據的項目（缺發行範圍，逐項）；excess：發行了卻不在承接範圍內的項目（範圍不一致，逐項）。
 * 轉換列沒有本 change 的「範圍」欄時回傳 null（不默默放行）。
 */
export function scopeEvidence(text, change) {
  const tr = transitionScopes(text, change);
  if (!tr.length) return null;
  const transitioned = itemsWithRows(tr);
  const released = itemsWithRows(releasedScopes(text, change));
  const tWhole = transitioned.some((x) => x.item === "整份");
  const rWhole = released.some((x) => x.item === "整份");
  const unreleased = unreleasedItems(text);
  // 整份承接的覆蓋（R3-B1）：發行「整份」，或發行列涵蓋稿內所有內容章節；稿內有明確「尚未發行」項目時不得算涵蓋。
  let uncovered;
  if (tWhole) {
    uncovered = [];
    if (!released.length) uncovered.push({ item: "整份", reason: "沒有任何發行紀錄列" });
    else if (!rWhole) {
      for (const h of contentHeadings(text)) if (!released.some((r) => sameScope(r.item, h))) uncovered.push({ item: h, reason: "整份承接未被涵蓋：稿內章節沒有對應的發行紀錄列" });
    }
    for (const u of unreleased) uncovered.push({ item: u, reason: "稿內標示尚未發行", unreleased: true });
  } else {
    uncovered = transitioned.filter((x) => !released.some((r) => r.item === "整份" ? true : sameScope(x.item, r.item))).map((x) => ({ item: x.item, row: x.row }));
  }
  // R3-C2：歸屬本 change 的尚未發行項目與發行事實矛盾（整份承接已在上面逐項列出，這裡只處理有限承接；他 change／未承接者合法）
  const contradictions = tWhole ? [] : unreleasedOwnership(text, change).filter((o) => o.owner === "own");
  const excess = rWhole && !tWhole
    ? released.filter((r) => r.item === "整份").map((r) => ({ item: r.item, row: r.row }))
    : tWhole ? [] : released.filter((r) => !transitioned.some((x) => sameScope(x.item, r.item))).map((r) => ({ item: r.item, row: r.row }));
  return { transitioned, released, uncovered, excess, contradictions, transitionedText: transitioned.map((x) => x.item).join("、") };
}

/**
 * 章節分類（單一規則）：二級章節的標題先正規化（去編號、§、引號、全形、結尾冒號、轉小寫），
 * 與管理名稱集合（含別名）「完整比對」；命中才是管理章節，其餘一律是內容章節（不論有無編號）。
 * 「驗證流程設計」「驗證紀錄格式」這類只是起首相同的標題不是管理章節。
 */
export const ADMIN_HEADINGS = new Set([
  "轉換紀錄", "發行紀錄", "撤回/取消紀錄", "撤回取消紀錄", "尚未發行",
  "需求修訂記錄", "需求修訂紀錄", "修訂記錄", "修訂紀錄", "驗證紀錄", "驗證", "verification", "採納紀錄", "採納",
  "目前決策", "本次範圍", "尚未實作", "問題", "背景", "狀態",
]);
/**
 * 剝除標題結尾的括號說明與冒號（任意順序、任意層數），直到穩定。NFKC 先把全形括號與冒號轉成半形。
 * 僅括號、僅冒號、括號後冒號、冒號後括號、多層，結果一致（R3-D2）。
 */
export function stripTrailingDecor(heading) {
  let s = String(heading ?? "").normalize("NFKC").trim();
  for (let i = 0; i < 20; i++) {
    const next = s.replace(/[:：]+\s*$/, "").replace(/[（(][^）)]*[）)]\s*$/, "").trim();
    if (next === s) break;
    s = next;
  }
  return s;
}

export function classifyHeading(heading) {
  const title = parseScope(stripTrailingDecor(heading)).title.trim();
  return ADMIN_HEADINGS.has(title) ? "admin" : "content";
}

/** 稿內的內容章節標題（二級章節，依 classifyHeading 排除管理章節）。 */
export function contentHeadings(text) {
  const out = [];
  let fence = false;
  for (const l of lf(text).split("\n")) {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    if (fence) continue;
    const h = /^##\s+(.+)$/.exec(l);
    if (h && classifyHeading(h[1].trim()) === "content") out.push(h[1].trim());
  }
  return out;
}

/**
 * 「尚未發行」項目的歸屬（逐項）：own＝指到本 change 承接的範圍（整份承接時，指到任何內容章節都算本 change），
 * other＝指到他 change 承接的範圍，unassigned＝沒有任何轉換列承接。回傳 [{ text, owner, matched }]。
 */
/**
 * 拆一個「尚未發行」項目為 { scope: [範圍…], reason: 說明 }。先拆再取範圍，說明文字中的引號不得改變歸屬：
 *  1. 有冒號（NFKC 後全形一律成半形）：冒號前是範圍部分，冒號後是說明部分；只對範圍部分取範圍。
 *  2. 沒有冒號：若以成對引號起頭，引號內是範圍，其後是說明；否則去掉結尾狀態詞（未實作／尚未實作／未發行／尚未發行／待…）當範圍。
 */
export function splitUnreleasedItem(raw) {
  const s = String(raw ?? "").normalize("NFKC").trim();
  const colon = s.indexOf(":");
  let scopePart;
  let reason = "";
  if (colon >= 0) {
    scopePart = s.slice(0, colon).trim();
    reason = s.slice(colon + 1).trim();
  } else {
    const lead = /^((?:[「『"“][^「」『』"“”]+[」』"”]\s*)+)(.*)$/.exec(s);
    if (lead) {
      scopePart = lead[1].trim();
      reason = lead[2].trim();
    } else {
      const m = /^(.*?)\s*(尚未實作|未實作|尚未發行|未發行|待.*)\s*$/.exec(s);
      scopePart = (m ? m[1] : s).trim();
      reason = m ? m[2].trim() : "";
    }
  }
  const quoted = /[「『"“]/.test(scopePart) ? scopeItems(scopePart).filter((x) => x !== "整份") : [];
  return { scope: quoted.length ? quoted : (scopePart ? [scopePart] : []), reason };
}

export function unreleasedOwnership(text, change) {
  const trRows = sectionRows(text, "轉換紀錄");
  const hdr = sectionHeader(text, "轉換紀錄");
  const scopeCol = hdr.findIndex((h) => /^範圍$/.test(h));
  const chgCol = changeColumn(text, "轉換紀錄");
  const mine = [];
  const others = [];
  if (scopeCol >= 0 && chgCol >= 0) {
    for (const r of trRows) {
      const items = scopeItems(r[scopeCol]);
      if (cellHasChange(r[chgCol] ?? "", change)) mine.push(...items);
      else others.push(...items);
    }
  }
  const wholeMine = mine.includes("整份");
  const heads = contentHeadings(text);
  return unreleasedItems(text).map((raw) => {
    // 先拆「範圍部分：說明部分」，只對範圍部分取範圍；說明文字中的引號不得改變歸屬（R3-D1）
    const head = splitUnreleasedItem(raw).scope;
    const hits = (list) => head.some((h) => list.some((x) => x !== "整份" && sameScope(h, x)));
    const isHeading = head.some((h) => heads.some((x) => sameScope(h, x)));
    let owner = "unassigned";
    if (hits(mine) || (wholeMine && isHeading)) owner = "own";
    else if (hits(others)) owner = "other";
    return { text: raw, owner, matched: head };
  });
}
/** 相容舊介面：發行範圍落在承接範圍外的清單（供舊測試使用）。 */
export function releaseScopeMismatches(text, change) {
  const ev = scopeEvidence(text, change);
  if (ev === null) return null;
  return ev.excess.map((x) => ({ row: x.row, released: x.item, transitioned: ev.transitionedText }));
}

/** 稿件章節與其下的「> 已發行：…」註記（含所引用的列號）。 */
function sectionsWithNotes(text) {
  const lines = lf(text).split("\n");
  const sections = [];
  let cur = null;
  let fence = false;
  for (const l of lines) {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    if (fence) continue;
    const h = /^(#{2,6})\s+(.+)$/.exec(l);
    if (h) { cur = { heading: h[2].trim(), notes: [] }; sections.push(cur); continue; }
    if (cur && isAnnotationLine(l, "發行")) { const m = /第\s*(\d+)\s*列/.exec(l); cur.notes.push({ line: l, row: m ? Number(m[1]) : null }); }
  }
  return sections;
}

/**
 * 逐範圍核對章節註記（發行列號、範圍、所在章節綁成同一份證據）。
 * 對每個「已發行範圍項目」：找對應章節；該章節必須有註記，且至少一則註記引用的列號是「涵蓋該範圍的發行列」之一。
 * 回傳缺項清單：[{ kind: "missing"|"wrong-row", item, heading, expectedRows, actualRows }]。
 * 範圍是「整份」或找不到對應章節標題（例如需求項目）時，退回「全稿有註記引用某個涵蓋它的發行列」即可（不誤殺）。
 */
export function annotationEvidence(text, change) {
  const ev = scopeEvidence(text, change);
  const released = ev ? ev.released : itemsWithRows(releasedScopes(text, change));
  const sections = sectionsWithNotes(text).filter((s) => !isRecordSection(s.heading));
  const allNotes = sections.flatMap((s) => s.notes);
  const gaps = [];
  const seen = new Set();
  for (const r of released) {
    if (r.item === "整份") {
      // 整份沒有特定章節：與一般範圍一致（R3-B2）——依「同 change＋同來源稿＋同範圍」合併涵蓋「整份」的所有發行列號，
      // 全稿（含發行紀錄之下的註記，不排除任何章節）有註記命中其中一列即可；不要求每個重複列各補一則註記。
      const wholeRows = [...new Set(released.filter((x) => x.item === "整份").map((x) => x.row))];
      const every = sectionsWithNotes(text).flatMap((s) => s.notes);
      const key = "整份|" + wholeRows.join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      if (!every.some((n) => n.row !== null && wholeRows.includes(n.row))) gaps.push({ kind: "missing", item: r.item, heading: null, expectedRows: wholeRows, actualRows: every.map((n) => n.row).filter((x) => x !== null) });
      continue;
    }
    const key = r.item + "|" + r.row;
    if (seen.has(key)) continue;
    seen.add(key);
    const secs = sections.filter((s) => sameScope(s.heading, r.item));
    // 涵蓋此範圍的發行列（同一範圍可能出現在多列）
    const rows = [...new Set(released.filter((x) => sameScope(x.item, r.item)).map((x) => x.row))];
    if (!secs.length) {
      if (!allNotes.some((n) => n.row !== null && rows.includes(n.row))) gaps.push({ kind: "missing", item: r.item, heading: null, expectedRows: rows, actualRows: allNotes.map((n) => n.row).filter((x) => x !== null) });
      continue;
    }
    const notes = secs.flatMap((s) => s.notes);
    if (!notes.length) { gaps.push({ kind: "missing", item: r.item, heading: secs[0].heading, expectedRows: rows, actualRows: [] }); continue; }
    if (!notes.some((n) => n.row !== null && rows.includes(n.row))) gaps.push({ kind: "wrong-row", item: r.item, heading: secs[0].heading, expectedRows: rows, actualRows: notes.map((n) => n.row) });
  }
  // 去重（同一章節同一缺項只列一次）
  const uniq = new Map(gaps.map((g) => [g.kind + "|" + g.heading + "|" + g.item, g]));
  return [...uniq.values()];
}

/** 舊介面：是否至少有一個對應章節有註記（不再用於 complete 判斷）。 */
export function annotationSections(text, scopeValues) {
  const sections = sectionsWithNotes(text);
  const wanted = [...new Set(scopeValues.flatMap(scopeItems))].filter((x) => x && x !== "整份");
  const found = sections.filter((s) => s.notes.length && !isRecordSection(s.heading)).map((s) => s.heading);
  if (!wanted.length) return { ok: found.length > 0, found, expected: [], whole: true };
  const expectedSecs = sections.filter((s) => wanted.some((w) => sameScope(s.heading, w)));
  if (!expectedSecs.length) return { ok: found.length > 0, found, expected: [], unmatched: true };
  return { ok: expectedSecs.some((s) => s.notes.length), found, expected: expectedSecs.map((s) => s.heading) };
}
