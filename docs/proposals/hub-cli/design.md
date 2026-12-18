# 共用安裝入口（Hub CLI）：技術設計稿

> [!IMPORTANT]
> **本文件已於 2026-12-18 拍板定案（r5）**，準備進入治理同步（Policy／ADR）與流程 A 實作；目前**產品尚未實作**，本稿尚未成為有效規格或現況。

## 文件標頭與治理資訊

- **狀態**：**已拍板（r5，準備進入流程 A 實作；尚未實作）**
- **類型**：`topic`；承接判斷 **`reuse`**（沿用同主題建立方案探索主稿，併含流程 A 所需的候選需求規格、技術方案與驗收計畫）
- **Owner**：Hub（workspace ID：`hub`；根目錄 `C:/Codes/Personal/Saintber.Forge`；核准者 `saintber`）
- **撰稿與修訂角色**：初稿撰寫 SD1（Codex）；可讀性重寫與審閱／拍板修訂 r2–r5（Gemini，維持零規格遺漏與零技術失真）
- **目前決策及授權來源**：
  - [需求分析 r2](intent.md) `D1–D8` 記載 2026-12-17 使用者 `Q1–Q7` 裁決；使用者指定**流程 A**、完整設計範圍與唯文件交付。
  - **2026-12-18 使用者（`saintber`）正式拍板**：全數同意 **C1–C7** 設計稿建議（含 `P1–P4`、`E1–E13` 收斂方向）、**C8** 採用 **MIT** 授權，並採納**方案 A**（將 `bundled` 升格為獨立 `source.type`，限 `first-party`、無 `url`，移除 `release.bundledAsset`，與 `release` 並存）。
- **本次範圍**：雙 bin 的 npm Hub CLI、首版路由／資料契約／取得與轉遞／安全與復原／`probe` 範例工具／Policy 修訂文字／ADR 規劃／模組與測試驗收；僅維護本檔。
- **尚未實作**：本稿所述全部 CLI、schema、`probe`、發行腳本與測試；目前尚未寫入 Policy、ADR、程式或 `intent.md`，未執行 Spec Kit、stage、commit、採納或封存。
- **查閱基線（`baseline-commit`）**：`fdf41ac14e51fc9d8bc30caa792e71bcbc7e24a4`（本地 `HEAD` 指向的 ref）；此為查閱基線，**不是未提交 `intent.md`／本稿的來源 commit**。來源內容證據：`pending`（未提交），依據本次指示與 `intent.md` r2。
- **候選受影響 capability**：Hub 新增 `hub-cli`（路由、入口取得、維護與信任）；`probe` 工具行為由其專案擁有。現有 Hub 有效規格只有 `task-team`，本次不改動該 capability。

---

## 一頁看懂（TL;DR）與設計心智模型

### 30 秒掌握本設計

**Hub CLI 是 Saintber 工具集的「薄型統一入口」**：使用者只需透過 npm 安裝單一套件（前提為 **Node major 24**），即可用 `saintber` 或短名 `sai` 探索、驗證並呼叫各種獨立工具，而不必預先了解每個工具的下載位置或啟動細節。

```bash
# 1. 安裝 Hub CLI（或用正式套件名一次性執行）
npm install -g saintber
npx saintber --version

# 2. 探索可用工具（預設隱藏 sample，可明示展開）
sai list
sai list --include-samples
sai info probe

# 3. 純委派呼叫工具：前綴之後的參數原樣轉遞，不經 Hub 解析或改寫
sai probe ping
sai probe echo "hello world" --json

# 4. 便利動詞：明確指定工具，由 Hub 取得驗證入口後委派給工具執行
sai install probe
sai upgrade probe
sai status
```

### 核心原則：薄 Hub、厚工具

Hub 永遠只做四件事：**查 catalog → 取得並驗證公開入口 → 原樣啟動子程序 → 保真回傳結果**。工具本體的安裝位置、設定、資料、PATH、背景服務與安裝狀態，完全由工具自主擁有。Hub 的入口快取、第三方同意收據與 Hub 設定，**絕不代表「工具已安裝」**。

```mermaid
flowchart LR
  User["使用者終端機 (argv / env / cwd / stdio)"] --> Hub

  subgraph Hub["薄 Hub CLI (saintber / sai)"]
    direction TB
    R["1. 前綴路由與保留字判別"]
    C["2. 內嵌 Catalog 查表與撤銷檢查"]
    T["3. 第三方精確 Tuple 同意機制"]
    A["4. 安全取得、驗證雜湊、原子切換快取"]
    S["5. spawn (shell: false) 原樣轉遞"]
    R --> C --> T --> A --> S
  end

  S -->|"原 argv / 原 env / 原 cwd / 繼承 stdio"| Tool

  subgraph Tool["獨立工具 (如 probe 或第三方工具)"]
    direction TB
    T1["工具本體安裝與更新 (install / update)"]
    T2["自有設定與資料 (config / configure)"]
    T3["相依檢查、計畫呈現與系統獨立授權"]
    T4["自主狀態查詢 (status / statusJson)"]
  end

  Tool -->|"原樣退出碼 / 訊號"| User
```

### 一次呼叫與安全取得流程

```mermaid
flowchart LR
  P1["解析 argv 前綴"] --> P2["驗證 Catalog 與撤銷狀態"]
  P2 --> P3{"是否為第三方且未同意此 Tuple?"}
  P3 -->|"是 (互動或 token)"| P4["顯示風險並取得精確同意"]
  P3 -->|"否 / 已同意"| P5["鎖定並取得至隨機 Staging"]
  P4 --> P5
  P5 --> P6["先驗雜湊再解包並檢驗 Manifest"]
  P6 --> P7["可選 Prepare 與檔案清單驗證"]
  P7 --> P8["發佈不可變入口並原子切換 Active"]
  P8 --> P9["持有 Lease 並 spawn 執行"]
  P9 --> P10["等待 close 並釋放 Lease"]
```

---

## 1. 依據、承接判斷與設計效力

### 1.1 盤點與依據

本設計稿完整讀取 [需求分析 r2](intent.md)，並對照以下專案治理與現況文件：

- **治理與流程**：[Hub 憲章](../../../.specify/memory/constitution.md)、[Policy 索引](../../governance/policy/README.md)（核對 `POL-STRUCT-001`、`POL-DOC-001`、`POL-SPEC-001`、`POL-SEC-001`、`POL-TEST-001`、`POL-DOD-001`）、[POL-INVOKE-001](../../governance/policy/invocation-contract.md)、[開發流程](../../developer-guide/development-workflows.md) §2、§3、§4、§10–§12。
- **架構與現況**：[採納時的設計快照](../../architecture/decisions/0001-attachments/design-2026-10-adopted.md) §7–§9、§14、§17、[catalog 說明](../../../catalog/README.md)、[schema 現況](../../../schemas/README.md)、[有效規格索引](../../specifications/README.md) 與 `workspace.json`。

### 1.2 承接判斷（`reuse`）

盤點 `docs/proposals/`、正式 Intent、`specs/`、有效規格與相關封存後，僅本 topic 的 `intent.md` 屬於相同問題，且無同角色設計稿或已承接此範圍的 change。`intent.md` 為草稿且記載「尚無轉換」、無發行紀錄，因此判定 **`reuse`** 同 topic 新增 `design.md`。建立設計稿並非「轉換」；`intent.md` 所記「未建立 design」為來源當時紀錄，本次依邊界不回填。

### 1.3 流程 A 與設計效力

本次由使用者指定採**流程 A（直接開發）**：本稿經獨立審閱、使用者確認及受影響治理核准後，即可直接作為本次實作依據，不另建正式 Intent、Spec Kit 工作包或 `plan.md`/`tasks.md`。

- 文中技術條文的「須」表示**確認後的候選驗收要求**，不將新提案冒充現行 Policy。
- 現行 `POL-INVOKE-001` R1–R11 仍有效；涉及契約修訂的部分，必須在實作前完成 §11 的治理對齊。
- `ADR-0006` 仍為 Proposed，本稿不順帶採納。

---

## 2. 目標、邊界與候選方案

### 2.1 D1–D8 需求對照

| 需求 | 首版實現方向 | 驗收對照 |
|---|---|---|
| **D1** | `npm install -g saintber`；一次性 `npx saintber <cmd>`；只接受 Node major 24；不自裝 Node | A01、A02 |
| **D2** | `saintber` 與 `sai` 指向同一 Node CLI；一次性用法一律寫正式套件名 `saintber` | A01 |
| **D3** | 官方範例工具 `probe`（`kind=sample`），預設 `list` 隱藏但可直接路由；完整實作 R3 | A03、A04 |
| **D4** | 工具自主檢查前提、呈現計畫、取得同意、自行套用；系統層變更須獨立授權 | A09 |
| **D5、D6** | 官方 catalog 可收錄第三方；明示來源、固定版本與完整性驗證、首次明示同意；環境原樣繼承 | A07、A08 |
| **D7** | Hub `config` 與工具 `config`/`configure` 完全分離；不綁定尚未實作的 `common-config` | A10 |
| **D8** | Hub 發現／維護／便利動詞搭配純委派；工具退出碼原樣保真 | A05、A06 |

### 2.2 首版明確非目標（Out of Scope）

以下項目**不包含在首版範圍內**（若屬保留字命令，呼叫時回覆清楚的未支援訊息）：

- 無 Node 環境的 bootstrap 安裝器、`self-move`、`completion` 實作、`profile`、`alias` 管理。
- 通用 runtime 或跨生態相依套件管理器、遠端自動更新 catalog、外掛 registry、工具沙箱化。
- `common-config` 整合，或其他真實工具入口（`forge-explorer` 尚未具備 manifest，不得因登錄於 `workspace.json` 就加入 catalog 路由）。

### 2.3 關鍵設計取捨與推薦方案

| 議題 | 候選方案 | 推薦方案與理由 |
|---|---|---|
| **路由機制** | Hub 註冊各工具子命令 vs. 只解析工具前綴 | **只解析前綴**：工具可自主新增子命令，參數不受 Hub parser 改寫或攔截。 |
| **安裝責任** | Hub 管理工具本體 vs. 取得公開入口後委派 | **取得入口後委派**：嚴守憲章 I、R8 與 R11，維持薄 Hub 邊界。 |
| **Catalog 更新** | 每次連線抓遠端 vs. 隨 npm 套件發行固定快照 | **固定快照**：避免出現第二條靜默信任更新通道，且離線即可探索工具。 |
| **Hub 設定** | 立即共用 `common-config` vs. Hub 自有窄介面 | **自有窄介面**：預留 `ConfigStore` 介面供未來替換，絕不讀取工具設定。 |
| **範例工具 `probe`** | Hub 特例內建 vs. 獨立工具發行包 | **獨立發行包**：走完整真實取得與驗證契約，避免測到「假路由」。 |
| **sample 與 R3** | 豁免 R3 vs. 完整輕量實作 | **完整輕量實作**：成本極低且可驗證 `install`/`status`，無須開豁免口子。 |
| **相依計畫** | Hub 解讀工具安裝圖 vs. 工具持有並執行計畫 | **工具持有計畫**：Hub 僅透傳或驗證公開欄位，絕不代為執行計畫步驟。 |

---

## 3. 命令語法、解析與便利動詞

### 3.1 使用者視角：旗標歸屬與參數保真

Hub 採用嚴格的**位置分界原則**：Hub 全域選項一律放在 Hub 動詞或工具前綴之前；Hub 動詞專屬選項（如 `list --include-samples`、`self-update --version V`）放在該動詞之後；工具前綴（或便利動詞的工具選擇子）之後的一切（包含 `--help`、`--json`、`--`）原樣交給工具。

```bash
# Hub 全域選項置於工具前綴之前：--offline 歸 Hub；--json 完全屬於 probe
sai --offline probe echo --json

# Hub 全域選項置於 Hub 動詞之前：查詢或安裝指定入口版本
sai --entry-version 0.1.0 info probe
sai --entry-version 0.1.0 install probe --target user
# ↑ 實際委派給 probe 的 argv：["install", "--target", "user"]

# 開發模式顯式掛載本機 workspace（僅限 local-dev overlay）
sai --dev-workspace /abs/path/to/Saintber.Forge probe ping

# Hub 解析階段的 -- 只終止 Hub 選項；工具前綴後的 -- 原樣保留
sai -- probe echo -- --raw-flag
# ↑ 實際委派給 probe 的 argv：["echo", "--", "--raw-flag"]
```

### 3.2 路由演算法與命名規則

1. **直接操作 Node `argv` 陣列**：解析 Hub 前置旗標時，**禁止**把 `argv` join 成字串後重新切詞；不展開環境變數、glob、response file 或引號。
2. **保留字優先，再走前綴 Trie**：第一個命令 token 若為 Hub 保留字，交給對應 Hub handler；否則以 catalog 前綴 trie 匹配。拒絕相同前綴與「祖先／後代重疊」的兩個可操作工具；純分類節點只顯示導覽、不執行。
3. **原樣 Slice 轉遞**：匹配前綴後，直接以原陣列 `slice` 取得剩餘參數，不解析、不抽取、不新增任何工具選項。
4. **邊界行為**：無參數時顯示 Hub help 並回傳 `0`；匹配純分類群組時顯示該組導覽；未知 token 回報 usage 錯誤（`2`）。只有工具前綴而無剩餘參數時，仍以空 argv 啟動工具，交由工具預設行為處理。

**命名與衝突防護**：

- 前綴 token 與 `toolId` 須符合 `^[a-z][a-z0-9-]*$`，採**大小寫敏感**（不自動轉小寫），且 `toolId` 全 catalog 唯一。
- **Hub 保留字清單**：`help`、`list`、`info`、`install`、`upgrade`、`uninstall`、`status`、`doctor`、`config`、`self-*`、`cache`、`which`、`profile`、`alias`、`completion`、`?`。凡第一 token 為保留字即不得作為工具前綴，群組名稱亦同。
- `forge-explorer` 名稱合法但目前無入口。收錄外部工具前須先做 collision audit；衝突時拒收 catalog 並要求顯式遷移提案，不默默更改路由。
- 多 token 工具選擇子須以已知 catalog 前綴完整匹配，亦接受唯一 `toolId`；無法匹配即報錯，不以短前綴猜測。

### 3.3 完整指令表（首版行為）

