# saintber-archive 技能交付與驗證

- 日期：2026-10-16（更新：2026-12-14）；狀態：已實作並完成第五輪修補與 SD2 獨立複驗 **PASS**（可收斂收尾），限下列範圍；**未提交**（變更在工作目錄，提交由 PM 處理）。
- owner：Hub（saintber）。
- 依據：[設計 r9](../saintber-archive/design.md)（SD2 獨立審閱通過）與使用者裁決 D1–D8。
- baseline-commit：`fef2864`。
- 流程：A 直接開發（設計稿＋本驗證紀錄），不使用 Spec Kit。
- 本次範圍：`speckit-hub-archive` 更名為 `saintber-archive`（技能、自有安裝器、封存腳本搬移）、唯讀 `check.mjs`、共用 lib（`tooling/lifecycle/`）、hub 擴充移除 archive、`saintber-intent`／`saintber-design` 增發行紀錄讀檔指引、文件同步、Hub 與 forge-explorer 重裝。
- 尚未實作／不宣稱：見「未驗證與限制」。ADR-0006 仍是 Proposed，**技能存在不代表治理採納**。

## 變更摘要

- `git mv`：`archive.mjs`、archive 整合測試、指令說明（成為 `SKILL.md`）→ `tooling/skills/saintber-archive/`。`hardening` 測試按案例拆分：archive 案例搬到技能（路徑穿越案例拆成 adopt／archive 兩份），adopt／context 案例原地保留，只改 import。
- 共用 lib 正本 `tooling/lifecycle/lib/`（`git`、`markdown`、`project`、`requirements`、`safety`、`workpackage`），`sync.mjs`（含 `--check`）複製到擴充與技能兩個來源樹；`workpackage.mjs` 從 `adopt.mjs` 拆出（`AdoptError`、`field`、`readWorkPackage`、`verificationPassed`、`adoptionState`），`adopt.mjs` 重新匯出，行為不變。
- `archive.mjs` 新增純讀取匯出 `verifyArchiveReadonly`、`recordedArchiveStatus`；`archive.md` 格式與驗證邏輯不變。
- 新增：`check.mjs`、`lib/target.mjs`、`lib/draft.mjs`、`install.mjs`、`install.test.mjs`、`SKILL.md`、`README.md`。
- `extension.yml` 移除 `speckit.hub.archive`；`install.mjs` 檢查改 context／adopt；adopt 指令說明的下一步改指 `saintber-archive`。
- 文件：AGENTS、development-workflows（含新 §12.6）、speckit-workflow、intent-workflow、speckit-extension-design（更名註記）、docs/README、migration-status、tooling/skills/README、saintber-design/README、speckit README。

## 自動化測試

| 測試 | 結果（2026-12-14 最新工作區全套重跑，合計 275 通過、0 失敗） |
|---|---|
| hub 擴充 `tests/run-all.mjs all` | 61 通過、0 失敗（單元 1 檔、整合 4 檔；含新增 V5 獨立載入 1 項） |
| `saintber-archive/tests/run-all.mjs all` | 165 通過、0 失敗（13 個整合測試檔：`archive.integration` 10＋`hardening.integration` 19［搬移 29］＋`check.integration` 21＋`check-review` 5＋`check-scope` 5＋`check-precision` 9＋`check-cli` 8＋`target-boundary` 6＋`check-scope-section` 12＋`check-multiscope` 15＋`check-whole` 13＋`check-classify` 17＋`check-r3f` 25；2026-12-14 重跑耗時約 5 分 29 秒，無暫時性錯誤） |
| `saintber-archive/install.test.mjs` | 17 通過、0 失敗 |
| `saintber-intent`／`saintber-design` `install.test.mjs` | 15／13 通過、0 失敗（各新增 1 項） |
| `tooling/lifecycle/sync.test.mjs`；`sync.mjs --check` | 4 通過、0 失敗；共用 lib 一致（Hub 與 forge-explorer 4 處安裝產物＋Gemini TOML 共 45 項比對 0 差異） |

搬移相容：基準（搬移前）擴充測試 88 項全過；以測試名稱清單（`.team/.../work/baseline-tests.txt` 與 `after-tests.txt`）逐項比對，基準的每個案例仍存在（僅「路徑穿越」一案拆成兩份，故合計多 1）。不以總數推論。舊封存（含 Manifest）仍通過驗證（`verifyArchiveReadonly` 與 `archive()` 逐案一致且不改動目標）。

