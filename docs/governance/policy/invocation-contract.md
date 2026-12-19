---
id: POL-INVOKE-001
title: Invocation Contract
status: active
scope: distribution
applies-to: [specify, clarify, plan, tasks, analyze, implement]
owner: saintber
supersedes: []
source: 採納時的設計 §7.1、§7.3、§7.4、§7.5、§8；憲章原則 I、III；POL-SEC-001；ADR-0007；hub-cli 設計稿 r5（2026-12-18 使用者拍板 C1–C8 與方案 A）
---

# Invocation Contract

> 目的：規範 **Hub 與工具之間的呼叫契約**。約束 saintber 與透過它發佈、呼叫的工具**雙方**；每條規則標示適用角色：`[hub]`、`[tool]` 或 `[hub, tool]`。
> 本文依據**已採納設計 §7、§8**，並依 [ADR-0007](../../architecture/decisions/0007-hub-cli-npm-distribution-and-contract-updates.md) 與 2026-12-18 使用者拍板（C1–C8 與方案 A，詳見 [hub-cli 設計稿 r5](../../proposals/hub-cli/design.md)）修訂。**目前 saintber CLI 尚未實作**，所以這份契約是**尚待實作去遵守的設計**，不是已存在的行為（憲章原則 VII）。實作時，**契約要先於實作被審查**；格式（schema）也不得依已偏離的程式反推（憲章原則 VI）。
> **不包含**未核准的條件：不規定發佈的觸發方式、不規定 CI 的檔案系統權限、不規定 pack 是否一律需要憑證。

## 規則

### R1 `[hub, tool]` 自主與互不知道內部（憲章原則 I、III；§1.3）
- 工具可以被**直接呼叫**，也可以經由 Hub 委派；**兩者走同一套實作與同一份狀態**。
- Hub 只知道「工具在哪裡、怎麼呼叫」；工具只知道「收到什麼操作與參數」。

### R2 `[hub]` 路由（§7.1、§7.3；ADR-0007）
- 命令前綴必須**唯一**；拒絕相同或祖先／後代重疊的可操作前綴，避免新增工具時改變既有命令的歸屬。
- 前綴第一 token **不得**為 Hub 保留字：`help`、`list`、`info`、`install`、`upgrade`、`uninstall`、`status`、`doctor`、`config`、`cache`、`which`、`profile`、`alias`、`completion`、`?`，以及 `self-*`。保留字不代表功能已實作；未實作項目應明確回覆 `unsupported`。
- 純分類群組（例如 `ai`）只用來導覽，**不虛構**安裝或執行行為。
- Hub 解析出前綴後，把**剩下的 argv 原樣交給工具**；工具內部的子命令不由 Hub 逐一註冊。
- Hub 便利動詞 `install`／`upgrade`／`uninstall` 必須**明示工具**；分別映射公開 `install`／`update`／`uninstall`，不推斷工具安裝狀態、不注入安裝範圍；工具未宣告對應操作時拒絕，**不以其他操作代替**。
- 工具前綴之後的 `--help`、`config`、`configure` 與所有旗標一律屬於工具。

### R3 `[tool]` 工具操作（§7.1、§7.4、§8.1；ADR-0007）
- 每個可操作的工具與可操作的子項目至少提供 **`install`、`configure`、`run`**；**強烈建議**提供 `status`；`kind=sample` **不豁免**。
- `install` 可為明示的輕量初始化或 no-op 說明，但不得虛構已安裝狀態；`configure` 為工具自身互動設定，`config` 子命令由工具自行提供；`update`／`uninstall`／`doctor` 依需求於公開契約宣告。
- 工具在 manifest 宣告公開入口、支援的契約版本、公開操作與能力。manifest 只描述**公開入口與呼叫契約**；工具內部的資料放 `toolMetadata`，Hub 不解讀。
- 工具自行持有安裝範圍、位置、狀態與 PATH；**工具資料與設定不假設放在 Hub home**（§8.2、§8.4），直接呼叫與經 Hub 委派走同一套實作與同一份狀態。
- 宣告 `capabilities.statusJson: 1` 或 `capabilities.dependencyPlan: 1` 者須符合對應版本的公開 schema；未宣告者不得被 Hub 猜測為支援。