| 命令 | 確切首版行為 |
|---|---|
| `help`、`--help` | 顯示 Hub 說明與工具導覽；`help <tool-prefix>` 僅顯示 catalog 導覽與委派 `--help` 範例，**不偷偷執行工具**。 |
| `--version` | 只輸出 Hub `package.json` 版本；工具前綴後的版本旗標直接委派。 |
| `list [--include-samples] [--installed]` | 預設只列 `product`；顯示 `toolId`、`prefix`、`kind`、`origin`、固定預設入口版本；`--installed` 依 §3.4 查詢並保留 `unknown` 原因。 |
| `[--entry-version V] info <tool>` | 顯示 catalog 來源、入口版本、平台、`kind`、`origin`、撤銷註記、前置工具資訊；未取得 manifest 時標示「未驗證資訊」，不執行下載內容。 |
| `install <tool> [args...]` | 取得固定入口，再呼叫公開 `install`；不注入 scope 或 target，不記錄工具已安裝。 |
| `upgrade <tool> [args...]` | 顯式選擇 catalog 目標入口，通過同意後取得；呼叫該 manifest 宣告的 `update`（argv 首 token 為 `update`），**不用 `install` 冒充 `update`**。 |
| `uninstall <tool> [args...]` | 使用已驗證既有入口呼叫公開 `uninstall`；無快取時可取得固定入口再委派。完成後**不自動刪除**設定、入口快取或同意收據。 |
| `status [<tool> [args...]]` | 指定工具人讀模式依 §3.4 原樣委派（`<tool>` 之後參數原樣透傳給工具 `status`）；無工具名彙整（`sample` 須 `--include-samples`）或 `--json` 結構化查詢模式不接受額外工具參數。**不下載、不 prepare、不自動 install**。 |
| `doctor` | 只診斷 Hub Node 版本、路徑、權限、catalog/schema、快取完整性、npm 安裝來源；不預設執行第三方。工具自身 `doctor` 走純委派。 |
| `config get KEY` / `set KEY VALUE` / `list` | 僅管理 Hub 設定；採 typed key allowlist，拒絕未知 key，不接受任意工具 key。 |
| `self-update [--version V]` | 依 §8.2 透過 npm 全域管理更新 Hub，不更新任何工具本體。 |
| `self-uninstall` | 依 §8.2 驗證所有權後委託 npm 移除 Hub，保留所有工具與 Hub home；不等同逐工具 `uninstall`。 |
| `cache clean [<tool>]` | 依 §7.3 只清理 Hub 明確持有且未使用的入口快取；無工具名則清理全部可清快取；**不是 `uninstall`**。 |
| `which <tool>` | 建議首版納入；輸出可解析的固定執行檔、入口絕對路徑、版本／雜湊；不下載、不執行；不存在則顯示 `missing`。 |
| `sai <prefix> <subcommand> [args...]` | **純委派**，允許工具自行解析所有子命令，不以 manifest 的 `operations` 作為子命令白名單。 |

**便利動詞與入口版本選擇規則**：

- `install`／`upgrade`／`uninstall` **必須指定工具名**，不提供隱含 all（多工具批次另議）。
- manifest 的 `operations` 僅用於便利動詞的能力檢查；工具未宣告 `update` 或 `uninstall` 時回傳 `unsupported`（`3`），不擅自改叫 `install`。
- `upgrade` 不靠 Hub 紀錄判斷工具是否已安裝：由工具的 `update` 自行檢查，未安裝時由工具自行報錯或提供明示計畫。**入口更新成功不等同工具本體升級成功**。
- **入口版本選擇優先序**：`--entry-version` 明示版本 > 已驗證且仍存在於當前 catalog 的 `active` tuple > `catalog.defaultVersion`。
  - **一次性 vs. 永久切換**：純委派呼叫若帶有 `--entry-version <V>`（如 `sai --entry-version 0.1.0 probe ping`），**僅對本次呼叫生效，不永久切換 `active` 指標**；永久切換 `active` 須透過 `install` 或 `upgrade` 完成。
  - **例外**：`upgrade` 明確以 `catalog.defaultVersion`（或 `--entry-version` 指定版本）為目標，不沿用舊 `active`。
  - 僅在新入口完整驗證成功後才切換 `active`；工具操作失敗時不宣稱本體已改變，使用者仍可用 `--entry-version` 明示切回仍受信任的舊入口。
  - **來源撤銷檢查永遠優先於 `active` 選擇**。

### 3.4 狀態查詢契約（`status` 與 `capabilities.statusJson: 1`）

維持 `POL-INVOKE-001`「`status` 強烈建議」，並新增選用機器能力 `capabilities.statusJson: 1`。為避免單工具人讀模式與機器彙整模式產生行為矛盾，明確切分為兩種模式：

1. **單工具人讀模式（`sai status <tool>`，不帶 `--json`）**：
   - 無論該工具是否宣告 `statusJson: 1`，若已有已驗證入口（且第三方已同意），**一律原樣委派**給工具的 `status`，直接繼承 stdin/stdout/stderr 與工具退出碼，Hub **不擷取 stdout**。
   - 若無已驗證入口、未同意第三方或工具未宣告 `status`，Hub 不下載、不執行，直接以人讀格式回報 `unknown` 與原因。
2. **結構化查詢例外模式（`sai status` 無工具名彙整、`sai --json status [<tool>]`、`sai list --installed`）**：
   - 僅針對**已取得驗證入口、已獲同意且宣告 `capabilities.statusJson: 1`** 的工具，Hub 呼叫其 `status --json` 並以 pipe 擷取 stdout（上限 **1 MiB**、預設逾時 **5 秒**），stderr 維持 stderr。一般純委派仍繼承全部三個 stream。
   - 宣告 `statusJson: 1` 的工具須於 stdout 輸出單一 UTF-8 JSON：
     ```json
     {
       "schemaVersion": 1,
       "state": "installed",
       "version": "0.1.0",
       "reason": "marker verified"
     }
     ```
     其中 `state` 為 `"installed" | "not-installed" | "unknown"`，`version` 與 `reason` 選填。忽略未知可選欄位，禁止含機密資料；Hub 絕不讀取工具狀態檔。`probe` 實作此能力。
   - 未宣告 `statusJson: 1`（即使有 `status`）、無快取入口、未同意第三方、無 `status`、逾時、非零退出、非法 JSON，一律列為 `unknown` 並附原因（如 `structured-status-unsupported`），**絕不改判為 `not-installed`**。狀態探查會實際執行工具程式，因此對未同意的第三方**不自動提問或執行**。

**彙整與退出碼**：

- 彙整採固定 catalog 順序、併發度 `1`。只要完整產出報告（即使含 `unknown`）即回傳 `0`，每筆 row 保留 `toolExitCode`、`signal` 與原因。
- 單工具人讀模式原樣委派保留工具退出碼；Hub `--json` 查詢報告成功產出即回 `0`（實際觀測值在 row 內）。
- `list --installed` 顯示 `installed` 與 `unknown`，排除明確 `not-installed`；`sample` 預設隱藏，但仍可明示 `sai status probe`。`unknown` 不阻止使用者明示執行 `install` 或 `update`。

---

## 4. P1–P4、E1–E13 收斂表（已於 2026-12-18 經 owner 於 §14.1 拍板通過）

> [!IMPORTANT]
> 本表針對每個設計議題給出**單一具體方案**，不留互斥選項讓實作階段自行猜測；所有條目均已於 2026-12-18 經 owner 於 §14.1（C1–C8 與方案 A）正式拍板通過。

### 4.1 P1–P4 提議

| ID | 推薦方案 | 備註與拍板範圍 |
|---|---|---|
| **P1** | 首版納入 `which`；不實作 `?` 別名，但保留其名稱 | `which` 可診斷實際入口；`?` 易受 shell glob 展開影響，無須加入主語法。 |
| **P2** | 納入 `--yes`、`--dry-run`、`--json`、`--non-interactive`、`NO_COLOR`，嚴格遵守 §5 作用域 | 不偷偷轉傳給工具；不承諾任意工具支援相同旗標。 |
| **P3** | 採 §5.3 Hub 錯誤碼及 `source` 欄位；工具退出碼原樣保留 | 允許數值碰撞，不預留工具禁用區間。 |
| **P4** | 第三方來源／版本／內容雜湊／`prepare`／公開入口契約／發布者／前綴任一變更，均須重新取得精確同意 | 比最低要求更嚴格；以精確 tuple 防止透過 `upgrade` 或純委派繞過，需使用者確認。 |

### 4.2 E1–E13 設計問題

| ID | 推薦方案 | 備註與限制 |
|---|---|---|
| **E1** | 便利動詞依 §3 映射；`upgrade`→`update`；`status` 不下載且 `unknown` 如實回報；拒絕無工具名安裝 | 入口快取不是安裝狀態；工具自判 `update` 前提。 |
| **E2** | 由 npm 管理雙 bin 與 PATH；`alias`/`profile` 首版僅保留字；Hub home 只放設定與快取，不建立 `home/bin` | 以 ADR 記錄與設計快照 §9.3–§9.4 的首版配置差異。 |
| **E3** | 驗證 npm 全域所有權後委派 `npm-cli.js`；`npx`／`npm link`／未知管理器只給指引，不自行變更 | 詳見 §8.2；快取目錄與 npm 套件位置分離。 |
| **E4** | npm 內嵌固定 catalog 快照，不獨立遠端 refresh，不假裝具備額外簽章 | 更新須透過新 Hub 套件發行與 code review（§6.4）。 |
| **E5** | `--yes` 僅同意 Hub 一般操作；第三方須精確 `--accept-source`；系統變更須工具 `--approve-system-plan` 綁定計畫摘要 | 詳見 §5、§9；非互動缺授權回 `4`；一般同意不可替代。 |
| **E6** | 採用 §5 錯誤碼與 JSON v1；首版不新增任何契約環境變數 | 原環境（含 `SAINTBER_HOME`、`NO_COLOR`）仍完整繼承。 |
| **E7** | 工具提供公開 `plan`/`apply` 協定；一般呼叫透過繼承 stdio 直接呈現，由工具自行驗證與套用 | 不回傳讓 Hub 執行的命令，Hub 不編排相依（§9）。 |
| **E8** | 位於 `projects/probe/`，private Node 工具，獨立 release 包＋Hub npm 內附相同包；納入 `doctor` | 可獨立開發／遷出，不 import Hub `src`，不需 Spec Kit。 |
| **E9** | 採嚴格 prefix 規則與 trie 衝突檢查；`help` 等全數保留，catalog 生效前先驗證 | 不改 `forge-explorer` 前綴，不假設其已可操作。 |
| **E10** | 透過新版 Hub catalog 撤銷 tuple，阻擋下載與執行；保留工具資料並提供漏洞連結與處置指引 | 離線舊 catalog 不保證得知最新撤銷；不做背景刪除或遠端 kill switch。 |
| **E11** | Node 24 支援平台：Windows x64、Linux x64、Linux arm64；TTY／取消分平台實機驗收 | macOS、Windows arm64 延後；不殺工具長期服務（§10.4）。 |
| **E12** | 維持套件名 `saintber`；名稱可用性、擁有權與發佈設定列為 release gate | 本次 registry 查詢未取得有效結果，**未證實名稱可用或已持有**；若須改 scope 必須回到使用者，不得自改 D1。 |
| **E13** | `probe` 完整輕量實作 `install`/`configure`/`run`（`run` 預設執行 `ping`）；不新增 sample 豁免 | 詳見 §10；R3 只澄清 sample 同樣遵守，工具自主邊界不變。 |

---

## 5. 旗標、輸出與錯誤契約

### 5.1 Hub 旗標作用域與同意模型

| 選項 | Hub 語意與邊界 |
|---|---|
| `--yes` | 同意本次 Hub 一般變更計畫（如 `cache clean`、自我更新）；**不暗示非互動、不代表信任第三方、不授權工具或系統變更**。 |
| `--non-interactive` | Hub 不讀取使用者輸入；缺精確同意即拒絕（`4`）。工具 stdio 不變，不注入 env；使用者須在前綴後傳遞工具自己的旗標。 |
| `--dry-run` | 解析並顯示 Hub 預計取得／執行／清除的步驟；**不下載、不寫快取或收據、不 prepare、不 spawn 工具或 npm**。工具內部計畫未知時列 `unknown`。 |
| `--json` | Hub 發現／維護／查詢命令於 stdout 輸出單一 JSON。純委派或 `install`/`upgrade`/`uninstall` 實際執行工具時拒絕（`2`），避免破壞 stdio；可搭配 `--dry-run` 輸出 Hub 計畫。 |
| `--accept-source TOKEN` | 明示第三方 tuple 同意；`TOKEN` 為 `info` 顯示的 SHA-256 摘要，可重複指定；**不接受 `all` 或萬用字元**，已撤銷來源仍拒絕。 |
| `--entry-version V` | 只選 catalog 中的確切 semver，不接受 range、`latest` 或 branch；與工具本體版本分離。純委派時僅對本次呼叫生效，不永久切換 `active`。 |
| `--offline` | Hub 不連網取得入口，缺已驗證入口即報錯；無法約束工具自行連網，於 help 明說。 |
| `--home PATH` | 覆寫 Hub 資料根目錄，須為絕對路徑；優先於 `SAINTBER_HOME` 與預設值；不注入工具安裝路徑。 |
| `--dev-workspace PATH` | 顯式啟用本機開發 `local-dev` overlay，須為絕對路徑；讀取該目錄 `workspace.json` 並驗證 realpath 與 `toolId`/manifest，禁止進發行 catalog，不從任意 cwd 自動發現。 |

**顏色、互動與同意收據規則**：

- `NO_COLOR` 存在（含空值）時 Hub 不輸出 ANSI 控制碼，但原值仍繼承給工具自行決定；`--json` 模式一律無 ANSI。
- 未知旗標或互斥組合回報 usage（`2`）；`help` 與 `--version` 絕不執行第三方程式。
- **第三方先同意、再下載**：凡首次執行第三方入口（含直接 `ping`、`prepare`、狀態查詢），均先顯示來源、發布者、精確版本／雜湊及「繼承環境變數與 stdio」風險。互動模式要求明確輸入 yes（預設拒絕）；非 TTY 或 `--non-interactive` 須提供精確 `--accept-source`。
- **同意收據（`trust/receipts.json`）**：只記錄 tuple、時間、同意方式與提示版本，**絕不記錄完整環境變數、argv、機密或工具安裝狀態**。同一 tuple 可沿用，任何欄位變動須重審；`cache clean` 不移除收據；切換新 home 無收據時重問。**同意不是沙箱**：受信任工具仍以使用者權限執行，Hub 不宣稱能防禦惡意工具。

### 5.2 Hub JSON 輸出格式（v1）

**成功回應範例**：

