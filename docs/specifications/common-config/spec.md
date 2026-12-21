---
capability: common-config
owner: hub
status: active
last-adopted: common-config
evidence-note: 依 POL-SPEC-001 R9a 手動採納（流程 A）；現行整合限 Hub 與 Probe。驗證平台 Windows、Node 24。
---

# 共通組態讀寫（common-config）

此能力由版本化 Shared 套件提供，供各工具管理本工具跨專案的 global 與 project 組態。個別工具的業務 schema、公開命令與執行期資料仍由各工具持有；Hub 的委派邊界依 POL-INVOKE-001 R11。實際消費者契約見 [Hub CLI 與 Probe](../hub-cli/spec.md)。task-team 的專案選取、persist 及初始化尚未整合。

依據：[需求分析](../../proposals/common-config/intent.md)、[設計](../../proposals/common-config/design.md)、[驗證紀錄](../../proposals/common-config/verification.md)。證據等級 **A** 為通過的自動化測試，**S** 為程式與契約靜態核對，**—** 為尚未驗證。

## Requirements

**REQ-CC-001 來源與範圍。** 每次解析選定同一工具的一份 global 或 project 基底，另可選該基底定位的 Secret 片段。兩種基底互斥，不互相疊合，不加入預設值、環境變數值或命令列值為第三層。Windows 固定 global 位置為 `%LOCALAPPDATA%/saintber/config.json`（LOCALAPPDATA 未設定時依使用者家目錄的 AppData/Local），POSIX 為 `~/.saintber/config.json`。global 內只選該工具的命名空間；project 基底由消費者明確指定。唯讀缺 global 檔或未建工具節點，回空基底與不存在狀態、不建立檔案；明示 project 基底缺檔報錯。
- 證據：來源選擇、工具隔離、缺 global 唯讀、Windows **A**；POSIX 位置 **S**。

**REQ-CC-002 文件格式。** global 檔為 JSON 物件 `{"schemaVersion":1,"tools":{"<tool>":{...}}}`，容器版本與各工具自身 schema 分離。project 與 Secret 為該工具的直接 JSON 物件，Secret 可為片段。拒絕不符容器格式、無效工具識別、重複 JSON 鍵、非有限數與原型污染鍵；僅有明確的新格式，讀取碰到舊平面 global 或損壞資料時報錯。消費者在疊合後驗證完整業務 schema，原始層僅驗證共通結構。
- 證據：格式拒絕、重複鍵、非有限數、非法鍵、最終驗證 **A**；工具識別完整限制 **S**。

**REQ-CC-003 Secret 定位。** 選定基底的頂層 `secretsId`（GUID）與 `secretsName`（非空名稱）成對存在或省略。未選定或明確略過 Secret 時只讀基底；選定則讀固定根的 `secrets/<GUID>/<工具>.json`，依原始 GUID 正規化定位，本次不從疊合後 GUID 重新定位。已選 Secret 缺失或無法解析時報錯；同 GUID 的 `meta.json` 提供名稱，缺少、無法讀取或與基底不一致以安全警告呈現，不更改定位。Secret 路徑拒絕不合法工具名與逃逸連結。
- 證據：GUID 原始定位、缺少/未選與略過、metadata 警告 **A**；目錄連結檢查 **S**。

**REQ-CC-004 嚴格型別疊合。** 同一位置兩層皆有值時須為相同 JSON 型別（object、array、null、string、boolean、number），任一層級衝突停止且不產生有效結果。物件遞迴合併；陣列完整取代、陣列內元素不逐項比較；其他相同型別由 Secret 取代，整數與小數均屬 number。null 是獨立型別和值，無刪除語意；不存在欄位可新增。
- 證據：全型別 6×6 矩陣、巢狀、陣列、null、數字 **A**。

**REQ-CC-005 查詢、來源與驗證。** 有效結果回傳實際值及 RFC 6901 JSON Pointer 來源映射，標記每個純量、null、空物件及完整陣列為 base/secret；未選 Secret 不標 Secret 來源，缺少 global 節點時來源為空。明示原始來源時只讀該層，無選定 Secret 而查 Secret 報錯，原始片段不執行完整消費者 schema 驗證。正常有效查詢及指定原始來源查詢顯示實際設定值，包含 Secret；錯誤、警告、寫入回執和日誌不回顯密值。設定路徑查詢可回報預期位置與存在狀態，不寫入。
- 證據：有效與原始查詢、來源、raw/Secret 選擇、metadata 警告 **A**；所有錯誤分支無值洩漏 **S**。

**REQ-CC-006 編輯與寫回。** 明確選擇基底或 Secret 層，以 JSON Pointer 編輯該原始文件的物件欄位。set 可新增中間物件，不遍歷陣列索引；remove 移除欄位，未存在則不建立文件。記憶體先套用變更，依兩層疊合及消費者完整驗證校驗最後結果，通過才提交。未編輯的基底值及其他工具資料保留，不把 effective config 序列化回基底。dry-run 不建立檔案、目錄或鎖。link/unlink 成對設定或移除基底 Secret 定位 metadata；unlink 保留 Secret 檔。
- 證據：原子失敗保留、各層更新、其他工具隔離、dry-run、link/unlink **A**；欄位路徑非法完整情形 **S**。

**REQ-CC-007 原子交易與並行。** 寫入透過相同目錄的排他鎖協議，鎖內重讀，若 Secret 定位變更則釋放鎖重新取得一次，反覆變更或鎖衝突回 `CONFIG_BUSY`；提交前驗證原始資料快照未變，暫存檔 flush 後原子 rename。首次建立 Secret 先嘗試排他建立 metadata，再提交 Secret 及相應基底；已存在相同 GUID/name 且缺少 Secret 時，明示 link --create 可補建空 Secret，不重寫既有基底。metadata 建立錯誤警告，失敗保留既有原始資料。與不遵守鎖協議的外部寫入不保證完全隔離。
- 證據：鎖忙碌、定位變更有界重取、反覆變更拒絕、metadata 先於 Secret、缺檔重建、基底不重寫 **A**；異常終止及外部寫入競態限制 **S**。

**REQ-CC-008 舊資料轉譯與交付。** 正常執行不維護舊格式讀取器。開發 checkout 可用一次性明示轉譯工具，核對舊工具 schema、完整新容器、同工具資料衝突；預演不寫，提交沿用共通鎖與原子寫入並對變更目的檔保留唯一備份，相同轉譯重試不重複寫入。保留舊來源資料；不自動遷移使用者本機檔案。Shared 正本位於 `packages/common-config/`，由 Hub 與 Probe 以版本及雜湊一致的 vendored 公開入口消費，獨立入口包包含所需實作。一次性轉譯腳本只提供開發 checkout，不附在 npm 套件。
- 證據：明示轉譯與唯一備份、錯誤目的容器、鎖、相同重試、vendor、獨立 pack smoke **A**。

## Change Log

| Date | Change | Requirements | Summary | Archive |
|---|---|---|---|---|
| 2026-12-20 | common-config（流程 A，R9a） | ADDED REQ-CC-001–008 | 首次採納共同組態讀寫與 Shared 套件，實際整合 Hub、Probe；task-team 專屬整合留後續 | `docs/proposals/common-config/design.md` |