### R4 `[hub]` 參數與工作目錄（§7.3）
- 以**參數陣列**啟動子程序，**不拼接 shell 字串**；保留參數的順序、空白、引號內容與 Unicode。含空白或 Unicode 的路徑是合法的，契約保證能正確傳遞，**不以禁止這類路徑代替**。
- Hub 自己的選項只能放在工具前綴**之前**；前綴之後的一律屬於工具。
- 保留使用者執行命令時的**工作目錄**；入口包的位置另外用絕對路徑解析，**不會**把工作目錄切到快取目錄。

### R5 `[hub, tool]` 環境、stdio 與結果（§7.3；ADR-0007）
- 環境變數**原樣繼承**。Hub 只可額外提供契約明列的少數資訊，首版新增清單為空；工具**不得**依委派資訊改變業務行為 `[tool]`。
- 預設直接**繼承** stdin / stdout / stderr，讓工具自行做互動詢問；純委派與單工具人讀模式 `status <tool>` 不攔截、包裝或記錄。僅於無工具名彙整 `status`、`--json status [<tool>]` 或 `list --installed` 等明示結構化查詢模式，且工具宣告 `capabilities.statusJson: 1` 時，Hub 可擷取其公開 JSON；無能力或查詢失敗一律列為 `unknown` `[hub]`。
- **非互動模式由工具自行宣告**（例如透過 `capabilities.nonInteractive` 或自身旗標）`[tool]`；Hub `--yes`／`--non-interactive` 不隱含轉為工具旗標或環境變數，工具自己的同名旗標由工具依契約處理。Hub `--json` 不得包裝一般純委派輸出；不支援的旗標組合須明確拒絕。`NO_COLOR` 僅控制 Hub 顏色，原值仍繼承 `[hub]`。
- **原樣回傳**工具的正常退出數值，不改寫，也不要求工具避開任何 Hub 數值；signal 依已驗證平台規則保留，限制須明確記錄。由於任何工具都可能回傳和 Hub 相同的數值，**不能只靠退出碼判斷錯誤來源**：Hub 自身的錯誤在 stderr 加上 `saintber:` 前綴，Hub JSON schema 提供 `source` 欄位 `[hub]`。
- 第三方工具執行前須先依 R13 告知環境變數及 stdio 繼承風險並取得同意 `[hub]`。
- Hub 收到取消時須配合平台前景終端規則（POSIX 維持同前景群組、Hub 攔截 `SIGINT` 僅等待子程序結束，並於收到 `SIGTERM` 時轉送）等待前景工具 CLI 結束 `[hub]`。子 CLI 結束**不代表**它啟動的長期服務已經停止，Hub 不推斷或擅自停止工具長期服務，服務生命週期由工具管理 `[tool]`。契約只保證繼承與已定義規則，Windows 與 POSIX 的 TTY 及訊號實機細節**待驗證**。

### R6 `[hub]` help 與版本（§7.3；ADR-0007）
- `saintber help`／`--help` 只說明 Hub 命令、catalog 工具清單與委派方法；工具前綴之後的 `--help` 原樣交給工具。
- `saintber --version` 只輸出 Hub npm 套件版本。
- 入口包的版本與工具本體的版本**分開**；Hub 不會因為取得新的入口包或執行 `self-update`，就默默變更已安裝的工具本體。
- `kind=sample` 工具預設從 `list` 隱藏，可透過 `--include-samples` 顯示，但不影響其明示路由。
- `which` 只顯示解析結果，不取得或執行入口；`?` 首版不提供別名（保留名稱）。

### R7 `[hub, tool]` secret（§7.3；POL-SEC-001 R4）
- secret **不建議放在 argv**（行程清單看得到）。
- 工具在 manifest 宣告支援的傳遞方式（環境變數、stdin、檔案路徑）`[tool]`；Hub **原樣傳遞，不記錄、不快取** `[hub]`。

### R8 `[hub]` 狀態：Hub 不持有工具的安裝狀態（§8.3；ADR 決策 4）
- 工具的安裝狀態**只由工具自己保存**。工具可以被直接安裝，所以 Hub **不能**用「沒有經過 Hub 安裝」判定工具未安裝。
- 狀態以工具公開的 `status` 為準；工具沒有提供、尚未取得入口包、或查詢失敗時，顯示為 **`unknown`** 並附上原因。
- `list --installed` 只是對每個工具執行 status 後彙整，**不假裝知道所有工具的狀態**。