```json
{
  "schemaVersion": 1,
  "source": "hub",
  "command": "info",
  "ok": true,
  "data": {
    "toolId": "probe",
    "kind": "sample",
    "origin": "first-party",
    "entryVersion": "0.1.0",
    "sourceType": "bundled"
  }
}
```

**失敗回應與來源辨識**：

- 失敗格式固定為 `{ "schemaVersion": 1, "source": "hub", "command": "...", "ok": false, "error": { "code": "...", "message": "...", "details": {} } }`。`details` 僅限 allowlist 資訊，不含環境變數、任意完整 argv 或機密。
- `status` 報告中，外層 `source: "hub"` 表示報告由 Hub 彙整，每筆工具列為 `{ "source": "tool", "toolId": "...", "state": "...", "reason?": "...", "toolExitCode?": 0, "signal?": "..." }`。
- 純委派不包裝 JSON、不新增 stdout；Hub 錯誤於 stderr 加 `saintber:` 前綴。JSON 模式 stderr 可含同前綴簡短診斷，機器消費一律讀 stdout。
- `list`/`info`/`status` 的工具項目必帶 `origin` 與 `kind`，缺來源時**嚴禁**預設為 `first-party`。

### 5.3 退出碼配置與訊號保真

| Hub 退出碼 | Symbolic Code 與用途 |
|---|---|
| `0` | 成功（含完整產出且包含 `unknown` 的 `status` 報告） |
| `1` | `HUB_INTERNAL`：非預期內部失敗 |
| `2` | `HUB_USAGE`：語法錯誤、未知命令、旗標組合錯誤 |
| `3` | `HUB_UNSUPPORTED`：操作、平台、runtime 或安裝管理器不支援 |
| `4` | `HUB_CONSENT_REQUIRED`：使用者拒絕或缺少必要同意 |
| `5` | `HUB_SOURCE_INVALID`：schema、雜湊、路徑、撤銷或 manifest 驗證失敗 |
| `6` | `HUB_IO`：網路、權限、容量、原子切換或 npm 啟動失敗 |
| `7` | `HUB_BUSY`：鎖定逾時，或入口使用中無法安全清理 |

**工具退出碼保真規則**：

- 工具正常退出碼原樣寫入 `process.exitCode`，不映射到 Hub 區間；等待子程序 `close` 事件確保 stdio flush 完成，避免過早 `process.exit`。
- **POSIX signal**：子程序因訊號終止時，Hub 移除自身對應 handler 後向自身發送同訊號；若不可行則退回 `128 + signalNumber` 並記錄限制。
- **Windows**：不宣稱重現 POSIX signal 語意，原樣保留 Node 可取得之退出數值。
- Hub 自身被取消且無執行中子程序時回傳 `130`。Hub 與工具退出數值碰撞合法，由 stderr `saintber:` 前綴與 JSON `source` 區分來源。

---

## 6. Catalog 與 Manifest Schema（首版候選 v1）

### 6.1 驗證層與共通型別

實作新增 **JSON Schema Draft 2020-12**，catalog 與 `saintber.project.json` 各自擁有獨立 `schemaVersion: 1`；`invocationVersion: 1` 表示沿用既有參數／環境／stdio 契約（選用機器能力另以明確版本欄位協商）。因目前尚無已發行 schema，這並非對既有有效格式的靜默變更。

- **嚴格解析**：根物件與所有公開結構採 `additionalProperties: false`（僅 `toolMetadata` 允許工具自訂）。JSON 解析拒絕重複 key，禁止原型污染 key（如 `__proto__`）；單檔上限 **1 MiB**，catalog 上限 **4 MiB**，並於 schema 驗證後追加跨欄位語意檢查。
- **共通型別約束**：
  - `ID`／`prefix` token 依 §3.2；版本須為確切 semver 字串。
  - **相對路徑**：非空 POSIX 分段，禁空段、`.`、`..`、反斜線、NUL、絕對根或磁碟機代號。（註：實際磁碟上的使用者路徑可含空白與 Unicode，不可用禁用它們來替代正確參數轉遞。）
  - **完整性（`integrity`）**：單一 `sha256-<base64>`（解碼 32 bytes）或 `sha512-<base64>`（解碼 64 bytes）SRI；亦接受 `sha256:<64 lowercase hex>` 並正規化為 SRI。**禁止以 SHA-1 作為入口包完整性證明**；git commit 僅為物件定位，不冒稱 SHA-256。

### 6.2 `catalog/index.json` 規格

| 欄位 | 型別與約束 |
|---|---|
| `schemaVersion` | 固定 `1` |
| `catalogVersion` | 確切 semver，與 Hub npm release 綁定並經審查更新 |
| `tools` | 工具陣列；全域驗證 `toolId` 與 `commandPrefix` 無衝突 |
| `tools[].toolId`、`commandPrefix` | ID、非空 token 陣列；實際路由以 catalog 為準，manifest 必須完全一致 |
| `kind`、`origin` | 必填 enum：`product`\|`sample`、`first-party`\|`third-party`；不可由路徑或名稱推定 |
| `description`、`homepage`、`publisher` | 顯示文字、HTTPS 網址、公開發布者識別；不得作為可執行程式碼 |
| `defaultVersion` | 須為 `versions` 的確切 key；禁止 `latest` 或範圍語法 |
| `versions` | `semver -> { platforms, invocationVersion, source | artifacts, requires?, revoked? }`（`invocationVersion` 首版固定 `1`，須與 manifest 相同）；同版本內容不可覆寫，位元不同須升版。`source`（跨平台共用，如 `node` 工具或 `any`）與 `artifacts`（按平台對應之 map，如 `native` 工具的 `{ "win32-x64": <source>, "linux-x64": <source>, "linux-arm64": <source> }`）採互斥 `oneOf`。 |
| `versions[V].revoked` | 選填 `{ reason, advisoryUrl }`；撤銷優先於快取與同意，不得以 `--yes` 越過 |
| `versions[V].requires` | 選填、僅資訊（隨版本變化）；須與該版本已驗證 manifest 的 `requires` 一致，不得矛盾 |

**`source` 來源類型（`oneOf`，未列欄位一律拒絕）**：

| `type` | 必填欄位與安全規則 |
|---|---|
| `bundled` | **僅限 `first-party`**；必填 `asset`（指向正在執行的 Hub npm 套件根內 `assets/` 下的相對路徑，realpath 必須位於該套件根內，不得指任意本機檔案）、`integrity`（SHA-256 或更強 SRI）、`manifestPath`；**無 `url` 欄位**，與 `release` 並存。 |
| `release` | 遠端公開發行包（適用第三方、`first-party` 獨立發行或大型原生工具）；必填 `url`（HTTPS、禁 userinfo／fragment）、`integrity`、`manifestPath`（不再含 `bundledAsset`）。 |
| `git` | `repo`（HTTPS）、`commit`（完整 40／64 hex，拒 tag／branch／縮寫）、`entryRoot`、`manifestPath`、`treeIntegrity`；可選 `prepare`（結構化執行描述）。 |
| `local-dev` | `workspaceProjectId`、`manifestPath`；僅在開發者明示 `--dev-workspace <absolute-root>` 啟用獨立 overlay 時載入，讀取該 `workspace.json` 並驗 realpath 與 `toolId`/manifest，**禁止進入發行 catalog**，不從任意 cwd 自動發現。已遷出工具可只存在於 catalog，不要求 workspace 反向列全。 |

> [!NOTE]
> **Git `treeIntegrity` 正規化演算法**：遍歷 `entryRoot` 內普通檔案（不含 `.git`，拒絕 symlink/hardlink/submodule/特殊檔案，檔名禁含 NUL），按 UTF-8 相對路徑 bytes 排序後，以 `path + NUL + executable-bit(0/1) + NUL + decimal-byte-length + NUL + file-bytes` 串接計算 SHA-256。此舉同時固定 commit 與入口內容；`prepare` 前驗 `treeIntegrity`，`prepare` 後由 Hub 另記檔案清單與摘要，僅供偵測本機損壞，不冒稱上游發佈雜湊。

**格式範例**（`example.invalid` 與佔位摘要僅供結構示意，非可發行值；實際發行須填真實 URL／雜湊並通過驗證。下例同時示範 `first-party` 內附工具 `probe` 使用 `source.type: "bundled"`［無 `url`］，以及遠端／第三方／大型原生工具按平台使用 `source.type: "release"` 與 `artifacts`）：

```json
{
  "schemaVersion": 1,
  "catalogVersion": "0.1.0",
  "tools": [
    {
      "toolId": "probe",
      "commandPrefix": ["probe"],
      "kind": "sample",
      "origin": "first-party",
      "publisher": "saintber",
      "description": "呼叫契約診斷範例",
      "homepage": "https://github.com/saintber/Saintber.Forge",
      "defaultVersion": "0.1.0",
      "versions": {
        "0.1.0": {
          "invocationVersion": 1,
          "platforms": ["win32-x64", "linux-x64", "linux-arm64"],
          "requires": { "tools": [] },
          "source": {
            "type": "bundled",
            "asset": "assets/probe-entry-0.1.0.tgz",
            "integrity": "<實際 sha256-SRI>",
            "manifestPath": "saintber.project.json"
          }
        }
      }
    },
    {
      "toolId": "example-native",
      "commandPrefix": ["example-native"],
      "kind": "product",
      "origin": "third-party",
      "publisher": "example-org",
      "description": "按平台發佈的遠端原生工具格式示意（非首版收錄工具）",
      "homepage": "https://example.invalid/example-native",
      "defaultVersion": "1.0.0",
      "versions": {
        "1.0.0": {
          "invocationVersion": 1,
          "platforms": ["win32-x64", "linux-x64", "linux-arm64"],
          "requires": { "tools": [] },
          "artifacts": {
            "win32-x64": {
              "type": "release",
              "url": "https://example.invalid/example-native-1.0.0-win32-x64.tgz",
              "integrity": "<實際 sha256-SRI>",
              "manifestPath": "saintber.project.json"
            },
            "linux-x64": {
              "type": "release",
              "url": "https://example.invalid/example-native-1.0.0-linux-x64.tgz",
              "integrity": "<實際 sha256-SRI>",
              "manifestPath": "saintber.project.json"
            },
            "linux-arm64": {
              "type": "release",
              "url": "https://example.invalid/example-native-1.0.0-linux-arm64.tgz",
              "integrity": "<實際 sha256-SRI>",
              "manifestPath": "saintber.project.json"
            }
          }
        }
      }
    }
  ]
}
```

`probe` 採獨立來源類型 `source.type: "bundled"`，在 Hub npm 包 `assets/` 內附**獨立建置的入口 tgz**，走完整取得／校驗／解包／manifest／spawn 流程，不在 router 寫特例；內附不代表 npm workspaces 或發布 `probe` npm 套件。開發期將 `probe` 加入 `workspace.json` 屬後續實作變更，本次不建立專案或登錄。

### 6.3 `saintber.project.json` 規格

| 欄位 | 型別與約束 |
|---|---|
| `schemaVersion`、`$schema` | `1`；指向發佈過的固定 schema tag URL（範例 URL 非現有資源），Hub 一律使用內附 schema 驗證，**不下載任意 `$schema`** |
| `invocationVersion` | 固定 `1`；不支援版本直接報錯，不猜測相容 |
| `toolId`、`version`、`commandPrefix` | 必填；須與 catalog descriptor 完全一致 |
| `kind`、`origin` | 必填且與 catalog 一致；來源信任以經審查 catalog 為準，manifest 無法自行升為 `first-party` |
| `description` | 人類可讀說明文字 |
| `entrypoint` | 結構化 `{ runtime, file, args }`；`args` 為字串陣列（可空）；`file` 為入口根內相對路徑 |
| `operations` | 不重複字串陣列，至少含 `install`、`configure`、`run`；可含 `status`、`update`、`uninstall`、`doctor`、`config` 等公開操作名 |
| `runtimeRequirements` | 公開入口 runtime 需求（Node major 清單；`native` 無 runtime）；不得把工具本體相依列為 Hub 安裝指令 |
| `platforms` | 非空平台陣列；首版驗收 `win32-x64`、`linux-x64`、`linux-arm64` |
| `requires.tools` | 選填陣列 `[{ id, range }]`，僅供顯示資訊，Hub 不排序、不安裝 |
| `secrets.transport` | `env`／`stdin`／`file` 枚舉陣列，只宣告支援方式，不記錄實際機密值 |
| `capabilities` | 選填 `{ statusJson: 1, dependencyPlan: 1, nonInteractive: boolean }`；未宣告不假裝支援 |
| `toolMetadata` | 任意 JSON 物件，Hub 不讀取其語意，亦不據此決定路徑或安裝範圍 |

**結構化入口與 `prepare` 執行描述（僅允許以下兩種）**：

1. **`runtime: "node"`**：以固定可驗證的 Node 執行檔 + 絕對 `file` 路徑 + 固定 `args` + 使用者 argv 啟動。Node 前置參數固定，不接受注入 `--eval`、`--import`、`-e`；`file` 須為普通 JS 模組，不可為 `.cmd`/`.bat`。預設使用 `process.execPath`；若入口需求其他 major，允許使用者透過 Hub `runtimePaths.node` 指定已存在的絕對 Node 執行檔並驗證版本；缺少時僅列前提，不安裝 runtime。
2. **`runtime: "native"`**：入口根內的普通原生執行檔，依平台驗證 PE／ELF 格式與執行權限，以絕對路徑啟動。**拒絕 `.cmd`/`.bat`、shell／PowerShell 腳本文字與需 shell 解讀的 shebang**。其他 runtime 首版回 `unsupported`（`3`），工具可提供 Node 或原生 bootstrap wrapper，工具本體 runtime 仍完全自主。

> [!IMPORTANT]
> **嚴禁任意命令字串**：不接受 `command` 字串、`shell` 欄位、`npm run`、可自由選擇的系統執行檔名稱或原始準備命令陣列。設計快照中的 `prepare: ["npm", "ci", ...]` 範例改為公開 Node 包裝入口（例如 `{ "runtime": "node", "file": "entry/prepare.mjs", "args": [] }`）。`prepare` 本質上是執行工具程式，不得因名為 prepare 而跳過安全同意，且只可準備入口、不可偷偷安裝工具本體或系統相依。需額外相依的 release 包應於發行端打包完畢；首版 `probe` 不含 `prepare` 或 runtime 下載。

**Manifest 範例**：

