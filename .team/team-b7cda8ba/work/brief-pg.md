# PG-1 實作任務：saintber-archive
權威依據：docs/proposals/saintber-archive/design.md（r9，已通過 SD2 獨立審閱）；審閱紀錄 work/review-sd2.md。請完整讀設計，依其 §2（更名影響面）、§10（安裝器與檔案）、§11（測試與 V1–V10 驗收）、§14（文件同步）實作。設計是唯一依據；偏離或不足以 decision-needed/blocked 回報 PM，不自行擴大範圍，不自行詢問使用者。
使用者裁決：D1 直接更名為 saintber-archive（自有安裝器，tooling/skills/saintber-archive/）；D7=O1 adopt/context 留 Spec Kit 擴充，共用 lib 抽到 tooling/lifecycle/lib 由兩邊安裝器各複製並以測試比對；D8 同意移除舊 speckit-hub-archive 入口（Hub+forge-explorer 的 claude/codex），但**先保存目前安裝狀態與 .registry 到 .team/team-b7cda8ba/work/backup-install/**，先安裝新技能並驗證再移除；D2 新增「部分已發行」；D3 發行紀錄格式依設計；D4 交付唯讀 check.mjs；D5、D6 依設計。
限制：用 git mv 保留歷史；不手改產生物（.claude/.agents/.specify/extensions 產物須由安裝器重產）；不手改上游 speckit-*；既有 adopt/context 測試與行為不得退化，搬移後以測試清單逐項比對；不 stage/commit/push（提交由 PM 處理）；不處理 .team/；不動其他工作包、001 與已結案稿的歷史內容（只補導覽註記）。
文件：依 §14 更新 development-workflows.md、speckit-workflow.md、intent-workflow.md、AGENTS.md、docs/README.md、tooling/skills/README.md、tooling/skills/saintber-archive/README.md、遷移狀態等；ADR-0006 仍 Proposed，須註明技能存在不代表治理採納。另建 docs/proposals/saintber-archive-delivery/verification.md 如實記錄驗證（未實機驗證的 Codex/Gemini 要明說）。
驗證：跑完整測試（含新增 V1–V10 對應測試）、安裝器測試、兩個專案（Hub、forge-explorer）重裝後核對入口一致與核心受管檔 modified/missing=0。行為驗收（技能讀檔判斷）用隔離情境另記。
回報：ack、各里程碑 progress、每個里程碑存 checkpoint 檔並送 checkpoint 事件；完成送 completed，附變更清單、測試結果與未驗證項目。
