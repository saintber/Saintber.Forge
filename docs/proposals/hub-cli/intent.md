# 共用安裝入口（Hub CLI）：需求分析

- 狀態：草稿，供使用者確認；不是實作基準或有效規格。
- Owner：Hub（workspace ID：hub；需求裁決者：saintber）。
- 階段：需求分析；本次只交付文件，不啟動 Spec Kit、不改程式、不改 Policy。
- 目前決策：Q1–Q7 為 2026-12-17 使用者對話的明確拍板，已完整收錄於 §3；PM／SA 未重新裁決。對話尚無可引用 commit，來源證據記為 pending；其餘待決項見 §8，尚未經使用者確認。
- 本次範圍：Hub CLI（套件／命令 `saintber`，短名 `sai`）的安裝通路、命令模型、首版驗證工具 `probe`、相依與第三方安全底線、設定分工；並列出 `POL-INVOKE-001` 需修訂的條文範圍。
- 尚未實作：Hub CLI 全部功能均未實作（`POL-INVOKE-001` 本身亦註明 CLI 尚未實作）；本稿不代表 npm 套件、`probe` 或任何命令已存在。
- 查閱時 HEAD：fdf41ac14e51fc9d8bc30caa792e71bcbc7e24a4（由本地 ref 讀取）。需求來源為 2026-12-17 使用者對話裁決（pending）；本稿尚未提交，不以 HEAD 代替來源證據。

## 1. 問題、目的與使用情境

已採納設計（§7–§9）描述了巢狀 CLI `saintber` 如何路由、委派工具並管理自身，但首版如何**被安裝**、如何**被驗證**、工具來源可否含第三方、相依如何處理、設定如何分工，仍有缺口，部分與快照決策 #10（先 git／release、穩定後再上 npm）相衝。使用者希望有一個**共用安裝入口**：一次安裝即可發現、安裝、升級、呼叫各工具，同時維持「Hub 不持有工具狀態、不當通用套件管理器」的邊界。

使用情境：

1. 開發者有 Node 24，執行 `npm install -g saintber` 後以 `saintber`／`sai` 列出並安裝工具。
2. 一次性使用：`npx saintber <cmd>`，不常駐。
3. 工具作者／Hub 維護者用官方範例工具 `probe` 驗證路由、參數、退出碼、設定轉遞等契約行為，而不需任何真實工具。
4. 使用者從官方清單安裝含第三方來源的工具，並清楚知道來源、版本與風險。
5. 使用者設定 Hub 自身行為（`sai config`）與設定某工具（`sai <tool> config|configure`），兩者不混淆。

以上為需求情境，未宣告命令已存在。

## 2. 主稿與治理核對

判斷：**new**。盤點 `docs/proposals/`（含 `intent-management`、`saintber-archive`、`common-config`、`task-team-*` 等），無同問題同範圍的活動主稿；`docs/intent/`、`specs/` 亦無承接此範圍的工作包。新問題可獨立驗收，建立本 topic。

- 適用 [Hub 憲章](../../../.specify/memory/constitution.md)原則 I（工具自主）、III（只透過公開契約）、V（Policy 具約束力、代理不得自行核准）、VI（設計先於實作）、VII；[Policy 索引](../../governance/policy/README.md)。ADR-0006／P1 仍為 Proposed，未因本稿採納。
- 基準（唯讀）：[採納時的設計](../../architecture/decisions/0001-attachments/design-2026-10-adopted.md) §7（命令形狀與契約）、§8（操作與狀態）、§9（bootstrap、Node、家目錄、alias、自我更新）、§17.1 #10（發佈通路）；[POL-INVOKE-001](../../governance/policy/invocation-contract.md)。
- **與基準的差異**：Q1 修訂 §17.1 #10（及 §9.1 對 git／release 先行的描述）；Q4–Q6 需修訂 POL-INVOKE-001（見 §7）。修訂前，已採納設計與 Policy 仍為現行有效依據，本稿不改寫它們（憲章原則 VI：先提案審查、owner 核准，再實作）。
- 與[共通組態讀取工具](../common-config/intent.md)的邊界：該稿為獨立草稿、尚未實作；本稿首版**不綁定**它（Q7）。

