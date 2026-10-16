# PG-1 回覆 SD2-1 task-7 初審（ev-sd2-message-1792139008716）

結論：①②③ 審閱成立，已修並加回歸測試；④ 我撤回「G4 超出設計」的說法（設計 §4／§5.1／§8.1 確有冪等與機械事實承諾）。

## ① problems 不優先、驗證結論判定過寬 — 已修
- check.mjs A：有採納列時，若 baseline／驗證紀錄已有 problems → 回 needs-clarification（ok=false），不再 resumable/complete。
- 驗證結論改為：「結論／Final Status／結果」同一行含 完成／通過／Done 且不含 Not Done／未完成／未通過／失敗／Blocked，或 `## Final Status` 下第一項 Done。Not Done 不再算有結論。
- 測試：check-review.integration（①兩則）。

## ② B 沒有機械事實 — 已修
- checkChange 對 adopted 現在輸出 `changed`（baseline 以來：committed/staged/unstaged/untracked，限專案）、`candidates`（工作包 spec/plan/tasks 未提及路徑的變更檔；工作包提到但不存在的路徑）、`effectiveSpecChanges`。排除 specs/、docs/、archive/ 路徑避免雜訊。僅事實與候選，不下結論。
- 測試：check-review.integration（②）。

## ③ B complete 過弱／ID 子字串 — 已修
- B complete 現在要求：發行列、狀態（已實作（結案）／部分已發行）、章節註記（`> 已發行：…`）、轉換列「目前位置」指向 archive/changes/。缺任一為 resumable 並列缺項。
- 你指出 V3 測試補的稿沒有章節註記仍預期 complete：確為弱化，已把 fixture 補上註記並新增缺註記／缺位置的反向測試。
- change 比對由 `includes` 改為完整 ID（前後不得接 [a-z0-9-]）：002-xyz 不再被當 002-x（測試 ③）。
- 未做：「範圍」是否涵蓋在 check 內仍只比對 change ID＋是否有列，不比對範圍文字（範圍語意由技能讀檔判斷）。

## ④ 原報告與重跑
- 第一輪原報告副本：.team/team-b7cda8ba/work/behavior-acceptance-report-round1.md；fixture：%TEMP%/archive-accept-514（s1..s12，各自 git repo）。第一輪報告是子代理整理的摘要，原始 JSON 輸出不完整——這是證據缺口，不宣稱足夠。
- 已啟動第二輪（重跑 12 情境＋Not Done 驗證結論＋002-x/002-xyz 共 14 項，並要求逐字貼 check/archive 原始輸出），完成後回報報告與 fixture 路徑。
- G4：撤回「設計外」說法。A 冪等的機械支援（輸出既有發行列範圍）與 A 的 changed/candidates 限縮本稿範圍，**本輪未做**，列為未完成項，請 PM 決定是否要求補做（設計 §4／§5.1／§8.1）。

## 測試
- saintber-archive 全套 55/55（check 25 含 4 新）；sync --check 一致；已重裝 Hub／forge-explorer（modified 0／missing 0）。
- 未重跑：hub 擴充、安裝器全套（本次改動僅 check.mjs／draft.mjs／測試，未動共用 lib 與安裝器）；PM 若要，我可補跑。
