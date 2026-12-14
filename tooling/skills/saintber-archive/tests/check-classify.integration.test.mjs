// IMPL-R3 第四輪（SD2-1 review-sd2-r3c.md R3-C1～C3）：章節內容判定整理成單一規則後的測試。
// 規則（見 verification.md 的規則表）：
//   1. 章節分類：二級章節若「正規化標題完整等於管理名稱集合（含別名）之一」是管理章節，其餘一律是內容章節（無論有無編號）。
//   2. 範圍歸屬：本 change 承接／他 change 承接／未被承接；整份承接時，所有內容章節都屬本 change。
//   3. 尚未發行項目：歸屬本 change 者與發行事實矛盾，不得 complete（逐項列出）；他 change 或未承接者合法，仍可 complete。
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { check } from "../scripts/check.mjs";
import { archive } from "../scripts/archive.mjs";
import { adopt } from "../../../speckit/extension/scripts/adopt.mjs";
import { classifyHeading, contentHeadings, unreleasedOwnership } from "../scripts/lib/draft.mjs";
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

/** sections：[{ h, note? }]；transition／release：表列字串；tail：附在稿末（如「尚未發行」）。 */
function draft({ sections, transition, release, tail = "" }) {
  const body = sections.map((s) => `${s.h}\n${s.note ? note(s.note) : ""}${s.body ?? ""}\n`).join("");
  return `# 設計\n\n- 狀態：部分已發行（見發行紀錄）\n\n${body}## 轉換紀錄\n\n${TH}${transition}\n## 發行紀錄\n\n${RH}${release}${tail}`;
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

// ── 單元：章節分類是單一規則 ──
test("classifyHeading：管理章節＝正規化標題完整等於管理名稱（含別名、含編號／§／全形／冒號）；其餘一律是內容章節", () => {
  for (const h of ["驗證紀錄", "1 驗證紀錄", "1. 驗證紀錄", "§1 驗證紀錄", "１．驗證紀錄", "驗證紀錄：", "第1節 驗證紀錄", "驗證", "Verification", "轉換紀錄", "2 發行紀錄", "尚未發行", "需求修訂記錄", "修訂記錄", "採納紀錄", "目前決策", "本次範圍", "尚未實作", "撤回／取消紀錄"]) {
    assert.equal(classifyHeading(h), "admin", h);
  }
  for (const h of ["通知", "重試", "3 本次功能", "§9 另一功能", "驗證流程設計", "驗證紀錄格式", "發行策略", "尚未發行項目的處理"]) {
    assert.equal(classifyHeading(h), "content", `${h}（以「起首相同」比對會被誤殺；完整比對才對）`);
  }
});

test("contentHeadings：無編號與有編號的內容章節都算，管理章節（含帶編號）排除", () => {
  const t = "# x\n\n## 通知\n\n## 3 本次功能\n\n## 1 驗證紀錄\n\n## 驗證紀錄\n\n## 重試\n\n## 轉換紀錄\n\n## 發行紀錄\n";
  assert.deepEqual(contentHeadings(t), ["通知", "3 本次功能", "重試"]);
});

// ── R3-C1：整份承接，無編號內容章節不得被漏掉 ──
test("R3-C1 whole_unnumbered_missing：整份承接、只發行「通知」，「重試」沒有發行證據 → 不得 complete，列出缺項", () => {
  const r = run(draft({ sections: [{ h: "## 通知", note: 1 }, { h: "## 重試" }], transition: tr("整份"), release: rel("「通知」") }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /整份承接未被涵蓋：稿內章節 "重試"/);
});

test("控制 whole_unnumbered_all：無編號章節全部發行並各有註記 → complete", () => {
  assert.equal(run(draft({ sections: [{ h: "## 通知", note: 1 }, { h: "## 重試", note: 2 }], transition: tr("整份"), release: rel("「通知」") + rel("「重試」") })).state, "complete");
});

test("混合：無編號＋有編號章節並存，整份承接，漏掉任一個都要列出", () => {
  const sections = [{ h: "## 3 本次功能", note: 1 }, { h: "## 重試" }, { h: "## 9 另一功能" }];
  const r = run(draft({ sections, transition: tr("整份"), release: rel("「§3 本次功能」") }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /稿內章節 "重試"/);
  assert.match(missing(r), /稿內章節 "9 另一功能"/);
  assert.doesNotMatch(missing(r), /稿內章節 "3 本次功能"/);
});

// ── R3-C3：帶編號的管理章節不得被當內容章節 ──
test("R3-C3 whole_numbered_admin_excluded：整份承接，§3、§9 都發行，另有「## 1 驗證紀錄」→ complete（不得要求補虛假的功能發行列）", () => {
  const sections = [{ h: "## 3 本次功能", note: 1 }, { h: "## 9 另一功能", note: 2 }, { h: "## 1 驗證紀錄", body: "結論：完成\n" }];
  assert.equal(run(draft({ sections, transition: tr("整份"), release: rel("「§3 本次功能」") + rel("「§9 另一功能」") })).state, "complete");
});

test("對照 whole_plain_admin_excluded：無編號的「## 驗證紀錄」同樣 complete；別名（修訂記錄、Verification）與冒號寫法也排除", () => {
  for (const h of ["## 驗證紀錄", "## 修訂記錄", "## Verification", "## 驗證紀錄：", "## §2．採納紀錄"]) {
    const sections = [{ h: "## 3 本次功能", note: 1 }, { h }];
    assert.equal(run(draft({ sections, transition: tr("整份"), release: rel("「§3 本次功能」") })).state, "complete", h);
  }
});

test("反向：名稱只是「起首相同」的內容章節（驗證流程設計）不是管理章節，整份承接時要求發行證據", () => {
  const r = run(draft({ sections: [{ h: "## 3 本次功能", note: 1 }, { h: "## 驗證流程設計" }], transition: tr("整份"), release: rel("「§3 本次功能」") }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /稿內章節 "驗證流程設計"/);
});

// ── R3-C2：有限承接範圍內的尚未發行 ──
test("R3-C2 partial_pending_this_change：本 change 承接並發行 §3，同稿「尚未發行」又明列 §3 → 揭露矛盾，不得 complete", () => {
  const r = run(draft({ sections: [{ h: "## 3 本次功能", note: 1 }, { h: "## 9 另一功能" }], transition: tr("「§3 本次功能」"), release: rel("「§3 本次功能」"), tail: "\n### 尚未發行\n- 「§3 本次功能」：未實作，未發行\n" }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /尚未發行[^\n]*3 本次功能[^\n]*矛盾|矛盾[^\n]*3 本次功能/);
});

test("R3-C2 partial_mixed_pending_own_and_other：§9 由他 change 承接並尚未發行（合法），另明列本 change 的 §3 尚未發行 → 只揭露 §3，不得 complete", () => {
  const r = run(draft({
    sections: [{ h: "## 3 本次功能", note: 1 }, { h: "## 9 另一功能" }],
    transition: tr("「§3 本次功能」") + tr("「§9 另一功能」", "003-other", "specs/003-other/"),
    release: rel("「§3 本次功能」"),
    tail: "\n### 尚未發行\n- 「§9 另一功能」：另一 change 未發行\n- 「§3 本次功能」：本 change 尚未實作／未發行\n",
  }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /矛盾[^\n]*3 本次功能|3 本次功能[^\n]*矛盾/);
  assert.doesNotMatch(missing(r), /矛盾[^\n]*9 另一功能/, "§9 屬他 change，不得被當成本 change 的矛盾");
});

test("保留 partial_pending_other_change：§9 由他 change 承接並明列尚未發行 → 仍 complete", () => {
  assert.equal(run(draft({ sections: [{ h: "## 3 本次功能", note: 1 }, { h: "## 9 另一功能" }], transition: tr("「§3 本次功能」") + tr("「§9 另一功能」", "003-other", "specs/003-other/"), release: rel("「§3 本次功能」"), tail: "\n### 尚未發行\n- 「§9 另一功能」：未實作，待另一 change\n" })).state, "complete");
});

test("保留 partial_pending_not_assigned：§9 沒被任何轉換列承接、明列尚未發行 → 仍 complete", () => {
  assert.equal(run(draft({ sections: [{ h: "## 3 本次功能", note: 1 }, { h: "## 9 另一功能" }], transition: tr("「§3 本次功能」"), release: rel("「§3 本次功能」"), tail: "\n### 尚未發行\n- 「§9 另一功能」：未實作，未被本 change 承接\n" })).state, "complete");
});

// ── 自行補的邊界反例（同一規則的邊界）──
test("邊界：尚未發行項目用不同寫法指到本 change 範圍（無引號、§ 省略、編號只寫數字、全形）→ 一律視為屬本 change", () => {
  for (const item of ["§3 本次功能：未實作", "3. 本次功能 尚未實作", "「３　本次功能」未發行", "第3節 本次功能：尚未發行"]) {
    const r = run(draft({ sections: [{ h: "## 3 本次功能", note: 1 }, { h: "## 9 另一功能" }], transition: tr("「§3 本次功能」"), release: rel("「§3 本次功能」"), tail: `\n### 尚未發行\n- ${item}\n` }));
    assert.equal(r.state, "resumable", item);
  }
});

test("邊界：尚未發行項目只寫章節編號相同但標題不同（§3 另一標題）→ 不是同一章，不誤殺", () => {
  assert.equal(run(draft({ sections: [{ h: "## 3 本次功能", note: 1 }, { h: "## 9 另一功能" }], transition: tr("「§3 本次功能」"), release: rel("「§3 本次功能」"), tail: "\n### 尚未發行\n- 「§3 完全不同的標題」：未實作\n" })).state, "complete");
});

test("邊界：整份承接＋整份發行，稿內有無編號章節與「尚未發行」區段內其他章節的條目 → 仍因尚未發行不得 complete（既有 R3-B1 保留）", () => {
  const r = run(draft({ sections: [{ h: "## 通知", note: 1 }, { h: "## 重試" }], transition: tr("整份"), release: rel("整份"), tail: "\n### 尚未發行\n- 「重試」：未實作，未發行\n" }));
  assert.equal(r.state, "resumable");
  assert.match(missing(r), /尚未發行/);
});

test("邊界：尚未發行區段標題寫法（## 尚未發行／### 尚未發行（本次標記時）／帶編號）都辨識", () => {
  for (const head of ["## 尚未發行", "### 尚未發行（本次標記時）", "## 5 尚未發行"]) {
    const r = run(draft({ sections: [{ h: "## 3 本次功能", note: 1 }], transition: tr("「§3 本次功能」"), release: rel("「§3 本次功能」"), tail: `\n${head}\n- 「§3 本次功能」：未實作\n` }));
    assert.equal(r.state, "resumable", head);
  }
});

test("unreleasedOwnership 單元：逐項回傳歸屬 own／other／unassigned", () => {
  const t = draft({
    sections: [{ h: "## 3 本次功能", note: 1 }, { h: "## 9 另一功能" }, { h: "## 7 第三功能" }],
    transition: tr("「§3 本次功能」") + tr("「§9 另一功能」", "003-other", "specs/003-other/"),
    release: rel("「§3 本次功能」"),
    tail: "\n### 尚未發行\n- 「§3 本次功能」：x\n- 「§9 另一功能」：y\n- 「§7 第三功能」：z\n",
  });
  const own = unreleasedOwnership(t, "002-x");
  const by = Object.fromEntries(own.map((o) => [o.text.replace(/[「」：xyz ]/g, ""), o.owner]));
  assert.deepEqual(Object.values(by).sort(), ["other", "own", "unassigned"]);
});
