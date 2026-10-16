# saintber-archive 技能交付與驗證

- 日期：2026-10-16；狀態：已實作並驗證，限下列範圍；**未提交**（變更在工作目錄，提交由 PM 處理）。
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

| 測試 | 結果 |
|---|---|
| hub 擴充 `tests/run-all.mjs all` | 61 通過、0 失敗（含新增 V5 獨立載入 1 項） |
| `saintber-archive/tests/run-all.mjs all` | 83 通過、0 失敗（搬移 29＋`check.integration` 21＋`check-review` 4＋`check-scope` 5＋`check-precision` 9＋`check-cli` 8＋`target-boundary` 6＋其餘 1；最終全套重跑） |
| `saintber-archive/install.test.mjs` | 17 通過 |
| `saintber-intent`／`saintber-design` `install.test.mjs` | 15／13 通過（各新增 1 項） |
| `tooling/lifecycle/sync.test.mjs`；`sync.mjs --check` | 4 通過；一致 |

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
- 設計稿 `design.md` 的狀態仍標「草稿（r9）」，其結案標記（已實作／已發行）未做，由 PM／owner 決定。
- 沒有 commit／push，也沒有以 `git add` 主動 stage 內容；但設計要求用 `git mv` 保留歷史，**`git mv`／`git rm` 本身會寫入索引**：目前 `git diff --cached --name-status` 有 `R100 scripts/archive.mjs`、`R100 tests/archive.integration.test.mjs`（搬到 `tooling/skills/saintber-archive/`）與 `D speckit.hub.archive.md`（指令說明內容改寫為新的 `SKILL.md` 後，舊檔以 `git rm` 移除）。這是 `git mv` 的索引副作用，未清除；其餘變更與新檔仍在工作目錄，待 PM 處理提交。
- 搬移後測試的逐案比對（SD2-1 以備份核對）：舊 88 項中 87 個同名測試主體除空白外完全相同，唯一複合案例「路徑穿越」拆成 adopt／archive 兩份；archive 側原測資 `"a\\b"` 曾在搬移時被腳本弄壞（變成控制字元），已還原並以逐行比對確認舊檔其餘行都仍存在於新檔。
