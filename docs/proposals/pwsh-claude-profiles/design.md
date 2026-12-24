# PowerShell Claude 帳號環境切換：方案探索與技術設計

| 欄位 | 內容 |
| --- | --- |
| 狀態 | 草稿（C1–C5 待使用者拍板） |
| 類型／判斷結果 | topic／`reuse`，沿用同一主題的需求分析，新增方案探索及流程 A 技術設計主稿 |
| 預計 owner | `pwsh-claude-profiles`（預計獨立 Tool，目前未成立，依使用者指定暫存 Hub） |
| 目前決策及授權來源 | 2026-12-22 使用者委託 SD1 撰寫設計，沿用 [需求分析](intent.md) 已確立的流程 A、兩帳號切換、共用 session、模組化及多機安裝方向。C1–C5 及下列具體介面均為建議草案。 |
| 本次範圍 | 需求一的候選方案、技術設計與驗收計畫 |
| 尚未實作 | 模組、安裝與診斷、共用機制、遷移、Hub 發行整合及所有實機驗證 |
| baseline-commit | `a941c77a19375a4fe1f4c10e3ef8f0ad49996965`（設計開始時分支 HEAD，需求稿來源仍為 pending） |

## 一頁看懂（TL;DR）

- **解決什麼問題**：在同一台 Windows 電腦上，用命令直接切換**公司（`claude-work`）**與**個人（`claude-me`）**兩個 Claude 環境，並跨帳號接續本機既有對話（session），同時避免在 `$PROFILE`／`powershell.ps1` 中硬塞函式。
- **怎麼做到**：封裝成標準 PowerShell 模組 `Saintber.ClaudeProfiles`（`.psd1`／`.psm1`），安裝在 CurrentUser 模組路徑自動載入。每個帳號擁有獨立的 `CLAUDE_CONFIG_DIR`，僅透過 **NTFS directory junction** 共用 `projects/` 目錄（待拍板與實測）。
- **絕對不碰什麼**：模組不讀取、複製、搬移、刪除、連結或記錄任何認證檔、API Key、Token、OS credential store 或設定檔；移除 junction 只解除連結本體，絕不刪除目標 session。
- **核心待決事項（全部「待使用者拍板」）**：
  - **C1 共用機制**：建議 `projects/` junction＋跨程序排他鎖（需評估 Herdr 多 `claude-me` pane 習慣與跨帳號資料規則）。
  - **C2 模組與擴充性**：建議 `Saintber.ClaudeProfiles`，固定匯出 `claude-work`、`claude-me` 與通用 `Invoke-ClaudeProfile -Name <id>`，搭配可擴充 `profiles.json`。
  - **C3 PowerShell 版本**：建議 Windows PowerShell 7+（Core edition）CurrentUser 路徑。
  - **C4 安裝與發行**：建議首版獨立腳本，保留核心供未來 Hub CLI `sai` 委派。
  - **C5 舊 Profile 處置**：建議僅偵測提示、使用者自行遷移；備份須明示選擇且不改寫任何 `$PROFILE`。
- **目前階段**：**探索與設計草案**。尚無任何實作、安裝、遷移或實機驗證紀錄。

---

## 1. 目標、邊界與心智模型

使用者在公司與個人 Claude 環境之間切換時，希望「**命令本身**」就決定這次執行的認證與設定環境，同時能在同一台 Windows 電腦上跨帳號接續既有對話。模組可於多台電腦獨立安裝同一版本，各自設定帳號。

模組安裝於 CurrentUser 的 PowerShell 模組搜尋路徑，以標準 `.psd1`（manifest）與 `.psm1`（script module）提供自動載入，**不依靠**在 `$PROFILE`／`powershell.ps1` 中植入函式。

**本次明確排除**：
- ADO 整合
- 跨電腦雲端同步
- Claude CLI 本體的安裝與維護

Claude 官方認證與組織管控仍由 Claude 處理；本模組只負責三件事：**選擇環境、啟動 CLI、管理自有安裝與明確授權的本機 session 連結**。

```mermaid
flowchart LR
    A["claude-work"] --> M["Saintber.ClaudeProfiles 模組"]
    B["claude-me"] --> M
    M --> W["Claude 子程序 (work)"]
    M --> P["Claude 子程序 (me)"]
    W --> WC["~/.claude (公司設定與認證)"]
    P --> PC["~/.claude-me (個人設定與認證)"]
    WC --> S["本機共用 projects/"]
    PC -. "NTFS junction" .-> S
```

圖中兩個設定目錄**只**透過指定的 session 資料目錄交會。兩個帳號各自使用原廠登入或既有的 API 環境設定，模組本身無需持有任何憑證。

---

## 2. 待決事項與候選方案（C1–C5）

> [!IMPORTANT]
> 以下 C1–C5 的「建議預設」均為 **提案草案，狀態為「待使用者拍板」**，尚未獲得正式批准，也尚未經過實機驗證。

### C1 — Claude 共用 session 機制與風險（待使用者拍板）

#### 2.1 原廠行為與 Herdr 慣例

Claude Code 官方文件確認 `CLAUDE_CONFIG_DIR` 可指定使用者設定、session 歷史與 plugin 所在位置；session 依工作目錄儲存於 `projects/` 下的 JSONL 等資料，續接可使用 `--continue`、`--resume <session-id>` 或互動選擇器。不過，跨帳號直接共享檔案系統目錄的**相容性、認證隔離與併發寫入安全**仍須實機驗證。

為避免破壞現有額度擷取與設定，建議沿用 [Herdr 客製化](../herdr-customization.md) 的帳號語意：