## V1–V10 對照

| # | 驗證位置 |
|---|---|
| V1 取消／被取代無 verification | `check.integration`（豁免、`STATUS_CONFLICT`）；archive 整合測試（腳本照規則封存）；行為驗收 11 |
| V2 A 採納衝突 | `check.integration`（A 續做、唯讀）；行為驗收 5（技能停止、稿件不變） |
| V3 B 封存後只更新一份來源稿 | `check.integration`（resumable→complete、封存不變）；行為驗收 10 |
| V4 工作包含 Not Done | `check.integration`（NOT_VERIFIED）；行為驗收 7 |
| V5 獨立安裝 | `archive install.test`（安裝版 import 不外指、可執行）；`standalone.integration`（擴充側）；`sync.test`（兩邊互不依賴） |
| V6 指定 B 無 `.specify/` | `check.integration`、安裝版 CLI 結束碼 2；行為驗收 6 |
| V7 來源稿缺失／矛盾 | 行為驗收 9（技能判斷；機械面見限制 G3） |
| V8 已 adopt 則直接封存 | `check.integration`（`adoption.adopted`）；行為驗收 9 |
| V9 無來源稿 | `check.integration`（`noSourceDraft`）；行為驗收 9 |
| V10 部分發行＋取消 | `check.integration`（resumable→complete）；行為驗收 11 |

## 安裝與入口一致

- 順序依 D8：先安裝 `saintber-archive`（Hub、forge-explorer 各 created 23），以安裝版 `check.mjs`／`archive.mjs` 實際執行驗證，之後才重裝 hub 擴充。安裝前狀態與 `.registry` 備份在 `.team/team-b7cda8ba/work/backup-install/`。
- 重裝後：兩專案的 `.registry` `registered_commands` 只剩 context、adopt；`speckit-hub-archive` 入口（claude／codex）已不存在；`specify integration status`：Modified 0、Missing 0；`saintber-archive`／`intent`／`design` 重跑安裝皆 unchanged（最後一次因 SKILL 補字更新 3 個入口後再核對 0/0）。
- 只用 `install.mjs`／`specify` 重產，未手改 `.claude`、`.agents`、`.specify` 產生物或上游 `speckit-*`。

## 修復紀錄（task-7 初審與 PM 決定）