```json
{
  "schemaVersion": 1,
  "$schema": "https://example.invalid/schema-v1/saintber.project.schema.json",
  "invocationVersion": 1,
  "toolId": "probe",
  "version": "0.1.0",
  "commandPrefix": ["probe"],
  "kind": "sample",
  "origin": "first-party",
  "description": "呼叫契約診斷範例",
  "entrypoint": { "runtime": "node", "file": "src/cli.mjs", "args": [] },
  "operations": ["install", "configure", "run", "status", "config", "doctor", "update", "uninstall", "ping", "echo", "exit"],
  "runtimeRequirements": { "node": ["24"] },
  "platforms": ["win32-x64", "linux-x64", "linux-arm64"],
  "requires": { "tools": [] },
  "secrets": { "transport": ["env", "stdin", "file"] },
  "capabilities": { "statusJson": 1, "dependencyPlan": 1, "nonInteractive": true },
  "toolMetadata": {}
}
```

### 6.4 清單信任、精確 Tuple 與撤銷

- **不可變快照與審查**：首版 catalog 隨 npm 包不可變發布，runtime 不接受任意遠端 catalog URL。每筆新增或改版須審查：publisher 身份與授權、license、入口靜態審閱、來源 pin、雜湊重算、`prepare` 行為、R3 命令與平台契約測試。`first-party` 僅限 owner 認定的官方維護工具，收錄第三方不使其成為官方。
- **來源 Tuple 定義**：將以下欄位（以目前平台實際解析到的 `source` 或 `artifacts[platform]` 為準）以「遞迴鍵排序的 UTF-8 JSON（陣列保序、數值與字串不轉型）」計算 SHA-256 作為 `info` 顯示與 `--accept-source` 的 token：
  - **共通欄位**：`toolId`, `origin`, `publisher`, `commandPrefix`, `entryVersion`, `source.type`, `manifestPath`, `invocationVersion`（配合 P4 亦於收據記錄提示版本，涵蓋發布者與前綴變更）。
  - **`bundled` 來源**（限 `first-party`，不含 `url`）：另納 `asset`, `integrity`。
  - **`release` 來源**：另納 `canonical-url`, `integrity`。
  - **`git` 來源**：另納 `repo`, `commit`, `entryRoot`, `treeIntegrity`, `prepare?`。
- **變更與雜湊底線**：入口契約變動須發新版本與新 tuple，不在本機替換同版本 manifest。schema 本身不可由工具更換；核准新 schema／invocation major 後須另做相容性決策。**`hash mismatch` 永遠拒絕，絕不能用重新同意來忽略**。
- **撤銷機制**：於新版 Hub catalog 以 `revoked` 標示（不抹除追溯資料）。取得與每次執行前先檢查當前 catalog 撤銷狀態，阻擋新操作且無 `--force` 繞過，但保留工具本體、設定與資料，並提供 advisory 連結與安全復原指引。**已知限制**：離線舊版 Hub 無法得知最新撤銷；額外遠端簽章或撤銷 feed 列為後續議題；入口雜湊僅證明內容一致，不證明來源善意。

---

## 7. 取得、執行、安全與失敗復原

### 7.1 取得狀態機

所有入口取得嚴格依以下 15 階段推進，任一階段失敗皆附 Hub 退出碼與可操作原因，且**唯有完整驗證後才進入 `optional switch active`**；下載、解包、manifest 或 `prepare` 失敗均維持舊 `active`（工具本體的 `install`/`update` 回復由工具自行負責，Hub 不承諾替外部工具 rollback）：

`resolve` → `validate descriptor` → `check revocation/trust` → `lock` → `acquire staging` → `verify bytes` → `safe extract/tree check` → `validate manifest` → `optional prepare` → `verify prepared inventory` → `publish immutable entry` → `optional switch active` → `lease` → `spawn` → `release`

> [!NOTE]
> **`optional switch active` 條件**：僅於 `install`、`upgrade`（對應工具 `update`），或「尚無 `active` 且未指定一次性 `--entry-version` 覆寫的預設解析」時切換或建立 `active`；純委派帶 `--entry-version <V>` 時只執行該版本入口，**不切換、亦不建立 `active`**。

**來源取得分支與限制**：

- **`bundled` 來源（限 `first-party`，支援離線取得）**：不進行網路連線；直接從正在執行的 Hub 套件根解析 `asset` 相對路徑，以 `realpath`/`lstat` 驗證其位於該套件根的 `assets/` 目錄內（拒絕路徑逃逸、symlink、junction 或任意本機檔案），串流檢查大小上限並驗證 `integrity`（SHA-256 或更強 SRI）後，再送入與 `release` 相同的安全解包與 manifest 驗證流程。於 `--offline` 模式下亦可自無快取狀態完整取得並驗證入口。
- **`release` 來源（遠端 HTTPS 下載）**：HTTPS GET，最多 5 次 HTTPS redirect，**禁止降級 HTTP**，URL 不允許憑證（首版只支援公開來源，私有認證另議）。串流下載時同步計算雜湊並施加硬上限：**壓縮檔 100 MiB、解壓總量 500 MiB、檔案數 10,000、單檔 100 MiB**；超限回 `5` 並清除本次 staging。**嚴禁先解包再驗 hash**。
- **`git` 來源**：使用固定絕對 `git` 執行檔與 argv 陣列（若未設定 `runtimePaths.git`，僅依序查找作業系統固定已知系統目錄或經淨化的系統 `PATH`——**明確排除目前工作目錄 `.` 與任何相對路徑項目**，驗證為正規可執行檔後以絕對路徑呼叫，禁止從 `cwd` 載入），停用 hooks、submodule、LFS 與外部 filter 自動執行。取得指定 commit 後以受控 tree reader 逐檔讀取，**不得 checkout 未驗證檔案後才檢查**；只允許普通 blob，並驗證 `entryRoot` 與 `treeIntegrity`。若 `git` 不在可信路徑或未受信任，僅列前提並回 `3`、不代為安裝。內部 git 取得不代表替工具管理相依。

### 7.2 解包與本機檔案防護

- **防逃逸解包**：採用維護中的成熟 tar reader（實作時鎖版並審查 license，不自寫 tar 解碼器），於寫入磁碟前逐 entry 驗證，拒絕：絕對路徑、`../`、反斜線混用、UNC、磁碟機代號、NUL、symlink、hardlink、device、FIFO、socket、sparse、重複路徑、大小寫／Unicode 正規化碰撞、Windows ADS 冒號、保留裝置名、尾端點或空白、過深路徑。PAX／長檔名套用後再次複驗最終路徑；限制壓縮比與解壓量；不還原 owner、setuid 或 ACL，只賦予普通檔案最小權限。
- **Staging 與邊界檢查**：建立全新隨機 staging 目錄，對 root 與每個父節點執行 `realpath`/`lstat`，確保不經過任何 symlink、junction 或 reparse point。目的路徑使用 `path.relative` 做平台適配邊界判斷（**不可用 `startsWith`**），寫入採 exclusive create，並複驗 manifest 與入口 `realpath` 仍在根內。
- **權限與信任邊界**：快取根與 staging 不可多人共用（POSIX mode `0700`，Windows 檢查現有使用者寫權，無法保障即報錯）。須明記信任限制：本機保護無法防範同作業系統帳號下的惡意程式於任意時刻竄改檔案。

### 7.3 Hub Home 布局、鎖定、所有權與原子切換

**Hub Home 優先順序**：`--home` → `SAINTBER_HOME` → Windows `LOCALAPPDATA/saintber`、POSIX `~/.saintber`（不從 npm 套件位置推算）。首次執行只建立必要檔案，不要求整個 home 目錄必為空。

```text
<home>/
  config.json                       # Hub allowlist 設定
  trust/receipts.json               # 精確 tuple 同意收據（不是工具安裝帳本）
  cache/entries/<toolId>/<digest>/  # 不可變入口與逐檔 ownership inventory
  cache/active/<toolId>.json        # 入口選擇指標
  cache/staging/<transaction>/      # 本次取得暫存（未完成不視為入口）
  locks/                            # 工具取得／清理互斥鎖與活躍執行 lease
```

- **鎖定與活躍 Lease**：鎖檔採 exclusive create，寫入隨機 token、pid、程序啟動識別與時間戳；等待上限 **10 秒**，逾時回 `7`。釋放時核對 token，絕不刪除他人的鎖。不得僅憑時間年齡判定 stale lock，須確認擁有者已死亡且啟動識別不符才可回收，否則由 `doctor` 提示人工處理。`cache clean` 與取得／active 切換共用每工具互斥鎖；執行中的工具持有 lease，`cache clean` 跳過使用中版本並回 `7` 及逐項原因，絕不刪除正在執行的入口。
- **原子切換與崩潰復原**：`staging` 與 `entries` 位於同一 filesystem，完整驗證後 rename 至 `<digest>` 目錄（若已存在則驗證 inventory 一致才共用）。`active`、`config`、`trust` 寫入採「同目錄 temp file → flush → close → 原子 replace」，**不先刪舊檔**；Windows 遇 sharing lock 僅做有限次重試，失敗保留舊指標並回 `6`。保留 transaction journal，重啟後只清理已確認死亡且 ownership 相符的 staging，不自動重播 `prepare` 或工具安裝；若崩潰於 publish 之後、active 切換之前，留下的未使用入口可由 `doctor` 辨識，不偽裝成功。
- **所有權不向子孫繼承（`cache clean` 底線）**：記錄逐檔 relative path、hash、建立的目錄及 transaction token。`cache clean` 僅刪除清單中內容仍相符的普通檔案，以及因此清空的目錄。凡遇陌生檔案、已修改檔案、symlink 或 junction 一律保留並列出，**嚴禁對整個 home 或 cache 遞迴刪除**。同意收據、Hub 設定、工具本體、工具資料，以及安裝在 home 子路徑下的工具，皆不屬於 `cache clean` 範圍。

### 7.4 子程序啟動與原樣轉遞

委派最終呼叫形狀固定為：

```js
// runtime: "node"
spawn(executableAbsolutePath, [entryFileAbsolutePath, ...fixedArgs, ...toolArgs], {
  shell: false,
  cwd: originalCwd,
  env: process.env,
  stdio: "inherit",
});
// runtime: "native" 時省略 entryFileAbsolutePath
```

- **安全底線**：
  - 全程 `shell: false`；Windows 設 `windowsVerbatimArguments: false`，由 Node/libuv 處理引號。**禁止自行 join、添加額外引號、呼叫 `cmd /c` 或 `PowerShell -Command`**。
  - **Windows `.cmd`/`.bat` 不可退回 `shell: true`**：偵測即拒絕，指引工具改提供 Node 或原生入口；POSIX 亦拒絕 command 字串與任意 shell 腳本。
  - 固定 runtime 執行檔不靠工具名稱臨時搜尋 PATH。
  - **環境變數原樣繼承**：不清洗、不補 Hub 專屬業務旗標，首版契約新增環境變數清單為空。
  - **工作目錄**：全程保留使用者原 `cwd`（含空白與 Unicode），不切換至快取目錄；唯獨 git `prepare` 於已隔離的 `entryRoot` 執行（須先通過同意並使用固定入口）。
- **輸出與錯誤邊界**：所有工具輸出預設不記錄、不快取；除 §3.4 明定 `statusJson` 查詢外不 pipe、不加前綴、不裝飾。`spawn` 之前失敗為 Hub 錯誤（附 `saintber:` 前綴）；`spawn` 之後工具非零退出為工具結果。

---

## 8. npm 發行、自我管理與 Hub 設定

### 8.1 `package.json` 與發行通路

根 `package.json` 候選定義（`version` 為首版規劃值，待 release 決定；實作時建立 lockfile）：

```json
{
  "name": "saintber",
  "version": "0.1.0",
  "description": "Saintber 工具集共用入口",
  "type": "module",
  "bin": {
    "saintber": "src/cli.mjs",
    "sai": "src/cli.mjs"
  },
  "engines": {
    "node": "^24.0.0"
  },
  "files": [
    "src/",
    "catalog/index.json",
    "schemas/",
    "manifest/self-files.json",
    "assets/",
    "README.md",
    "LICENSE"
  ],
  "scripts": {
    "build": "node scripts/dev/build-cli.mjs",
    "test": "node scripts/ci/run-unit-tests.mjs",
    "test:hub-unit": "node --test tests/hub-cli-unit/*.test.mjs",
    "test:probe-unit": "node --test projects/probe/tests/probe-unit/*.test.mjs",
    "test:integration": "node --test tests/hub-cli-integration/*.test.mjs",
    "test:probe-integration": "node --test projects/probe/tests/probe-integration/*.test.mjs",
    "check:contracts": "node scripts/ci/check-cli-contracts.mjs"
  }
}
```

- **Node 24 硬門檻**：`engines` 採 `^24.0.0`（不寫無上限 `>=24`），且 CLI 於任何寫入或路由前必先在執行期檢查 `process.versions.node` major（因部分 npm 設定僅將 `engines` 視為警告）。
- **雙 Bin 與依賴紀律**：`src/cli.mjs` 含 `#!/usr/bin/env node`，雙 bin 指向同一檔。正式只發布 Hub，**不啟用 npm workspaces**。根依賴僅含經審查鎖版的 schema validator 與安全 tar reader；`probe` 維持獨立 private `package.json` 與 lockfile。`build` 不編譯工具本體，只做語法、契約、資產與發行檔一致性檢查。
- **零安裝期腳本與潔淨打包**：不設 `preinstall`/`postinstall` 網路腳本，不在安裝 Hub 時替使用者裝工具；`scripts` 為開發者手動操作，非 catalog 可執行命令。公開包僅含 `files` 白名單，**嚴禁外洩 `.agents`、`.specify`、`AGENTS.md`、工作區治理、其他工具原始碼、開發草稿或機密**。
- **一次性用法（`npx`）**：根 README 發行後列明 Node 24、`npm install -g saintber`、`npx saintber <cmd>`、雙 bin、`sample` 用法與安全同意。`npx` 一律使用正式套件名 `saintber`（`sai` 僅為同套件安裝的可執行別名，非另一 npm 套件）。`npx` 雖可能切換 Hub 版本，但 home 內的同意收據與入口 hash 仍嚴格依契約驗證。

### 8.2 `self-update` 與 `self-uninstall`

首版僅支援「**經驗證由 npm 管理的全域 `saintber`**」，不直接修改 PATH、npm prefix 或 shell profile。執行步驟如下：