- `claude-work` → `%USERPROFILE%\.claude`（公司 API Key 環境）。
- `claude-me` → `%USERPROFILE%\.claude-me`（個人訂閱，既有 `settings.json` statusLine 設定需維持）。
- 以絕對路徑設定子程序 `CLAUDE_CONFIG_DIR`，兩者必須解析為**不同實體目錄**。
- 若原廠版本仍使用 home 其他位置的帳號狀態或 OS credential store，必須透過雙帳號實測確認各自認證；**一旦發現共用認證即停止啟用**。

#### 2.2 共用 vs 隔離目錄分類

以下分類描述候選方案的邊界，**並非** Claude 內部檔案格式的穩定契約。專案工作目錄內 `.claude/` 專案設定仍依原廠規則生效，模組不複製或改寫；同一工作目錄所帶來的 API 設定優先序也須納入帳號驗收。

| 檔案／目錄（相對於各 Claude config root，實際名稱隨版本而異） | 建議分類 | 理由與處置 |
| --- | --- | --- |
| `projects/` 內工作目錄對應的 session JSONL、續接所需 transcript、索引 | 唯一首版共用候選 | 原廠記錄與續接主要位置。以目錄 junction 讓兩環境讀寫同一實體資料；需先驗證整棵樹的內容及跨帳號 metadata。 |
| `projects/` 中的 memory、附屬工具輸出、subagent transcript、索引或其他衍生資料（如存在） | 隨整棵 `projects/` 一起可見，須核准及驗證 | 目錄 junction 無法只暴露 JSONL，可能包含公司原始碼、工具回傳、內部指令或具帳號敏感資訊的記錄。**若存在不得共用的設定或認證資料，整棵 junction 方案不啟用。** |
| `.credentials.json`、其他認證檔、API Key／Token、OS credential store | **絕對隔離** | 工具不讀取、複製、搬移、刪除、連結、解析或驗證秘密值，亦不備份 Claude 設定根。 |
| `settings.json`、`settings.local.json`、`.claude.json`（含可能位於 home 或 config root 的版本差異）、組織 managed settings、MCP 認證與設定 | **絕對隔離** | 可能攜帶帳號資訊、權限、hook、API 環境、信任狀態；交由各帳號及原廠管理。 |
| `history.jsonl`、`file-history/`、`session-env/`、`sessions/`、`todos/`、`plans/`、`tasks/`、`debug/`、`logs/`、`cache/`、`plugins/`、`skills/`、`commands/`、`agents/`、`stats-cache.json`（若存在） | 不共用 | 包含其他歷史、執行中狀態、設定、快照或帳號衍生資訊；共享必要性未證實。若續接缺少附屬資料，記錄缺口並重新審查 C1 範圍。 |
| 未知或新增項目、其他 reparse point | 不共用 | 預設封閉，拒絕整棵 config root 或額外未知資料的自動共用。 |

#### 2.3 候選方案比較

| 方案 | 優點 | 代價與限制 |
| --- | --- | --- |
| **A. 每個帳號共用 `projects/` 的 NTFS directory junction** | 即時共用同一資料、避免複製與同步衝突；一般本機 NTFS 寫入權限即可嘗試建立 | 整棵 `projects/` 的內容皆可見，可能有帳號 metadata、雙開寫入、清理與記憶資料外洩風險 |
| B. Directory symbolic link | 可達到類似共享效果，目標形式更彈性 | 無管理員時通常須 Windows 開發人員模式或相應權限，企業電腦可能禁止；需更多平台驗證 |
| C. 完全獨立 `projects/` | 狀態與歷史隔離最強，版本相容問題較少 | 無法自動接續另一帳號的完整 session，不滿足需求一；可作為發現安全問題時的停用狀態 |
| D. 原廠 `--resume` 指向另一 transcript 路徑 | 可能可逐筆接續，無須整棵共享 | 依 CLI 版本、是否會用同 ID 寫回及是否可發現對話而異，尚不足以確保需求；留作 junction 驗證失敗後重新探索的候選 |

**建議預設（待使用者拍板）**：方案 **A**，限本機 NTFS 已知目標的 `projects/` directory junction，先完成試驗再啟用。初次設定需明示資料共享邊界，並確認允許公司／個人帳號間傳遞 session 內容；若任一帳號的資料治理限制不允許傳遞，拒絕共用並回報需求尚未滿足。

#### 2.4 Windows Junction 與 Symlink 權限差異

| 機制 | 代表語法（僅說明差異） | 權限與環境需求 | 設計取捨 |
| --- | --- | --- | --- |
| Directory junction | `mklink /J <link> <target>` | 通常可在**非提升權限**、具目錄 ACL 寫入權限的本機 NTFS 上使用；目標可位在另一個本機磁碟區，但本設計限定本機已知路徑 | **預設選用**，不需變更系統原則 |
| Directory symbolic link | `mklink /D <link> <target>` | 通常需提升權限、`SeCreateSymbolicLinkPrivilege` 或 Windows 開發人員模式，以及支援非提升建立的 Windows API／工具版本 | 企業電腦可能禁止，不列預設 |

兩種連結皆需核對 **reparse tag** 與**實際目標**。本設計不更改 Windows 安全原則、不啟用開發人員模式、不自動提權。實作優先使用 PowerShell `New-Item -ItemType Junction` 或等價 Win32 API，避免拼接 shell 字串。

#### 2.5 建議的本機目錄拓撲與既有資料處理