- ① problems 優先：baseline 或驗證紀錄有問題時 `check.mjs` 不再回 resumable／complete；驗證結論要求同一行有完成／通過／Done 且不含 Not Done／未完成／失敗。
- ② B 補機械事實：`changed`、`candidates`、`effectiveSpecChanges`。
- ③ B complete 需發行列、狀態、章節註記、轉換列目前位置指向封存；change 比對改完整 ID（002-x 不匹配 002-xyz）。
- G4（PM 決定補做）：A 輸出 `files[].releases`（既有發行列範圍，供冪等鍵比對）；A 的 `changed`／`candidates` 範圍限縮：其他稿件的檔案與被其他稿提及路徑涵蓋的檔案不列為本稿設計外候選，改列 `outOfScope`（附原因，`changed` 保留完整事實）。回歸測試：冪等 2、限縮不誤報 1、不漏報 2。
- 證據精確性（SD2-1 變異回饋）：驗證結論只認權威位置（`## Final Status` 第一項；沒有才取第一個「結論／結果：」行），另一道 Gate 的「結果：通過」不能蓋過 Not Done；發行／轉換／撤回紀錄以表頭定位「對應 change」欄，其他欄提到本 ID 不算；章節註記必須引用本 change 的實際發行列號（取消註記須提到本 change）；轉換列「目前位置」須指向 `archive/changes/<本 change>/`；A 採納路徑改邊界比對（`feat-extra` 不等於 `feat`）。反例測試 9 則，並以**變異驗證**逐點把新邏輯改回舊寫法（任一行放行、`hasAnnotation` 永遠 true、掃全列、位置只要含 archive/changes/、`includes`）——五個變異全被反例測試攔下，檔案已還原並 `cmp` 確認。
- IMPL-R5：已知拒絕（closed／needs-clarification／檢查未通過）的 `--json` 一律含 `error` 與 `message`（代碼：CLOSED、NO_PROPOSAL、NOT_VERIFIED、NO_BASELINE、BASELINE_INVALID、NO_CHANGE、INCONSISTENT、TARGET_INCOMPLETE、STATUS_CONFLICT、NEEDS_CLARIFICATION），結束碼 2；可進行的結果沒有 error。CLI 測試 8 則。
- V6 Hub 內 Tool 反例（SD2-1）：B 入口原本經 `resolveProject` 向上找 `.specify/`，Tool 沒有自己的 `.specify/` 而父 Hub 有同名 change 時會解析到 Hub（`check.mjs` 回 ready；`archive.mjs` CLI 則可能封存 Hub 的工作包）。已在 `target.mjs` 的 B 入口先確認目標專案邊界，目標專案自己沒有 `.specify/` 就停止（`PROJECT_INVALID`）；`archive.mjs` CLI 改走同一入口，`archive()` 函式與 `resolveProject`、adopt、context 都未改。測試 6 則（先確認 3 則在修復前失敗）。
- IMPL-R3 殘留（SD2 複驗發現的缺陷，task-8）：B 模式 `complete` 原本只查發行列／狀態／註記／位置存在，不核對**範圍**與**章節**。SD2-1 探針（`work/sd2-recheck-20261019/scope-section-probes.json`）兩案仍回 `complete`、結束碼 0：(1) `wrong_release_scope`：發行列「已發行範圍」=「§9 另一功能」，轉換列承接「§3 本次功能」；(2) `wrong_annotation_section`：`> 已發行：…` 註記放在 §9，不在被承接的 §3。修法（只在 `check.mjs`／`lib/draft.mjs`，未放寬其他判斷）：發行範圍必須落在轉換列「範圍」承接的範圍內（`scopeCovers`：忽略引號、`§`、編號寫法、全形空白；編號與標題分開比對，`§3`≠`§30`、「通知」≠「通知設定」、同編號不同標題不同章；承接「整份」涵蓋一切、發行「整份」須承接也是整份；承接範圍欄缺失不默默放行）；註記必須在與已發行範圍對應的章節標題下（`annotationSections`；範圍不是章節標題而是需求項目時退回「有註記即可」）。不一致時 `resumable` 並列出「範圍不一致：發行紀錄第 N 列的已發行範圍 … 不在轉換紀錄承接的範圍 … 內」與「註記所在章節不對：註記在 … ，應在 … 下」。測試 `check-scope-section` 12 則（正向 positive 仍 complete；先以空殼確認 3 則在舊行為下失敗再實作；正規化不誤殺 4 種寫法；子集、整份、邊界），並做**變異驗證**：scopeCovers 永遠 true、章節核對永遠通過、sameScope 用子字串、sameScope 忽略編號、範圍核對不接上 check.mjs，五個變異全被攔下。**未重放 SD2-1 原始 fixture**（重放需改寫其稿，被權限判定擋下，未繞過）；探針稿的等價案例已在測試中涵蓋，仍請 SD2-1 以其原始探針複驗。
- IMPL-R3 第二輪（SD2 第二輪複驗發現，task-10）：task-8 只做了單向「發行範圍⊆承接範圍」與「任一章有註記」，SD2-1 的 12 個擴充探針（`work/sd2-r3-20261019/extended-probes.json`）中 5 個多範圍反例仍回 `complete`／`ok=true`／CLI 結束碼 0：`multi_missing_release_scope9`、`multi_separate_transition_rows_missing_release9`（承接 §3＋§9 卻只發行 §3）、`multi_missing_annotation_scope9`、`multi_separate_release_rows_missing_note9`（§9 缺註記）、`multi_wrong_row_per_section`（兩章引用列號對調）。三個面向已修（只在 `check.mjs`／`lib/draft.mjs`）：(R3-1) 補上**覆蓋檢查**——本 change 承接的每個範圍都要有發行證據，缺的逐項列為「缺發行範圍」（`scopeEvidence`）；(R3-2) 章節註記**逐範圍**核對，每個已發行範圍的對應章節都要有註記，缺的逐項列為「缺章節註記」；(R3-3) 發行列號、範圍、所在章節綁成同一份證據（`annotationEvidence`），註記引用的列號必須是涵蓋該範圍的發行列，否則「列號不符」並兩章各列一項。缺項逐項列在 `resumable.missing`，不是單一錯誤。原本把「承接兩項、只發行一項」固定為 `complete` 的測試是錯的，已改正期望。`整份` 沒有特定章節，退回全稿有引用該發行列的註記即可——這是我實作時引入、被既有測試抓到並修正的真 bug。合法部分發行（來源稿另有**未由本 change 承接**的範圍）仍 `complete`。測試 `check-multiscope` 15 則（5 反例＋逐項列出＋合併列／分列／一列承接兩列發行三種完整多範圍＋合法部分發行＋發行超出承接＋4 種格式差異正向控制），先確認反例在舊行為下失敗再實作；**變異驗證**五點（承接覆蓋檢查拿掉、缺發行恆空、列號不綁、缺註記不列、check 不接 annotationEvidence）全被攔下，檔案已還原並 `cmp` 確認。以 SD2-1 的 12 個探針稿在我自建的 %TEMP% fixture（不動 SD2 的 fixture）重放：12 案全部符合預期（原 5 個反例改為 `resumable` 並逐項列缺；7 個正向控制仍 `complete`）。
- IMPL-R3 第三輪（SD2 第三輪複驗發現，task-13；`work/review-sd2-r3b.md` R3-B1、R3-B2）：第二輪修法仍漏掉「轉換列承接『整份』」的兩個情形。(R3-B1，高) 承接「整份」時，覆蓋檢查只看「有沒有任何發行項目」（`released.length ? [] : …`），發行只記 §3、§9 沒補仍回 `complete`；稿內明寫「### 尚未發行」＋「§9：未實作，未發行」也仍 `complete`。修法：整份承接必須有可證明完整涵蓋的發行證據——發行「整份」，或發行列涵蓋稿內所有內容章節（`contentHeadings`，排除轉換／發行／撤回紀錄、尚未發行、驗證紀錄等管理章節）；缺的章節逐項列為「整份承接未被涵蓋」，稿內有「尚未發行」項目時逐項列為「稿內標示尚未發行」且不得 `complete`。這與「本 change 承接的是 §3、§9 未由本 change 承接」的合法部分發行不同，後者仍 `complete`。(R3-B2，中) 「整份」的註記關聯用了與一般範圍不同的規則（要求每個發行列各有註記），重複的「整份」發行列會要求多補一則註記。修法：依「同 change＋同來源稿＋同範圍」合併涵蓋該範圍的所有發行列號，註記命中其中一列即可（與一般範圍一致）；無有效列號、引用其他 change 的列號仍不放行。`check-scope-section` 原把「承接整份、發行只有 §3」斷言為 `complete`，是錯誤正例，已改正。測試 `check-whole` 13 則（失敗案 `whole_transition_partial_release`、`whole_transition_explicit_unreleased_scope9`、`whole_same_scope_duplicate_rows` 先寫成測試並確認在舊行為下失敗，再修；保留 `whole_scope_complete`、合併列／分列完整、合法部分發行、其他 change 承接、無效列號與其他 change 列號負例）。**變異驗證**五點（整份只要有任一發行就放行、忽略尚未發行標示、整份註記回到每列各要一則、註記任何列號都放行、不檢查列號）全被攔下；其中「回到每列各要一則」第一次變異沒改到判斷條件而未被攔，我發現後重做才確認被攔，檔案已還原並 `cmp`。以 SD2-1 的 31 個探針（r3b 的 additional／whole-explicit＋前兩輪的 extended／scope-section）在我自建的 %TEMP% fixture 重放：31 案全部符合預期。
- 第三輪全套重跑的實際過程（如實）：第一次 122/123，失敗的是 task-8 寫的 `check-scope-section` 舊案，它把「承接整份、發行只有 §3」斷言為 `complete`，正是 R3-B1 指出的錯誤正例，已改正期望（測試錯，不是實作錯）；第二次 122/123，失敗的是 `check-whole` 的 R3-B2 案，錯誤為 `spawnSync git UNKNOWN`（作業系統層暫時錯誤，不是斷言失敗），該檔單獨重跑 13/13；第三次 123/123。這次暫時性錯誤我不當成已排除的風險，只記錄現象：測試大量啟動 git 子程序，同機並行時偶發。hub 擴充 61/61、安裝器與 sync 49/49、`sync --check` 一致。重裝 Hub 與 forge-explorer：modified 0／missing 0，44 個檔案與 source 逐檔相同。
- IMPL-R3 第四輪（SD2 第四輪複驗發現，task-14；`work/review-sd2-r3c.md` R3-C1～C3）：三個缺陷其實都出在同一層——「哪些章節算內容、哪些算管理、哪些屬本 change」。這是第四輪發現這一層的邊界，因此這輪**不再逐案補洞，先把判定整理成單一、可預測的規則**（下表），再修：(R3-C1，高) 整份承接時，無編號的內容章節（如「重試」）被 `contentHeadings` 因「必須有前導編號」漏掉，仍 `complete`；(R3-C2，高) 本 change 承接並發行的範圍，同稿「尚未發行」又明寫它「未實作，未發行」，仍 `complete`（`partial_pending_this_change`、`partial_mixed_pending_own_and_other`）；(R3-C3，中) 帶編號的管理章節（「## 1 驗證紀錄」）因管理名稱以原始標題「起首」比對而被當成內容章節，要求補虛假的功能發行列。

  **章節判定規則表（單一規則，供核對）**

  | 判定 | 規則 | 實作 |
  |---|---|---|
  | 章節分類（內容／管理） | 二級章節標題先正規化：NFKC（全形→半形）、去前導編號（`3`、`3.`、`§3`、`第3節`、`１．`）、去結尾括號說明與冒號、轉小寫；再與管理名稱集合（含別名）**完整比對**。命中＝管理章節，其餘**一律是內容章節，不論有無編號**。「驗證流程設計」「驗證紀錄格式」只是起首相同，不是管理章節 | `classifyHeading`、`ADMIN_HEADINGS`、`contentHeadings` |
  | 管理名稱集合 | 轉換紀錄、發行紀錄、撤回/取消紀錄、尚未發行、需求修訂記錄／修訂記錄（及「紀錄」寫法）、驗證紀錄／驗證／Verification、採納紀錄／採納、目前決策、本次範圍、尚未實作、問題、背景、狀態 | 同上 |
  | 範圍歸屬（某範圍屬誰） | 以轉換紀錄的「對應 change」欄決定：本 change 承接＝**本 change**；他 change 承接＝**他 change**；沒有任何轉換列承接＝**未被承接**。本 change 承接「整份」時，所有內容章節都屬本 change | `unreleasedOwnership`、`scopeEvidence` |
  | 整份承接的覆蓋 | 發行「整份」，或發行列涵蓋稿內**所有內容章節**（上面分類結果）；缺的章節逐項列為「整份承接未被涵蓋」 | `scopeEvidence` |
  | 「尚未發行」項目 | 逐項判歸屬：**屬本 change** → 與發行事實矛盾，逐項列為「尚未發行與發行事實矛盾」，不得 `complete`；**屬他 change 或未被承接** → 合法，仍可 `complete`。整份承接時任何尚未發行項目都不得 `complete`（沿用 R3-B1）。不是「全稿有尚未發行就一律阻擋」 | `unreleasedOwnership`、`scopeEvidence.contradictions` |
  | 尚未發行項目的範圍寫法 | 容忍 `「§3 本次功能」：…`、`§3 本次功能：…`、`3. 本次功能 尚未實作`（去結尾狀態詞）、全形、`第3節 …`；以「編號＋標題」比對（`sameScope`），編號相同但標題不同不是同一章 | 同上 |
  | 「尚未發行」區段標題 | `## 尚未發行`、`### 尚未發行（本次標記時）`、`## 5 尚未發行` 都辨識（同一個分類函式） | `unreleasedItems` |

  測試 `check-classify` 17 則：先把 4 案（`whole_unnumbered_missing`、`partial_pending_this_change`、`partial_mixed_pending_own_and_other`、`whole_numbered_admin_excluded`）寫成失敗測試，確認在舊行為下失敗，再修；另自行補的邊界反例（無編號＋有編號混合；管理章節別名、冒號、§／全形寫法；名稱只是起首相同的內容章節；尚未發行項目用 4 種寫法指到本 change 範圍；編號相同標題不同不誤殺；整份承接＋尚未發行區段的其他章節條目；尚未發行區段標題的 3 種寫法；歸屬單元測試）。保留 `partial_pending_other_change`、`partial_pending_not_assigned` 兩個合法正例與原 `whole_scope_complete`、重複列等控制。**變異驗證**六點（內容章節要求編號＝C1 舊行為、管理章節起首比對＝C3 舊行為、管理章節不處理編號、有限承接不檢查本 change 尚未發行＝C2 舊行為、全稿尚未發行一律當矛盾＝過度阻擋、他 change 範圍也歸本 change）全被攔下，檔案已還原並 `cmp`；其中「過度阻擋」那一點專門驗證兩個合法正例不退步。以 SD2-1 的 **46 案**（round3 15＋additional 15＋extended 12＋scope-section 3＋whole-explicit 1，含前三輪的 31 案）在我自建的 %TEMP% fixture，先對 source 再對**安裝版**各重放一次：**46 案全部符合預期**。全套：hub 擴充 61、archive 140（0 失敗，這輪沒有出現 `spawnSync` 暫時錯誤）、安裝器與 sync 49、`sync --check` 一致；重裝 Hub 與 forge-explorer：modified 0／missing 0，44 個檔案與 source 逐檔相同。