## 3. 已確定需求（使用者拍板）

編號 D 僅供草稿討論，不是有效規格 requirement ID。

### D1（Q1）安裝通路與前提

- 首版走 **npm**：常駐 `npm install -g saintber`；一次性 `npx saintber <cmd>`。
- 明列前提：**Node 24**（沿用已採納的最低版本與 major 清單管理，§9.2）。
- 修訂快照決策 #10（原「先 git／release，穩定後再上 npm」）。
- **後續、不進首版**：完全無 Node 環境的 bootstrap；`self-move`。

### D2（Q2）正式名與短名

- 正式套件名與命令名：`saintber`。
- 套件以雙 `bin` 同時提供 `saintber` 與短名別名 `sai`。
- 文件**不寫 `npx sai`**，避免撞到 npm 既有的 `sai@3.0.0`（一次性使用一律 `npx saintber`）。

### D3（Q3）首版驗證工具 `probe`

- 建立官方範例／診斷測試工具 `probe`，最小指令：`ping`（回 `pong`）、`echo`、`exit`（指定退出碼）、`status`、`configure`／`config`；可選 `doctor`。
- catalog 標記 `kind: "sample"`：預設 `sai list` **隱藏**，`--include-samples` 才顯示；但隨時可直接 `sai probe ping` 呼叫。
- 用途為驗證路由、參數原樣傳遞、退出碼、stdio、設定分工，不是對使用者的功能工具。
- **與 `POL-INVOKE-001` R3 的相容性尚未決定**：現行 R3 要求每個可操作工具至少提供 `install`、`configure`、`run`，且 `kind: "sample"` 不自動豁免。`probe` 是否完全遵守 R3（補齊最小 `install`／`run`），或需於 R3 增列 sample 例外，列為待釐清（§8 E13）並納入 §7 範圍評估；本稿不自行新增或豁免任何已批准命令。

### D4（Q4）相依管理

- 採「**工具自主檢查＋明示計畫＋同意後套用**」：工具先自行檢查前置需求，向使用者呈現將安裝／變更的計畫，經同意後才套用；**系統層相依另行授權**（不因一般同意而自動動系統）。
- Hub **不成為跨生態通用套件管理器**；catalog／manifest 的相依或準備清單**禁止嵌入任意 shell 字串**。
- 需修訂 `POL-INVOKE-001` R10（現行禁止的是「Hub 自動排序或安裝相依」；工具經使用者同意後自行套用的模型需明文對齊。**Hub 仍不得自動排序或安裝相依**，此邊界不因修訂而放寬；見 §7）。

### D5＋D6（Q5＋Q6）官方清單、第三方與環境變數

- 官方維護清單**可包含第三方**工具；環境變數維持**原樣繼承**（R5），搭配**信任來源**。
- 三條必守安全底線：
  1. 每筆標明 `first-party`／`third-party`，並在 `list`／`info` 顯示。
  2. `git` 來源**固定 commit**、`release` 附 **integrity hash**；**不接受**浮動 `latest`／branch。
  3. **首次安裝第三方**須明示來源、版本與「繼承環境變數與 stdio」的風險提示並經使用者同意；且**不得靜默更新**繞過此同意。

### D7（Q7）設定分工與 common-config 邊界

- `sai config get|set|list ...`：Hub **自身**設定。
- `sai <tool> config ...`：**原樣轉遞**給工具（Hub 不解讀）。
- `sai <tool> configure`：對應工具的**互動式設定精靈**。
- 首版**不綁定** `common-config`（獨立草稿、尚未實作）。

### D8 指令模型

分三層：

