# SD1 任務：saintber-archive 設計（寫入 docs/proposals/saintber-archive/design.md，唯讀其他檔）
使用者已裁決（PM 轉述）：
1. 發行語意：archive 時 intent／design 至少標為「已採納／已發行」＝實作完成的定版；不是新語意版本號、不是 release 號、不等同轉換／凍結。
2. 部分實作：逐範圍標記；只標已實作並採納的範圍，其餘保持原狀並列出，不宣稱整份已發行。
3. 形式：更名/納入 saintber 系列（與 saintber-intent、saintber-design 同級，成為工作流一部分），不限 Spec Kit；直接用需求稿或設計稿實作（A 流程）也能 archive。
4. 需提醒使用者：實作是否違背原設計稿、或有不在設計稿的內容（列引用與選項）。
5. 完成後補說明文件（開發手冊 development-workflows.md、speckit-workflow.md、intent-workflow.md、使用手冊/README、tooling/skills/README.md）。
現況參考：tooling/speckit/extension/{scripts/archive.mjs,adopt.mjs,commands,tests}；docs/proposals/speckit-extension-design.md §8-9；tooling/skills/saintber-intent（SKILL.md、install.mjs 模式）；development-workflows.md §2、§4.2、§11；ADR-0006 Proposed 不因工具存在而生效；POL-SPEC-001 R5/R9a。
設計須回答：與既有 speckit-hub-archive/adopt 的關係（重用腳本？包裝？是否保留 hub-archive 名稱）、A 與 B 流程各自行為、狀態標記格式（如何記錄日期/commit/範圍/對應 change）、與現有狀態（§2 的「已實作（結案）」「已轉為 change」）如何對應、不改已凍結歷史、偏離偵測的機械與語意分工、安裝器、測試與驗收、不做事項（不 stage/commit/push）。有需使用者裁決處以 decision-needed 回報 PM，不自行詢問使用者。完成後送 completed 事件。
