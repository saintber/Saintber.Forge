// IMPL-R3 第五輪（SD2-1 review-sd2-r3d.md R3-D1／R3-D2）。共同根因：用文字格式推斷結構。
//   R3-D1：「尚未發行」項目要先拆「範圍部分：說明部分」，只對範圍部分取範圍；說明文字中的引號不得改變歸屬。
//   R3-D2：標題正規化要把括號與冒號的任意組合一併處理（僅括號、僅冒號、括號後冒號、冒號後括號結果一致）。
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { check } from "../scripts/check.mjs";
import { archive } from "../scripts/archive.mjs";
import { adopt } from "../../../speckit/extension/scripts/adopt.mjs";
import { classifyHeading, splitUnreleasedItem, unreleasedOwnership, unreleasedItems, sameScope, releaseRowsFor, transitionRowsFor, hasAnnotation } from "../scripts/lib/draft.mjs";
import { makeWorkspace, write, commitAll, writeWorkPackage } from "./helpers.mjs";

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
const RH = "| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |\n|---|---|---|---|---|---|---|\n";
const TH = "| 日期 | 範圍 | 對應 change | 目前位置 |\n|---|---|---|---|\n";
const note = (n) => `> 已發行：2026-10-20，見「發行紀錄」第 ${n} 列\n`;
const rel = (scope) => `| 2026-10-20 | ${scope} | 002-x | v | a → pending | cap-x | |\n`;
const tr = (scope, change = "002-x", loc = "archive/changes/002-x/") => `| 2026-10-20 | ${scope} | ${change} | ${loc} |\n`;
const S3 = "「§3 本次功能」";
const S9 = "「§9 另一功能」";

/** 兩章稿：§3 由 002-x 承接並發行；§9 由 003-other 承接（other）或沒人承接（unassigned）。item 是「尚未發行」下的一個項目。 */
function pendingDraft(item, { nine = "other", head = "### 尚未發行" } = {}) {
  const transition = tr(S3) + (nine === "other" ? tr(S9, "003-other", "specs/003-other/") : "");
  return `# 設計\n\n- 狀態：部分已發行（見發行紀錄）\n\n## 3 本次功能\n${note(1)}\n## 9 另一功能\n\n## 7 第三功能\n\n## 轉換紀錄\n\n${TH}${transition}\n## 發行紀錄\n\n${RH}${rel(S3)}\n${head}\n- ${item}\n`;
}
function run(d) {
  const ws = makeWorkspace();
  write(ws, `${TOOL}/AGENTS.md`, "# tool-a\n");
  write(ws, SPEC, EFFECTIVE);
  const base = commitAll(ws, "effective");
  const project = path.join(ws, TOOL);
  writeWorkPackage(ws, TOOL, "002-x", { baseline: base, delta: ADD2 });
  adopt({ projectRoot: project, change: "002-x" });
  archive({ projectRoot: project, change: "002-x" });
  write(project, "docs/proposals/feat/design.md", d);
  return check({ change: "002-x", root: project });
}
const missing = (r) => (r.resumable?.missing ?? []).join("\n");
const owners = (d) => unreleasedOwnership(d, "002-x").map((o) => o.owner);

// ── R3-D1：說明中的引號不得改變歸屬 ──
test("R3-D1 own_bare_reason_quoted：「§3 本次功能：狀態為「未實作」」，§3 是本 change 的 → own，不得 complete（原誤判 unassigned／complete）", () => {
  const d = pendingDraft("§3 本次功能：狀態為「未實作」");
  assert.deepEqual(owners(d), ["own"]);
  const r = run(d);
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /尚未發行與發行事實矛盾/);
});

test("R3-D1 other_bare_reason_quoted_own：「§9 另一功能：與「§3 本次功能」相依，尚未實作」，§9 屬他 change → other，仍 complete（原誤擋）", () => {
  const d = pendingDraft("§9 另一功能：與「§3 本次功能」相依，尚未實作");
  assert.deepEqual(owners(d), ["other"]);
  assert.equal(run(d).state, "complete");
});

test("R3-D1 unassigned_bare_reason_quoted_own：「§7 第三功能：與「§3 本次功能」相依，尚未實作」，§7 沒人承接 → unassigned，仍 complete（原誤擋）", () => {
  const d = pendingDraft("§7 第三功能：與「§3 本次功能」相依，尚未實作", { nine: "none" });
  assert.deepEqual(owners(d), ["unassigned"]);
  assert.equal(run(d).state, "complete");
});