1. **驗證 npm CLI 來源**：確認當前實體 package root、套件名稱／版本、雙 bin 對照，以及可信的 `npm-cli.js` 絕對路徑與其 `package.json`。若使用者未設定 `runtimePaths.npmCli`，**僅由 `process.execPath` 推導同 Node 發行版內建／相鄰的固定 `npm-cli.js` 路徑**（例如 POSIX `<nodeDir>/../lib/node_modules/npm/bin/npm-cli.js`、Windows `<nodeDir>/node_modules/npm/bin/npm-cli.js`）並驗證其 `package.json` 名稱與版本；**禁止從目前工作目錄載入**，亦不得未驗證就執行 `npm_execpath`（僅作候選提示）。一律以固定 Node 執行 `npm-cli.js`，**絕不碰 `npm.cmd`**；找不到時回 `3` 並提供手動 npm 指引。
2. **驗證全域所有權**：透過該 `npm-cli.js` 以固定 argv（`--global --prefix <absolutePrefix>`）查詢 prefix/root，確認目前執行套件的 `realpath` 正是全域 `saintber` 且兩個 shim 均指向該包。凡 `npm link`、`npx` 暫存、local install、Corepack／其他管理器或舊 git bootstrap 來源，一律不猜測管理責任，回 `3` 並提示由原管理器處理。
3. **鎖定目標版本（僅 `self-update`）**：查詢官方 npm registry metadata；`--version` 只接受確切 semver；未指定時可讀預設發行標籤並立即解析為**確切版本＋`dist.integrity`**，於計畫中顯示並鎖定，**不將浮動標籤交給安裝步驟**。校驗名稱、來源、版本與 Node 相容性，下載並驗證目標 tarball。（Hub 自我更新與工具 catalog 屬兩條獨立流程。）
4. **呈現計畫與一般同意**：顯示只更新或移除 Hub 的精確計畫，取得一般同意（互動或 `--yes`）。若偵測到需要系統提權，立即停止並請使用者自行以管理器執行；**Hub 不自動 `sudo`/UAC，也不把 `--yes` 當成系統授權**。
5. **自身檔案清單與套件邊界檢查（落實 R11，不虛構依賴 inventory）**：建置期由 `build` 產生 `manifest/self-files.json`（列入 `package.json` `files`，且 **`build` 必須在 `assets/` 內 `probe` tgz 打包並放入之後執行**），記錄 Hub 自身發行檔案的相對路徑與 SHA-256。執行更新或移除前驗證：① 雙 shim 指向正確且無衝突；② Hub 自身檔案與 `manifest/self-files.json` 一致，且套件根目錄除 `node_modules/` 與 `manifest/self-files.json` 本身（因無法收錄自身雜湊，為**唯一明確排除項**）外，不存在未持有、被修改或陌生後代檔案（遇異常即停止自動 npm 操作並列出保留項與手動指引）；③ **不虛構未定義的第三方 `node_modules` 逐檔比對基準**——`node_modules/` 視為 npm 套件管理器責任，屬 R11「所有權不向子孫繼承」之明確邊界例外（npm 卸載／升級時將由 npm 整體移除），僅於完成 npm 全域所有權與上述自身檔案驗證後受控委派 `npm-cli.js` 處理（若後續實作改採零第三方 runtime 依賴、純 Node 24 內建模組，則 `manifest/self-files.json` 即涵蓋整個套件根）。Hub home 不得指向 npm package root 以規避檢查。
6. **隔離 Helper 執行**：將僅依賴 Node builtins 的管理 helper 複製至 Hub 明確持有的暫存位置，由 helper 以 `spawn(nodeAbsolute, [npmCliAbsolute, 'install', '--global', '--prefix', prefix, verifiedTarballAbsolute, '--ignore-scripts'], { shell: false, ... })`（或對應 `uninstall` argv，套件名固定 `saintber`）執行。父 CLI 先載入所需模組後等待 helper，變更後不再從舊 package root lazy import；操作結束後才清理暫存 helper。

**失敗復原與發佈 Gate**：

- npm 全域更新**不是 Hub 的原子快取交易**。操作前先記錄原版本與復原指引；失敗回 `6` 並保留診斷資訊，不宣稱完整 rollback，若部分更新或 shim 損壞則提示重裝原確切版本。成功後驗證新套件與雙 bin 的版本與指向。
- `self-uninstall` 成功後**保留 Hub home（設定、收據、快取）與所有工具內容**並明確列出路徑；清快取另用 `cache clean`；不自動執行 `npm cache clean`，不移除 Node。
- **發佈前 Gate（E12）**：`saintber` 套件名稱與發佈帳號目前尚未驗證；若被佔用須先停止發佈，由 owner 決定取得名稱或正式變更 D1。建議 release gate：owner 確認帳號權限、啟用 2FA、可用時採 trusted publishing/OIDC 與 provenance、審查 `npm pack` 清單與還原測試。provenance 不替代入口安全審閱；CI 發佈時機不在本稿擅自限定為「只能 tag 觸發」。

### 8.3 Hub `config` 與 `ConfigStore` 介面

Hub 內部透過窄介面 `ConfigStore`（`read(): HubConfig`、`validate(key, value)`、`set(key, value)`、`list(): HubConfig`）搭配 schema 驗證與同目錄原子寫入實作，未來可替換 provider 而不影響命令分工。

**首版 Allowlist Key**：

| Key | 型別與限制 | 預設值 |
|---|---|---|
| `schemaVersion` | 唯讀整數，固定 `1` | `1` |
| `network.timeoutMs` | 整數 `1000–120000` | `30000` |
| `status.timeoutMs` | 整數 `100–60000` | `5000` |
| `output.color` | `"auto" \| "never"`（`NO_COLOR` 優先） | `"auto"` |
| `runtimePaths.node` | 可選，已存在的絕對 Node 執行檔路徑（須驗版本） | 未設 |
| `runtimePaths.npmCli` | 可選，已存在的絕對 `npm-cli.js` 路徑（須驗有效性）；未設時僅由 `process.execPath` 推導同發行版固定路徑，禁止從 `cwd` 載入 | 未設 |
| `runtimePaths.git` | 可選，已存在的絕對 `git` 執行檔路徑（須驗有效性）；未設時僅查固定系統目錄或排除 `.` 與相對路徑之淨化系統 `PATH`，禁止從 `cwd` 載入 | 未設 |

- **安全禁令**：不提供可關閉 integrity、同意或撤銷檢查的設定；`config` 不是 secret vault，不接受憑證 key。
- **隔離原則**：`sai config` 無子命令時顯示 Hub config help；`sai probe config get label` 與 `sai probe configure` 完全委派給 `probe`。Hub 不讀工具設定，也不向工具注入設定路徑。首版不依賴、不 import、不承諾採用尚未實作的 `common-config` 檔案格式。

---

## 9. 相依計畫與獨立授權協定

### 9.1 最小強制行為（所有工具皆適用）

工具執行 `install` 或 `update` 時，須自行完成「**檢查前提 → 呈現計畫 → 取得同意 → 自行套用**」四步驟：

1. 跨工具前提檢查只能呼叫公開 CLI，不得讀取其他工具內部狀態檔。
2. 計畫須清楚呈現將變更的目標、範圍、版本、下載來源與風險。
3. **系統層相依與提權變更必須取得獨立明示授權**，一般 `--yes` 不可替代；若工具不具系統授權能力，只能列出手動安裝前提，不得偷偷提權。
4. Hub 不建立依賴圖、不排序、不代裝 runtime 或系統套件；`requires.tools` 永遠僅作資訊顯示。

正常執行 `sai <tool> install` 時，計畫由工具透過繼承 stdio **直接向使用者呈現**，Hub 不攔截輸出也不代按 yes；Hub 的 `--yes` 絕不轉譯為工具的 `--yes`，確保直接呼叫與經 Hub 委派的授權邊界與狀態完全一致。

### 9.2 選用機器協定：`capabilities.dependencyPlan: 1`（E7）

需要機器可讀計畫的工具可宣告 `capabilities.dependencyPlan: 1`，且**`install` 與 `update` 兩者皆須支援**以下**工具自有旗標**（非 Hub 全域旗標）：

```bash
# 1. 唯讀檢查並輸出單一 DependencyPlan v1 JSON（install 與 update 皆適用；不下載、不寫設定/狀態/系統）
sai <tool> install --plan --json [tool-options...]
sai <tool> update  --plan --json [tool-options...]

# 2. 工具自行驗證計畫、前提與摘要後再套用（含系統步驟時必帶第二個獨立授權 token）
sai <tool> install --apply-plan /abs/path/plan.json \
  --approve-plan <planDigest> \
  --approve-system-plan <planDigest>

sai <tool> update --apply-plan /abs/path/plan.json \
  --approve-plan <planDigest> \
  --approve-system-plan <planDigest>
```

**DependencyPlan v1 結構**：

```json
{
  "schemaVersion": 1,
  "toolId": "example-tool",
  "toolVersion": "1.0.0",
  "operation": "install",
  "targetSummary": "初始化工具目錄並註冊系統元件",
  "steps": [
    {
      "id": "init-data",
      "summary": "建立使用者資料目錄",
      "scope": "tool",
      "reversible": true,
      "requiresSeparateApproval": false
    },
    {
      "id": "install-sys-dep",
      "summary": "安裝系統層相依套件",
      "scope": "system",
      "reversible": false,
      "requiresSeparateApproval": true
    }
  ],
  "preconditionsDigest": "<sha256>",
  "planDigest": "<sha256>",
  "expiresAt": "2026-12-18T00:00:00Z"
}
```

- **安全與隔離規定**：
  - `targetSummary` 為工具產生的公開文字，不供 Hub 推算路徑；`steps` **不得包含 `shell`、`executable`、`argv` 等供 Hub 執行的欄位**。實際內部執行細節由工具持有，Hub 不解讀。
  - `planDigest` 對整份計畫（除 `planDigest` 自身外）以 §6.4 正規化方式算 SHA-256，涵蓋期限、工具版本、目標與前提；動態檢查不足時列 `unknown`，不可假造計畫。
  - 工具呈現 `summary` 時應以 UTF-8 並安全跳脫控制字元，不執行其內容。
  - **雙重同意邊界**：互動模式須單獨呈現系統步驟並獨立詢問；非互動模式在含系統步驟時須同時具備精確 `--approve-plan` 與 `--approve-system-plan`（皆為非秘密同意 token，不得由環境變數暗示或以 `--yes` 代替）。缺系統授權時回 `4`，且**不得先部分套用一般步驟再發現缺授權**。計畫過期或前提／目標／版本變動時一律拒絕重用並要求重建；提權由工具另行處理與記錄，Hub 不提權。
- **與 Hub 的關係**：所謂「回報給 Hub」僅指公開 CLI 的 stdout 與退出碼，沒有反向呼叫 Hub、讀取 Hub 檔案或 import Hub 模組。首版 Hub 不提供 plan 編排命令；純委派原樣輸出 JSON，人類呈現由工具負責（schema validator 僅用於契約檢查與測試，執行期 Hub 不必解讀）。
- **測試與語意區分**：`probe` 的計畫不含系統步驟，系統授權防線須以**獨立測試 fixture** 驗收。Hub `--dry-run`（保證根本不 spawn）與工具 `--plan`（由工具契約測試保證唯讀）不可混用。

---

## 10. 官方範例工具 `probe` 與平台行為

### 10.1 專案定位、R3 完整性與獨立狀態

- **位置與骨架**：建議置於 `projects/probe/`（owner `saintber`，`kind=sample`，`origin=first-party`），含 `README.md`、`AGENTS.md`、`CHANGELOG.md`、`saintber.project.json`、private `package.json`/`package-lock.json`、`src/`、`tests/`、`docs/`（含治理適用說明與本工具有效規格）、`specs/` 與 `archive/changes/` 空骨架。
- **治理模式**：採直接開發，不建立 `.specify/`、不偽造工具憲章，繼承適用的 Hub workspace/distribution 治理並記錄基線。Hub 本稿只記載整合契約，工具成立後其內部設計正本放於 `projects/probe/docs/`。
- **E13 完整遵守 R3（已於 2026-12-18 經 owner 於 C4 拍板採行）**：與其為 `sample` 開設 R3 豁免，不如讓 `probe` 以極低成本完整提供 `install`（建立輕量初始化 marker）、`configure`（可取消的設定精靈）與 `run`（預設執行 `ping`），確保所有可操作工具維持一致最低能力並可實測 `install`/`status` 流程。（註：本項為依設計稿補充之命令範圍，已於 2026-12-18 經 owner 於 C4 拍板採行。）
- **直接呼叫與資料隔離**：直接入口為 `node projects/probe/src/cli.mjs ...`（發行解壓後為 `node <entryRoot>/src/cli.mjs ...`），**不得 import Hub `src` 或相鄰工具**。工具資料預設位於 Windows `LOCALAPPDATA/saintber-probe`、POSIX `~/.saintber-probe`，可由 `probe` 自己的 `--data-dir`（絕對路徑）或 `PROBE_HOME` 覆寫（Hub 不補值）。同 cwd/env 下直接呼叫與經 Hub 委派共享同一狀態，清 Hub 快取不影響之。

### 10.2 `probe` 最小命令與確切行為

| 命令 | `probe` 自有行為與驗收標準 |
|---|---|
| `ping` | stdout 精確輸出 `pong\n`，回 `0`；未 `install` 亦可呼叫，便於快速驗入口。 |
| `echo [args...]` | stdout 輸出一行 JSON 字串陣列（`JSON.stringify(剩餘 argv) + "\n"`），保留空字串、引號、Unicode；不插值、不列印環境。 |
| `exit N` | `N` 須為十進位整數 `0–255`，無效回工具 usage `2`；有效直接以 `N` 退出（含與 Hub 碰撞之數值）。 |
| `install` | 檢查資料目錄 → 呈現建立 marker 的計畫 → 同意後原子寫入 marker；支援 `--plan`/`--apply-plan`；已初始化時重跑為 no-op，不重設設定。 |
| `run [args...]` | 無參數等價 `ping`；有參數交自身 dispatcher（只允許 `ping`/`echo`，避免遞迴 `run`）。 |
| `status [--json]` | 依自身 marker 判定 `installed`/`not-installed`，檔案損壞則 `unknown`；無 marker 亦可成功查詢；同時支援人讀與 §3.4 JSON。 |
| `configure` | TTY 互動精靈設定 `label`、顯示結果、確認後原子寫入；取消不寫入；無 TTY 明確拒絕並提示改用 `config set`。 |
| `config get\|set\|list` | 只支援 `label`（字串，上限 256 字元）；`get` 不存在回 `1`，`set` 為單一低風險明示寫入可直接原子套用，`list` 不列 env 或 secret；Hub 不讀此檔。 |
| `doctor` | 唯讀檢查自身入口 Node、設定 schema 與 marker，輸出自身診斷；不修復、不下載相依。 |
| `update` | 輕量檢查 marker，未安裝回工具非零；已安裝僅按明示計畫更新 marker 中的工具版本，不改 `label`；支援 `--plan`／`--apply-plan`（與 `install` 對稱）。 |
| `uninstall` | 明示計畫後只刪除自己持有且未被改寫的 marker；保留設定與陌生檔案，並明確告知使用者保留內容。 |