| 層 | 內容 |
|---|---|
| Hub 發現／維護動詞 | `help`／`--help`／`--version`、`list`、`info`、`doctor`、`self-update`／`self-uninstall`、`cache clean`；`completion` 為後續 |
| Hub 便利動詞 | `install`、`upgrade`、`uninstall`、`status`、`config` |
| 純委派 | `sai <tool> <subcommand> [args...]`，前綴之後原樣交給工具 |

- **保留工具退出碼**（原樣回傳）；Hub 自身錯誤在 stderr 加 `saintber:` 前綴（R5）。
- 便利動詞（`install` 等）與委派的關係（是否只是 `sai <tool> install` 的語法糖、無工具名時的語意）屬方案探索，見 §8。
- `which`、`?` 別名及 `--yes`、`--dry-run`、`--json`、`--non-interactive`、`NO_COLOR` 等旗標**尚未經使用者拍板**，列於 §8.1 待確認提議，不屬已確定需求。

## 4. 非目標與責任界線

- 首版不做：無 Node 環境 bootstrap、`self-move`、`completion`、`profile`／`alias` 的完整設計調整（沿用快照，是否保留 `alias` 因雙 `bin` 另議，見 §8）。
- Hub 不持有工具安裝狀態（R8）；Hub 不注入安裝範圍（R11）；Hub 不理解工具內部。
- Hub 不是通用套件管理器、不執行任意 shell 字串、不替系統層相依擅自授權。
- 不決定實作語言細節、套件內部結構、catalog 儲存／簽章格式；不建立獨立 Project。
- 本稿不修改 `POL-INVOKE-001`，亦不授權實作。

## 5. 相依與安全模型（需求層）

- 工具檢查、計畫呈現、同意後套用三步驟的責任歸工具；Hub 提供一致的呈現與同意流程的需求待設計（旗標行為見 §8.1 提議）。Hub 本身不自動排序或安裝相依（R10 邊界）。
- 系統相依（例如作業系統套件、需要提權的變更）需**獨立於一般同意**的授權；非互動模式下未明示授權時**不得**執行。一般性的同意旗標不得取代此獨立授權。
- 第三方信任模型為「官方維護清單＋來源標示＋固定版本／雜湊＋首次安裝明示同意」；環境變數與 stdio 原樣繼承的風險以提示方式揭露，不以過濾代替（維持 R5）。
- **不得以靜默更新繞過首次同意**（已批准原則）。版本或雜湊變更時是否強制重新確認，屬待確認提議（§8.1 P4）。

## 6. 驗收方向（未執行）

| 情境 | 應可觀察結果 |
|---|---|
| 安裝入口 | Node 24 環境下 `npm install -g saintber` 後可執行 `saintber`、`sai`；`npx saintber --version` 可用；文件不含 `npx sai` |
| 前提檢查 | Node 版本不符時明確報錯並列前提，不嘗試安裝 Node |
| `probe` 路由 | `sai probe ping` 回 `pong`；`echo` 原樣含空白／Unicode；`exit N` 保留退出碼 N；`status` 回報；`config`／`configure` 分別轉遞與互動 |
| sample 可見性 | 預設 `sai list` 不含 `probe`；`--include-samples` 含之；`sai probe ping` 仍可直接呼叫 |
| 命令層級 | Hub 動詞與保留字不被工具前綴覆蓋；前綴後選項屬工具（R4） |
| 來源標示 | `list`／`info` 顯示 `first-party`／`third-party` 與 `kind` |
| 固定來源 | catalog 含浮動 `latest`／branch 或缺 integrity／commit 的項目被拒絕 |
| 第三方首次安裝 | 顯示來源、版本、環境變數與 stdio 繼承風險並需同意；旗標效果依 §8 裁決；更新不得繞過 |
| 相依計畫 | 呈現計畫、同意後才套用；系統相依另需獨立授權；清單無任意 shell 字串（`--dry-run` 行為待 §8.1 確認） |
| 設定分工 | `sai config` 只動 Hub 設定；`sai <tool> config` 原樣轉遞；`sai <tool> configure` 進入工具精靈 |
| 輸出模式（待 §8.1 P2 確認後才成立） | 若確認：`--json` 含來源欄位；`NO_COLOR` 生效；`--non-interactive` 不提問 |