// 配對正例（對照）
test("配對 own_bare_reason_plain：說明沒有引號 → own，不得 complete（原本就正確，不得退步）", () => {
  const d = pendingDraft("§3 本次功能：狀態為未實作");
  assert.deepEqual(owners(d), ["own"]);
  assert.equal(run(d).state, "resumable");
});

test("配對 other_bare_reason_plain：說明提到 §3 但沒有引號，範圍是 §9 → other，complete", () => {
  const d = pendingDraft("§9 另一功能：與§3 本次功能相依，尚未實作");
  assert.deepEqual(owners(d), ["other"]);
  assert.equal(run(d).state, "complete");
});

test("配對 own_quoted_scope_quoted_reason：「「§3 本次功能」：狀態為「未實作」」範圍與說明都有引號 → own，不得 complete", () => {
  const d = pendingDraft("「§3 本次功能」：狀態為「未實作」");
  assert.deepEqual(owners(d), ["own"]);
  assert.equal(run(d).state, "resumable");
});

// 自補邊界：範圍／說明的拆法
test("splitUnreleasedItem：先拆範圍部分與說明部分，只對範圍部分取範圍", () => {
  const cases = [
    ["§3 本次功能：狀態為「未實作」", ["§3 本次功能"], "狀態為「未實作」"],
    ["§9 另一功能：與「§3 本次功能」相依，尚未實作", ["§9 另一功能"], "與「§3 本次功能」相依，尚未實作"],
    ["「§3 本次功能」：狀態為「未實作」", ["§3 本次功能"], "狀態為「未實作」"],
    ["「§3 本次功能」「§9 另一功能」：都未實作", ["§3 本次功能", "§9 另一功能"], "都未實作"],
    ["§3 本次功能：未實作，另見「§9 另一功能」", ["§3 本次功能"], "未實作，另見「§9 另一功能」"],
    ["「§3 本次功能」未發行", ["§3 本次功能"], "未發行"],
    ["３．本次功能 尚未實作", ["3. 本次功能"], ""],
    ["第3節 本次功能：尚未發行", ["第3節 本次功能"], "尚未發行"],
  ];
  for (const [raw, scope, reason] of cases) {
    const s = splitUnreleasedItem(raw);
    // 範圍一律以 sameScope 比對（它自己正規化全形／標點／編號寫法），不逐字比對；說明部分只比對 NFKC 後的內容
    assert.equal(s.scope.length, scope.length, raw);
    scope.forEach((expected, i) => assert.ok(sameScope(s.scope[i], expected), `${raw} → ${s.scope[i]} ≠ ${expected}`));
    if (reason) assert.equal(s.reason, reason.normalize("NFKC"), raw);
  }
});

test("邊界：說明裡的引號內容恰好等於他 change 的範圍，也不能改變歸屬（範圍是 §3 → own，說明提到「§9」不使它變 other）", () => {
  const d = pendingDraft("§3 本次功能：未實作，等待「§9 另一功能」");
  assert.deepEqual(owners(d), ["own"]);
});

test("邊界：全形冒號與半形冒號、冒號前有空白，結果一致", () => {
  for (const item of ["§3 本次功能：狀態為「未實作」", "§3 本次功能: 狀態為「未實作」", "§3 本次功能 ：狀態為「未實作」"]) {
    assert.deepEqual(owners(pendingDraft(item)), ["own"], item);
  }
});

test("邊界：沒有冒號、整行就是「§3 本次功能 尚未實作」→ 仍取得範圍（去結尾狀態詞），own", () => {
  assert.deepEqual(owners(pendingDraft("§3 本次功能 尚未實作")), ["own"]);
});

// ── R3-D2：括號與冒號任意組合 ──
test("R3-D2 classifyHeading：僅括號／僅冒號／括號後冒號／冒號後括號／多層，結果一致", () => {
  const base = ["驗證紀錄", "１．驗證紀錄", "§1 驗證紀錄", "尚未發行"];
  for (const b of base) {
    for (const suffix of ["", "（本次）", "：", "（本次）：", "：（本次）", "（本次）（補充）：", "（本次標記時）：：", " （本次） ： "]) {
      assert.equal(classifyHeading(b + suffix), "admin", JSON.stringify(b + suffix));
    }
  }
  // 內容章節加同樣的後綴仍是內容章節（不因後綴被誤當管理章節）
  for (const suffix of ["", "（本次）", "：", "（本次）："]) {
    assert.equal(classifyHeading("通知" + suffix), "content", "通知" + suffix);
    assert.equal(classifyHeading("驗證流程設計" + suffix), "content", "驗證流程設計" + suffix);
  }
});