- IMPL-R3 第五輪（SD2 第五輪複驗發現，task-15；`work/review-sd2-r3d.md` R3-D1、R3-D2，A 類）：兩個缺陷的共同點是**用文字格式推斷結構**，所以這輪除了修這兩個，還依要求盤點其他仍以整行 regex／includes 推斷結構的地方。(R3-D1，高) 「尚未發行」項目先對整行取引號，只要說明文字裡有引號，就捨棄冒號前真正的範圍、改用說明裡的引號內容：`§3 本次功能：狀態為「未實作」`（本 change 的 §3，漏擋）、`§9 另一功能：與「§3 本次功能」相依，尚未實作`（他 change 的 §9，誤擋）、`§7 第三功能：與「§3 本次功能」…`（未承接的 §7，誤擋）。修法：`splitUnreleasedItem` **先拆「範圍部分：說明部分」，只對範圍部分取範圍**，說明中的引號不改變歸屬。(R3-D2，高) 標題結尾的括號與冒號只各剝一次，`（說明）：` 這種「括號後冒號」剝不乾淨，導致「### ５．尚未發行（本次標記時）：」下的項目漏擋、「## １．驗證紀錄（本次）：」被當成內容章節而誤擋。修法：`stripTrailingDecor` 迴圈剝到穩定，僅括號、僅冒號、括號後冒號、冒號後括號、多層結果一致。

  **盤點清單（以整行 regex／includes 推斷結構的位置，逐項實測而非只讀程式）**

  | 位置 | 推斷了什麼結構 | 實測結果 | 處置 |
  |---|---|---|---|
  | `unreleasedOwnership` 取範圍（D1） | 「尚未發行」項目的範圍／說明邊界 | 缺陷（引號取代範圍） | **已修**（先拆再取） |
  | `classifyHeading` 標題裝飾（D2） | 標題結尾括號＋冒號 | 缺陷（括號後冒號） | **已修**（迴圈到穩定） |
  | `sectionRows`／`sectionHeader` 區段名 | 「## 發行紀錄」「## 轉換紀錄」是不是該區段（原用原始標題完整相等） | **同類缺陷**：標題帶編號、括號、冒號時（`## 5 發行紀錄：`、`## 發行紀錄（本次）`）找不到表格，B `complete` 判定失效 | **已修**（`headingIs`，與分類同一個正規化；「發行紀錄格式」不誤認） |
  | `isRecordSection`（原寫死三個原始標題名） | 哪些章節是紀錄區段（註記證據要排除） | **同類缺陷**：帶編號／括號的紀錄標題不被排除 | **已修**（改用 `headingIs`） |
  | `hasAnnotation`／`sectionsWithNotes` 註記前綴 | 「> 已發行：」 | **同類缺陷**：兩處各寫各的，只認全形冒號；半形冒號、「>」後空白、冒號前空白不辨識，且 `annotationEvidence` 與 `hasAnnotation` 不一致 | **已修**（單一 `isAnnotationLine`，NFKC 後比對） |
  | `check.mjs` 驗證紀錄章節與 `Final Status`（原 `/^##\s+驗證紀錄/m`、`/^##\s*Final Status\s*$/`） | 哪個章節是驗證紀錄、Final Status | **同類缺陷**：`## 5 驗證紀錄`、`### 驗證紀錄`、`## １．驗證紀錄：`、`## Final Status：`、`## 1 Final Status` 都辨識不到，驗證被誤判為缺 | **已修**（`findSection`／`sectionBody`，任何等級、同一個正規化；Final Status 與驗證紀錄同級時一併帶入） |
  | `draftStatus` 狀態行（原 `/^[-*]?\s*狀態\s*[:：]/`） | 標頭「狀態」行 | **同類缺陷**：`**狀態**：…` 粗體寫法辨識不到 | **已修** |
  | `statusKind` 狀態字（原 `/^已實作（結案）/`） | 狀態是否為整份結案 | **同類缺陷**：半形括號 `已實作(結案)` 辨識不到 | **已修**（NFKC 後比對；「已實作中」不誤判） |
  | `check.mjs` 的 `baselineOf`（以 baseline-commit 後接分隔符號與 7 到 40 位十六進位字元的 regex 取值） | baseline 位置 | 實測清單項目寫法與表格儲存格寫法都辨識；起首相同的欄位名風險低 | 評估後**不改** |
  | `mentionedPaths`（反引號內含 `/` 或副檔名者視為路徑） | 設計稿提及的路徑 | 實測一般路徑正確、`` `npm test` `` 不被當成路徑；只產生「候選」不影響 `complete` | 評估後**不改** |
  | `cellHasChange`、`pathRefersTo`（ID 邊界比對） | 儲存格是否提到某 change／topic | 已在證據精確性輪以邊界比對處理（002-x≠002-xyz、feat≠feat-extra） | 無新風險 |
  | `scopeItems`／`parseScope`（引號、編號拆分） | 範圍字串的項目 | 說明引號問題的根因已在 `splitUnreleasedItem` 的呼叫側處理；範圍欄位本身仍以引號成對為準 | 評估後**不改**；仍屬「格式推斷」，見限制 |
  | `ADMIN_HEADINGS` 名稱集合 | 管理章節名稱 | 有限清單，使用者自訂管理章節名稱不在內 | **不修（已知限制 B／L1，保守阻擋）** |

  測試 `check-r3f` 25 則：先把 5 案（D1 三個失敗案＋D2 兩個失敗案）與配對正例（`own_bare_reason_plain`、`other_bare_reason_plain`、`own_quoted_scope_quoted_reason`）寫成測試，確認在舊行為下失敗再修；另補邊界反例（拆法 8 種、說明引號恰好等於他 change 範圍、半形／全形／有空白的冒號、括號冒號 8 種後綴×4 種標題、內容章節加同樣後綴仍是內容章節），以及盤點出的同類缺陷各一則。**變異驗證**九點（說明引號取代範圍、不拆冒號、只剝一次、不剝括號、區段名原始相等、註記只認全形冒號、驗證紀錄章節只認 `##` 起首、狀態行只認 `-` 起首、狀態字只認全形括號）全被攔下，檔案已還原並 `cmp`；其中「註記只認全形冒號」第一次因錨點寫錯而**沒有實際套用**，我發現後改用精確整行取代重做才算數，不把第一次當成已驗證。重放 SD2-1 的探針對**安裝版**：稿件探針 **67 案**（round4 21＋round3 15＋additional 15＋extended 12＋scope-section 3＋whole-explicit 1，含前四輪全部案例）與分類矩陣 **65 項**（33＋32，原不符的 2 項括號後冒號已修）全部符合預期。
