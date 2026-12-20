---
capability: hub-cli
owner: hub
status: active
last-adopted: common-config
evidence-note: 依 POL-SPEC-001 R9a 手動採納（流程 A，直接開發）；common-config 的 Windows Node 24 與 Probe TTY 驗證通過；原 Hub CLI 其他實機與 Linux 驗證限制仍逐條標示，尚未發布至 npm registry
---

# Hub CLI（`saintber` / `sai`）與範例工具 `probe`

Hub CLI 是 Saintber 工具集的薄型統一入口：查 catalog、取得並驗證公開入口、原樣啟動子程序、保真回傳結果。工具的安裝位置、設定、資料與安裝狀態由工具自己持有。呼叫契約的規範正本是 [POL-INVOKE-001](../../governance/policy/invocation-contract.md) R1–R14；本文只記現行行為，不重述治理條文。

設計：[`docs/proposals/hub-cli/design.md`](../../proposals/hub-cli/design.md)（r5）。驗證紀錄與偏離清單：[`verification.md`](../../proposals/hub-cli/verification.md)。

> 證據等級：**A** 有自動化測試斷言該行為（通過結果的來源見驗證紀錄）、**S** 只核對過靜態碼、**—** 未驗證。

## Requirements

### 前提、命令與路由

**REQ-HC-001 執行前提。** 只接受 Node.js major 24；其他版本在任何路由或寫入前以退出碼 3 結束，不安裝 Node。npm 套件名 `saintber`，雙 bin `saintber`、`sai` 指向同一 CLI；零第三方 runtime 依賴，無 `preinstall`／`postinstall`。
- 證據：版本閘門 **A**；雙 bin 全域安裝、`npx saintber` **—**（尚未發布）

**REQ-HC-002 全域選項位置。** Hub 全域選項只能放在 Hub 動詞或工具前綴之前：`--yes`、`--non-interactive`、`--dry-run`、`--json`、`--offline`、`--accept-source <64 位小寫 hex>`（可重複）、`--entry-version <確切 semver>`、`--home <絕對路徑>`、`--dev-workspace <絕對路徑>`、`--help`／`-h`、`--version`／`-v`。未知選項與非法值回 2。前綴之後的參數以原陣列轉給工具，不解析、不改寫。
- 證據：**A**（原樣轉遞、`--`）；各選項的拒絕訊息 **S**

**REQ-HC-003 路由。** 第一個命令 token 為保留字時交給 Hub，否則以 catalog 前綴匹配。已實作動詞：`help`、`list`、`info`、`which`、`install`、`upgrade`、`uninstall`、`status`、`doctor`、`config`、`cache clean`、`self-update`、`self-uninstall`。其餘保留字（`profile`、`alias`、`completion`、`?`、其他 `self-*`）回 3。重複、祖先／後代重疊或以保留字開頭的前綴被拒絕。純群組前綴只顯示導覽。未知 token 回 2；無參數顯示 help 並回 0。
- 證據：**A**（`routing.test.mjs`）

**REQ-HC-004 版本與 help。** `--version` 只輸出 Hub 套件版本。`help`／`--help` 不執行任何工具；`help <tool>` 只顯示 catalog 資訊與委派範例。
- 證據：**S**

**REQ-HC-005 發現。** `list` 預設只列 `kind=product`，`--include-samples` 才含 `sample`；每列含 `origin` 與 `kind`。`info` 顯示來源、版本、平台、雜湊、`tupleToken`、撤銷註記；入口未取得時標示 manifest 未驗證。`which` 只顯示已驗證快取入口；沒有時顯示 `missing` 並回 0。`list`、`info`、`which` 不下載入口。
- 證據：**A**

**REQ-HC-006 便利動詞。** `install`／`upgrade`／`uninstall` 必須指定工具，分別以 `install`／`update`／`uninstall` 為工具的第一個參數，其後接使用者參數；工具未宣告該操作時回 3，不以其他操作代替。Hub 的 `--yes` 不轉給工具。
- 證據：**A**

**REQ-HC-007 入口版本。** 選擇順序：`--entry-version` ＞ 仍在 catalog 的 active ＞ `defaultVersion`；`upgrade` 不沿用 active。`install`／`upgrade` 切換 active；純委派或 `uninstall` 帶 `--entry-version` 不切換也不建立。驗證或能力檢查失敗時舊 active 不變。
- 證據：**A**；多版本切換實測 **—**（catalog 目前只有一個版本）

### 狀態、設定與維護

