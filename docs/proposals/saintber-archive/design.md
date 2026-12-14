# saintber-archive 設計（採納與封存階段的技能）

- 狀態：已實作（r9；已通過 SD2 獨立複驗 PASS，待收尾／提交與後續治理採納）
- owner：Hub（saintber）
- 目前決策：使用者已裁決（經 PM 轉述，2026-10-16）：
  1. 發行語意：archive 時 intent／design 至少標為「已採納／已發行」＝**實作完成的定版**；不是語意版本號、不是 release 號、不等同轉換或凍結。
  2. 部分實作：**逐範圍標記**；只標已實作並採納的範圍，其餘保持原狀並列出，不宣稱整份已發行。
  3. 形式：納入 saintber 系列（與 `saintber-intent`、`saintber-design` 同級、成為工作流一部分），**不限 Spec Kit**；以需求稿或設計稿直接實作（A 流程）也能 archive。
  4. 偏離提醒：實作若違背原設計稿、或有不在設計稿的內容，須提醒使用者（列引用與選項）。
  5. 完成後補說明文件。
  6. （2026-10-16 裁決）D1 **直接更名**：`speckit-hub-archive` 更名並移入 saintber 系列，不採包裝；D2 新增「部分已發行」狀態；D3 接受 §6.1 發行紀錄格式；D4 交付唯讀 `check.mjs`；D5 B 流程 archive 後來源稿改為「已實作（結案）」；D6 舊稿不補。
  7. D7=O1：adopt／context 留在 Spec Kit 擴充；共用 lib 正本在 `tooling/lifecycle/lib/`，以 `sync.mjs` 複製到兩個來源樹並以測試比對一致（§2.3）。
  8. D8：同意移除 Hub 與 forge-explorer（claude／codex）的舊 `speckit-hub-archive` 入口，不留別名；先安裝新技能並驗證，實作前先保存安裝狀態與 `.registry`。
- 本次範圍：本設計稿（技能行為、狀態標記格式、與既有指令關係、偏離偵測分工、安裝、測試、不做事項）。
- 實作與驗證狀態（2026-12-14 更新）：本設計範圍已實作並通過全套自動化測試與 SD2 獨立複驗 **PASS**（詳見 [verification.md](../saintber-archive-delivery/verification.md)），目前待收尾／提交；未獨立驗證項目與已知限制見驗證紀錄。**ADR-0006 仍是 Proposed，不因本技能存在而生效。**

## 1. 問題與定位

目前「採納與封存」階段只有兩種做法：B 流程用 `speckit-hub-adopt`／`archive`（只處理 `specs/<NNN-name>/`），A 流程完全手動（POL-SPEC-001 R9a，proposal 標「已實作（結案）」）。缺口：

- A 流程沒有輔助，結案時容易漏記驗證、baseline、範圍、提交。
- 兩種流程「封存」的語意不一致：B 把工作包搬走，A 只改一行狀態。
- 部分實作與「實作偏離設計」沒有任何機制提醒；`已實作（結案）` 是整份語意，無法表達「只完成一部分」。
- 需求分析稿與設計稿在實作完成後，沒有統一的「這個範圍已定版」標記。

定位：`saintber-archive` 是**階段級技能**（採納與封存），讀檔判斷、由代理執行，與 `saintber-intent`／`saintber-design` 同級。機械性、可驗證、有破壞風險的部分（搬移工作包、Manifest）**不重寫**，繼續由 `speckit-hub-archive` 腳本負責。

## 2. 與既有 speckit-hub-archive／adopt 的關係：直接更名（D1 已裁決）

### 2.1 更名範圍

`speckit-hub-archive` **更名為 `saintber-archive`**，成為 saintber 技能系列的一員（與 `saintber-intent`、`saintber-design` 同級，正本在 `tooling/skills/saintber-archive/`），**不是**包裝、也不保留 `speckit-hub-archive` 作為別名入口（避免兩個入口、兩份說明）。archive 不再只服務 Spec Kit：A 流程（稿件）原生支援；B 流程的工作包搬移沿用原腳本邏輯，腳本隨技能搬移。

### 2.2 更名影響面（已查證的引用；`.specify/extensions/hub`、`.claude/skills`、`.agents/skills` 是**產生物**，不手改）

| 位置 | 現況 | 更名後 |
|---|---|---|
| `tooling/speckit/extension/extension.yml` | 註冊 `speckit.hub.context/adopt/archive` 三個指令 | 移除 `speckit.hub.archive`；`description` 同步（不再含 archive） |
| `commands/speckit.hub.archive.md`、`scripts/archive.mjs`、`tests/archive.integration.test.mjs` | archive 的指令說明、腳本、測試 | 移到 `tooling/skills/saintber-archive/`（`SKILL.md`、`scripts/`、測試）；用 `git mv` 保留歷史 |
| `tooling/speckit/install.mjs`（第 97 行） | 檢查 `context/adopt/archive` 三個技能存在 | 改檢查 context／adopt；archive 由技能安裝器負責 |
| Hub 與 forge-explorer 的 `.specify/extensions/hub/`、`.specify/extensions/.registry`、`.claude/skills/speckit-hub-archive`、`.agents/skills/speckit-hub-archive` | 已安裝副本與註冊 | 重新安裝後 archive 指令從擴充消失；**舊入口 `speckit-hub-archive` 需移除**（§2.4，破壞性，需使用者同意） |
| 文件：`AGENTS.md`、`development-workflows.md`、`speckit-workflow.md`、`speckit-extension-design.md`、`specs/001-stage1-speckit-extension/plan.md`、`saintber-design/README.md` | 引用 `speckit-hub-archive` | 現行文件更新；`specs/001-…` 與已結案提案內的歷史引用**不改寫**（§9），在導覽處加註更名 |
| 既有的腳本測試（單元 20、整合 68，共 88 項的記錄；archive 整合測試與 `hardening` 中相關案例） | 在 `tooling/speckit/extension/tests/` | archive 相關案例隨腳本搬移並改路徑；adopt、context 測試留原處；搬移後以測試清單逐項比對，不以總數推論沒有遺失 |
| 舊封存（`archive/changes/*/archive.md`，含 Manifest 與 Metadata-Digest） | 由舊腳本寫入 | **格式與驗證邏輯不變**（搬移不改 `archive.md` 格式），舊封存繼續通過驗證；本稿不新增 `archive.md` 欄位，因此無需新的相容策略 |

**相依**：`archive.mjs` 目前 import `adopt.mjs` 的 `readWorkPackage`／`AdoptError` 與共用的 `lib/*`（project、git、requirements、markdown、safety）。更名後腳本與 adopt 分屬不同安裝單位，共用程式碼的家取決於 §2.3 的選項。

