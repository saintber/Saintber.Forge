# ADR-0007：Hub CLI 首版 npm 發行通路、雙 bin 與呼叫契約修訂

- 狀態：Accepted
- 設定位置決策於 2026-12-20 由 [ADR-0008](0008-common-config-scope-and-location.md) 局部取代；其餘決策維持 Accepted。
- 日期：2026-12-18
- 核准者：`saintber`（使用者於 2026-12-18 正式拍板 C1–C8 與方案 A）
- 關聯：
  - 設計依據：[共用安裝入口（Hub CLI）技術設計稿 r5](../../proposals/hub-cli/design.md)（來源內容證據：`pending`，尚未提交；查閱基線 `fdf41ac14e51fc9d8bc30caa792e71bcbc7e24a4`）
  - 連動 Policy：[POL-INVOKE-001](../../governance/policy/invocation-contract.md)
  - 歷史基線：[ADR-0001](0001-hub-and-project-split.md)、[採納時的設計（快照）](0001-attachments/design-2026-10-adopted.md)

> [!NOTE]
> 本 ADR 記錄經 owner 核准的架構與治理決策，**目前 Hub CLI 產品尚未實作**，描述性架構文件與有效規格將於實作驗證完成並採納後更新（憲章原則 VI、VII）。

## 背景

[採納時的設計（快照）](0001-attachments/design-2026-10-adopted.md) §9.1、§14.1–§14.2 與 §17.1 `#10` 規劃以 git/release bootstrap 作為 Hub 先行通路，並假設由 Hub home 建立 `home/bin`、管理 alias/profile 與 Node 取得策略。

在進入首版共用安裝入口（Hub CLI）設計後，依據需求分析 r2（`D1–D8`、`Q1–Q7`）與使用者指定之流程 A 交付需求，首版改採 npm 優先發行模式，以降低安裝與跨平台維護複雜度，並補齊第三方工具信任同意、不可變快取安全取得、結構化入口與 `prepare`、相依計畫雙重獨立授權及官方範例工具 `probe` 之契約細節。上述變更涉及已採納設計快照與現行 `POL-INVOKE-001`，故立本 ADR 正式記錄決策與歷史追溯。

## 決策

### 1. 首版 npm 發行通路、雙 bin 與 Hub Home 定位
- **發行與執行前提**：首版透過 `npm install -g saintber` 安裝，一次性執行一律使用正式套件名 `npx saintber <cmd>`；前提為使用者環境已具備明確支援 major 清單 `[24]` 之 Node（不自行安裝 Node）。
- **雙 bin 與授權**：由 npm 套件雙 `bin` 同時提供 `saintber` 與短名 `sai`（指向同一 Node CLI）；根目錄建立標準 **MIT** 授權檔（`LICENSE`，C8 拍板）。
- **Hub Home 與延後項目**：Hub home 僅作為設定、同意收據、入口快取與鎖定之資料目錄，與 npm 套件位置分離，不要求必為空目錄、不建立 `home/bin`。`self-move`、`alias`/`profile` 管理與無 Node bootstrap 不納入首版（保留字明確回覆 `unsupported`）。
- **自我管理邊界**：`self-update` 與 `self-uninstall` 僅在驗證 npm 全域所有權與 Hub 自身發行清單後受控委派 `npm-cli.js`；npm 管理的 `node_modules/` 屬 R11「所有權不向子孫繼承」之明確邊界例外；`self-uninstall` 保留整個 Hub home 與所有工具本體、設定與資料。

### 2. Catalog、入口來源與結構化執行契約
- **不可變內嵌 Catalog**：首版 catalog 隨 npm 套件以不可變快照發行，不提供遠端自動 refresh，更新與撤銷透過新版 Hub 套件審查發行。
- **來源分類（方案 A）**：
  - 將 `bundled` 升格為獨立 `source.type`（限 `first-party` 隨 Hub 套件根 `assets/` 內附，必填 `asset`、`integrity`、`manifestPath`，無 `url` 欄位），移除 `release.bundledAsset`，與 `release` 並存。
  - 遠端公開發行包採 `release`（HTTPS、固定版本與 SHA-256 或更強 SRI；原生工具得按平台提供 `artifacts`）；無預打包包時方採 `git`（固定完整 commit、`entryRoot`、`manifestPath` 與正規化 `treeIntegrity`）；`local-dev` 僅限顯式 `--dev-workspace` 開發模式，禁止進入發行 catalog。