`probe` 另支援 `--help`、`--version`、`--non-interactive` 與一般修改用 `--yes`（系統相依絕不由 `probe` 假裝執行）；不將繼承的 env 存檔；argv/env 測試僅用合成 fixture，不要求真實 token。

### 10.3 發行打包與可遷出驗證

- **打包順序（避免雜湊循環並確保 `self-files.json` 完整涵蓋資產）**：`scripts/release/pack-entry.mjs` 只依公開 manifest 呼叫工具打包白名單產生 `probe` 入口 tgz → 計算 `integrity` 與產生 `source.type: "bundled"` 的 catalog 項目 → 複製同一驗證 tgz 至 Hub `assets/` → **先執行 `npm run build`（產生涵蓋 `assets/` 內 `probe` tgz 的 `manifest/self-files.json`）** → 最後打包 Hub npm 套件。`probe` 不獨立發佈 npm，無 monorepo workspaces。
- **可遷出檢查**：遷出獨立 repo 時保留 `toolId`/`prefix`，轉換父路徑文件引用、內化 workspace Policy、固定 distribution 快照與 `$schema` URL、獨立完成 `npm ci`/測試/release 並更新 workspace 與 catalog。驗收時須證明 `probe` 複製到 Hub 之外的暫存目錄仍可獨立建置、打包與直接執行。

### 10.4 TTY、訊號與支援平台矩陣

- **首版正式支援候選（Node 24）**：Windows x64、Linux x64、Linux arm64。（macOS 與 Windows arm64 延後，未測試前不宣稱支援。）
- **終端與保真起點**：Windows 涵蓋 PowerShell 7 與 `cmd` 外部呼叫 npm shim；Linux 涵蓋 `bash`/`sh`。外層 shell 自身的展開不在 Hub 可恢復範圍，保真比較起點一律為 **Hub 實際收到的 `argv`**。
- **POSIX Adapter（採 `detached: false`，維持直接呼叫與委派等價性）**：啟動工具 CLI 時採 **`detached: false`** 與 `stdio: 'inherit'`，使子程序留在同一控制終端機與前景程序群組中，確保 `/dev/tty`、`sudo` 密碼提示、終端機 `Ctrl+C`、`SIGHUP` 與視窗大小變更（`SIGWINCH`）皆能正常送達工具與其孫程序。Hub 攔截 `SIGINT` 後**僅等待子程序 `close`，不重複轉送 `SIGINT`**（避免同一前景群組內重複收到訊號）；僅在 Hub 收到 `SIGTERM` 時才向子 CLI 的 `pid` 轉送 `SIGTERM`（不向無關的獨立 session／長期背景服務廣播）。**已知邊界限制**：若外部直接針對單一 Hub PID 送出 `SIGINT` 或 `SIGHUP`（非終端機前景群組廣播），Hub 不主動轉送給子程序，須於平台文件明列。等待超過 5 秒未結束時提示仍在等待，絕不擅自殺服務；仍須於 Node 24 真實 PTY 完成 readline 與取消驗收。
- **Windows Adapter**：沿用既有 console，採 `detached: false` 與 `stdio: 'inherit'`。`Ctrl+C` 由 console 傳遞，Hub handler 等待子 CLI `close`，**避免以 `child.kill('SIGINT')` 冒充 console control event**（該呼叫可能直接強殺程序）。非 console 的程式化外部取消在首版未具原生控制事件能力前，須於 `doctor` 與平台文件明列限制，並誠實標記為 R5 未解驗證缺口（**不可用 `taskkill` 砍整棵程序樹代替**）。
- **兩平台共通底線**：驗證退出等待完成、前景 CLI 不遺留，且工具自行啟動的長期背景服務不被 Hub 誤殺或接管。

---

## 11. `POL-INVOKE-001` 修訂草案與 ADR 規劃

> [!WARNING]
> **全節皆為 Proposed 修訂文字，僅供審閱，尚未寫入任何 Policy 檔案。** 現行 `POL-INVOKE-001` 條文仍有效；必須經 owner 明確核准後，才同步至治理正本與索引，不得以本設計稿或新增 ADR 自行核准，亦不因 Policy `status=active` 自動生效。

### 11.1 `POL-INVOKE-001` 逐條建議文字

**R2 [hub] 路由（替換／補充）**

> 命令前綴須唯一；拒絕相同或祖先／後代重疊的可操作前綴。前綴第一 token 不得為 Hub 保留字：`help`、`list`、`info`、`install`、`upgrade`、`uninstall`、`status`、`doctor`、`config`、`cache`、`which`、`profile`、`alias`、`completion`、`?`，以及 `self-*`。保留字不代表功能已實作；未實作應明確回覆 unsupported。純分類群組只導覽，不虛構安裝或執行。解析前綴後，剩餘 argv 原樣交工具，不逐一註冊工具子命令。Hub 便利動詞 `install`／`upgrade`／`uninstall` 必須明示工具；分別映射公開 `install`／`update`／`uninstall`，不推斷工具安裝狀態、不注入範圍。缺操作時拒絕，不以其他操作代替。工具前綴後的 `--help`、`config`、`configure` 與所有旗標皆屬工具。

**R3 [tool] 工具操作（保留最低要求，補充）**

> 每個可操作工具與可操作子項目至少提供 `install`、`configure`、`run`，強烈建議提供 `status`；`kind=sample` 不豁免。`install` 可為明示的輕量初始化或 no-op 說明，但不得虛構已安裝狀態；`configure` 為工具自身互動設定，`config` 子命令由工具自行提供。`update`／`uninstall`／`doctor` 依公開宣告。manifest 只描述公開入口、契約版本與能力；工具內部資料放 `toolMetadata`，Hub 不解讀。工具自行持有安裝範圍、位置、狀態與 PATH，**工具資料與設定不假設放在 Hub home**，直接呼叫與委派走同一實作。宣告 `statusJson:1`／`dependencyPlan:1` 者須符合對應版本的公開 schema，不宣告者不得被 Hub 猜測為支援。

**R5 [hub, tool] 環境、stdio 與結果（保留 R5 核心，補充例外邊界）**

> 環境變數原樣繼承；Hub 只可新增契約明列資訊，首版新增清單為空，工具不得依委派資訊改變業務行為。預設 stdin/stdout/stderr 直接繼承；純委派與單工具人讀模式 `status <tool>` 不攔截、包裝或記錄。僅於無工具名彙整 `status`、`--json status [<tool>]` 或 `list --installed` 等明示結構化查詢模式，且工具宣告 `statusJson:1` 時，Hub 可擷取其公開 JSON；無能力／查詢失敗一律 `unknown`。工具正常退出數值原樣回傳，不要求避開 Hub 數值；signal 依已驗證平台規則保留，限制須記錄。Hub 錯誤 stderr 加 `saintber:`，Hub JSON schema 提供 `source`，不能僅依數值推斷來源。第三方執行須先依 R13 告知環境及 stdio 繼承風險並同意。取消須配合平台前景終端規則（POSIX 留同前景群組、Hub 攔截 `SIGINT` 僅等待並於 `SIGTERM` 轉送）等待前景工具 CLI，不推斷或擅自停止工具長期服務。
>
> **非互動模式由工具自行宣告**（例如透過 `capabilities.nonInteractive` 或自身旗標），Hub `--yes`／`--non-interactive` 不隱含轉為工具旗標或環境變數；工具自己的同名旗標由工具依契約處理。Hub `--json` 不得包裝一般純委派輸出；不支援組合須明確拒絕。`NO_COLOR` 僅控制 Hub 顏色，原值仍繼承。

**R6 [hub] help 與版本（替換）**

> `saintber help`／`--help` 只說明 Hub、catalog 工具與委派方法；前綴之後 `--help` 原樣委派。`saintber --version` 只回 Hub npm 套件版本。入口版本與工具本體版本分離；取得新入口或 `self-update` 不得默默變更工具本體。`sample` 預設從 `list` 隱藏，以 `--include-samples` 顯示，但不影響其明示路由。`which` 只顯示解析結果，不取得或執行入口；`?` 首版不提供別名。

**R9 [hub] 入口取得（替換）**

> Hub 首版以 `npm install -g saintber` 或 `npx saintber` 取得，前提為明確支援 major 清單 `[24]` 的 Node；npm 雙 bin 提供 `saintber` 與 `sai`，不自行安裝 Node。工具入口依經審查 catalog 的公開來源描述取得，**正式來源以 `bundled`（限 `first-party` 隨 Hub 內附，不需 `url`）或不可變 `release` 為優先，均須固定版本與 SHA-256 或更強完整性雜湊**，無預打包包時方採 `git`，不從 tag 猜子目錄。`bundled` 須驗證資產位於 Hub 套件根 `assets/` 邊界內並核對 SRI；`release` 固定版本並附 SHA-256 或更強 SRI（原生工具得按平台提供 `artifacts`）；`git` 固定完整 commit、`entryRoot`、`manifestPath` 與入口 `treeIntegrity`；不接受浮動 `latest`／branch 或缺 integrity 的來源。`local-dev` 僅明示開發模式，須對照指定 workspace 登錄，禁止進發行 catalog。
>
> 入口宣告（含必要時的入口 bootstrap wrapper）及 `prepare` 只能使用經 schema 驗證的結構化 `node`/`native` 執行描述，不允許任意 shell 字串或 PowerShell wrapper。Hub 固定執行檔、解析入口絕對路徑、使用 argv 陣列及 `shell:false`；Windows `.cmd`/`.bat` 不得退回 shell。`prepare` 只在隔離 `entryRoot` 準備入口且同樣受信任同意約束；其餘委派保持使用者 cwd。驗完整性後才解包，拒絕路徑逃逸、link／特殊檔案，使用鎖定及驗證後原子發佈入口。**入口 runtime 與工具本體 runtime 分開**；入口 runtime 缺少時列前提；Hub 不成為通用 runtime 安裝器。

**R10 [hub, tool] 前置需求（替換）**

> `requires.tools` 僅作資訊；Hub 不得自動排序或安裝前置工具，也不得成為跨生態相依套件管理器。工具透過公開 CLI 自主檢查前提，不讀他人工具內部檔案；將變更的計畫明示使用者，取得同意後由工具自行套用。系統層相依及提權變更需要獨立明示授權，一般 `--yes` 不可替代；非互動缺少獨立授權須在任何變更前拒絕。宣告 `dependencyPlan:1` 者，計畫輸出只描述公開摘要，套用與計畫摘要、前提、期限驗證由工具負責；Hub 不執行計畫步驟或解讀工具內部。失敗復原由工具記錄，不宣稱任意系統變更可完整 rollback。

**R11 [hub] Hub 自身邊界（替換）**

> Hub 不注入工具安裝範圍或預設目錄；`sai config` 只管理 Hub 設定，`sai <tool> config`／`configure` 原樣委派。Hub 僅操作明確持有項目，所有權不向子孫繼承，`cache clean` 遇陌生／已改／link 項目須保留並提示。`cache clean` 不等於 `uninstall`。`self-update`／`self-uninstall` 僅在驗證安裝管理器與所有權後委派原管理器（npm 管理之 `node_modules/` 屬「所有權不向子孫繼承」之明確邊界例外，升級／卸載時由 npm 整體處理，Hub 自身檔案仍依發行清單驗證）；不提權、不移除 Node，不移除工具本體、設定或資料。npm 版 home 與套件位置分離，短名由雙 bin 提供；`self-move`、`alias`/`profile` 管理與無 Node bootstrap 不屬首版。

**新增 R12 [hub, tool] Catalog／manifest 公開資料**

> 每項 catalog／manifest 必須宣告 `kind=product|sample`、`origin=first-party|third-party`，並保持一致；`list`／`info` 顯示兩者。信任分類以經審查 catalog 為準，不能由工具自稱官方。來源、完整性、入口／manifest 位置及公開操作須依版本化 schema 驗證；`toolMetadata` 不由 Hub 解讀。workspace 描述開發位置、catalog 描述發行入口，不能互相推定；已遷出工具可只在 catalog。

**新增 R13 [hub] 第三方明示同意與變更重審**

> 首次安裝或執行第三方入口（含 `prepare`／`status`）前，須顯示來源、發布者、精確版本與雜湊及環境變數／stdio 繼承風險並取得同意；一般 `--yes` 不代表此同意。非互動只接受綁定完整來源 tuple 摘要的明示同意。來源、發布者、信任分類、前綴、版本、內容雜湊、`prepare` 或契約變更時須新同意，不得經靜默更新、快取命中或不同路由繞過。hash mismatch 不能靠同意豁免；已撤銷來源禁止取得／執行。收據不含秘密，也不代表工具已安裝。

**新增 R14 [hub] Hub 機器介面與安全副作用**

> Hub JSON 以版本化 schema 提供 `source=hub`；工具查詢 row 標 `source=tool`。Hub 自身錯誤碼依已核准 CLI 契約配置，不限制工具數值。Hub `--dry-run` 不寫入、下載、`prepare` 或執行工具；`--non-interactive` 不提問且缺同意時拒絕。快取更新採鎖定、staging 驗證、不可變入口及原子指標切換；失敗維持舊入口，`cache clean` 不能清理使用中 lease。Hub 不以入口快取、同意收據或操作紀錄推定工具安裝狀態。

**修訂界線說明**：R1、R4、R7、R8（含 `unknown`）維持原文；R5 查詢 stdio 例外與 R9 結構化 `prepare` 屬明確語意修訂，不得淡化為純文字潤飾。Policy「尚未決定」節待實機驗證通過後才移除對應 TTY／訊號項；退出碼與空 env 清單於 owner 核准後引用本契約。新增 R12–R14 核准前標為 Proposed，採納時記明出處與裁決日期。

### 11.2 ADR 與後續受影響文件規劃

建議新增一份 ADR「**Hub CLI 首版 npm 通路與雙 bin**」（暫定下一可用編號 `0007`，建立前重掃防撞號，初始狀態 `Proposed`）：