test("R3-D2 admin_parentheses_then_colon：整份承接，§3、§9 都發行，另有「## １．驗證紀錄（本次）：」→ 管理節排除，complete", () => {
  const d = `# 設計\n\n- 狀態：部分已發行（見發行紀錄）\n\n## 3 本次功能\n${note(1)}\n## 9 另一功能\n${note(2)}\n## １．驗證紀錄（本次）：\n結論：完成\n\n## 轉換紀錄\n\n${TH}${tr("整份")}\n## 發行紀錄\n\n${RH}${rel(S3)}${rel(S9)}`;
  assert.equal(run(d).state, "complete");
});

test("R3-D2 pending_parentheses_then_colon：「### ５．尚未發行（本次標記時）：」下的項目要被辨識並擋下", () => {
  const d = pendingDraft("「§3 本次功能」：未實作", { head: "### ５．尚未發行（本次標記時）：" });
  assert.equal(unreleasedItems(d).length, 1);
  assert.equal(run(d).state, "resumable");
});

test("R3-D2：尚未發行區段標題的各種括號／冒號組合都辨識（與 classifyHeading 一致）", () => {
  for (const head of ["## 尚未發行", "### 尚未發行（本次標記時）", "### 尚未發行：", "### 尚未發行（本次標記時）：", "### 尚未發行：（本次標記時）", "## 5 尚未發行（本次）：", "### １．尚未發行（補充）（本次）："]) {
    assert.equal(unreleasedItems(pendingDraft("「§3 本次功能」：未實作", { head })).length, 1, head);
  }
});

test("R3-D2：內容章節標題帶括號與冒號（「## 重試（本次）：」）整份承接時仍要求發行證據", () => {
  const d = `# 設計\n\n- 狀態：部分已發行（見發行紀錄）\n\n## 通知\n${note(1)}\n## 重試（本次）：\n\n## 轉換紀錄\n\n${TH}${tr("整份")}\n## 發行紀錄\n\n${RH}${rel("「通知」")}`;
  const r = run(d);
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /稿內章節 "重試（本次）："/);
});

// ── 盤點出的同類缺陷（task-15）：區段名與註記前綴也是「用文字格式推斷結構」 ──
test("同類：發行紀錄／轉換紀錄區段名帶編號、括號、冒號（含多層）時，表格仍要被找到（與 classifyHeading 同一個正規化）", () => {
  const cases = [["## 發行紀錄（本次）", "## 轉換紀錄"], ["## 發行紀錄：", "## 轉換紀錄"], ["## 5 發行紀錄", "## 4 轉換紀錄"], ["## 發行紀錄（本次）：", "## 轉換紀錄（本次）："], ["## ５．發行紀錄：（補充）", "## §4 轉換紀錄"]];
  for (const [relH, trH] of cases) {
    const text = `# s\n\n- 狀態：部分已發行（見發行紀錄）\n\n## 3 本次功能\n${note(1)}\n${trH}\n\n${TH}${tr(S3)}\n${relH}\n\n${RH}${rel(S3)}`;
    assert.equal(releaseRowsFor(text, "002-x").length, 1, `發行列｜${relH}`);
    assert.equal(transitionRowsFor(text, "002-x").length, 1, `轉換列｜${trH}`);
  }
});

test("同類：帶編號／括號的發行紀錄區段名，B complete 不再因找不到表格而誤報缺項", () => {
  const d = `# 設計\n\n- 狀態：部分已發行（見發行紀錄）\n\n## 3 本次功能\n${note(1)}\n## 4 轉換紀錄（本次）：\n\n${TH}${tr(S3)}\n## 5 發行紀錄：\n\n${RH}${rel(S3)}`;
  assert.equal(run(d).state, "complete");
});

test("同類：區段名只是起首相同（發行紀錄格式、轉換紀錄說明）不是該區段，表格不被誤認", () => {
  const text = `# s\n\n## 發行紀錄格式\n\n${RH}${rel(S3)}\n## 轉換紀錄說明\n\n${TH}${tr(S3)}`;
  assert.equal(releaseRowsFor(text, "002-x").length, 0);
  assert.equal(transitionRowsFor(text, "002-x").length, 0);
});