**上游命名限制（已查證，2026-10-16，唯讀）**：依本機已安裝的 Spec Kit 1.1.0 原始碼 `specify_cli/extensions/__init__.py`：
- 第 72 行 `EXTENSION_COMMAND_NAME_PATTERN = ^speckit\.([a-z0-9-]+)\.([a-z0-9-]+)$`；第 484 行驗證 manifest 的每個指令名必須符合。
- 不符合時先嘗試自動修正成 `speckit.<ext>.<cmd>`（只給警告並改名註冊，第 485–493 行），修正不了就拋 `ValidationError`。
- 因此**正式 command name** 不能是 `saintber-archive`；放入 `name` 會被改名成 `speckit.hub.*` 或安裝失敗。
- 同檔第 500 行起，`aliases` **沒有** pattern 限制（程式註解：為相容社群擴充而刻意自由格式），技術上可以註冊非 `speckit.*` 的別名。**本設計不採用 alias，是 D1／D8 的決策（不留雙入口、不留相容別名、技能不依賴 Spec Kit），不是上游全面禁止。**
- **結論**：以 `saintber-archive` 為入口名，採自有安裝器（與 `saintber-intent`／`saintber-design` 相同），不經 `extension.yml`；這與「archive 不限 Spec Kit」一致。
- 同檔另有擴充 ID 不得與核心指令名衝突的檢查（第 1105 行附近），與本設計無關，但 `hub` 擴充 ID 保持不變。
- 查證範圍：讀原始碼，未執行安裝、未改任何檔。上游升級後規則可能改變，實作前以 `specify` 的當時版本重新確認（版本固定見 `tooling/speckit/UPSTREAM_VERSION`）。

### 2.3 adopt 的去向（D7 已裁決：O1）

| 選項 | 內容 | 優點 | 缺點／破壞性 |
|---|---|---|---|
| **O1（已裁決）** 留在擴充 | `speckit-hub-adopt` 與 `context` 不動，仍是 B 專用；archive 搬出後，`saintber-archive` 的 B 流程需能使用 `adoptionState` 等共用邏輯 | 影響最小；adopt 依賴 Spec Kit 的嚴格 Delta 格式，與「不限 Spec Kit」的訴求無關；A 流程沒有 adopt 對應物（R9a 手動） | 共用程式碼要處理：①把 `lib/*`、`readWorkPackage`、`adoptionState` 抽到 `tooling/lifecycle/lib/`，兩邊安裝器各複製同一份並以測試比對一致（建議）；②archive 自行複製所需檔案（重複、易偏離） |
| O2 一併更名 `saintber-adopt` | adopt 也搬到 saintber 系列，與 archive 並列為第二個技能 | 「採納與封存」兩技能同系列，命名一致 | 兩個技能共用同一份嚴格 Delta 解析，仍只服務 B；使用者沒有明確要求；多一輪搬移、測試、安裝與文件變更；adopt 入口與文件同樣要換名（破壞性） |
| O3 併成一個技能 | `saintber-archive` 涵蓋採納與封存，內含 adopt 腳本；hub 擴充只剩 context | 單一入口；與「採納與封存」階段對齊 | 技能責任變大；adopt 寫有效規格的拒絕／回復風險與 A 流程的輕量標記混在一起，提示詞過長；`speckit-hub-adopt` 同樣要移除 |

**採用 O1 的理由**：使用者只明確要求 archive；archive 必須擺脫 Spec Kit，adopt 不必。若日後 A 流程需要採納輔助，另開 change。O2／O3 保留為已評估但未採用的方案。

**共用 lib 的做法（已裁決）**：
- **共用清單（以 import 圖查證，非推測）**：`archive.mjs` 實際 import `lib/project`、`git`、`requirements`、`markdown`、`safety`，以及 `adopt.mjs` 的 `readWorkPackage`、`AdoptError`。`adopt.mjs` 另 import `lib/spec-index.mjs`，archive **不使用**。因此：
  - **共用（正本放 `tooling/lifecycle/lib/`）**：`git.mjs`、`markdown.mjs`、`requirements.mjs`、`safety.mjs`、`project.mjs`（B 用的既有 resolver，需 `.specify`）、以及從 `adopt.mjs` 拆出的 `workpackage.mjs`（`readWorkPackage`、`AdoptError` 與 `adoptionState` 所需部分）。
  - **adopt 專用（留在擴充，不進共用）**：`spec-index.mjs`（寫有效規格索引，只有 adopt 需要）。
  - **archive 新增（只在 saintber-archive）**：`target.mjs`（A 的目標解析，§8.1）。
- **組裝方式（不直接寫已安裝的 `.specify` 產生物）**：`tooling/speckit/install.mjs` 目前把 `tooling/speckit/extension/`（L65）直接交給 `specify extension add --dev`，因此該目錄必須**本身自足**。作法：
  1. 正本在 `tooling/lifecycle/lib/`；以 `node tooling/lifecycle/sync.mjs` 把共用清單複製到兩個**來源樹**：`tooling/speckit/extension/scripts/lib/`（hub 擴充用）與 `tooling/skills/saintber-archive/scripts/lib/`（技能用）。這兩處是**受版本控制的來源**，不是 `.specify/`、`.claude/`、`.agents/` 的安裝產生物，也不由安裝器臨時組裝。
  2. `sync.mjs --check`（唯讀）與測試比對：三處的**檔案集合與內容**逐位元組相同，缺檔、多檔或內容不同即失敗；任何手改副本都會被發現。輸出檔名清單：`git.mjs`、`markdown.mjs`、`requirements.mjs`、`safety.mjs`、`project.mjs`、`workpackage.mjs`。**單一正本、共用清單比對**：只比對這份共用清單；adopt 專用的 `spec-index.mjs`（只在擴充來源樹）與 archive 專用的 `target.mjs`（只在技能來源樹）**不要求三個目錄全等**，各自只需存在於所屬單位。
  2a. source tree 測試能 import 不代表**獨立安裝後**能 import；因此另有隔離測試（§11）：只裝其中一邊也能載入、呼叫。
  3. `install.mjs` 維持原樣交出擴充目錄（只改 L97 的檢查數量）；`saintber-archive/install.mjs` 把 `scripts/` 與 `lib/` 納入受管雜湊安裝到入口旁。
  - 取捨：多兩份受版本控制的副本，換得 install.mjs 與既有測試（直接從 `tooling/speckit/extension/scripts` 跑）不需改成「先組裝再測」；替代方案是安裝時組裝到暫存目錄再交給 specify，測試與安裝多一個步驟與失敗點，且 `--dev` 安裝是複製或連結尚未驗證（見 speckit-extension-design §11），不建議。
- 現況：`archive.mjs` 對 `adopt.mjs` 的 import（`readWorkPackage`、`AdoptError`）先拆到共用 `workpackage.mjs`，`adopt.mjs` 也改從那裡 import；搬移時**只改 import 路徑與檔案位置，不改行為**，並以既有 archive／hardening／adopt 測試證明。
- 取捨：安裝時多一份複製與一致性測試；換得兩個安裝單位互不依賴，且沒有「某專案裝了 archive 卻缺 adopt 檔案」的相依問題。

### 2.4 遷移與破壞性影響（D8：使用者已同意）