### R9 `[hub]` 入口的取得（§7.5、§7.6；ADR-0007）
- Hub 首版以 `npm install -g saintber` 或 `npx saintber` 取得，前提為明確支援 major 清單 `[24]` 的 Node；npm 雙 bin 提供 `saintber` 與 `sai`，不自行安裝 Node。
- 工具入口依經審查 catalog 中**公開的來源描述**取得，**不從 tag 猜測子目錄**，也不理解工具內部的建置方式。正式來源以 **`bundled`**（限 `first-party` 隨 Hub 套件根 `assets/` 內附，不需 `url`）或不可變 **`release`** 為優先，兩者並存且均須固定版本與 SHA-256 或更強完整性雜湊；無預打包發行包時方採 `git`。
  - `bundled`：僅限 `first-party`，須驗證資產位於正在執行之 Hub 套件根 `assets/` 邊界內並核對 SRI。
  - `release`：固定版本並附 HTTPS 公開來源與 SHA-256 或更強 SRI（原生工具得按平台提供 `artifacts`）。
  - `git`：固定完整 commit、`entryRoot`、`manifestPath` 與入口 `treeIntegrity`；不接受浮動 `latest`／branch 或缺 integrity 的來源。
  - `local-dev`：僅限明示開發模式（`--dev-workspace`），須對照指定 workspace 登錄並驗證邊界，**禁止進入發行 catalog**。
- 入口宣告（含必要時的入口 bootstrap wrapper）及 `prepare` 只能使用經 schema 驗證的結構化 `node`／`native` 執行描述，不允許任意命令字串、shell 字串或 PowerShell wrapper。Hub 固定執行檔、解析入口絕對路徑、使用 argv 陣列及 `shell: false`；Windows `.cmd`／`.bat` 不得退回 shell。
- `prepare` 的工作目錄是隔離取得的 `entryRoot`，僅用於準備入口且同樣受信任同意約束；委派 `install`／`configure`／`run` 等操作時仍維持使用者的工作目錄。
- 取得入口須先驗證完整性雜湊再解包，拒絕路徑逃逸、symlink／hardlink／junction 與特殊檔案，並透過鎖定與驗證後原子切換發佈不可變入口。
- **入口 runtime 與工具本體 runtime 分開**（§7.5）。入口 runtime 不存在、又沒有受支援的入口 bootstrap wrapper 時，Hub **明確報錯**並列出前提，**不會**變成所有 runtime 的通用安裝器。

### R10 `[hub, tool]` 工具之間的前置需求（§8.5；ADR-0007）
- `requires.tools` 只是**資訊**；Hub 不自動排序或安裝前置工具，也不成為跨生態相依套件管理器 `[hub]`。
- 實際前提檢查由工具透過前置工具的**公開 CLI** 進行，不讀對方的內部檔案；工具須將變更計畫明示使用者，取得同意後自行套用 `[tool]`。
- 系統層相依與提權變更必須取得**獨立明示授權**，一般 `--yes` 不可替代；非互動模式缺少獨立授權須在任何變更前拒絕。宣告 `capabilities.dependencyPlan: 1` 者，計畫輸出只描述公開摘要，計畫摘要、前提與期限驗證及套用由工具負責；Hub 不執行計畫步驟或解讀工具內部。失敗復原由工具記錄，不宣稱任意系統變更可完整 rollback `[hub, tool]`。

### R11 `[hub]` Hub 自身的邊界（§8.2、§9.3、§9.5；ADR-0007）
- Hub **不注入**統一的安裝範圍、不補預設目錄；`sai config` 只管理 Hub 自身設定，`sai <tool> config`／`configure` 原樣委派給工具。
- Hub 只操作**自己明確持有**的項目；所有權**不會往下繼承**，`cache clean` 遇到陌生、已修改或 link／junction 項目時必須保留並提示。
- `cache clean` **不是** `uninstall`；`self-uninstall` **不會**移除任何工具的本體、設定或資料，並保留 Hub home。
- `self-update` 與 `self-uninstall` 僅在驗證安裝管理器與全域所有權後受控委派原管理器（npm 管理之 `node_modules/` 屬「所有權不向子孫繼承」之明確邊界例外，升級／卸載時由 npm 整體處理，Hub 自身檔案仍依發行清單驗證）；不自動提權、不移除 Node。
- npm 版 Hub home 與套件位置分離，短名 `sai` 由雙 bin 提供；`self-move`、`alias`／`profile` 管理與無 Node bootstrap 不屬首版範圍。