## 7. POL-INVOKE-001 需修訂條文範圍（待提案審查，未修改）

> 下列僅為範圍清單。依憲章原則 V、VI：須先以 **Proposed** 提出並經 owner 審查通過，才可進入實作；本稿與代理皆不得自行核准或直接改 Policy。

| 條文 | 待修訂方向 |
|---|---|
| R2 路由／保留字 | Hub 自身命令名單加入 `install`、`upgrade`、`uninstall`、`config`、`help`（既有 `list`、`info`、`status`、`profile`、`cache`、`alias`、`self-*`、`doctor` 保留）；確認 `completion` 後續保留；`which`、`?` 別名依 §8.1 確認結果再納入 |
| R3 工具最小命令 | 評估 `probe`（`kind: "sample"`）是否遵守 R3（補齊最小 `install`／`run`），或於 R3 增列 sample 例外（見 §8 E13；未決，不自行新增命令） |
| R5 環境、stdio、結果 | 維持原樣繼承；補第三方風險提示的關聯；Hub 錯誤前綴一致性；`--json`、`--non-interactive`、`NO_COLOR` 與來源欄位依 §8.1 確認結果再納入 |
| R6 help 與版本 | 補 `--version` 與 `help` 行為；套件版本與工具版本分離不變 |
| R9 入口取得 | 補 npm 為 Hub 首版通路與 Node 24 前提；`git` 固定 commit、`release` 附 integrity、不接受浮動 `latest`／branch 成為明文規則；`prepare` 與禁止任意 shell 字串的關係 |
| R10 前置需求 | 保留「Hub 不自動排序或安裝相依」；明文允許「工具自主檢查＋明示計畫＋使用者同意後由工具自行套用；系統相依另行授權」；Hub 不成為通用套件管理器 |
| 新增：catalog 欄位 | `kind`（`sample` 等）、`first-party`／`third-party` 標示及其於 `list`／`info` 的顯示 |
| 新增：第三方首次安裝 | 首次須明示來源、版本與環境變數／stdio 繼承風險並經同意；不得靜默更新繞過 |
| R11 Hub 邊界 | 補 `sai config` 僅管 Hub 自身設定；`self-move` 移出首版 |
| 「尚未決定的事項」與「Proposed」節 | 更新首版退出碼配置、環境變數清單等是否納入；新增條文先列入 Proposed 區 |

另需處理（非 Policy，但同屬影響）：原始設計快照與已採納 ADR 不可改寫（憲章）。應新增 ADR 記錄決策變更與受影響章節（快照 §7.1、§9.1、§9.4、§17.1 #10），保留原始快照不改寫；依核准結果更新現行治理與相關文件（`docs/architecture/` 現行說明）及後續 `saintber.project.schema`／catalog schema。這些依後續流程對齊，本稿不修改。

## 8. 待確認提議與待釐清事項

### 8.1 建議補充（待確認提議，尚未經使用者拍板）

以下由 SA 依指令模型補充整理，**不屬已確定需求**，需使用者確認後才可升格。

| ID | 提議 | 備註 |
|---|---|---|
| P1 | 新增 Hub 動詞 `which`；`?` 作為非必要別名（不入主語法） | 影響 R2 保留字 |
| P2 | 支援旗標 `--yes`、`--dry-run`、`--json`、`--non-interactive`，並尊重 `NO_COLOR` | 各旗標語意見 E5、E6 |
| P3 | 保留工具退出碼之外，Hub 自身錯誤的退出碼配置 | 見 E6 |
| P4 | 第三方來源、版本或雜湊變更時，升級須重新確認同意 | 已批准原則僅要求「首次明示同意＋不得靜默更新繞過」 |