1. 移除已安裝的 `speckit-hub-archive` 入口（Hub 與 forge-explorer 的 claude／codex）；正在使用舊指令的 worktree，舊指令會消失——說明文件與遷移狀態須標註「更名為 `saintber-archive`，需重新安裝」。
2. 安裝順序：先安裝 `saintber-archive` 並驗證可用，再重裝 hub 擴充移除舊入口，避免中間沒有 archive 可用。
3. 回復：舊入口是產生物，可由舊版 extension 原始碼重新產生；**實作前先保存**目前的安裝狀態（Hub 與 forge-explorer 的 `.specify/extensions/hub/`、`.specify/extensions/.registry`、兩代理的 `speckit-hub-archive` 入口檔與 `.specify/integration.json`），放到不會被安裝流程清掉的位置（例如暫存目錄，路徑記入驗證紀錄），再執行移除。
   - 目前 `.registry` 的 `registered_commands`（codex、claude）各含 `speckit.hub.context／adopt／archive`；移除後應只剩 context、adopt，以安裝後的 `.registry` 與技能目錄核對。
4. 不留相容別名；說明文件與錯誤訊息都用新名稱。
5. 技能本身不依賴 Spec Kit：B 流程的腳本由 `saintber-archive` 自己攜帶。**沒有 `.specify/` 的專案：只有需求本就確認走 A（沒有工作包、直接開發）時才走 A；使用者明確指定 B（給了 change 或工作包）卻缺 `.specify/` 或 `specs/<NNN-name>/` 時，停止並回報，不靜默改當 A。**

## 3. 輸入與判斷

自然語言為主，可帶 `project=`、`topic=`、`change=`、`scope=`（要標記的範圍）。先確認專案與適用治理（與 saintber-intent 同；指定不存在就停止，不退回 Hub）。

判斷結果（沿用 `saintber-intent` 的四態詞彙風格，避免新詞）：

| 結果 | 條件 | 動作 |
|---|---|---|
| `archive-A` | **需求本就確認為 A**（沒有工作包、使用者指示或稿件記載為直接開發）；有 proposal（`<topic>.md` 或 `<topic>/{intent,design}.md`）與驗證紀錄 | A 流程（§4） |
| `archive-B` | 有 `specs/<NNN-name>/` 工作包（且目標專案有自己的 `.specify/`），或使用者**明確指定** B（change／工作包） | B 流程（§5）。指定 B 但缺 `.specify/`、缺 `specs/`（且沒有可續做的封存，§5.1）時 → **停止並回報**，不降級為 A |
| `partial` | 範圍只有部分已實作並驗證 | 逐範圍標記（§6），其餘保留 |
| `needs-clarification` | 專案、topic、change、範圍、驗證依據、轉換紀錄與實際不符或不明；稿件已是結案狀態 | 回報證據與問題，不寫入 |

前置核對（兩流程共通，讀檔判斷，順序同開發流程 §11.3）：各角色主稿狀態與轉換紀錄 → 判斷**目的**（已發行，或撤回／被取代）→ 依目的的門檻核對：

| 目的 | 門檻 |
|---|---|
| **已發行**（A 整份或部分；B `adopted`） | 驗證紀錄（`verification.md` 或 proposal「驗證紀錄」）存在且結論為完成；`baseline-commit` 有記錄；實際提交或 `pending`。**沒有驗證紀錄就不 archive**（回報缺口，不代寫驗證結論）；偏離檢查（§8）適用 |
| **撤回／被取代**（B `cancelled`／`superseded`；A 的已撤回） | **豁免**實作完成、驗證與 baseline 門檻（POL-SPEC-001 R4／R6：取消或被取代的工作包直接封存、不採納）。仍須：目標與狀態明確、使用者確認原因；B 須沒有任何有效規格已記錄本 change（腳本 `STATUS_CONFLICT`）。不做偏離檢查、不標「已發行」，只依 §7 標「已撤回」並記原因與位置（見 §6.3） |

**續做識別**（B 腳本成功後稿件標記中斷，或 A 採納完成後標記中斷）：不是重新判斷，而是核對既有證據補缺，細節見 §5.1。`needs-clarification` 的「稿件已是結案狀態」僅指「已有涵蓋本次範圍的完整發行紀錄、且狀態已結案」（見 §9），**不**含「工作包已封存但來源稿尚未標記」。

## 4. A 流程（直接開發）行為

1. 前置核對（§3）；列出要標記的稿件：intent、design 或合併稿，各自獨立判斷（兩者是不同角色，可只標其中一份）。
2. **偏離檢查**（§8）。有偏離就在步驟 3 前停下，列出引用與選項，等使用者選擇。
3. **先採納、後標記**：影響有效規格時，提示並**引導**依 R9a 手動更新有效規格與 Change Log（Archive 欄填稿件路徑）；技能**不自行改有效規格**（避免繞過基線檢查）。**採納未完成、基線衝突或被拒絕時，停止，稿件狀態與發行紀錄都不改**（不留下「已發行」但有效規格未更新的錯誤狀態）。沒有影響就寫「不影響有效規格」，直接進入步驟 4。
4. 標記（§6）：確認採納已完成（有效規格 Change Log 有對應列）後，才在稿件標頭加／改狀態、在末尾追加「發行紀錄」一列（「有效規格」欄指向該採納）。
   - **冪等**：追加前先檢查是否已有相同「已發行範圍＋對應 change／實作」的列，有就不重複追加，只補缺的狀態或註記。
   - **中斷續做**：步驟 3 已完成但步驟 4 未完成（有效規格 Change Log 已有指向本稿的列、稿件仍未標記），重跑時視為續做，直接做步驟 4；`check.mjs` 回報此狀態為 `resumable`。
5. 稿件**留在 `docs/proposals/` 原處**，不搬移（與現行 §4.2 一致，不新增 `archive/changes/` 規則）。
6. 回報；不 stage／commit。

## 5. B 流程（Spec Kit 工作包）行為

**來源稿與正式輸入**：「來源稿」＝早期的 `docs/proposals/` 需求分析／設計稿（轉換紀錄所在處）。**正式輸入**（`docs/intent/<NNN-name>/`，選用）屬於該 change，封存時被腳本搬進 `archive/changes/<NNN-name>/inputs/`，之後唯讀、受 Manifest 保護：**不標發行、不追加紀錄**；預設也不在封存前寫入，發行事實記在來源稿與封存的 `archive.md`。若使用者要求正式輸入也留發行資訊，只能在封存**之前**由使用者另行決定寫入（隨封存進 Manifest）。

**順序**：①判斷目的（`adopted`／`cancelled`／`superseded`）→ ②依目的的前置核對 → ③採納（僅 `adopted`）→ ④封存腳本 → ⑤來源稿補記。各步依目的分支如下：

| 步驟 | `adopted`（已發行） | `cancelled`／`superseded`（撤回／被取代） |
|---|---|---|
| ② 前置核對 | 驗證完成、baseline、偏離檢查（§8，含 §8.4 的工作包 Delta 硬邊界） | **豁免**驗證、baseline、偏離檢查（§3）；只確認沒有有效規格已記錄本 change（腳本 `STATUS_CONFLICT`） |
| ③ 採納 | **先判斷是否已採納**：以唯讀 `adoptionState` 檢查；已採納（每個 capability 的 Change Log 有本 change 的列、Delta 與內容快照一致）→ **跳過採納、直接封存**，不再 adopt（重跑 adopt 會因它自己的採納修改觸發 baseline 拒絕）；未採納 → 由 `speckit-hub-adopt`（O1，§2.3）完成採納；`adoptionState` 不一致（採納後工作包被改）→ 停止回報，不自行重採納 | **不採納**、不動有效規格 |
| ④ 封存腳本 | `--status adopted` | `--status cancelled` 或 `superseded` |
| ⑤ 來源稿補記 | 追加發行紀錄列、改狀態（D5／部分已發行）、章節註記、連結改指封存位置 | **不追加發行列**：依 §6.3 分流——整份只由本 change 承接才改「已撤回」；混合來源只在追加的「撤回／取消紀錄」記被取消範圍、位置、原因，不改整份狀態、不抹除部分發行；轉換列只更新「目前位置」，其餘舊欄與備註不改；被取代時在該紀錄連到取代者 |