```text
%USERPROFILE%/
  .claude/
    projects/                # 既有實體共用目標（work）
    settings.json            # work 獨立，由 Claude / 使用者管理
    ...                      # 私有狀態
  .claude-me/
    projects/                # junction → .claude/projects
    settings.json            # me 獨立，保留 Herdr statusLine
    ...                      # 私有狀態
%LOCALAPPDATA%/Saintber/ClaudeProfiles/
  profiles.json              # 非敏感 profile 路徑、環境策略、共用設定
  install-state.json         # 工具安裝清單及連結所有權
  operations/                # 失敗復原紀錄（路徑及操作結果）
  backups/                   # 明示要求的舊 PowerShell profile 備份
```

**既有資料處置原則**：
- 選擇 `work` 既有實體 `projects/` 作為共用目標，減少搬移。
- 若 `work` 的 `projects/` 不存在，經確認可建立空目錄；`me` 的 `projects/` 缺少時建立 junction。
- 已有指向正確目標的連結可沿用原所有權，**不將外部連結冒認為工具建立**。
- `me` 若已有實體空目錄，先確認為空並經同意後改成連結，同時記錄供 rollback。
- 若任一目錄為非預期連結，或兩側皆有既有獨立 session，先停在 `migration-required`，列出路徑與衝突原因。
- 首版建議提供顯式遷移計畫：由使用者選擇保留既有 `projects/` 並更名至同磁碟區的唯一備援路徑，經確認後建立 junction。原資料保留，工具**不自動合併／覆寫 JSONL** 或搬移 Claude 根目錄。
- 若兩側都含欲接續的歷史，須先確認選擇哪側當共用目標，以及另一側歷史如何整合（由另行審查的原廠方式或安全遷移設計處理）；兩側舊歷史尚未整合時須明示限制，不宣稱完整遷移成功。
- 已存在 junction 的狀態不因再次安裝而改變。

#### 2.6 併行控制與帳號 Metadata 風險

- **JSONL 競爭風險**：即使採追加寫入，仍可能有索引、摘要、壓縮、清理、rename 或原廠背景程序競爭；兩帳號同時寫同一 session UUID 可能造成交錯訊息、索引覆寫、續接至既有程序或資料毀損。不同 ID 也可能共用索引及自動記憶，尚無安全保證。
- **排他鎖策略（建議）**：首版共用模式對同一實體 `projects/` 目標採**跨程序排他鎖**，鎖鍵以正規化後的實體目錄識別（大小寫、磁碟別名、junction 別名皆須一致）。鎖持續到前景 Claude 子程序確實退出：
  - 第二個 launcher 即時回報 `busy`，不啟動、不無限期等待，也不終止他人程序。
  - 安裝、遷移、解除連結亦取得同一資源鎖。
  - 採 OS mutex 或檔案排他 handle（程序結束由 OS 釋放），另記錄非敏感執行狀態；若 wrapper 崩潰但 Claude 尚存活，由 Doctor 判定狀態不明並拒絕改動或重新啟動，需確認程序退出。
- **與 Herdr 多 pane 慣例的取捨**：現有 Herdr 明確允許多個 `claude-me` pane 同時工作，因此全 `projects/` 排他是保守候選，但有操作成本（首版會限制由本工具啟動的平行 pane）。若使用者要求維持多 pane，需改採經實測的不同 session ID／工作目錄鎖定策略，並證明新 session、`--continue`、picker、subagent 及共享索引皆可安全處理；同 session 仍需排他。應先以實機驗證澄清，再拍板允許的併行條件。
- **未受鎖保護的外部寫入者**：直接執行裸 `claude`、IDE 或 Herdr 舊函式不會受 wrapper 鎖約束。共用模式需要各消費者遵守同一 launcher 協定；Doctor 可提示可觀察的 Claude 程序與狀態不明，但不保證偵測所有外部寫入者。無法確認靜止時，拒絕遷移與卸除連結。
- **跨帳號 Metadata 與原廠確認**：JSONL／索引可能記錄帳號、組織、模型、工作目錄、工具權限或帳號特有物件引用，直接接續可能被 Claude 阻擋、出現帳號切換確認、重設上下文或遇到模型／組織限制。官方 changelog 已記載跨帳號非互動續接的提示／阻擋正在推出。工具保留原廠確認，不預設注入 `--allow-account-switch` 或停用帳號確認的環境變數，也不重寫 metadata 冒充其他帳號。
- **資料治理與 OS 邊界**：共用 transcript 可能將公司資料送往個人帳號服務；啟用與跨帳號續接皆需使用者確認並遵守原廠及組織規則。兩帳號仍共享同一本機 OS 身分，目錄隔離屬設定層級，無法阻止同一 OS 使用者讀取對方檔案。

---

### C2 — 模組名稱、profile 名稱及擴充性（待使用者拍板）

| 選項 | 取捨 |
| --- | --- |
| 固定 `claude-work` / `claude-me` | 簡單，manifest 可明示匯出兩個命令、利於 autoload；第三帳號需修訂模組 |
| 可設定 profile 清單，內建 `work` / `me` | 適合後續多帳號及多機不同路徑；需 schema 驗證、命令衝突處理和清楚的自動載入契約 |

**建議預設（待使用者拍板）**：模組命名為 `Saintber.ClaudeProfiles`，清單可擴充；固定匯出 `claude-work`、`claude-me` 及通用 `Invoke-ClaudeProfile -Name <id>`，兩個便利命令委派同一核心。新增 profile 透過通用命令啟動，不動態生成全域函式或修改 manifest；日後確有需要再設計額外 autoload 命令。

