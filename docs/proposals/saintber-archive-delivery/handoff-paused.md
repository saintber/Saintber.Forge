# saintber-archive 交付：暫停交接（2026-10-16）

狀態：**進行中，已暫停**（使用者換電腦）。此提交是中途快照，**不是交付完成**；測試與安裝結果以最後一次驗證為準，詳見 [verification.md](verification.md)（部分內容尚未反映後續修復）。

## 已完成
- 設計 [saintber-archive/design.md](../saintber-archive/design.md) r9，已通過獨立審閱，使用者裁決 D1–D8 已寫入。
- 實作：archive 搬到 `tooling/skills/saintber-archive/`、`check.mjs`、安裝器、共用 lib（`tooling/lifecycle/`）、舊 `speckit-hub-archive` 入口已移除、兩專案重新安裝；文件已更新。

## 尚未完成（實作審閱要求修正後複審）
- R1：最終結論為 Not Done 時，仍被前置通過蓋過。
- R3：A 流程採納 topic 前綴誤配；B 補記證據過寬。
- R7：沒有自己 `.specify` 的 Tool 會向上選到 Hub。
- R5：check CLI 拒絕時缺 `error`／`message`。
- G4：A 流程冪等（輸出既有發行列範圍）與 changed／candidates 範圍限縮，已決定須補做（設計 §4、§5.1、§8.1），尚未做。
- 修完後全套重跑（hub 擴充、archive、安裝器、sync）、重裝 Hub 與 forge-explorer 比對 0/0、第二輪行為驗收逐字貼原始輸出、更新 verification.md，再請獨立審閱複驗。
- Codex／Gemini 未實機驗證；ADR-0006 仍是 Proposed。

## 團隊本機檔案（未提交）
團隊狀態與檢查點在 `.team/team-b7cda8ba/`（不提交）。重點檔：`work/review-sd2-impl.md`、`work/checkpoint-pg1-paused.md`、`work/checkpoint-sd2-impl.md`、`work/checkpoint-sd1-1.md`、`work/backup-install/`。換電腦後這些不會隨提交帶過去，請以本檔為準或自行複製。