**沒有來源稿是合法情況**：B 的探索與正式 Intent 都是選用（開發流程 §5.2），change 可能只有使用者指示、完全沒有早期 proposal／intent／design。確認來源**確實只有使用者指示、無稿**（工作包 spec 的來源記載為使用者指示，且各稿轉換紀錄沒有對應本 change 的列）時：**跳過步驟 ⑤ 的稿件標記並完成**，回報「無來源稿，未標記」；發行事實仍留在封存的 `archive.md`。這與「**應有來源稿但缺失或互相矛盾**」（工作包 spec 或轉換紀錄指向某稿，但該稿不存在、不一致或多份未指定）不同，後者才 `needs-clarification`。

腳本回錯誤就停止、如實回報，不手動改有效規格繞過。技能不 stage／commit。腳本只清 `feature.json`，**不更新稿件**；稿件標記不寫進腳本，維持腳本的確定性與既有測試範圍。

### 5.1 中斷後續做與冪等（B）

腳本成功與稿件更新是兩段，中間可能中斷（腳本不更新稿件，也不知道稿件）。重跑時 `specs/<NNN-name>/` 已不存在，因此不能以工作包判斷，改用**證據**。

**來源稿如何辨識（不改 `archive.md` 格式）**：`archive.md` 實際只記 `specs/<change>/` → `work/`、`docs/intent/<change>/` → `inputs/`（`archive.mjs` 第 187–192 行），**沒有 `docs/proposals/` 路徑**，也不新增。來源稿改以下列**既有**證據找出，三者需互相一致：
1. 封存內 `work/spec.md`（與有的話 `inputs/intent.md`）的來源連結／metadata（Spec Kit 工作包與正式輸入照規範記錄來源稿）；
2. 各候選稿「轉換紀錄」中「對應 change＝本 change」的列；
3. 使用者在本次指示中明指的稿件（可補足前兩者，不可覆蓋矛盾）。

分流：**有正面證據顯示沒有來源稿**（工作包 spec 來源記載為使用者指示，且各稿轉換紀錄無對應列）**或使用者確認沒有來源稿**，兩者擇一即足夠，**不要求兩者都有、不一律重問使用者** → 無來源稿，跳過標記（§5）；**有指向卻找不到、找到多份未被使用者指定、或互相矛盾** → `needs-clarification`，不寫入、不猜。只是「搜尋沒找到」不足以斷定無來源稿，須有上述正面證據，或使用者確認。

| 觀察 | 判斷 | 動作 |
|---|---|---|
| `archive/changes/<NNN-name>/` 存在且完整性驗證通過（見下方「唯讀驗證介面」）、`specs/<NNN-name>/` 不存在 | 封存已完成 | 不再呼叫封存腳本；進入稿件補記 |
| 來源稿的發行紀錄**沒有**「對應 change＝本 change」且範圍涵蓋的列 | 補記未完成 | 續做：追加一列、改狀態、補章節註記與連結 |
| 發行紀錄已有該 change 與範圍的列，但狀態、章節註記或連結缺漏 | 部分補記 | 只補缺項，**不追加重複列、不改既有列的日期** |
| 發行紀錄、狀態與連結齊全 | 已完成 | 回報已完成（安全重試），不寫入 |
| 封存完整性驗證失敗（缺檔、內容被改、metadata 被改），或 `specs/` 與封存同時存在 | 封存層不一致 | 沿用腳本的錯誤碼（`TARGET_DIFFERS`、`TARGET_INCOMPLETE`、`SOURCE_NOT_REMOVED` 等）如實回報，技能不處理、不修改封存 |
| 多份來源稿只寫了一部分（例如 intent 已標、design 未標） | 部分補記（各角色各自判斷） | 只補未標的那份；已標的不重複，回報完成與未完成項 |

**冪等鍵**是「對應 change ID＋來源角色＋已發行範圍」；追加前一定先查，A 的步驟 4 同理。續做時偏離檢查**不重跑**，以首次執行時的結論（使用者當時的選擇記在發行紀錄備註）為準；若沒有紀錄可證明當時已檢查，續做前先補做偏離檢查。`撤回／被取代` 的續做同理，只補狀態與「目前位置」。遇部分寫入或他人改動：停止受影響檔案，報告完成與未完成項，不宣稱整體成功。

**唯讀驗證介面（不呼叫會寫入的 `archive()`）**：`verifyArchive` 目前是 `archive.mjs` 的**未 export 內部函式**（第 154 行）。搬移時於腳本中新增**純讀取的具名匯出** `verifyArchiveReadonly(target, { change, status })`（內部直接用同一實作，只讀 `archive.md`、`work/`、`inputs/`、不建暫存、不寫、不刪），`check.mjs` 只能呼叫它與 `adoptionState`（同為唯讀）；**不得**呼叫 `archive()`。測試：此匯出與 `archive()` 內部驗證結果逐案一致，且呼叫後目標與來源目錄 SHA 不變。

## 6. 狀態標記格式（D2、D3 已裁決）

### 6.1 發行紀錄

在稿件末尾，緊接「轉換紀錄」之後，新增「發行紀錄」表（append-only，**每次標記追加一列**，不改舊列）：

```markdown
## 發行紀錄

| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |
|---|---|---|---|---|---|---|
| 2026-10-20 | 「§3 佇列上限」「§4 重試」 | `002-retry-limit`（封存 `archive/changes/002-retry-limit/`） | `specs/…/verification.md`（已封存後為 `archive/…/work/verification.md`） | `a1b2c3d` → `pending（未提交）` | `ai-queue`：REQ-AIQ-002 | |

### 尚未發行（本次標記時）
- 「§5 通知」：未實作；保持草稿
```

欄位規則：
- **已發行範圍**：`整份`，或可被找到原文的章節標題／需求項目／能力名；與「轉換紀錄」的範圍欄一致寫法。
- **發行 commit**：不得由技能提交；未提交寫 `pending（未提交）`，提交後補真正包含該內容的 commit（沿用 §11.1 的補證據規則，不重寫已記錄的事實）。
- 無有效規格影響寫「不影響有效規格」。
- 日期用標記當日；不使用版本號。

### 6.2 標頭狀態與逐範圍標記

標頭「狀態」行沿用 §2 詞彙，並做以下對應（見 §7）：

- 整份已發行 → `已實作（結案）`（既有詞，不新增；發行紀錄是證據）。
- **部分已發行** → 新增狀態 `部分已發行（見發行紀錄）`（D2 已裁決）；其餘範圍保持原狀態，未發行範圍仍可演進。全部範圍陸續發行完成時，改為 `已實作（結案）`。
- 稿件內被標記的章節：在章節標題下加一行註記 `> 已發行：<日期>，見「發行紀錄」第 N 列`（與 §11.2 對已轉換段落加註的寫法對稱）。不改章節內容。