### 8.2 待釐清事項（留給方案探索 `saintber-design`）

| ID | 問題 | 影響 |
|---|---|---|
| E1 | 便利動詞（`install`／`upgrade`／`uninstall`／`status`）與純委派的語意：是否為 `sai <tool> install` 的語法糖？無工具名的 `sai status` 如何彙整（R8 的 unknown）？`upgrade` 對「已安裝」判斷如何不違反 R8？ | 命令語法、R2 保留字衝突 |
| E2 | `alias add` 與雙 `bin` 的關係：是否仍保留 `alias`、`<home>/bin`、家目錄布局（npm 全域安裝下 Hub home 的角色）？ | 快照 §9.3–§9.4 是否需修訂 |
| E3 | npm 安裝下 `self-update`／`self-uninstall` 的實作與責任（是否委託 npm？所有權界線）、`cache` 位置 | R11 |
| E4 | catalog 的取得、版本、簽章與更新通道（隨 npm 套件內嵌或遠端？官方清單如何維護第三方審查） | R9、信任模型 |
| E5 | 已定：一般 `--yes` **不得**取代系統相依的獨立授權。待釐清：(a) 系統相依獨立授權的明示傳入方式（含非互動模式，例如專用旗標或環境確認）；(b) 第三方首次同意的旗標語意（是否允許旗標預先同意、需帶何種資訊）；(c) 非互動模式未授權時的行為與退出碼 | 安全底線 3、D4 |
| E6 | Hub 自身退出碼配置、結構化輸出 schema（`--json` 來源欄位）、契約環境變數清單 | 快照 §17.3 |
| E7 | 「計畫」的呈現格式與工具回報方式（工具如何向 Hub 宣告計畫而不洩漏內部、不讓 Hub 解讀）；系統相依的授權機制 | R10、憲章 I |
| E8 | `probe` 的位置（`projects/probe/` 或內嵌）、發行方式、是否可遷出（憲章 II）、`doctor` 是否納入首版 | 範圍 |
| E9 | 工具前綴與 Hub 保留字衝突時對既有工具（如 `forge-explorer`）的影響與命名規則；`help` 作為工具前綴的處理 | R2 |
| E10 | 第三方的審查、撤銷（下架／漏洞通報）與已安裝工具的處置 | 信任模型 |
| E11 | Windows 與 POSIX 的 TTY／取消訊號行為、平台矩陣（沿用快照，待驗證） | 驗收 |
| E12 | `npm` 套件名 `saintber` 可用性與 scope、發佈權限與供應鏈保護（發佈簽署、2FA、provenance） | D1 前提 |
| E13 | `probe`（`kind: "sample"`）與 `POL-INVOKE-001` R3 的關係：完全遵守 R3（補齊最小 `install`／`run`），或於 R3 增列 sample 例外？ | R3、D3 |

## 需求修訂記錄

2026-12-17 建立初稿。依據：同日使用者對話對 Q1–Q7 的拍板與指令模型補充；對話尚無可引用 commit（pending）。實質改變項：修訂快照決策 #10 的發佈通路；擴充 POL-INVOKE-001 範圍（僅列清單，未改 Policy）。

2026-12-17 r2：依 SA2 獨立審閱（NEEDS REVISION）修訂。(1) 將 `which`、`?`、`--yes`／`--dry-run`／`--json`／`--non-interactive`／`NO_COLOR` 及第三方變更重審移出已確定需求，改列 §8.1 待確認提議；§5 第三方原則對齊已批准內容。(2) 補 `probe` 與 R3 相容性疑義（E13）並納入 §7。(3) E5 改寫，明定一般 `--yes` 不取代系統相依獨立授權。(4) §7 快照處理改為新增 ADR、不改寫原始快照。(5) R10 敘述精確化為「Hub 不得自動排序或安裝相依」，邊界不放寬。

## 轉換紀錄

尚無轉換；未建立 design、change、正式 Intent 或採納紀錄。
