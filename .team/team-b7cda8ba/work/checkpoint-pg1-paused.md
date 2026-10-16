# PG-1 暫停檢查點（task-6／task-7，因使用者換電腦暫停）

## 目標
依 docs/proposals/saintber-archive/design.md r9 實作 saintber-archive（更名、check.mjs、共用 lib、安裝、文件、驗證），並處理 SD2-1 task-7 審閱回饋。

## 已完成（工作目錄，未 commit）
- 全部實作、文件 §14、Hub 與 forge-explorer 安裝（舊 speckit-hub-archive 入口已移除，備份在 work/backup-install/）。
- task-7 回饋：①②③、G4（releases/outOfScope）、證據精確性（Final Status 優先、對應 change 欄、註記列號、目前位置、A 路徑邊界）、IMPL-R5（error/message）、V6 Hub 內 Tool（target.mjs B 入口，check 與 archive CLI）、a\b 測資還原、git mv 索引副作用已如實標註。
- verification.md 已更新（含修復紀錄、限制）。

## 最近一次驗證結果（修復後，最終全套）
hub 擴充 61/61、saintber-archive 83/83、安裝器 49/49（archive17/intent15/design13/sync4）、sync --check 一致；Hub 與 forge-explorer 重裝 modified 0/missing 0，副本逐檔 cmp 與 source 相同；第二輪行為驗收 15/15（最終安裝版，我本人執行，非獨立代理，報告 work/behavior-acceptance-report-round2.md）。

## 進行到哪個步驟
最後做的是：全套重跑 → 重裝 → 行為驗收重跑 → 更新 verification.md → 送 SD2-1 定向複驗請求。目前沒有進行中的編輯。

## 尚未重跑／尚待
- 之後若有任何修改，需重跑全套並重裝（目前無未驗證的修改）。
- 等待 SD2-1 定向複驗結果（我送出的 message 事件顯示 queued，未確認送達）。
- 複驗通過後才送 task-6／7 的 completed（尚未送）。
- verification.md 已寫的測試數字（archive 83）與最終全套一致；若換機後重跑應再核對。

## 未決／風險
- 沒有 commit；索引有 git mv/rm 副作用：R100×2（archive.mjs、archive.integration.test.mjs）、D×1（speckit.hub.archive.md）。提交由 PM 處理。
- design.md 仍標「草稿（r9）」，結案標記待 PM／owner。
- Codex／Gemini 未實機驗證；行為驗收為實作者本人執行；語意偏離與 V7/V9 區分靠代理讀檔。
- 換電腦注意：.team/、%TEMP% 的 fixture（archive-accept-r2-yaAsRI 等）不在 git 內；/tmp 腳本（ev.sh）會消失，事件請用 cli.mjs event + notify.mjs。