**REQ-HC-010 狀態查詢。** `status <tool> [args]`（無 `--json`）在入口已驗證且已同意時原樣委派。無工具名彙整、`--json status [<tool>]`、`list --installed` 只對已快取、已同意且宣告 `capabilities.statusJson: 1` 的工具擷取 `status --json`（上限 1 MiB，預設逾時 5 秒）。其他情況一律 `unknown` 附原因，不下載、不改判 `not-installed`。彙整報告成功產出即回 0。`--json` 模式不接受額外工具參數。
- 證據：未快取時 `unknown` 且不下載、單工具 `--json` **A**；多工具彙整、逾時與格式錯誤 **S**

**REQ-HC-011 Hub 設定。** `sai config get|set|list|remove|path|show|link|unlink` 只管理 Hub 自身，保留 R11 委派邊界並使用 [common-config](../common-config/spec.md) 的共通讀寫契約。預設或 `--global`／`-g` 選 global 的 `tools.hub`，`--file <path>` 明示 project 基底；兩者互斥。get/list/show 預設讀完整有效值，含 Secret，`--source base|secret` 讀原始來源；`show --resolved` 等同有效查詢。編輯預設基底，可明示 Secret 層。未知鍵或 get 未設定回 2；list/show 不注入業務預設。領域鍵維持 `network.timeoutMs`（1000–120000，執行預設 30000）、`status.timeoutMs`（100–60000，執行預設 5000）、`output.color`（`auto`｜`never`）、`runtimePaths.node`／`npmCli`／`git`（已存在的絕對檔案路徑）；`schemaVersion` 唯讀。
- 證據：設定隔離、global/project、完整與原始查詢、缺省值、來源更新、舊鍵回歸 **A**（[common-config verification](../../proposals/common-config/verification.md)）；各領域欄位邊界 **S**。

**REQ-HC-012 Hub home。** 執行期位置順序維持 `--home` ＞ `SAINTBER_HOME` ＞ Windows `%LOCALAPPDATA%\saintber`、POSIX `~/.saintber`。global 組態與 Secret 的固定位置由 [common-config](../common-config/spec.md) 的 REQ-CC-001／003 定義，不受 Hub home override 影響。
- 證據：`--home` 與固定組態位置隔離 **A**（[common-config verification](../../proposals/common-config/verification.md)）；其他順序與 POSIX **S**。

**REQ-HC-013 診斷。** `doctor` 檢查 Node 版本、Hub home、catalog、自身檔案清單、可信 `npm-cli.js`、快取完整性；全部通過回 0，否則回 1。不執行任何工具。
- 證據：**S**

**REQ-HC-014 快取清理。** `cache clean [<tool>]` 只刪除 Hub 持有且內容未變的入口檔案；陌生、已修改、symlink／junction 項目保留並列出；使用中（lease）的入口跳過並回 7。不移除工具本體、資料、Hub 設定或同意收據。執行前不另外詢問。
- 證據：**A**（`entries/<toolId>` 層級的 junction 防護在基準 commit 之後的未提交修補中）

**REQ-HC-015 自我管理。** `self-update [--version V]`／`self-uninstall` 只處理經驗證的 npm 全域安裝（實體路徑、雙 shim、`manifest/self-files.json`），否則回 3 或 5；需 `--yes` 或互動確認。透過可信 `npm-cli.js` 執行，不自動提權。`self-uninstall` 保留 Hub home 與工具資料。
- 證據：自身檔案驗證、非全域安裝拒絕、`--dry-run` **A**；實際更新與移除 **—**

### 取得、信任與執行

**REQ-HC-020 Catalog 與來源。** catalog 隨套件內嵌，執行期不抓遠端 catalog。來源類型：`bundled`（限 first-party，`assets/` 內）、`release`（HTTPS、固定版本與 SRI，最多 5 次重導向）、`git`（固定 commit 與 `treeIntegrity`）、`local-dev`（只在 `--dev-workspace`）。JSON 拒絕重複鍵與原型污染鍵；不接受 SHA-1。
- 證據：schema 驗證、`bundled`、`local-dev` **A**；`release` 實際下載、`git` 取得與 `prepare` **S**

**REQ-HC-021 驗證與原子發佈。** 先驗雜湊再解包；拒絕路徑逃逸、link 與特殊檔案、名稱碰撞；上限為壓縮檔 100 MiB、解壓 500 MiB、10,000 檔、單檔 100 MiB、壓縮比 100。經 staging 驗證後發佈不可變入口，失敗保留舊 active；工具鎖等待上限 10 秒，逾時回 7。
- 證據：惡意 tar、篡改資產、失敗注入 **A**；鎖逾時 **S**

**REQ-HC-022 離線。** `--offline` 時 `bundled` 仍可從套件取得；未快取的其他來源回 6。`--offline` 不限制工具自己連網。
- 證據：**A**

**REQ-HC-023 第三方同意。** 取得或執行第三方入口前須精確同意來源 tuple：互動輸入 `yes`，或 `--accept-source <tupleToken>`；缺少回 4，`--yes` 不可替代。tuple 任一欄位變更須重新同意。收據不代表工具已安裝。
- 證據：非互動路徑與 tuple 變更 **A**；互動提示 **S**。目前內嵌 catalog 沒有第三方工具