`profiles.json` 欄位與約束：
- `schemaVersion`
- `profile ID`（英數及連字號、大小寫不敏感、唯一）
- `configDir`（絕對本機路徑）
- `authMode`（`api` 或 `subscription`）
- `shareGroup`（選用）
- 環境處理策略（僅名稱或模式，**無秘密值**）
- 預設 `work` 與 `me` 路徑如 C1；額外 profile 預設獨立 `projects/`，加入共用群組需明示確認。
- **禁止**重複或祖先／後代重疊的實體 config root、路徑逃逸及同名命令衝突。

---

### C3 — PowerShell 版本及安裝路徑（待使用者拍板）

| 選項 | 取捨 |
| --- | --- |
| Windows `pwsh` 7+ only | 現代 .NET、較一致的 UTF-8 與 native 參數處理；僅一套模組安裝位置及測試矩陣 |
| 同時相容 Windows PowerShell 5.1 | 照顧舊環境；需支援 Desktop edition、舊版 .NET、不同 native 引數及編碼、兩套模組目錄與額外連結安全實測 |

**建議預設（待使用者拍板）**：Windows PowerShell 7+ 的 Core edition（實作針對支援中的 7.x 驗證，記錄最低通過版本）。manifest 宣告對應最低版本與 `CompatiblePSEditions`。5.1 安裝入口需清楚拒絕並提示使用 `pwsh`，沒有降級安裝副作用。若選擇雙版本，要各自確認自動載入與單一共用狀態，並針對 5.1 另驗證 Unicode、引號與 junction 刪除行為。

| 目標 | CurrentUser 預設路徑（Documents 實際位置由 OS 取得） |
| --- | --- |
| pwsh 7 | `Documents\PowerShell\Modules\Saintber.ClaudeProfiles\<version>\` |
| Windows PowerShell 5.1 | `Documents\WindowsPowerShell\Modules\Saintber.ClaudeProfiles\<version>\` |

路徑處理原則：
- 使用 `[Environment]::GetFolderPath('MyDocuments')` 與實際 `$env:PSModulePath` 核對，不硬編使用者名稱或 Documents 路徑。
- 尊重資料夾重新導向與自訂模組路徑；若 CurrentUser 位置不在搜尋路徑需提示調整，**不持久修改** `PATH`、`PSModulePath` 或 autoload 設定。
- 新開 shell 在預設 autoload 模式下可直接使用匯出命令；若 autoload 被關閉或命令有碰撞，提供明確診斷與手動模組限定呼叫。
- 若 Documents 被 OneDrive 重新導向，僅影響模組程式位置；工具狀態與 session 共用目標保持在本機，並驗證非雲端／網路路徑。

---

### C4 — 安裝與發行通路（待使用者拍板）

| 選項 | 取捨 |
| --- | --- |
| 先獨立安裝腳本 | 可從本地 checkout 或經確認的版本化發行包安裝，無 Hub runtime 相依；使用者自行取得對應版本 |
| Hub CLI `sai` 的 bundled first-party 工具 | 使用者可透過統一入口安裝／診斷；需 Hub CLI 與公開 manifest、catalog、版本完整性及入口打包契約俱備 |

**建議預設（待使用者拍板）**：首版獨立，保留同一安裝／設定／執行核心供未來 Hub 委派。未來整合時，在 `projects/pwsh-claude-profiles/` 補齊 `saintber.project.json`、公開入口及版本化契約，依 [POL-INVOKE-001 R3](../../governance/policy/invocation-contract.md) 宣告操作：

| 未來 Hub 操作（前綴暫定 `pwsh-claude-profiles`） | Tool 公開操作 |
| --- | --- |
| `sai install pwsh-claude-profiles` | `install` → 同一 Install 實作 |
| `sai pwsh-claude-profiles configure` | `configure` → 設定 profile 與共用計畫 |
| `sai pwsh-claude-profiles run work ...` | `run` → 同一 `Invoke-ClaudeProfile` |
| `sai pwsh-claude-profiles status`／`doctor` | `status`／`doctor` → 同一狀態及診斷實作 |
| `sai uninstall pwsh-claude-profiles` | `uninstall` → 同一 Uninstall 實作 |

未來整合契約要點：
- Manifest 與 catalog 宣告一致的 `kind=product`、`origin=first-party`、支援契約版本、公開入口、操作及能力。
- bundled 入口隨 npm Hub 套件根 `assets/` 內附、固定版本及 SHA-256 或更強 SRI。
- Hub 使用 R9 結構化 `node`／`native` 入口（例如 Node adapter 以參數陣列啟動 tool 自有 `pwsh` 入口），**不以 PowerShell wrapper 作為 Hub 宣告的入口、不執行拼接 shell 字串**。
- 保留 `cwd`、`stdin/stdout/stderr`、`argv` 及正常退出碼。
- 工具自行持有狀態與路徑，Hub 依公開 status 查詢；若宣告 `statusJson: 1` 須實作對應 schema。
- 整合需另確認前綴唯一、打包與驗證契約；首版直接安裝不依賴未實作的 Hub 入口。

---

### C5 — 舊 PowerShell Profile 遷移與共存（待使用者拍板）

| 選項 | 取捨 |
| --- | --- |
| 僅偵測、提示、使用者自行備份或明示備份 | 避免破壞其他函式及手寫認證設定，需使用者完成名稱遷移 |
| 自動改寫 Profile／載入時覆蓋 | 操作便捷，但可能破壞任意腳本、函式、alias、引入順序及既有環境，**排除於本次授權** |

**建議預設（待使用者拍板）**：僅提示與備份（備份需明示選擇），工具**不改寫或覆蓋任何 `$PROFILE`**。

- **偵測方式**：Install 及 Doctor 利用 `Get-Command -All` 查詢當前 shell 的 `claude-work`、`claude-me`、`claude` 及通用命令來源；另以 PowerShell AST 靜態檢查四類 profile（CurrentUser/AllUsers × AllHosts/CurrentHost）中的已知函式及 alias 定義。**不 dot-source、不執行 Profile、不輸出 AST 原文或函式內容**；動態載入及外部 dot-source 可能無法完整判定，會提示需在實際正常 shell 確認。
- **備份原則**：舊 profile 可能含硬編 secret，故預設只提示備份位置與風險。對已知不含 secret 的檔案，可在使用者確認後以原檔位元組建立一次性本機備份（存放受限 ACL 位置並核對完整性，不記錄內容）；含憑證或無法確認的 Profile 由使用者自行備份，工具不複製。備份只針對 PowerShell Profile，**完全排除 Claude 認證／設定檔**。
- **衝突處理**：發現名稱碰撞時安裝可完成模組部署，但狀態標記 `command-conflict`，直呼便利命令驗收未通過。使用者可先用 `Saintber.ClaudeProfiles\claude-work`、`Saintber.ClaudeProfiles\claude-me` 驗證模組，再自行移除或重新命名舊函式並於新 shell 查核命令來源。模組不強制 `Import-Module -Force` 覆蓋當前 shell 命令。

---

## 3. 模組架構、目錄與公開介面（候選）

Tool 成立後，依 project-structure Policy 建立其專案結構與治理入口，並將本主稿及需求分析移入 Tool 對應的 `proposals/` 路徑。以下為預計新增檔案，實際套件版本由後續實作確認。

```text
projects/pwsh-claude-profiles/
  AGENTS.md
  README.md
  CHANGELOG.md
  docs/
    proposals/pwsh-claude-profiles/{intent.md,design.md}
    governance/policy/README.md
  src/Saintber.ClaudeProfiles/
    Saintber.ClaudeProfiles.psd1
    Saintber.ClaudeProfiles.psm1
    Private/                  # profile 驗證、啟動、連結與狀態
  scripts/
    Install.ps1
    Uninstall.ps1
    Configure.ps1
    Doctor.ps1
    Status.ps1
  tests/
    ClaudeProfiles.Unit.Tests.ps1
    ClaudeProfiles.Integration.Tests.ps1