### 6.3 撤回／被取代的標記

撤回或被取代**不是發行**：不追加「發行紀錄」列。依來源稿**被本 change 承接的範圍**分流：

| 情況 | 處理 |
|---|---|
| **整份**來源稿都只由本 change 承接，且沒有任何已發行範圍、其他活動 change 承接的範圍 | 稿件狀態改為 `已撤回`（§2 既有詞），原因與日期記在「撤回／取消紀錄」（不改轉換列備註） |
| **混合**：來源稿已有部分已發行範圍，或有其他活動 change／未承接範圍 | **不改整份狀態**；**保留原轉換列的其他欄與備註不改**（開發流程 §11.1：轉換紀錄只允許更新「目前位置」與補來源 commit，舊轉換事實不改）；轉換列只更新「目前位置」為封存位置。被取消範圍的日期、原因與範圍記在**另行追加的「撤回／取消紀錄」**（與「發行紀錄」同為稿末追加表，欄位：日期、被取消範圍、對應 change、原因、封存位置），並在被取消範圍的章節加註（例如 `> 已取消：<日期>，change <NNN-name>，見「撤回／取消紀錄」`）。**已發行範圍與其他活動範圍保持原狀態**，不得抹除部分發行；僅在**整份確實撤回**（使用者確認所有範圍都不再進行）時才改全稿狀態 |

兩者都：B 的「轉換紀錄」**只更新「目前位置」欄**為 `archive/changes/<NNN-name>/`（§11.1 允許），其餘舊欄與備註不改；日期、原因、範圍一律記在追加的「撤回／取消紀錄」，被取代時在該紀錄連到取代它的 change 或稿件。整份撤回時同樣如此（狀態改「已撤回」，原因仍記在該紀錄，不改轉換列備註）。

```markdown
## 撤回／取消紀錄

| 日期 | 被取消範圍 | 對應 change | 原因 | 封存位置 | 取代者 |
|---|---|---|---|---|---|
| 2026-10-22 | 「§5 通知」 | `006-notify` | 需求取消 | `archive/changes/006-notify/` | — |
```

此表與「發行紀錄」一樣只追加、不改舊列；冪等鍵為「對應 change＋被取消範圍」（續做時不重複追加）。

### 6.4 「已發行」與其他語意的界線（寫入技能與手冊）

| | 已發行（本技能） | 轉換 | 凍結 | 版本號 |
|---|---|---|---|---|
| 意義 | 該範圍**實作完成並驗證**的定版 | 範圍交給某 change 承接 | 範圍不得由原稿改需求 | 無此制度 |
| 觸發 | archive 時 | 建立／承接 change 時 | 承接時 | — |
| 關係 | 發行的範圍通常已被轉換（B）或由 A 直接實作（無轉換）；**發行不自動產生轉換列，也不補寫轉換事實** | | 發行後該範圍也不再改寫（見 §9） | 不引入 |

## 7. 與現有狀態的對應（§2）

> **新狀態對其他技能的影響（⑩）**：`saintber-intent`、`saintber-design` 的 SKILL.md 目前只認識既有狀態與轉換紀錄，會把「已實作（結案）」視為不改寫、但**不認識「部分已發行」與發行紀錄**，後續編輯可能覆寫已發行範圍。因此實作時必須**同步修改兩個技能的讀檔指引**（不改其他行為）：先核對狀態與**發行紀錄**；已發行範圍視為定版，不改寫其內容、不新增與之衝突的需求，需變更時依 §9 另開 topic 或 change；未發行範圍照常修訂；發行紀錄與章節註記不當成現行需求。`saintber-archive` 讀兩者但只改發行相關標記，且遵守兩者對角色界線的規定（intent 稿只由需求分析角色改、設計稿由方案探索角色改——archive 只追加發行紀錄與狀態，不改正文）。
>
> 這兩份技能的修改是**實作範圍**（§14），也要在驗收情境（§11）涵蓋：對已發行範圍嘗試修訂 → 被擋並建議另開；對未發行範圍修訂 → 正常；兩技能的安裝器測試與 `install.test.mjs` 的受管雜湊需隨之更新。

| §2 現有狀態 | 與 archive 的關係 |
|---|---|
| 草稿／審閱中／已確認 | archive 前的狀態；「已確認」可作實作基準 |
| 實作中 | 實作進行中；部分實作時可保持，同時有「部分已發行」的範圍 |
| 已實作（結案） | = 整份已發行；archive 後設定 |
| 已轉為 change `<NNN-name>` | 轉換狀態（承接，非完成）；**B 流程 archive 後狀態從此變為「已實作（結案）」並保留「對應 change」**（D5 已裁決）。轉換紀錄本身不改（只更新「目前位置」欄，§11.1 已允許） |
| 已撤回（整份） | cancelled／superseded 對應；archive 不標「已發行」，只記封存位置與原因 |
| （新）部分已發行 | D2 已裁決新增。需同步修改開發流程 §2 的狀態列與所有列舉狀態的說明；「已實作（結案）」語意不變 |

## 8. 偏離偵測：機械與語意分工（對應裁決 4）

### 8.1 機械檢查（確定性、唯讀；交付 `scripts/check.mjs`，D4 已裁決）

| 檢查 | 輸出 |
|---|---|
| 稿件存在、角色與位置合法、未同時有合併稿與目錄主稿 | 通過／問題 |
| 稿件是否已整份結案：以**發行紀錄是否涵蓋全部範圍**加狀態判定，而非只看狀態字（§9） | 已結案（拒絕再標記）／可標記（含部分已發行未發行範圍、已轉為 change 的首次發行） |
| 續做狀態：A 的有效規格 Change Log 已有指向本稿的列、B 的 `archive/changes/<NNN-name>/` 通過完整性且無 `specs/`，但來源稿缺發行列、狀態或註記；以「change ID＋範圍」為冪等鍵（§4、§5.1） | `resumable`（列出缺項）／`complete`／`inconsistent` |
| 撤回／被取代：不做驗證與 baseline 檢查（§3 豁免），只確認沒有有效規格記錄本 change | 通過／`STATUS_CONFLICT` |
| `baseline-commit` 存在且為真實 commit；變更清單納入**已提交（baseline..HEAD）、staged、unstaged、untracked**，限定本專案與本次目標範圍 | 變更檔清單（只列事實，不宣稱機械辨識「他人」或「本次」） |
| 驗證紀錄存在、有結論 | 通過／缺 |
| 設計稿「範圍／產出路徑」中提到的路徑是否存在；變更檔清單中**未被設計稿任何路徑／目錄提及**的檔案（候選「設計外內容」） | 清單（只是候選，不判斷對錯） |
| 有效規格 baseline 檢查（沿用 adopt 的 `baselineCheck` 邏輯，只讀；它只回報「有任何修改」） | 列出變更事實；是否為本次採納或他人修改，由證據（Change Log 列、採納紀錄）與使用者判斷，不由機械下結論 |
| B：呼叫封存腳本新增的**唯讀匯出** `adoptionState` 與 `verifyArchiveReadonly`（§5.1），不呼叫 `archive()` | 通過／問題 |