- **背景**：設計快照 §9.1、§14.1–§14.2 與 §17.1 #10 的 git/release 先行路線，無法滿足首版 npm 共用入口需求；依據使用者 Q1/Q2/Q7 與流程 A 指示提出本決策。
- **決策**：首版採 npm 發行、Node major `[24]`、雙 bin（`saintber`/`sai`）、`npx` 正式套件名、home 作為資料目錄；延後 alias 管理、`self-move` 與無 Node bootstrap；工具 release/git 機制與自主邊界維持不變。相依同意、第三方 tuple、安全取得與 `probe` R3 方案引用本稿與已裁決 Policy。
- **比較與代價**：比較 git bootstrap vs. npm-first、動態 catalog vs. 內嵌快照、sample 豁免 vs. 完整 R3，並明記離線撤銷延遲限制。
- **相容性與歷史追溯（完整列出受影響之原始設計快照章節）**：
  - `§7.1`：命令形狀（Hub 動詞與保留字變更；首版不含 `self-move`、`alias`、`profile run`、`cache list`、`self-update --node`）。
  - `§7.2`／`§7.6`：入口來源與取得流程改採本稿固定 catalog 與不可變快取狀態機。
  - `§7.4`／`§7.6`：`prepare` 改為結構化執行描述，取代命令字串或 `["npm", "ci", ...]` 陣列。
  - `§7.5`：拒絕 Windows PowerShell bootstrap wrapper，首版入口僅支援 `node` 與 `native`。
  - `§9.1`、`§14.1–§14.2`、`§17.1 #10`：首版改採 npm 優先發佈通路，取代 git/release 先行通路與初始化流程。
  - `§9.3`：Hub home 僅作資料目錄，不要求必為空目錄、不建立 `home/bin`；對應 `#12` 家目錄選擇改由 `--home`/環境覆寫與預設值（不再由 bootstrap 互動決定）。
  - `§9.4`：首版不實作 alias/profile 管理，短名 `sai` 改由 npm 雙 bin 提供（修正 `#8` 首版啟用方式）。
  - `§9.5`：`self-uninstall` 保留整個 Hub home（設定、收據、快取）與所有工具資料。
  - `#7` 的 Node 取得策略不進首版（由使用者自備 Node 24）。
  - **重要區分**：ADR-0001「決策 10」（release 目錄責任）與快照 §17.1「#10」（發佈通路）是**不同項目**，不得誤宣告整份 ADR-0001 被取代。已採納歷史文件僅加必要 superseded 導覽 metadata，不改寫正文。
- **核准程序**：記載 owner、日期、明確範圍與對話／真實來源 commit；ADR 本身不代表核准。

**後續受影響文件清單**（本次一律未修改）：`invocation-contract.md` 與 Policy 索引、`catalog/README.md`、`schemas/README.md`、`README.md`／使用手冊、發佈與開發指引、`migration-status.md`、`workspace.json` 的 `probe` 登錄與 `probe` 治理繼承基線。安全新規由 `POL-INVOKE` R9/R13 承接後，同步修訂 `POL-SEC`「尚未涵蓋」索引連回（不可宣稱該缺口早已生效）。是否另立 `POL-TECH`／`POL-RELEASE` 由 owner 決定。描述性架構與有效規格一律於實作驗證採納後更新。

---

## 12. 首版模組、檔案與實作順序

### 12.1 預計檔案樹（目前均尚未建立）

```text
LICENSE                            # 根目錄 MIT 授權檔（對應 C8 拍板）
package.json / package-lock.json
src/
  cli.mjs                          # shebang、Node 24 gate、頂層錯誤與 exit
  app.mjs                          # 依賴注入與 command dispatch
  routing/{parse,prefix-trie,reserved}.mjs
  catalog/{load,validate,resolve,trust-tuple}.mjs
  contracts/{schema,status,plan,output}.mjs
  entry/{acquire,bundled-source,release-source,git-source,local-source,manifest}.mjs
  execution/{resolve-runtime,spawn,signals-posix,signals-win32}.mjs
  storage/{home,config,trust,lock,lease,inventory,atomic}.mjs
  security/{integrity,path-policy,extract,revocation}.mjs
  commands/{help,list,info,lifecycle,status,doctor,config,which,cache,self}.mjs
  npm/{resolve-owner,plan,helper}.mjs
catalog/index.json                 # 固定 catalog（首版僅含驗證過的 probe）
schemas/
  catalog.schema.json
  saintber.project.schema.json
  dependency-plan.schema.json
  tool-status.schema.json
  hub-output.schema.json
  hub-config.schema.json
manifest/self-files.json           # build 產生之 Hub 自身檔案相對路徑與 SHA-256 清單
assets/probe-entry-<version>.tgz   # 發行產物（不手寫二進位進 repo）
scripts/dev/build-cli.mjs
scripts/ci/check-cli-contracts.mjs
scripts/ci/run-unit-tests.mjs      # 依序執行 hub-cli-unit 與 probe-unit 兩組單元測試
scripts/release/{pack-entry,pack-hub,verify-release}.mjs
projects/probe/
  package.json / package-lock.json / saintber.project.json
  README.md / AGENTS.md / CHANGELOG.md
  src/{cli,commands,config,state,plan}.mjs
  scripts/pack-entry.mjs
  tests/probe-unit/                # private 測試單位（純邏輯）
  tests/probe-integration/         # private 測試單位（程序／檔案）
  docs/                            # 工具說明、治理與驗證（不依賴 Hub 內部）
  specs/.gitkeep / archive/changes/.gitkeep
tests/hub-cli-unit/                # private 測試單位（僅 Hub 純邏輯）
tests/hub-cli-integration/         # private 測試單位（真實檔案／程序）
tests/hub-cli-platform/            # private 測試單位（PTY／人工輔助）
tests/fixtures/                    # 合成來源包／惡意 tar／工具（不含真實 secret）
```

**測試單位結構（符合 `POL-TEST` R4–R6）**：根 `tests/` 下三個 Hub 測試單位與 `projects/probe/tests/` 下兩個測試單位，各自擁有獨立 private `package.json` 並於名稱明示 `unit`/`integration`/`platform`（不將整合測試藏於名為 unit 的套件）；不使用 npm workspaces；純邏輯與檔案／程序測試嚴格分離。

### 12.2 模組介面與責任邊界

| 模組／介面 | 輸入 → 輸出與核心責任 |
|---|---|
| `parse(argv, catalog)` | 原 argv → `HubCommand` 或 `Delegation{prefix, args}`；`args` slice 保真，無 IO。 |
| `resolve(catalog, selector, entryVersion, active)` | 驗證後 catalog → 固定 descriptor；不查工具安裝狀態。 |
| `trustTuple(descriptor)` | 公開欄位 → deterministic token；`ConsentStore` 僅記錄信任，不作安裝帳本。 |
| `acquire(descriptor, consent, home)` | 固定來源 → `VerifiedEntry{root, manifest, inventory, digest}`；未驗證絕不回傳。 |
| `publish(VerifiedEntry, lock)` | 同 filesystem staging → 不可變 entry 與 `active`；失敗不動舊 `active`。 |
| `launch(VerifiedEntry, args, context)` | 原 cwd/env/stdio → `ToolResult{exitCode, signal}`；不解讀工具業務。 |
| `queryStatus(entry, capability)` | 公開 status JSON → `StatusObservation`；無入口不下載。 |
| `ConfigStore` / `ConsentStore` | schema 驗證與原子讀寫；禁止讀寫工具狀態。 |
| `clean(inventory, leases)` | 明確 ownership → 逐檔刪除／保留報告；絕不掃除未知內容。 |
| `NpmManager.plan` / `apply` | 經驗證全域安裝 → 精確計畫／npm 執行結果；不管理任何工具。 |

Hub 內部模組與工具完全隔離，唯一公開跨界僅為版本化 schema、manifest 與 CLI argv/stdio。首版不抽取 Shared 套件（尚無兩個須共同演進的實際消費者；測試 fixture 獨立實作小型契約，避免共用 Hub 內部掩蓋契約缺陷）。

### 12.3 實作順序（確認核准後才執行）

1. **治理與契約**：完成 owner 裁決、Policy／ADR 對齊；建立 schema 與 fixtures，先驗合法／非法資料、prefix、tuple 與旗標規則；建立 `package.json` 與 Node 24 gate。
2. **公開範例 `probe`**：實作直接 CLI、資料與輕量計畫，獨立完成測試與打包（未經確認前不加入真實第三方工具）。
3. **發現與原樣委派**：實作 catalog、`help`/`list`/`info`/`which`、runtime 解析、原樣 `spawn` 與退出碼／env／cwd／stdio 保真，並以內附 `probe` 包真實走完整取得流程。
4. **安全取得與維護**：實作 `release`/`git`/`local-dev` adapters、hash、安全解包、鎖與原子切換、第三方同意與撤銷、`cache clean`、`status`、`config`、`doctor`。
5. **自我管理與發行**：實作 npm 所有權驗證／helper、隔離更新與卸載測試、`pack` 白名單、雙 bin、`npx` 與公開 registry release gate。
6. **平台與交付**：執行平台矩陣、人工 TTY／取消驗收、失敗注入、直接與委派等價比對及工具獨立副本驗證；每個可交付段落皆跑 Gate A 並留驗證紀錄，最後辦理採納與文件更新。

此順序為本次完整交付之步驟，不代表另開第二階段或延後首版安全測試。若實作過程發現規格不足，須先修訂本稿並確認受影響裁決，不得先偏離再補文件。

---

## 13. 測試、驗收與驗證紀錄

### 13.1 自動化測試設計

| 測試單位 | 涵蓋情境與須證明之行為 |
|---|---|
| `hub-cli-unit` | parser 原 argv、前綴唯一／重疊／保留字、便利動詞映射、無名 install 拒絕、旗標邊界與 `--`；schema／SRI／tuple 正規化／撤銷／狀態 `unknown`／錯誤來源純函式（零真實檔案、程序或網路）。 |
| `hub-cli-integration`（基本取得） | temp home、本機 `bundled` 資產（含 `--offline` 無快取離線解包、路徑邊界與 `integrity` 驗證）、本機受控 HTTPS server、固定 git fixture；下載錯誤、hash mismatch、`prepare` 失敗、manifest 失配；同意前零程序執行與零狀態寫入；結束後僅留本次 owned 檔案。 |
| `hub-cli-integration`（安全防線） | `../`、絕對／UNC／drive／ADS、link、junction、大小寫與 Unicode 碰撞、PAX path、高解壓量 tar bomb、超限、重複 JSON key；全數於寫出邊界前拒絕，並以邊界外 sentinel 檔案證明未被竄改。 |
| `hub-cli-integration`（復原與鎖定） | 下載／解包／`prepare`／rename／active replace 各失敗點注入；crash 後 staging 回收；雙程序同時取得或與 `clean` 對撞；舊 `active` 仍可執行；已改檔案與未知後代保留；使用中 lease 不被刪除。 |
| `hub-cli-integration`（信任與撤銷） | 首次互動拒絕／同意；非 TTY 缺 token 回 `4`；`--yes` 不可替代；錯 token 拒絕；同 tuple 沿用，版本／hash／來源／publisher／`prepare` 變動重問；已撤銷項目即使命中快取亦禁止執行。 |
| `hub-cli-integration`（相依授權） | 獨立 fixture 計畫含一般＋系統步驟；一般 `--yes` 或缺 system token 皆零副作用；過期或前提改變拒絕；僅精確兩重授權後由工具套用；Hub 不排序依賴。 |
| `hub-cli-integration`（原樣轉遞） | 直接與委派比對空字串、空白、引號、尾端反斜線、Unicode、換行、`--`、`--help`、`--json`、shell metachar；原 cwd 與合成 env 值一致；stdout/stderr bytes 與 `0/1/2/4/7/42/255` 退出碼保真。 |
| `hub-cli-integration`（狀態查詢） | 工具直接初始化後 Hub `status` 可正確觀測；無快取入口回 `unknown` 且不下載；無能力／逾時／格式錯誤／非零退出皆回 `unknown`，不誤報 `not-installed`。 |
| `hub-cli-integration`（npm 自我管理） | 本機受控 registry 與隔離 prefix：pack 安裝雙 bin、`npx` 正式套件、`self-update` 精確包、`self-uninstall` 保留 home 與 sentinel；未知管理器、`npm link`、陌生包內後代與 shim 衝突一律拒絕；絕不碰開發者真實 global prefix。 |
| `probe-unit` | dispatcher、`exit` 範圍、JSON `echo`、設定型別、計畫摘要與過期判斷（純邏輯）。 |
| `probe-integration` | marker／設定原子寫入與取消不寫、直接與解壓入口一致、`update` 未安裝拒絕、`uninstall` 保留設定與陌生檔案、獨立副本打包與執行。 |
| `hub-cli-platform` | 真實 PTY／console 下 readline `configure`、`Ctrl+C`/`SIGTERM` 等待與訊號轉交、前景 CLI 不遺留、工具長期服務不誤殺；Windows 不退回 cmd shell；各平台留存證據。 |

**跨平台測試原則**：外層呼叫採各 shell 正確 quoting，先記「Hub 收到的 argv」再比對工具收到值；Windows 與 POSIX 皆納入含空白與繁體中文的 Node 路徑與 cache/home 路徑；於 cwd 放置假 `node`/`npm.cmd`/`git` 驗證不被相對路徑或 PATH shadow 劫持；機密測試只用合成值，證明絕不寫入 config、trust、cache 或 Hub 紀錄。

### 13.2 首版驗收矩陣（A01–A15）