```

**Manifest 與匯入契約**：
- 明示 `RootModule`、`ModuleVersion`、GUID、最低 PowerShell 版本、`FunctionsToExport`；禁止匯出內部函式或 wildcard。
- import 時只載入函式，**不建立連結、不遷移、不登入、不修改環境**。
- 管理腳本載入同一份工具核心（已安裝模組或發行包內經版本與檔案清單驗證的模組），不依賴 Hub 私有檔案；首次安裝前亦可由 release 腳本執行 Status／Doctor。

| 公開介面（建議名稱） | 職責 |
| --- | --- |
| `claude-work [Claude args...]`、`claude-me [Claude args...]` | 便利命令，保留 Claude argv 與原始 cwd、互動終端 |
| `Invoke-ClaudeProfile -Name <id> [Claude args...]` | 共同 launcher，支援 `--resume`／`--continue` 等 Claude 原生參數 |
| `Install-ClaudeProfiles`／`Install.ps1` | 安裝 CurrentUser 模組及初始化非敏感工具設定 |
| `Set-ClaudeProfile`／`Configure.ps1` | 明示建立或調整 profile、共用計畫與遷移 |
| `Uninstall-ClaudeProfiles`／`Uninstall.ps1` | 移除工具持有的模組檔，依所有權解除工具建立的 junction |
| `Test-ClaudeProfiles`／`Doctor.ps1` | 只讀檢查前提、執行環境、路徑、連結、衝突及 recovery 狀態 |
| `Get-ClaudeProfileStatus`／`Status.ps1` | 查詢工具的實際安裝、共用狀態及命令是否可用 |

### 3.1 啟動流程

1. **驗證與上鎖**：讀取已驗證的非敏感 profile 清單，查出唯一 profile；確認設定根、共用目標及已知連結沒有變動，必要時取得資源鎖。
2. **解析執行檔**：取得實際 Claude CLI 可執行檔的絕對路徑，避免同名函式／alias 遞迴，拒絕無法安全傳遞 argv 的入口。首版優先支援原廠 `claude.exe`；若只有 npm shim 需明示相容性不足，後續依 argv 實測決定是否支援。
3. **組裝子程序環境**：子程序僅使用所選 `CLAUDE_CONFIG_DIR`。工具不讀取或儲存秘密值：
   - `work`（`api` 模式）：可依明示環境策略保留外部提供的 API 認證環境。
   - `me`（`subscription` 模式）：在子程序排除可能覆蓋登入的 `ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL` 及經版本核對的 provider／proxy 選擇變數。
   - 只處理變數名稱或移除操作，不記錄秘密；其他必要環境按原樣繼承。非預期認證模式由 Doctor 提示，實際身份由 Claude 原廠確認，不盲目覆蓋組織設定。
4. **啟動前景子程序**：候選使用 .NET `ProcessStartInfo` 的環境及 `ArgumentList`，維持 `cwd` 與原生 console I/O，**不拼接命令字串、不呼叫 `Invoke-Expression`、不永久修改父 shell 或 User/Machine 環境**。需經實測保留空字串、空白、引號、Unicode、`--`、`-p` 等，避免 PowerShell 將 Claude 旗標當成 wrapper 參數；通用命令需明確區分 `name` 與剩餘 argv 邊界。
5. **等待與釋放**：等待前景程序完成、將 native 退出碼回報 caller（例如設定 `$LASTEXITCODE`，不 `exit` 關閉使用者 shell），取消或錯誤走 `finally` 釋放鎖。`Ctrl+C`、TTY 與 orphan 子程序行為需在 Windows 實測，若狀態不明保留 recovery 提示。

---

## 4. 安裝、解除安裝、診斷與復原

### 4.1 Install / Configure

1. **唯讀 preflight**：檢查 OS、`pwsh` 版本、CurrentUser 搜尋路徑、Claude 存在性、資料夾權限、既有檔案所有權、可用空間、profile 命令衝突、連結與程序狀態。若 Claude 尚未安裝可提示前提，模組部署與 CLI 可執行狀態分開表達。
2. **預覽與明示確認**：提供 `-WhatIf`／計畫輸出，呈現版本、寫入位置、將建立／解除的連結和既有資料衝突（不包含秘密）。共用啟用與遷移各需明示選擇；非互動缺少必要選擇時拒絕相關變更。
3. **原子部署模組**：在同磁碟區的自有 staging 目錄複製經可信來源取得、雜湊驗證的模組檔案，驗證 manifest、版本及 export 清單。拒絕來源／安裝目的地中非預期連結；持有安裝 mutex 後以原子 rename 發佈版本目錄。資料狀態使用「暫存檔＋同磁碟原子替換」，維持已驗證版本及回復紀錄。
4. **套用目錄計畫**：經 C1 確認後執行 Configure，只建立缺少的 config root／`projects/` 目錄、明確授權的 junction 及工具設定檔，既有設定與認證保持原廠控制。每次寫入前記錄預期路徑、類型及所有權，成功後核對；使用同一操作 journal 判定中斷後需保留、回復或人工處理的資源。
5. **冪等與升級**：重複同版本 Install 與相同 Configure 應返回已一致，不重建正確 junction、不修改使用者既有設定、不重覆產出備份。升級只更新工具持有的版本檔及具明確版本的狀態 schema，保留可恢復舊版本；檔案內容異常或衝突先停止，避免覆蓋外部變更。

### 4.2 Uninstall

1. **核對與上鎖**：依狀態清單與實際檔案核對所有權、模組版本、路徑界線；取得安裝與共用鎖。發現執行中或未知程序則停止相關移除，提示使用者關閉 Claude。提供預覽。
2. **僅解除自有連結**：只移除**本工具所建立**、且目前 reparse tag 與目標皆與紀錄一致的 junction 本體。沿用的外部 junction、已改動的 junction、實體 `projects/`、備援目錄與共用目標**全部保留**。若解除後 `me` 的 `projects/` 路徑缺少，提示 Claude 下次啟動可能建立新的私人 `projects/`；不自動複製 session。
3. **驗證與清理模組檔**：驗證共用目標與測試 sentinel 仍存在（正式資料只查必要目錄狀態），刪除自有模組清單內的檔案及已空的自有目錄；遇陌生或修改過的檔案保留並回報。不使用遞迴刪除使用者資料目錄。
4. **保留資料與狀態回報**：保留非敏感 profile 設定、備援與 session 資料供重裝。已載入模組仍可能在當前 shell 有效，提示新開 shell 確認移除。重複 Uninstall 只檢查剩餘自有資源，已移除項目視為成功；任何缺口回報部分卸載與 recovery 狀態。

### 4.3 Status / Doctor

- **Status**（結構化物件）：呈現模組版本／實際路徑／相符檔案、profile ID 與設定根、共用群組及連結狀態、命令解析來源、安裝狀態與可用性。未能核對的登入狀態標示 `unknown`。
  - 安裝狀態：`installed`、`not-installed`、`partial`、`unknown`
  - 可用性：`ready`、`command-conflict`、`migration-required`、`busy`、`recovery-required`、`unsupported`
- **Doctor**（唯讀檢查）：輸出問題 ID、嚴重度、影響的 profile、非敏感位置及可執行修復建議，涵蓋缺少 CLI／模組、非支援版本、搜尋路徑、autoload 設定、舊 Profile 定義、共用路徑實體／連結／斷鏈／目標異常、權限、執行中程序、安裝 journal 不完整、環境變數存在性（僅名稱）等。登入身份需使用者在各 profile 啟動後以原廠方式確認；工具不直接讀取原廠認證檔，也不將診斷結果發送到外部。

---

## 5. 安全底線與失敗處理

> [!CAUTION]
> 以下為不可妥協的安全底線。任何實作與測試都不得繞過。

1. **零秘密接觸**：私有認證、Token、憑證內容不可由模組讀取、複製、搬移、改寫、刪除、連結或寫入 log。禁止備份整棵 Claude config root。操作清單只儲存工具檔案與明示授權的 `projects/` 連結路徑。
2. **嚴格路徑驗證**：以 Windows 正規化後的絕對路徑、實體目標／volume identity、逐層 reparse point 檢查及 allowlist 判定。拒絕不明目標、巢狀／循環 junction、UNC、路徑逃逸、祖先重疊、系統路徑或網路／雲端同步的 session 目標。以使用者私有 ACL 限制工具 state 與 staging。
3. **安全解除連結（防 TOCTOU 與誤刪目標）**：
   - 建立、換置、移除前再次核對「連結本體」型別、tag、紀錄目標及父路徑。
   - 使用支援不跟隨 reparse point 的 handle 查核，並以 Windows 非遞迴 `RemoveDirectory` API 對符合預期的 junction／directory symlink 解除連結，條件不符即停止。
   - **切勿**對 junction 或 symlink 使用 `Remove-Item -Recurse`、遞迴刪除 API，或先 resolve 到目標再刪除。（等價 `rmdir <link>` 且不加 `/s` 僅說明語意，實作避免 shell 字串。）
   - 移除的是連結名稱，目標資料必須完整保存。
4. **所有權雙重驗證**：`install-state` 記錄 schema、工具版本、已建立檔案路徑／雜湊、junction 路徑／tag／預期實體目標／所有權及操作進度；安裝目錄與工具狀態均需驗證，**單靠 state 自稱所有權不足以刪除**。狀態缺失或不一致時停止破壞性操作，由使用者審閱修復計畫。
5. **Journal 反向復原**：操作失敗依 journal 反向復原本次新增的自有檔案、連結與已確認空的目錄；若已更名實體 `projects/`，僅在原位置空且來源保持一致時還原，否則保留備援並回報。舊版模組與原 session 資料優先保存；任何復原失敗標記 `recovery-required`，下次重跑先核對現況而非重複執行未完成步驟。
6. **不改變系統安全姿態**：不自動提權、不更改執行原則、信任或 Defender 設定，不替使用者自動登入／登出。模組不處理 ADO 或其他帳號工具。

---

## 6. 測試與驗收計畫（尚未執行）

以 Pester 建立測試（版本由實作固定），符合 [POL-TEST-001](../../governance/policy/testing-governance.md)。單元測試以 mock／純資料測試邏輯，涉及真實檔案與 NTFS 連結者歸整合測試。

- 單元與整合使用隔離暫存目錄作路徑輸入／fixture（單元不以真實檔案系統為依賴）；**禁止觸碰真實 `$HOME\.claude*`、實際 Profile 或 Token**。
- 測試執行前後比對隔離目錄及外部 sentinel，清理時先解除測試自己建立的 reparse points。

| ID | 層級 | 情境 | 驗收條件 |
| --- | --- | --- | --- |
| T01 | Unit／Gate A | profile schema、預設值、ID 衝突、版本、目錄正規化 | 錯誤輸入拒絕且無副作用，輸出無 secrets |
| T02 | Unit／Gate A | argv／環境策略、CLI 解析、mock child 退出與例外 | 參數順序／字面值不變，父 shell 與秘密值不被記錄或持久修改，鎖在確定退出後釋放 |
| T03 | Unit／Gate A | 所有權、連結類型、目標驗證及 journal 各失敗點 | 不匹配時不呼叫刪除；只回復已核對本次操作 |
| T04 | Integration／Windows | 隔離 CurrentUser 模組搜尋路徑及全新 `pwsh -NoProfile`、manifest 驗證 | 模組可透過明示 export 自動載入，不須 dot-source，import 無寫入副作用 |
| T05 | Integration／Windows NTFS | 兩個臨時 config root 建 junction；路徑含 Unicode、空白、重複操作 | 非管理員／關閉 Developer Mode 可依權限建立 junction；兩個路徑讀取同一 sentinel（若企業限制則記錄不支援） |
| T06 | Integration／Windows NTFS | 兩側已有資料、錯誤／斷開／外部目標連結、子目錄嵌套 reparse point | 不覆寫或自動合併，提示遷移，任何外部 sentinel 未變 |
| T07 | Integration／Windows NTFS | Uninstall／失敗中斷重跑、連結型別被替換 | 只移除經查核的連結本體及自有模組；目標 session sentinel、備援、隔離假憑證保持一致 |
| T08 | Integration／Windows | 兩個 launcher 競爭、同時 Install／Configure／Uninstall、`Ctrl+C` 與模擬 crash | 第二個互斥操作拒絕／`busy`，沒有雙寫或未知的破壞操作，orphan 狀態可診斷 |
| T09 | Integration／Windows | 假 Claude CLI 回傳解析後所收 argv、cwd、環境名稱、退出值 | 空白、Unicode、引號、空字串及原生旗標保真，work/me 的 config dir 不同，me 不受 work API 環境覆蓋，父環境不變 |
| T10 | Integration／Windows | 暫存 Profile 含函式、alias、動態 dot-source、命令衝突 | AST 不執行腳本、原檔雜湊一致，提示正確；工具限定命令可測、備份遵照 C5 |
| T11 | 實機／Gate B | Windows 非管理員的真實 `pwsh`、Claude 原廠登入 | 各命令驗證實際帳號及認證模式，Herdr 個人 statusLine 照常工作；無秘密輸出 |
| T12 | 實機／Gate B | 使用專用無敏感資料 repo，先 work 建 session，關閉後 me 用 picker 及 `--resume <id>` 續接，再關閉並反向續接 | 同一 session ID、原對話與新增內容俱在，原廠帳號確認如實呈現，雙向實際身份正確 |
| T13 | 實機／Gate B | Claude 版本的帳號 metadata、專案設定優先序、工作目錄差異、附屬資料及兩個 pane | 未授權續接拒絕；同 UUID 不雙寫，busy 符合 C1。測試不同 ID 與原廠直接開啟限制，記錄是否可放寬及任何資料缺口 |
| T14 | 實機／Gate B | 兩台 Windows 電腦獨立安裝、正常新開 PowerShell／Herdr 呼叫、更新／解除安裝／重裝 | 相同版本與使用方式、無需改 Profile；本機既有 session 及帳號設定不受卸載影響 |
| T15 | 實機／Gate B（若 C3 選 5.1） | Windows PowerShell 5.1 + pwsh 7 獨立安裝及 CLI 啟動 | 各自自動載入、同一工具狀態與鎖，安全 unlink、argv、Unicode、TTY 通過 |

**Gate A 與 Gate B 判定**：
- **Gate A**：實作時每次變更執行還原（固定 Pester）、建置／準備（解析 manifest、模組匯入及封裝檔案驗證）、單元測試；Windows 整合測試納入可執行的自動驗證環境。
- **Gate B**：必要平台或真實帳號驗證。若 C1 的原廠版本不能跨帳號安全續接，回報 Fail、記錄版本及無敏感資訊的重現步驟，回到探索審查 C1，**不能以 fixture 成功宣稱需求完成**。
- **去敏感化紀錄欄位**：實機記錄 Windows 版本、`pwsh` 版本、Claude CLI 版本、是否非管理員、開發人員模式、模組版本、測試結果及已知限制；不附原始 transcript、帳號私人資訊或環境值。
- 依 [POL-DOD-001](../../governance/policy/implementation-definition-of-done.md)：Gate A 失敗為 `Not Done`；必要 Gate B 未完成為 `Blocked: Manual Verification`；兩者通過且具 Verification Record 才為 `Done`。

---

## 7. 裁決清單與後續交付

| 裁決 | 建議預設 | 狀態 |
| --- | --- | --- |
| C1 共用機制 | `projects/` junction，授權共用、實機證明雙向續接、首版排他 launcher；不允許的資料保留隔離 | **待使用者拍板**及驗證（含 Herdr 多 pane 取捨） |
| C2 名稱及擴充性 | `Saintber.ClaudeProfiles`，固定兩便利命令並支援可配置 profiles 清單 | **待使用者拍板** |
| C3 版本與路徑 | Windows `pwsh` 7+ CurrentUser | **待使用者拍板** |
| C4 發行 | 先獨立腳本，後續依公開契約評估 bundled | **待使用者拍板** |
| C5 舊 Profile | 偵測提示、明示備份、使用者自行遷移 | **待使用者拍板** |

C1–C5 拍板與必要的先行可行性驗證後，將需求、實際支援範圍及驗收條件確立為本次實作基準，走**流程 A**，不建立 Spec Kit 工作包。現有有效規格索引包含 `common-config`、`hub-cli`、`task-team`，首版預計新增本 Tool 的帳號切換／模組生命週期 capability，未發現需改現有 Hub 有效規格之處；未來 bundled 整合需重新檢查 `hub-cli` 公開契約。

實作時依 `POL-STRUCT`、`POL-DOC`、`POL-TEST`、`POL-DOD` 等適用治理檢核，發行整合須遵守 `POL-INVOKE`、`POL-SEC`。經驗證後依 [POL-SPEC-001](../../governance/policy/specification-lifecycle.md) R9a 手動採納受影響的有效規格及 Change Log（Archive 指向本 proposal），更新描述性文件與 `CHANGELOG`，以 `saintber-archive` 標記發行範圍。交付提交依另行授權。

---

## 8. 依據與驗證狀態

- 內部文件：[需求分析](intent.md)、[Hub 憲章](../../../.specify/memory/constitution.md)、[開發流程](../../developer-guide/development-workflows.md)、[Hub Policy 索引](../../governance/policy/README.md)、[工作區清單](../../../workspace.json)、[Herdr 客製化](../herdr-customization.md)。
- 適用 Policy：[POL-INVOKE-001](../../governance/policy/invocation-contract.md)、[POL-TEST-001](../../governance/policy/testing-governance.md)、[POL-DOD-001](../../governance/policy/implementation-definition-of-done.md)、[POL-SPEC-001](../../governance/policy/specification-lifecycle.md)。
- 原廠依據（2026-12-22 查閱）：[Claude Code Settings](https://code.claude.com/docs/en/settings)、[How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works)、[CLI reference](https://code.claude.com/docs/en/cli-reference)、[Changelog](https://code.claude.com/docs/en/changelog)。
- 平台依據：[Microsoft Learn mklink](https://learn.microsoft.com/windows-server/administration/windows-commands/mklink)、[Hard Links and Junctions](https://learn.microsoft.com/en-us/windows/win32/FileIO/hard-links-and-junctions)、[CreateSymbolicLink API](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-createsymboliclinka)、[about_PSModulePath](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_psmodulepath)、[about_Modules](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_modules)。
- 查核現況：本次確認分支及 `workspace.json` 尚未登錄預計 Tool，需求稿為草稿且轉換紀錄空，查閱正式 Intent、工作包、封存及有效規格索引未見本主題已承接之 change。Herdr 文件用於確認既有命令和設定慣例。
- 驗證狀態：本稿僅完成方案探索及技術設計草稿，尚無執行測試、安裝、遷移或實機驗證證據。

---

## 轉換紀錄

尚無轉換。

## 修訂紀錄

| 日期 | 說明 |
| --- | --- |
| 2026-12-22 | 初稿建立（SD1），依 [需求分析](intent.md) 整理方案探索與流程 A 技術設計草案，待使用者拍板 C1–C5。 |
| 2026-12-22 | 可讀性重寫：新增一頁看懂（TL;DR）、優化 Mermaid 架構圖與章節／表格排版、保留全部技術內容與待決標記，無實質規格變更。 |