機械檢查**只提供事實與候選清單**，不下「是否違背」的結論。

#### 8.1.1 目標解析（A 與 B 分開）

`scripts/check.mjs` **不能直接使用既有 `resolveProject`**：它強制要求 `.specify/`（`project.mjs` 第 85–97 行），A 流程沒有 `.specify`。因此新增 `lib/target.mjs` 的 `resolveTarget`：

| 模式 | 解析方式 |
|---|---|
| **B**（`--change <NNN-name>` 或偵測到 `specs/<NNN-name>/`） | 呼叫既有 `resolveProject`（需 `.specify/`；報錯就停止，不退回 Hub，與 AGENTS.md 一致） |
| **A**（`--proposal <路徑|topic>`） | 從 `--root`（預設 cwd）向上找專案根：優先 `workspace.json` 登錄的專案（`--project <id>` 指定時依登錄，指定不存在就報錯），否則找含 `AGENTS.md`＋`docs/` 的目錄；**不要求 `.specify/`**，也不退回 Hub。路徑必須在專案內並套用既有 `safety.mjs` 的越界與 symlink／junction 檢查 |

#### 8.1.2 CLI 與輸出的最小契約

```text
node check.mjs (--proposal <topic|路徑> | --change <NNN-name>) [--purpose released|withdrawn] [--root <dir>] [--project <id>] [--json]
```

- **唯讀**：不寫檔、不 stage／commit、不呼叫 adopt 或封存。
- `--json` 輸出 `{ ok, mode: "A"|"B", target, purpose, state, problems[], candidates[], resumable?: { missing[] } }`；`state` 取 `ready`／`resumable`／`complete`／`closed`／`needs-clarification`。
- **結束碼**：0 = 可進行（`ready`、`resumable`、`complete`）；2 = 已知拒絕或需釐清（`closed`、`needs-clarification`、檢查未通過），訊息含 `error` 代碼與 `message`（沿用 archive 腳本的 `{ok:false,error,message}` 形狀）；其他非 0 為未預期錯誤。
- `candidates`（設計外檔案候選）只是清單，不影響結束碼。

### 8.2 語意檢查（代理讀檔，必須附引用）

代理讀設計稿「本次範圍／驗收方式／技術方案」對照實際變更與驗證，找兩類：

- **違背原設計**：實作行為與設計稿明確描述不同（引用設計稿章節或原文＋實作位置 `file:line`）。
- **設計外內容**：實作有而設計稿沒有（含 §8.1 候選清單中確實是新增行為的項目；排除純測試、格式、重構等不改行為者，並說明排除理由）。

### 8.3 提醒格式與選項

每項偏離列：①設計稿引用、②實作引用、③影響（行為／範圍／驗收）。選項（每項由使用者擇一，代理不自行決定）：

| 選項 | 說明 | 限制 |
|---|---|---|
| a. 更新設計稿 | 把實際作法寫回設計（設計先於實作的補救） | 僅限**未結案**稿；原本已確認設計的變更要註明為事後補記與日期，不假裝先於實作 |
| b. 修正實作 | 改回設計 | 回到實作階段，不 archive |
| c. 不納入本次發行 | 該範圍／項目不標已發行，列入「尚未發行」並記偏離 | 對應部分實作（§6） |
| d. 另開 topic／change | 設計外內容獨立成新 topic，連回本稿 | |

**使用者未回答不是同意**；偏離未決時，只能做不受影響範圍的標記，其餘 `needs-clarification`。

### 8.4 「部分」的兩種情況（不可混用 c／d）

| 情況 | 判斷 | 處理 |
|---|---|---|
| **來源稿只完成一部分，但本 change（工作包）全部 Done、已採納** | 工作包 Delta 全數有驗證、`adoptionState` 通過；來源稿其他範圍只是**尚未被本 change 承接** | 可 archive 本 change（`adopted`）；來源稿只對**本 change 承接的範圍**追加發行列，其餘列「尚未發行」並維持原狀態（部分已發行）。選項 c／d 適用於**設計外的偏離或來源稿未承接範圍** |
| **工作包本身尚有未驗證／未完成的 Delta** | 驗證結論缺、某 capability 的 Delta 未完成，或 `adoptionState` 不通過 | **不能**用 c／d「只記未發行」就把整包 `adopted`：未完成的 Delta 屬於 change 本身，archive 的 `adopted` 要求採納與工作包一致（POL-SPEC-001 R5、R6）。處置只有：完成並驗證（回到實作）、把未完成部分**從工作包移出**（另開 change，並修改工作包 Delta 後重新驗證與 adopt）、或整包 `cancelled`／`superseded`。技能停止並回報，不替使用者選 |

**B 的硬邊界（POL-SPEC-001 R5、憲章原則 VI、POL-DOD R6a）**：本工作包**擬採納的 Delta 必須全部驗證通過**，且與採納內容一致；「部分已發行」只描述**來源稿的已完成子集**，不降低工作包門檻。有排除項時，先回工作包調整基準、範圍與必要驗證，再採納。「另開議題」本身**不使未批准的偏離合法**：偏離仍在本次交付或 Delta 內時，不能靠追加待辦解除停止採納。**A 的每個標記子範圍**同樣須有對應的完整驗證與採納證據（§4 步驟 3）。

驗收：來源稿有未完成的其他章節、但本 change 完成 → 可部分發行；工作包含 Not Done 的 Delta → 不得 `adopted` 封存。

機械檢查（§8.1）以工作包驗證結論與 `adoptionState` 區分這兩種情況；兩者無法分辨時 `needs-clarification`。

## 9. 不改已凍結歷史

- **「已結案」的判定要看發行紀錄，而不只看狀態字**：
  - **已轉為 change（尚未發行）**的來源稿，是活動中的轉換狀態，不是已結案；archive 是它的**首次發行**，可以追加發行紀錄、改狀態（D5）、加章節註記、更新「目前位置」。**被承接並凍結的範圍內容仍不改寫**，只做上述 metadata 與追加。
  - **部分已發行**的稿件仍可再追加：只能追加**尚未發行**範圍的列；已發行範圍的列不改。
  - **已整份結案**（狀態為已實作／已撤回，且發行紀錄已涵蓋全部範圍，或明確標撤回）：不再追加發行列、不改內容；只允許 §2 的 metadata（導覽、連結、目前位置），以及補證據（例如補 `pending` 的 commit，依 §6.1，不改日期與範圍）。
  - 舊的已結案稿沒有發行紀錄時視為已整份結案（D6，不補）。
- 已被 change 承接並凍結的範圍：不因標記而修改其內容。
- `archive/changes/<NNN-name>/` 內容永遠不由技能修改（封存只由腳本寫入且 Manifest 保護）。
- 標記是**追加**行為：發行紀錄只增列；錯誤更正用新一列的備註說明，不改舊列。
- 已封存的舊 change（無 Manifest 者）不補標記，回報 `needs-clarification`。舊的 A 結案稿（只寫「已實作（結案）」、無發行紀錄）**不補、不強制**（D6 已裁決），僅新結案使用發行紀錄。

## 10. 安裝器與檔案