| ID | 驗收步驟與情境 | 預期結果 |
|---|---|---|
| **A01** | 隔離環境 npm 安裝 Hub，執行 `saintber`/`sai --version`、`npx saintber --version` | 雙 bin 同版、一次性正式套件可用；發行文件只有正式 `npx` 用法。 |
| **A02** | 分別以 Node 24 與不支援 major 啟動 | 24 可執行；不支援版本於任何寫入前報前提錯誤，不安裝 Node。 |
| **A03** | `list`、`list --include-samples`、`probe ping` | 預設隱藏 sample；明示可見 `kind`/`origin`；直接委派輸出 `pong`。 |
| **A04** | `probe` 的 `install`/`configure`/`run`/`status`/`config`/`doctor` 直接及經 Hub 執行 | R3 完整、共享同份狀態；Hub `config` 不碰 `probe` 設定。 |
| **A05** | 所有 Hub 動詞、無名便利動詞、保留字衝突、工具新子命令 | 語法符合 §3，工具可自主新增子命令；`upgrade` 只映射 `update`。 |
| **A06** | `echo`/`exit`/stdio/cwd/env/取消跨平台測試 | argv、bytes、正常退出數值保真；訊號／TTY 依已驗證平台行為，不泛稱完全相同。 |
| **A07** | 非法 catalog／manifest、浮動 ref、缺 hash、錯 manifest、偽官方分類 | 全部拒絕，零未驗證程式執行。 |
| **A08** | 第三方首次與變更 tuple、非互動、撤銷、cache 命中 | 提示風險並須精確同意；`--yes` 不繞過，撤銷阻擋所有路由。 |
| **A09** | 工具計畫含系統相依，分別以普通 yes 與兩重授權測試 | 缺獨立授權完全不套用；精確授權後工具自行處理，Hub 不管依賴圖。 |
| **A10** | Hub `config get/set/list`、工具 `config`、`NO_COLOR`/`--json`/`--dry-run` | 設定隔離、typed validation；`--dry-run` 無副作用；JSON 無污染且帶 `source`。 |
| **A11** | 惡意 tar／git tree／junction／路徑碰撞 | 邊界外 sentinel 原樣未動；無執行或逃逸寫入。 |
| **A12** | 雙程序競爭、各失敗點注入、`clean` 遇陌生後代或活躍工具 | 舊 `active` 保留；失敗可重試；不刪陌生或使用中內容。 |
| **A13** | npm `self-update`/`self-uninstall` 與不受管來源 | 只變更經驗證 Hub；資料與工具保留；未知來源明確拒絕，不自提權。 |
| **A14** | `probe` 獨立副本與 `pack` 清單檢查 | 不依賴父 repo，無 Hub 治理或代理設定外洩；`bundled` 資產與實際 hash 及 `manifest/self-files.json` 相符。 |
| **A15** | `bundled` 離線解包與完整性驗證（`--offline` 無快取執行 `probe ping`，及篡改資產／路徑逃逸負向測試） | 無網路下自 Hub `assets/` 驗證路徑與 SHA-256 後安全解包並回 `pong`；篡改雜湊、越界路徑或非 `first-party` 宣告 `bundled` 一律拒絕（`5`）。 |

### 13.3 Gate 門檻、驗證紀錄與採納流程（本次尚未執行產品測試）

- **Gate A（實作每段必過，符合 `POL-DOD-001` R3）**：各具相依之單位執行 `npm ci`；並執行完整建置、契約與雙單元測試命令：
  1. `npm run build`（語法／schema／資產／`manifest/self-files.json` 與包內容可重現檢查，不得因無編譯步驟而跳過）
  2. `npm run test:hub-unit`（`node --test tests/hub-cli-unit/*.test.mjs`）
  3. `npm run test:probe-unit`（`node --test projects/probe/tests/probe-unit/*.test.mjs`）（或以 `npm test` 一次涵蓋上述兩組單元測試）
  4. `npm run check:contracts`
  整合測試（`npm run test:integration`、`npm run test:probe-integration`）依 `POL-TEST` 採具名、條件式驗證（CI 必跑雙單元測試；Windows/Linux 整合與平台結果作為發行 gate，可由記錄之本機環境提供）。
- **Gate B（人工實機驗證）**：於 Windows PowerShell/`cmd` 與 Linux PTY 人工實測雙 bin、互動精靈確認／取消、第三方提示／拒絕、`Ctrl+C`、npm 失敗復原指引（Expected 依 A01–A15）；Linux arm64 另留實機或對應 runner 證據。公開 npm 名稱與發佈權限由 owner 回報；本次文件工作不執行公開發佈。
- **驗證紀錄（`verification.md`）**：實作後於本 topic 的 `verification.md` 記錄變更 ID、範圍、baseline、環境／runtime、命令與結果、Gate B 步驟／expected／actual、Docs Consistency、偏離與核准來源及最終狀態。Gate A 失敗為 `Not Done`；缺 Gate B 回報為 `Blocked: Manual Verification`；兩者完成且紀錄完整才為 `Done`。
- **採納與封存（流程 A）**：驗證完成後依 `POL-SPEC-001` R9a，以實作起始重新記錄的 baseline 核對目標規格與索引，手動建立 `hub-cli` 有效規格（含穩定 requirement ID 與 Change Log，Archive 指向本 topic）及 `probe` 工具規格（本稿 A 編號僅作候選追蹤，非已採納 ID），先暫存驗證再安全套用。更新實際架構／手冊／`CHANGELOG.md` 後，執行 `saintber-archive` 標為已發行並留下發行紀錄；流程 A 提案留原處，不搬入 `archive/changes`，不執行只接受 Spec Kit 工作包的 `adopt` 腳本；提交另須使用者授權。

---

## 14. 待拍板事項、風險與下一階段

### 14.1 八組裁決與方案 A 拍板狀態（2026-12-18 owner `saintber` 已核准）

| 裁決項 | 已拍板決議內容 | 狀態 |
|---|---|---|
| **C1** | P1–P3：`which`／無 `?`、旗標作用域（含 `--dev-workspace`）、Hub 錯誤碼與 JSON 邊界 | **已拍板**（2026-12-18，採建議預設） |
| **C2** | P4：精確 tuple 變更重審與 `--accept-source` 非互動同意 | **已拍板**（2026-12-18，採建議預設） |
| **C3** | E1 便利動詞（`install`/`upgrade`/`uninstall` 拒絕省略工具名、`upgrade`→`update`）、`statusJson: 1` 選用能力與 R5 查詢 stdio 例外切分 | **已拍板**（2026-12-18，採建議預設） |
| **C4** | `probe` 完整 `install`/`configure`/`run`、獨立專案與 `bundled` 發行 | **已拍板**（2026-12-18，採建議預設＋方案 A） |
| **C5** | 內嵌 catalog（含 `bundled` 獨立來源類型、`native` 按平台 `artifacts` 與版本層 `requires`）、git `treeIntegrity`／結構化 `prepare`、npm home／self 管理（含 `node_modules/` 屬 R11 邊界例外）、首版平台矩陣與 POSIX `detached: false`（含單獨 PID `SIGINT`/`SIGHUP` 限制） | **已拍板**（2026-12-18，採建議預設＋方案 A） |
| **C6** | 系統相依計畫摘要獨立授權（含 `install`/`update` 皆支援 `--plan`/`--apply-plan`）、`POL-INVOKE-001` 修訂文字與新增 ADR 範圍 | **已拍板**（2026-12-18，採建議預設） |
| **C7** | E9 保留字清單、前綴命名與衝突拒收規則，以及首版入口僅支援 `node`/`native`（拒絕 PowerShell / `.cmd` / `.bat` bootstrap wrapper） | **已拍板**（2026-12-18，採建議預設） |
| **C8** | E10 撤銷僅靠新版 Hub catalog（接受離線舊版無法得知最新撤銷）；發佈前提：根目錄 `LICENSE` 採用 **MIT** 授權並建立該檔；E12 `saintber` npm 名稱／權限為外部發佈前驗證 gate | **已拍板**（2026-12-18，採 **MIT** 授權） |
| **方案 A** | 將 `bundled` 升格為獨立 `source.type`（限 `first-party`，必填 `asset`/`integrity`/`manifestPath`，無 `url`），移除 `release.bundledAsset`，與 `release` 並存 | **已拍板**（2026-12-18） |

### 14.2 外部前提、技術風險與參考來源

- **外部前提與實機風險**：E12 的 npm 套件名稱與發佈權限屬外部未驗證前提，不可由本稿核准代替；Node 24 對應 `npm-cli.js` 實際路徑行為、Windows 自我替換 sharing lock、POSIX/Windows 訊號行為，皆須原型與實機驗證。若實機無法達成保證，須先修設計與範圍並回報 owner，絕不降低測試門檻後宣稱符合。
- **外部技術參考（2026-12-17 查閱）**：
  - [npm package.json 文件](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/)：說明 `bin` 與 `engines`（本稿仍強制執行期 Node gate）。
  - [Node child_process 文件](https://nodejs.org/api/child_process.html)：記載 Windows batch 需 shell 的限制，故本設計選擇拒絕 `.cmd`/`.bat`、改用 Node／原生入口（註：本次未能取得 Node 24 專屬文件頁，不將較新版本文件視為 Node 24 實機驗證）。
  - [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)：發佈前供應鏈設定參考（實際帳號與 runner 待驗證）。
  - 以上外部文件僅供參考，不替代本專案治理或首版驗收。

### 14.3 下一階段

**同步受影響 Policy（`POL-INVOKE-001` 等）與新增 ADR → 建立根目錄 MIT `LICENSE` → 依本稿執行流程 A 實作與驗證（並於發佈前完成 E12 `saintber` 名稱與權限確認）**。本次文件修訂到交付為止。

---

## 15. 本次文件驗證紀錄

- **變更 ID／範圍**：`hub-cli-design`，僅新增與重寫本檔，來源 `intent.md` r2 維持唯讀。
- **初稿驗證（SD1，2026-12-17）**：Windows workspace；核對必要章節、D1–D8、P1–P4、E1–E13、指定 Policy R 條文與 A01–A14 均完整覆蓋；9 個本地文件連結均存在；所有 JSON 區塊皆可解析；未出現短名 `npx` 一次性用法；`intent.md`、`POL-INVOKE-001`、憲章、`workspace.json`、`catalog/index.json` 寫入前後 SHA-256 一致。純 Markdown 文件未執行產品建置與產品測試。
- **獨立審閱修訂（r3，Gemini，2026-12-18）**：依 Claude 獨立審閱意見完成 6 項 Blocker（B1–B6）與 8 項 Minor（M1–M8）修訂：POSIX 改 `detached: false`、補齊 ADR 受影響快照章節、補齊 §14 拍板清單至 C1–C8（含 E1/E9/E10/入口限制/`LICENSE` 前提）、切分 `status` 單工具人讀原樣委派與結構化查詢模式、Gate A 明列 `hub-cli-unit` 與 `probe-unit` 雙測試命令、改以建置期 `manifest/self-files.json` 與 npm 邊界取代未定義依賴 inventory；並同步補齊 `--dev-workspace`、純委派 `--entry-version` 一次性語意、`native` 按平台 `artifacts`、版本層 `requires`、`info` 語法統一、R3/R5/R9 既有條文句義保留、`update --plan` 支援及 `git`/`npm-cli.js` 安全解析預設規則。全部 JSON 區塊、本地連結、Mermaid 圖與無短名 `npx` 用法檢查均重新驗證通過。
- **拍板定案修訂（r5，Gemini，2026-12-18）**：記錄使用者於 2026-12-18 正式拍板 C1–C7 採建議預設、C8 採用 MIT 授權及方案 A（`source.type: "bundled"` 獨立類型，限 `first-party`、無 `url`，移除 `release.bundledAsset`）；同步更新文件狀態、§5.2 範例、§6.2/§6.4 schema 與 tuple、§7.1 `bundled` 離線取得分支、§10.3 `build` 打包順序、§11.1 R9 草案、§12.1 檔案樹、§13 驗收項（新增 A15）與 §14.1 裁決狀態。全部 JSON 區塊、本地連結、Mermaid 圖與無短名 `npx` 用法檢查均重新驗證通過。
- **Gate B**：設計審閱與 owner 裁決已完成；產品層級 Gate B 人工實機驗證將於實作階段執行。
- **Docs Consistency**：完整保留 `intent.md`、現行 Policy 與歷史快照（Policy 與 ADR 將於下一階段同步寫入）；未宣稱任何尚未實作的功能，無假來源 commit。
- **最終狀態**：**已拍板（r5，準備進入流程 A 實作）**；產品尚未實作，不宣稱產品 Done。

---

## 設計修訂記錄

- **2026-12-17（SD1 / Codex）**：依 `saintber-design`、`intent.md` r2 與本次明確指示建立本稿。採 `reuse`、流程 A；收斂 P1–P4／E1–E13，記錄技術／資料／安全／測試與治理候選變更。需求來源 `pending`（未提交），不以 baseline HEAD 代替。
- **2026-12-18（技術文件重寫 / Gemini，r2）**：在零資訊遺漏、零技術失真的原則下重寫排版與語句，增設「一頁看懂（TL;DR）」、兩張架構／流程 Mermaid 圖與 CLI 使用範例，提升人類閱讀脈絡與重點辨識度；修正 `package.json` 範例中 `--testtests/` 缺少空白之筆誤；維持所有草稿標記、待拍板項目與治理邊界不變。
- **2026-12-18（審閱意見修訂 / Gemini，r3）**：依 Claude 獨立審閱（NEEDS REVISION）逐項修正 6 個 Blocker（B1 POSIX `detached: false`、B2 ADR 受影響快照章節補齊、B3 §14 拍板清單補齊 C7–C8、B4 `status` 人讀原樣委派 vs. 結構化查詢切分、B5 Gate A 涵蓋 `probe-unit`、B6 `manifest/self-files.json` 取代未定義依賴 inventory）與 8 個 Minor（`--dev-workspace`、純委派 `--entry-version` 一次性生效、`native` 按平台 `artifacts`、版本層 `requires`、`info` 旗標位置統一、R3/R5/R9 保留句義、`update --plan` 支援、`git`/`npm-cli.js` 未設 `runtimePaths` 安全解析規則）。
- **2026-12-18（複審精修 / Gemini，r4）**：依 Claude r3 複審意見完成 5 項精準修正（R1 §7.1 `optional switch active` 條件對齊一次性 `--entry-version`、R2 §8.2 `manifest/self-files.json` 自我排除與 `build` 須於 `probe` tgz 打包放入後執行、R3 §11.2 修正 `§7.1` 命令形狀／歸回 `§7.2`&`§7.6` 並補 `§14.1–§14.2`、R4 §10.2 `probe update` 補 `--plan`/`--apply-plan`、R5 §11.1 R9 補回「入口 runtime 與工具本體 runtime 分開」）與 4 項收尾補強（單獨 PID `SIGINT`/`SIGHUP` 限制、`node_modules/` 為 R11 邊界例外、`status` 單工具參數透傳規則、C8 選定根目錄 `LICENSE` 授權類型）。
- **2026-12-18（拍板定案 / Gemini，r5）**：依使用者拍板決議（C1–C7 採建議預設、C8 採用 MIT 授權、方案 A `source.type: "bundled"` 獨立化並移除 `release.bundledAsset`）更新文件狀態為「已拍板（r5，準備進入流程 A 實作；尚未實作）」，並同步更新 §5.2、§6.2、§6.4、§7.1、§10.3（含 `assets/` 放入後先跑 `build` 順序）、§11.1 R9、§12.1、§13（新增 A15）與 §14。

---

## 轉換紀錄

尚無轉換。本次建立設計稿不是承接 change，也沒有建立正式 Intent、有效規格或發行紀錄；只於本稿記來源 `intent.md` r2，依使用者指示不回填 `intent.md`。真正轉換時才依流程追加日期、範圍、對應 change／topic、目前位置、真實來源 commit 與備註。