test("同類：章節註記前綴的冒號（全形／半形）與「>」後空白寫法都辨識，且仍要求引用有效列號", () => {
  for (const line of ["> 已發行：2026-10-20，見「發行紀錄」第 1 列", "> 已發行:2026-10-20，見「發行紀錄」第 1 列", ">已發行：2026-10-20，見「發行紀錄」第 1 列", ">  已發行 ： 2026-10-20，見「發行紀錄」第 1 列"]) {
    assert.equal(hasAnnotation(line + "\n", "發行", { rows: [1] }), true, line);
    assert.equal(hasAnnotation(line.replace("第 1 列", "第 9 列") + "\n", "發行", { rows: [1] }), false, "列號不符不放行：" + line);
  }
});

test("同類：半形冒號的註記（> 已發行:…）在 annotationEvidence 也被辨識（與 hasAnnotation 一致，單一辨識函式）", () => {
  const d = `# 設計\n\n- 狀態：部分已發行（見發行紀錄）\n\n## 3 本次功能\n> 已發行:2026-10-20，見「發行紀錄」第 1 列\n\n## 轉換紀錄\n\n${TH}${tr(S3)}\n## 發行紀錄\n\n${RH}${rel(S3)}`;
  assert.equal(run(d).state, "complete");
});

// ── check.mjs 的驗證紀錄判定也是「用文字格式推斷結構」：標題的編號、括號、冒號、等級寫法要與章節分類一致 ──
function verifyDraft(verif, base) {
  return `# d\n\n- 狀態：已確認\n- baseline-commit: \`${base}\`\n\n## 本次範圍\n- \`src/a.mjs\`\n\n${verif}\n\n## 轉換紀錄\n\n${TH}`;
}
function runA(verif) {
  const ws = makeWorkspace();
  write(ws, `${TOOL}/AGENTS.md`, "# tool-a\n");
  const base = commitAll(ws, "base");
  const project = path.join(ws, TOOL);
  write(project, "docs/proposals/p/design.md", verifyDraft(verif, base));
  return check({ proposal: "p", root: project });
}

test("同類：驗證紀錄章節標題的編號／括號／冒號／等級寫法都辨識（結論完成 → ok）", () => {
  for (const h of ["## 驗證紀錄", "## 驗證紀錄（本次）：", "## 5 驗證紀錄", "## １．驗證紀錄：", "### 驗證紀錄"]) {
    assert.equal(runA(`${h}\n結論：完成\n`).ok, true, h);
  }
});

test("同類：Final Status 標題的編號／括號／冒號寫法都辨識，且仍以它為準（Not Done 不被其他章節的『通過』蓋過）", () => {
  for (const h of ["## Final Status", "## Final Status：", "## Final Status（本次）", "## 1 Final Status", "### Final Status"]) {
    assert.equal(runA(`## 驗證紀錄\n\n${h}\n- Done\n`).ok, true, `${h}（Done）`);
    assert.equal(runA(`## 驗證紀錄\n\n${h}\n- Not Done\n\n## Gate A\n結果：通過\n`).ok, false, `${h}（Not Done 不得被 Gate A 蓋過）`);
  }
});

test("反向：名稱只是起首相同的章節（驗證流程設計）不是驗證紀錄章節，缺驗證紀錄仍擋下", () => {
  const r = runA("## 驗證流程設計\n結論：完成\n");
  assert.equal(r.ok, false);
  assert.match(r.problems.join(), /驗證紀錄/);
});

// ── 其餘結構推斷位置（盤點後實測有缺陷者）：狀態行與狀態字的格式 ──
import { draftStatus, statusKind } from "../scripts/lib/draft.mjs";

test("同類：狀態行格式（清單符號、粗體、半形冒號）都辨識；說明文字中的『狀態：』不蓋過標頭", () => {
  for (const line of ["- 狀態：已確認", "狀態:已確認", "**狀態**：已確認", "- **狀態**：已確認", "- 狀態 ：已確認"]) {
    assert.equal(draftStatus(line + "\n"), "已確認", line);
  }
  assert.equal(draftStatus("- 狀態：草稿\n\n內文 狀態：已實作（結案）\n"), "草稿");
  assert.equal(draftStatus("沒有狀態行\n"), null);
});

test("同類：狀態字的括號全形／半形都辨識；起首相同但不同的狀態不誤判", () => {
  assert.equal(statusKind("已實作（結案）"), "released");
  assert.equal(statusKind("已實作(結案)"), "released");
  assert.equal(statusKind("部分已發行（見發行紀錄）"), "partial");
  assert.equal(statusKind("已實作中"), "other", "「已實作中」不是結案");
  assert.equal(statusKind("已轉為 change `002-x`"), "converted");
  assert.equal(statusKind(""), "other");
});