- 正本：`tooling/skills/saintber-archive/{SKILL.md,README.md,install.mjs,install.test.mjs,scripts/}`；`scripts/` 含 `check.mjs`（§8.1，唯讀）、由 `archive.mjs` 搬來的封存腳本及其測試，以及共用的 `lib/*`（正本與同步見 §2.3；另有 archive 專用的 `lib/target.mjs`，§8.1.1）。
- 安裝器沿用 `saintber-intent/install.mjs` 模式：三入口（`.agents/skills`、`.claude/skills`、`.gemini/commands`）、`installation.json`、LF 雜湊、本地修改拒絕覆蓋、symlink／junction 拒絕、Gemini 模板不安全字元拒絕。獨立安裝，與 intent／design 共存互不影響。
- **不依賴 Spec Kit**；安裝器不修改 `speckit-*` 與 `speckit.hub.*`。
- 腳本隨技能安裝到入口旁的 `scripts/` 並納入受管雜湊（手改會被安裝器拒絕覆蓋）。Gemini 沒有 Spec Kit 指令，其入口只保證 A 流程與 `check.mjs`；B 流程只保證 Claude／Codex 的工作包情境，與現有「Gemini 沒有 speckit 指令」一致。
- 沒有 `.specify/` 的專案：`check.mjs` 的 A 解析不要求它（§8.1.1）；**B 不可用，明確指定 B 就停止回報，不靜默當 A**，也不在該專案執行 Spec Kit 相關步驟、不往上解析到 Hub（遵守 AGENTS.md）。只有需求本就確認為 A 才走 A。

## 11. 測試與驗收

自動化：
- 安裝器測試（比照 intent 14 項）：三入口一致、重複安裝冪等、升級保留／拒絕本地修改、非法目標與登錄、link 邊界、與 intent／design 共存、CRLF。
- 搬移相容：舊腳本的 archive 整合與 hardening 相關案例搬移後**全數通過**，以搬移前後的測試清單逐項比對；舊封存（含 Manifest）仍通過驗證；舊入口移除後 hub 擴充安裝檢查（context／adopt）仍通過。
- 共用 lib 一致性：`sync.mjs --check` 在 CI／測試中比對正本與兩個來源樹；adopt 專用的 `spec-index.mjs` 不得出現在共用清單。
- A 無 `.specify/` 的目標解析（§8.1.1）與 B 沿用 `resolveProject`；兩者的越界／symlink 案例；**無 `.specify/` 的 Tool 位於 Hub 內**（不得向上誤選 Hub、不建立 `.specify/`）與 **standalone A** 各一。
- 取消／被取代：無 verification、未 Done 的 `cancelled`／`superseded` 工作包仍按腳本規則封存，來源只記已撤回與位置，不新增發行列。
- B 續做：腳本成功後第一次來源寫入失敗、只更新一份來源稿後中斷、已存在同一發行列、封存被竄改、重跑時 `specs/` 不存在、來源稿辨識不明。
- 首次 `adopted` 的已整份轉換來源可記一次新發行 metadata；舊結案稿仍拒絕補標；封存 `inputs/`／Manifest 不變。
- **獨立安裝**：只有 saintber-archive 安裝的 B fixture 可執行封存腳本（不回指 Hub checkout 或 adopt 安裝目錄）；只有 hub 擴充安裝可執行 context／adopt；兩者重裝不改對方。
- 搬移的 `hardening` 測試同時 import adopt／archive，**不整份移走**：按案例拆分，adopt／context 既有案例全數保留並可追蹤，只允許搬移與改 import。
- `sync.mjs --check` 不只比內容，也比檔案集合（缺檔、多檔）。
- `saintber-intent`／`saintber-design` 對已發行範圍的行為情境（§7 的 ⑩ 說明）。
- `check.mjs` 單元／整合測試：baseline 不存在、驗證紀錄缺、稿件已結案、設計外檔案候選、有效規格被他人改動、路徑越界。以暫存 git repo fixture 隔離。

行為驗收（技能是讀檔判斷，與部署測試分開記錄，沿用 saintber-intent 的作法）：
- 情境：A 整份發行；A 部分發行；A 有偏離（違背＋設計外）；A 稿件已結案（拒絕）；B 呼叫封存腳本成功／被拒；明確指定 B 但無 `.specify/` → 停止，不降級；取消無 verification（可封存、不標發行）；A 採納衝突（不標記）；B 封存後只更新一份來源稿即中斷（安全續做、不重複列）；工作包含 Not Done Delta（不可採納）；沒驗證紀錄（拒絕）；多稿（intent＋design）分別標記；使用者未回答偏離選項。
- Claude 隔離情境驗證；Codex／Gemini 沒有實機驗收就如實寫明，不宣稱。

**本輪必列的驗收清單**（缺一項不得宣稱交付完成）：

| # | 情境 | 預期 |
|---|---|---|
| V1 | 取消／被取代的工作包無 `verification.md`、未 Done | 依腳本規則封存；來源稿只標已撤回與位置，不新增發行列 |
| V2 | A：有效規格採納衝突（baseline 被他人修改）或採納被拒 | 停止；稿件狀態與發行紀錄都不變 |
| V3 | B：封存腳本成功後只更新一份來源稿就中斷 | 重跑安全續做：只補缺的那份，不重複發行列、不改既有日期，封存不被修改 |
| V4 | 工作包含 Not Done／未驗證的 Delta | 不得採納、不得 `adopted` 封存；技能停止回報（§8.4） |
| V5 | 獨立安裝：只裝 saintber-archive／只裝 hub 擴充 | 各自的 `scripts/`（含 `lib/`）可載入並執行；不回指 Hub checkout 或對方安裝目錄 |
| V6 | 明確指定 B 但無 `.specify/` | 停止回報；不當 A 靜默處理 |
| V7 | 來源稿「應有但缺失／互相矛盾」（§5.1） | `needs-clarification`，不寫入 |
| V8 | B：已先執行 `speckit-hub-adopt` 且 `adoptionState` 通過 | 直接封存，**不重 adopt**、不因自身採納修改觸發 baseline 拒絕；`adoptionState` 不一致則停止 |
| V9 | B：沒有任何來源稿（只有使用者指示，有正面證據或使用者確認） | 正常完成；跳過稿件標記並回報「無來源稿」；與 V7 區分 |
| V10 | 來源稿已部分發行，另一個 change 取消／被取代 | 只記被取消範圍、位置、原因；**整份狀態與已發行範圍不變**，不抹除部分發行；僅整份確實撤回才改全稿狀態 |

不宣稱：技能沒有機械狀態鎖；偏離偵測的語意部分不保證完整；部署測試通過不等於行為驗收。

## 12. 不做事項

- 不 stage／commit／push；發行 commit 由使用者提交後補。
- 不自行修改有效規格、治理文件、已結案稿件內容、`archive/changes/` 內容。
- 不改 `speckit-hub-adopt`／`context` 的行為與測試（O1）；archive 腳本只搬移與改路徑，不改行為；不手動改上游 `speckit-*` 與各專案的產生物。
- 不替使用者決定移除舊入口；破壞性遷移（§2.4）須同意後才執行。
- 不引入版本號／semver／release 號；不自動補轉換紀錄；不自動凍結。
- 不為了通過而改寫驗證結論；不替使用者選偏離處置。
- 不搬移 A 的 proposal；不新增 `archive/changes/` 對 A 的規則。