- **SD2 獨立技術複驗（2026-12-14）：PASS（可收斂收尾）**。SD2 已完成 R3 第五輪修補之獨立複驗，確認 R3-D1、R3-D2 與同類結構推斷修補皆通過（`check-r3f` 25/25 PASS、單元探針通過、`sync --check` 一致、Hub 與 forge-explorer 4 處安裝產物 0 差異）。**已知限制 L1／B 評定為可接受收斂**：`parseScope`／`scopeItems` 仍以文字格式推斷範圍字串、`ADMIN_HEADINGS` 為有限清單（未列入的自訂管理章節名稱會被當成內容章節，整份承接時要求發行證據，屬保守阻擋方向）；若未來要根本解決，須改為結構化欄位（涉及設計 §6 格式變更，另由使用者裁決）。`check.mjs` 屬「讀檔判斷」技能的機械輔助，只提供事實，最終仍由代理與使用者判斷。**仍未獨立驗證之項目**（見下方「未驗證與限制」）：Codex／Gemini CLI 實機驗收、`forge-explorer` 獨立行為驗收、非實作者獨立代理的行為驗收。
- 技能文字補強：G1（逐段比對）、G2（`effectiveSpecChanges`）、G3（`noSourceDraft` 須先讀來源欄）、冪等與 `outOfScope` 的使用說明。