### R12 `[hub, tool]` Catalog／manifest 公開資料（ADR-0007）
- 每項 catalog 與 manifest 必須宣告 `kind`（`product`｜`sample`）與 `origin`（`first-party`｜`third-party`）且兩者保持一致；`list`／`info` 須明確顯示兩者。
- 來源信任分類以經審查的 catalog 為準，不能由工具 manifest 自稱 `first-party`。
- 來源、完整性、入口與 manifest 位置及公開操作須依版本化 schema 驗證；`toolMetadata` 不由 Hub 解讀。
- `workspace.json` 描述開發期專案位置，`catalog/index.json` 描述發行入口，兩者不可互相推定；已遷出工具可只存在於 catalog。

### R13 `[hub]` 第三方明示同意與變更重審（ADR-0007）
- 首次安裝或執行第三方入口（含 `prepare` 與 `status` 查詢）前，須向使用者顯示來源、發布者、精確版本與雜湊，以及環境變數／stdio 繼承風險並取得明示同意；一般 `--yes` 不代表此同意。
- 非互動模式只接受綁定完整來源 tuple 摘要的明示同意（`--accept-source <token>`）。
- 來源、發布者、信任分類、前綴、版本、內容雜湊、`prepare` 或公開入口契約任一項變更時，皆須重新取得同意，不得經由靜默更新、快取命中或不同路由繞過。
- `hash mismatch` 永遠拒絕，不能以重新同意豁免；已撤銷來源禁止取得與執行。
- 同意收據不含機密資料，亦不代表工具已安裝。

### R14 `[hub]` Hub 機器介面與安全副作用（ADR-0007）
- Hub JSON 輸出以版本化 schema 提供 `source: "hub"`；狀態查詢工具列標示 `source: "tool"`。
- Hub 自身錯誤碼依已核准 CLI 契約配置（[hub-cli 設計稿 r5 §5.3](../../proposals/hub-cli/design.md#53-退出碼配置與訊號保真)），不限制工具退出碼數值。
- Hub `--dry-run` 不寫入檔案、不下載、不執行 `prepare` 或啟動工具；`--non-interactive` 不讀取使用者輸入且缺必要同意時拒絕。
- 快取更新採互斥鎖、staging 驗證、不可變入口與原子指標切換；失敗時維持舊 `active` 入口，`cache clean` 不得清理使用中 lease。
- Hub 不得以入口快取、同意收據或操作紀錄推定工具安裝狀態。

## 尚未決定的事項（不是規則）

下列在採納設計與首版決策中標為**待實機驗證或後續平台決定**，**不在本契約現行已驗證範圍**：
- Windows 與 POSIX 在 TTY、取消訊號上的實機行為（待 Node 24 實機驗證通過後更新）。
- Windows / Linux 平台矩陣之外的平台（macOS、Windows arm64）。

## Proposed（超出已採納設計的條文，待 owner 裁決）

目前**沒有**。R1 – R14 皆有已採納設計、ADR-0007 或 2026-12-18 使用者拍板（C1–C8 與方案 A）的明確出處。

## 修訂紀錄

- **2026-12-18**：由 owner（`saintber`）於 C1–C8 與方案 A 拍板核准（對應 [ADR-0007](../../architecture/decisions/0007-hub-cli-npm-distribution-and-contract-updates.md) 與 [hub-cli 設計稿 r5](../../proposals/hub-cli/design.md) §11.1）：修訂 R2、R3、R5、R6、R9、R10、R11；新增 R12、R13、R14；移除「尚未決定的事項」中已拍板之退出碼與契約環境變數項目（保留 TTY／訊號實機驗證與延後平台）。