## 13. 裁決狀態

| 編號 | 問題 | 狀態 |
|---|---|---|
| D1 | archive 與既有 hub-archive 的關係 | 已裁決：直接更名（§2）；不採包裝 |
| D2 | 新增「部分已發行」狀態 | 已裁決：新增 |
| D3 | 發行紀錄格式 | 已裁決：接受 §6.1 |
| D4 | 唯讀 `check.mjs` | 已裁決：交付 |
| D5 | B archive 後來源稿改為「已實作（結案）」 | 已裁決：接受 |
| D6 | 舊結案稿不補發行紀錄 | 已裁決：接受 |
| D7 | adopt 的去向 | 已裁決：O1，adopt／context 留擴充；共用 lib 見 §2.3 |
| D8 | 移除舊入口、上游命名限制 | 已裁決：同意移除（不留別名；先裝新技能並驗證；先保存安裝狀態，§2.4）；上游命名已查證（§2.2）：正式 command name 限 `speckit.<ext>.<cmd>`，alias 不受限但本設計不採用；採自有安裝器 |

目前沒有待使用者裁決的項目；實作中發現新取捨再回報。

## 14. 後續文件同步（實作完成後；由實作／文件角色執行，本稿不改）

必須更新（現行文件）：
- `AGENTS.md`：Hub 擴充指令一節改為 `speckit-hub-context`、`speckit-hub-adopt`（O1）與 `saintber-archive`；移除 `speckit-hub-archive` 說明與其「只處理 `specs/`」限制，改寫為 A 稿件與 B 工作包皆適用。
- `tooling/skills/saintber-intent/SKILL.md`、`tooling/skills/saintber-design/SKILL.md`（及各自 README、安裝器測試與雜湊）：新增對「部分已發行」與發行紀錄的讀檔指引（§7）；兩者已安裝到 Hub 與 forge-explorer，需重新安裝。
- `docs/developer-guide/development-workflows.md`：§1 收尾列與「影響有效規格時」列；§2 狀態列新增「部分已發行」與發行紀錄說明；§4.2 步驟 6–7 與「不冒充自動化」提醒（原說 archive 不處理 proposal，需改）；§5.2 步驟 10–11；§9；§10.1「採納與封存」與 §10.2；§12 新增 `saintber-archive` 小節（與 §12.1、§12.5 同格式）、§12.2 工具對照、§12.3 順序、§12.4 現況。
- `docs/developer-guide/speckit-workflow.md`：archive 不再屬 Spec Kit 擴充；說明與 adopt 的銜接。
- `docs/developer-guide/intent-workflow.md`：「已發行」與修訂、轉換、凍結的界線，以及與快照的關係。
- `docs/proposals/speckit-extension-design.md` §9：加註 archive 已更名搬移並指向本設計（現行提案，可改）。
- `docs/README.md`、使用手冊、`docs/migration-status.md`、`tooling/skills/README.md`、`tooling/skills/saintber-design/README.md`（引用處）、`tooling/skills/saintber-archive/README.md`（新）。
- 交付驗證紀錄 `docs/proposals/saintber-archive-delivery/verification.md`（新）。

不改寫（歷史）：`specs/001-stage1-speckit-extension/` 與已結案提案中的 `speckit-hub-archive` 引用，只在導覽處註記更名。ADR-0006 仍是 Proposed，文件須註明技能存在不代表治理採納。

## 轉換紀錄

尚無轉換。

## 需求修訂記錄

| 日期 | 改了什麼 | 為什麼 | 依據 |
|---|---|---|---|
| 2026-10-16 | r9：§6.3 取消改記於追加的「撤回／取消紀錄」，轉換列只更新「目前位置」、不改舊備註（對齊開發流程 §11.1）；§5.1 無來源稿條件統一為「正面證據或使用者確認，擇一」 | 審閱意見 | SD2-1 ev-sd2-message-1792135678757 |
| 2026-10-16 | r8：補 SD2 最後核對的三個既有合法分支：已採納則直接封存不重 adopt（§5 ③）；B 無來源稿為合法、與「應有但缺失／矛盾」分流（§5、§5.1）；混合來源的取消不改整份狀態、不抹除部分發行（§6.3、§5 ⑤）；驗收 V8–V10 | 審閱意見 | SD2-1 ev-sd2-message-1792135525345 |
| 2026-10-16 | r7：回應 SD2 r5 複審剩餘項：「B 無 Spec Kit 降級」改為明確指定 B 就停止、不靜默當 A（§2.4、§3、§10、§11）；§11 新增必列驗收清單 V1–V7；共用清單比對與專用檔界線（§2.3）。§5.1 實際來源證據、唯讀 verify 匯出、取消分支已於 r6 處理 | 審閱意見 | SD2-1 ev-sd2-message-1792135393364 |
| 2026-10-16 | r6：回應 SD2 r4 複審：§5 各步依 status 分支（表格，取消豁免、不加發行列）；§5.1 來源稿改用封存 work/inputs 的來源 metadata＋各稿轉換紀錄＋使用者指示（不改 archive.md 格式，不使用不存在的 proposals 路徑）；新增 `verifyArchiveReadonly` 唯讀匯出；§8.4 補 R5 硬邊界；§8.1 baseline 事實清單（committed/staged/unstaged/untracked）；§11 補獨立安裝、取消、續做、hardening 拆分、檔案集合測試 | 審閱意見 | SD2-1 ev-sd2-message-1792135217660、review-sd2.md |
| 2026-10-16 | r5：整合 SD2 補充核對⑥–⑩：共用 lib 清單與來源樹同步（§2.3，adopt 專用 spec-index）；check.mjs 的 A／B 目標解析與 CLI／輸出契約（§8.1.1–2）；「來源稿」與正式輸入的界線及 B 順序（§5）；「部分」兩種情況（§8.4）；intent／design 技能需同步（§7、§14）；修復 §6 標題遺失 | 審閱意見 | SD2-1 ev-sd2-message-1792134947516 |
| 2026-10-16 | r4：回應 SD2 task-5 ①–⑤：A 改為先採納後標記並可續做（§4）；撤回／被取代豁免驗證門檻（§3、§6.4）；B 中斷續做與冪等鍵（§5.1）；§9 以發行紀錄判定「已結案」；§2.2 限縮上游命名結論並說明不用 alias 是 D1／D8 決策 | 審閱意見 | SD2-1 ev-sd2-message-1792134839255 |
| 2026-10-16 | r3：D7=O1、D8 已裁決寫入 §2.3／§2.4／§13；§2.2 寫入上游命名查證結論（必須走自有安裝器）；補共用 lib 做法與回復保存項目 |  使用者裁決與唯讀查證 | PM 轉述 task-4 rev2-sd1.md；上游 specify_cli 原始碼 |
| 2026-10-16 | r2：D1 由「包裝」改為「直接更名」（重寫 §2、新增影響面與遷移）；D2–D6 納入 §6–§9、§13；§10–§12、§14 同步；新增待裁決 D7（adopt 去向）、D8（上游命名查證） | 使用者裁決 | PM 轉述 task-3 rev1-sd1.md |
