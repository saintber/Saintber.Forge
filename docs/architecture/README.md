# 架構

描述系統**現在**怎麼運作。ADR 描述**為什麼**這樣選；Policy 描述**必須**遵守什麼。三者互相連結，不重複寫同一條規則。

## 目前狀態

| 文件 | 狀態 |
|---|---|
| [`overview.md`](overview.md) | **已撰寫**：目前 repo 的結構、Hub CLI 與共通組態能力概觀 |
| `data-flow.md`、`deployment.md`、`cli-routing.md`、`tool-entrypoints.md` | 尚未撰寫；隨 CLI 實作後建立，**只寫已經實作的現況** |

在這些文件完成之前，**尚未實作部分的設計**在採納時的設計快照中，**它不是現況**：

| 想知道 | 看這裡 |
|---|---|
| 採納時的設計 | [`decisions/0001-attachments/design-2026-10-adopted.md`](decisions/0001-attachments/design-2026-10-adopted.md)（**唯讀快照**） |
| 為什麼這樣設計、已核准的決策、待裁決事項 | [`decisions/0001-hub-and-project-split.md`](decisions/0001-hub-and-project-split.md) |
| 本次遷移交付範圍與後續需求確立方式 | [`decisions/0002-migration-delivery-scope.md`](decisions/0002-migration-delivery-scope.md)（使用者於 2026-10-07 核准） |
| 三種開發流程與設計文件位置 | [`decisions/0003-development-workflow-granularity.md`](decisions/0003-development-workflow-granularity.md)（使用者於 2026-10-13 核准） |
| 探索稿轉為 change 的轉換紀錄、建立設計稿的技能 | [`decisions/0004-exploration-conversion-tracking.md`](decisions/0004-exploration-conversion-tracking.md)（使用者於 2026-10-13 核准） |
| 提案目錄移到 `docs/proposals/` 與六階段開發流程 | [`decisions/0005-proposals-location-and-development-process.md`](decisions/0005-proposals-location-and-development-process.md)（使用者於 2026-10-14 核准） |
| Hub CLI 首版 npm 發行通路、雙 bin 與呼叫契約修訂 | [`decisions/0007-hub-cli-npm-distribution-and-contract-updates.md`](decisions/0007-hub-cli-npm-distribution-and-contract-updates.md)（使用者於 2026-12-18 拍板 C1–C8 與方案 A） |
| 共通組態的跨專案範圍與固定位置 | [`decisions/0008-common-config-scope-and-location.md`](decisions/0008-common-config-scope-and-location.md)（2026-12-19 使用者裁決，2026-12-20 採納） |
| 設計提案（需求分析、方案探索、直接開發的設計、Tool 方向） | `../proposals/`，見 [`docs/proposals/README.md`](../proposals/README.md)（在 `docs/` 下與本目錄同層，**不在** `architecture/` 底下；草稿，**不是**現況、Policy 或有效規格。位置依 [ADR-0005](decisions/0005-proposals-location-and-development-process.md)） |

## 規則（憲章原則 VI）

**設計先於實作。** 實作必須依照已核准的設計；不得先偏離，再回頭改文件合理化。

- 本目錄的架構概觀等文件是**描述性**的：只描述**已完成**的實作，**不得把尚未實作的能力描述成現況**。`decisions/` 的 ADR 與設計附件記錄提案、決策及其核准狀態，依下列 ADR 規則處理；`proposals/` 明確標示待確認的設計，不具有有效規格或 Policy 的效力。
- 它們在變更**驗證並採納（adopt）後**更新。
- 發現實作偏離已核准的設計時，那是**缺陷**，要修正實作；要改設計，必須先依憲章原則 VI 取得相應 owner 的核准，**不得因為現有實作已經如此，就更新文件來配合它**。
- ADR 是記錄，不是核准。只有變更**已採納的架構或決策**才需要新 ADR；一般錯誤修正不需要。

## 預計的文件

| 檔案 | 內容 |
|---|---|
| `overview.md` | 元件與責任（**已有現況版本**，CLI 章節待補） |
| `data-flow.md` | 資料流與依賴方向 |
| `deployment.md` | 部署與啟動模式 |
| `cli-routing.md` | Hub 專有：巢狀路由 |
| `tool-entrypoints.md` | Hub 專有：入口包的取得與呼叫 |