## 行為驗收（Claude，隔離 fixture）

**第二輪（現行證據）**：由 PG-1 本人建 fixture、執行已安裝版 `check.mjs`／`archive.mjs`／`adopt.mjs`，逐字保存原始輸出（28 段 JSON），共 15 項（原 12 情境，9 拆 9a／9b，另加驗證結論非完成、002-x／002-xyz）**全部 PASS**。原始報告：`.team/team-b7cda8ba/work/behavior-acceptance-report-round2.md`（同檔），fixture 在 `%TEMP%/archive-accept-r2-yaAsRI/`。

這一輪的誠實限制：執行者與實作者是同一個代理，稿件編輯與「技能判斷」是 PG-1 依 SKILL 手動做的，**不是獨立代理的判斷**；情境 3（語意偏離）、5、9b（G1–G3）的機械面只證明 check 提供了事實／無法區分，區分仍靠代理讀檔；情境 12 只核對 `saintber-intent` 技能文字，沒有實際載入另一個代理。

第一輪（子代理摘要，12 情境 PASS）保留為早期證據（`behavior-acceptance-report-round1.md`），但其原始輸出不完整，不作為主要依據。


## 未驗證與限制

- **Codex、Gemini CLI 沒有實機驗收**：只驗證入口檔與 Gemini TOML 內容一致（安裝器測試），Gemini 沒有 Spec Kit 指令，B 流程只保證 Claude／Codex。
- 行為驗收（第二輪）由實作者本人執行，非獨立代理；技能為讀檔判斷，無機械狀態鎖；偏離的語意偵測不保證完整；部署測試通過不等於行為驗收。
- A 的 `changed`／`candidates` 限縮只依「其他稿件的路徑提及」判斷：兩份稿都沒提及的檔案仍會列為候選（可能是雜訊，不影響結論）；`outOfScope` 的檔案仍須由代理確認確實不屬本次範圍。
- 未對 forge-explorer 做獨立行為驗收（安裝一致與 Hub 相同來源）。
- 安裝器沒有跨程序鎖與多檔原子交易；`sync.mjs` 為手動執行，靠測試比對防止漂移。
- 設計稿 `design.md` 已同步更新狀態為「已實作（r9；已通過 SD2 獨立複驗 PASS，待收尾／提交與後續治理採納）」，正式結案與 ADR-0006 治理採納仍由 PM／owner 決定。
- 沒有 commit／push，也沒有以 `git add` 主動 stage 內容；但設計要求用 `git mv` 保留歷史，**`git mv`／`git rm` 本身會寫入索引**：目前 `git diff --cached --name-status` 有 `R100 scripts/archive.mjs`、`R100 tests/archive.integration.test.mjs`（搬到 `tooling/skills/saintber-archive/`）與 `D speckit.hub.archive.md`（指令說明內容改寫為新的 `SKILL.md` 後，舊檔以 `git rm` 移除）。這是 `git mv` 的索引副作用，未清除；其餘變更與新檔仍在工作目錄，待 PM 處理提交。
- 搬移後測試的逐案比對（SD2-1 以備份核對）：舊 88 項中 87 個同名測試主體除空白外完全相同，唯一複合案例「路徑穿越」拆成 adopt／archive 兩份；archive 側原測資 `"a\\b"` 曾在搬移時被腳本弄壞（變成控制字元），已還原並以逐行比對確認舊檔其餘行都仍存在於新檔。