**REQ-HC-024 撤銷。** catalog 標為 `revoked` 的版本禁止取得與執行（回 5），快取與同意不能越過；狀態查詢顯示 `unknown`。離線的舊版 Hub 無法得知新撤銷。
- 證據：**A**

**REQ-HC-025 子程序。** 入口只支援 `node` 與 `native`；以 argv 陣列、`shell: false` 啟動，保留 cwd、env、stdio 與工具退出碼；拒絕 `.cmd`／`.bat`／shell 腳本。
- 證據：argv 與退出碼保真、cwd 內假 `node.cmd`／`npm.cmd` 不影響（Windows）**A**；`native` 入口、POSIX 訊號、TTY 與 `Ctrl+C` **—**

### 輸出

**REQ-HC-030 退出碼。** 0 成功；1 內部失敗（`doctor` 發現問題亦為 1）；2 用法錯誤；3 不支援；4 需要同意；5 來源驗證失敗或撤銷；6 I/O／網路；7 忙碌。工具退出碼原樣回傳，可能與 Hub 數值相同；Hub 錯誤以 stderr `saintber:` 前綴或 JSON `source` 辨識。
- 證據：0、2–5、7 與工具碼保真 **A**

**REQ-HC-031 JSON 與 dry-run。** `--json` 輸出單一物件 `{schemaVersion:1, source:"hub", command, ok, data|error}`；工具狀態列 `source:"tool"`。實際執行工具時（純委派或便利動詞）帶 `--json` 回 2，除非搭配 `--dry-run`。工具操作的 `--dry-run` 不寫入、不下載、不啟動工具。`NO_COLOR` 原值仍繼承給工具。
- 證據：**A**；JSON 錯誤格式 **S**

### 範例工具 `probe`

`probe` 是 `kind=sample`、`origin=first-party`、`bundled` 來源的官方範例，程式在 `projects/probe/`，不 import Hub 程式；組態使用版本化 Shared 公開入口。執行期資料目錄：`--data-dir` ＞ `PROBE_HOME` ＞ `%LOCALAPPDATA%\saintber-probe`／`~/.saintber-probe`。直接呼叫與經 Hub 委派共用同一份狀態。

**REQ-PB-001 診斷命令。** `ping` 輸出 `pong`；`echo` 輸出剩餘參數的 JSON 陣列；`exit <0-255>` 以該值結束，非法值回 2；`run` 無參數等同 `ping`，只接受 `ping`／`echo`。
- 證據：**A**

**REQ-PB-002 生命週期。** `install`／`update` 寫入附 checksum 的 marker，已安裝時 `install` 為 no-op；`update` 未安裝回 1。非互動且無 `--yes` 回 4。`--plan [--json]` 不寫入；`--apply-plan <絕對路徑> --approve-plan <digest>` 驗證摘要、期限（10 分鐘）與前提後套用，含系統步驟時另需 `--approve-system-plan`（`probe` 本身沒有系統步驟）。`uninstall` 只移除未被改寫的 marker，保留設定。
- 證據：**A**

**REQ-PB-003 狀態、設定與診斷。** `status [--json]` 回報 `installed`／`not-installed`／`unknown`。Probe 自身 `config get|set|list|remove|path|show|link|unlink` 依 [common-config](../common-config/spec.md) 管理組態，預設或 `--global`／`-g` 選 `tools.probe`，`--file <path>` 選 project，與 `--data-dir` 的 marker 狀態及 Hub 設定分離。領域欄位 `label` 為字串、上限 256 字元，舊鍵 set 超長或 get 未設定回 2。`configure` 使用共通組態基底寫入且需 TTY，否則回 4。`doctor` 唯讀檢查含組態。直接呼叫及透過 Hub 原樣委派使用相同實作。
- 證據：狀態、設定、獨立/委派、label 與 marker 分離、TTY `configure` 實機、doctor **A**（[common-config verification](../../proposals/common-config/verification.md)）。

## Change Log

| Date | Change | Requirements | Summary | Archive |
|---|---|---|---|---|
| 2026-12-18 | hub-cli-design | ADDED REQ-HC-001–007、010–015、020–025、030–031；REQ-PB-001–003 | 首次採納 Hub CLI 與 `probe` 現行行為 | [`docs/proposals/hub-cli/design.md`](../../proposals/hub-cli/design.md) |
| 2026-12-20 | common-config（流程 A，R9a） | MODIFIED REQ-HC-011、REQ-HC-012、REQ-PB-003 | Hub/Probe 各自整合共通組態，固定位置與狀態分離；保留 R11 | `docs/proposals/common-config/design.md` |