- **結構化入口與 `prepare`**：首版入口（含必要時之 bootstrap wrapper）與 `prepare` 僅支援經 schema 驗證之 `node` 與 `native` 執行描述，全程以 argv 陣列與 `shell: false` 啟動；明確拒絕命令字串、`shell` 欄位、PowerShell wrapper 與 Windows `.cmd`/`.bat`。入口 runtime 與工具本體 runtime 維持分離。

### 3. 安全同意、狀態查詢、範例工具與平台邊界
- **第三方明示同意與撤銷**：首次取得或執行第三方入口（含 `prepare`、`status`）前須顯示來源、發布者、版本、雜湊與環境變數／stdio 繼承風險並取得精確同意；來源 tuple 任一欄位變更須重新同意；非互動以 `--accept-source <token>` 綁定精確摘要，`--yes` 不可替代；已撤銷來源阻擋所有取得與執行，hash mismatch 永不允許以同意豁免。
- **相依計畫與系統獨立授權**：`requires.tools` 僅供資訊顯示；工具自主完成前提檢查、計畫呈現、取得同意與套用。系統層相依與提權變更須獨立明示授權（`capabilities.dependencyPlan: 1` 於 `install` 與 `update` 皆支援 `--plan`／`--apply-plan` 與雙重摘要授權），一般 `--yes` 不可替代。
- **狀態查詢模式切分**：單工具人讀模式 `status <tool>` 原樣委派並繼承 stdio；無工具名彙整 `status`、`--json status [<tool>]` 與 `list --installed` 僅對已驗證、已同意且宣告 `capabilities.statusJson: 1` 之工具擷取公開 JSON，其餘一律回報 `unknown` 且不下載、不執行。
- **官方範例工具 `probe`**：位於 `projects/probe/`，採 `kind=sample`、`origin=first-party` 與 `source.type: "bundled"`，完整輕量實作 R3（`install`/`configure`/`run` 及 `status`），不為 `sample` 開設 R3 豁免。
- **首版平台與訊號規則**：首版支援 Node 24 之 Windows x64、Linux x64、Linux arm64；POSIX 啟動工具 CLI 採 `detached: false` 維持前景終端等價性（明記外部針對單獨 Hub PID 送出 `SIGINT`/`SIGHUP` 不主動轉送之限制），不誤殺工具長期背景服務。

### 4. 治理文件同步
- 依 2026-12-18 使用者拍板（C1–C8 與方案 A），同步修訂 `POL-INVOKE-001` 之 R2、R3、R5、R6、R9、R10、R11，並新增 R12、R13、R14，詳見 [invocation-contract.md](../../governance/policy/invocation-contract.md)。

## 比較與代價

| 議題 | 替代方案 | 採納決策與代價 |
|---|---|---|
| **首版發佈通路** | 維持快照之 git/release bootstrap 先行與內建 Node 取得 | **採 npm 優先與雙 bin**：大幅簡化跨平台安裝、shim 與發佈成本；代價是首版要求使用者自備 Node 24，無 Node 環境之 bootstrap 延後。 |
| **Catalog 更新與撤銷** | 啟動時連線抓遠端動態 catalog | **採隨套件內嵌不可變快照**：避免出現第二條靜默信任更新通道且支援離線探索；代價是**離線舊版 Hub 無法即時得知最新撤銷資訊**，已明記為已知限制。 |
| **`sample` 工具與 R3** | 為 `kind=sample` 豁免 R3 最低操作要求 | **採完整輕量實作 R3**：實作成本極低，且能真實驗證 `install`/`configure`/`run`/`status` 契約，避免在 Policy 開設豁免口子。 |
| **內附官方範例來源格式** | 在 `release` 下新增選用 `bundledAsset` 欄位 | **採方案 A（獨立 `source.type: "bundled"`）**：語意與 schema 互斥清楚、強制限 `first-party` 且無須填入無意義或偽造之 `url`，與遠端 `release` 並存。 |

## 與歷史設計快照之相容性與追溯

本 ADR 針對 [採納時的設計（快照）](0001-attachments/design-2026-10-adopted.md) 下列章節作出明確修訂或首版限縮（歷史快照正文維持唯讀，不改寫）：

| 設計快照章節 | 原快照方向 | 本 ADR 修訂／首版決策 |
|---|---|---|
| `§7.1` | 原始命令形狀（含 `self-move`、`alias`、`profile run`、`cache list`、`self-update --node`） | 調整 Hub 動詞與保留字清單；首版不含上述項目（屬保留字者回覆 `unsupported`），並納入 `which` 與便利動詞 `install`/`upgrade`/`uninstall`（必須明示工具名）。 |
| `§7.2`、`§7.6` | 原始入口來源與取得流程 | 改採不可變內嵌 catalog、`bundled`/`release`/`git`/`local-dev` 來源分類與鎖定／staging 驗證／原子切換快取狀態機。 |
| `§7.4`、`§7.6` | `prepare` 使用命令字串或 `["npm", "ci", ...]` 陣列範例 | 改為經 schema 驗證之結構化 `node`/`native` 執行描述，嚴禁任意命令字串或 shell 包裝。 |
| `§7.5` | 允許 Windows PowerShell bootstrap wrapper | 拒絕 PowerShell 與 `.cmd`/`.bat` bootstrap wrapper；首版入口僅支援 `node` 與 `native`。 |
| `§9.1`、`§14.1–§14.2`、`§17.1 #10` | git/release 先行發佈通路與初始化流程 | 首版改採 npm 優先發佈通路（`npm install -g saintber`、`npx saintber`）。 |
| `§9.3`（對應 `#12`） | 由 bootstrap 互動選擇家目錄、要求空目錄並建立 `home/bin` | Hub home 僅作為資料目錄，不要求必為空目錄、不建立 `home/bin`；路徑改由 `--home`／`SAINTBER_HOME`／作業系統預設值決定。 |
| `§9.4`（對應 `#8`） | 透過 alias/profile 管理啟用短名 | 首版不實作 `alias`/`profile` 管理，短名 `sai` 直接由 npm 套件雙 `bin` 提供。 |
| `§9.5` | 卸載與家目錄清理細節 | `self-uninstall` 明確保留整個 Hub home（設定、同意收據、快取）與所有工具資料，不自動刪除。 |
| `§17.1 #7` | Node 取得策略 | 不進入首版；由使用者自備 Node major 24，Hub 執行期檢查版本並列出前提。 |

> [!IMPORTANT]
> **與 `ADR-0001` 之重要區分**：[ADR-0001](0001-hub-and-project-split.md)「決策 10」（`scripts/release/` 目錄與責任分工）與設計快照 `§17.1 #10`（發佈通路）屬於**不同項目**。本 ADR 僅修訂上述快照章節與首版發佈／契約細節，**不宣告 `ADR-0001` 整份失效或被取代**。

## 影響

- **本次同步更新**：
  - 建立根目錄 [`LICENSE`](../../../LICENSE)（MIT 授權）。
  - 修訂 [`POL-INVOKE-001`](../../governance/policy/invocation-contract.md)（更新 R2、R3、R5、R6、R9、R10、R11；新增 R12–R14）並同步 [Policy 索引](../../governance/policy/README.md)。
  - 更新 [架構導覽](../../architecture/README.md) 補入本 ADR 條目。
- **不修改範圍**：
  - 歷史快照 [`design-2026-10-adopted.md`](0001-attachments/design-2026-10-adopted.md) 與已採納舊 ADR（`ADR-0001`–`ADR-0005`）正文維持唯讀。
  - `ADR-0006` 維持 Proposed，不順帶採納。
  - 憲章、有效規格、`src/`、`package.json` 與程式碼本次不變更。
- **後續連動文件（於實作與採納階段處理）**：`catalog/README.md`、`schemas/README.md`、根 `README.md`／使用手冊、`POL-SEC-001`「本文件尚未涵蓋」索引連回、`migration-status.md`、`workspace.json` 之 `probe` 登錄與架構描述文件。
