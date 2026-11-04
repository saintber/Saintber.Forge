# Herdr 個人化客製化需求文件

- 狀態：實作中
- 目前決策：使用者已明確授權整理與更新本份需求文件（更新至 2026-11-04）；本次只整理文件，**不修改任何 Herdr 設定檔**。
- 本次範圍：彙整「Herdr 應用程式個人化客製化」（鍵盤對照、pane 命名、space/tab/pane 骨架重建、左右側欄、AI 用量/餘額面板）目前的需求與現況，供後續對話延續使用；不含程式修改、不含驗證執行、不影響 Hub 任何有效規格（`docs/specifications/`）。
- 尚未實作：見第 6 節「已知限制／未決事項」。

> **範圍說明**：本文件描述使用者**個人電腦上 Herdr 終端機多工器應用程式**（`~/.config/herdr-app`）的客製化，與 Saintber Hub 的產品／工具開發無關，不是已採納的 Hub 產品規格，也不建立新 Tool。依指示僅暫存於本 Hub 的 `docs/proposals/`（直接開發軌），以取得文件治理與索引的落點。

> **文件維護方式**：本主題後續若有新需求，**在本份文件上修訂**，去重後只保留最新結果，不保留調整流水帳，不另開第二份主稿、不自行編號版本（v1/v2/v3 等）。

---

## 1. 目的與背景

使用者從舊版 Herdr（`%APPDATA%\herdr\config.toml`）遷移到新版 Herdr（`herdr-app` + `herdr-core`，gpui-kit mod 架構）。新版沒有設定遷移工具，且部分舊功能在新版沒有對應內建指令，需以自訂 mod／layout 補回；之後進一步要求能看到本機多個 AI CLI（Claude 訂閱、Claude API、Codex、Antigravity）目前的剩餘額度。

本文件的需求來源有二，**一併視為使用者本人的需求，不分主次或先後**：

- 本對話中使用者對按鍵遷移、pane 命名、space/tab/pane 骨架重建的要求。
- 使用者彙整提供的最新需求（左右側欄互動、AI 用量/餘額面板的呈現與資料來源）。

## 2. 範圍

包含：鍵盤快捷鍵對照、space/tab/pane 骨架重建與 session resume、pane 命名、左右側欄（空間／代理、檔案／變更／餘額）的觸發、收合與個別頁籤釘選行為、AI 用量／餘額面板的內容與資料來源。

不包含：Herdr 應用程式以外的其他個人化；不包含本次之後才提出、尚未整理進本文件的新需求。

## 3. 能力現況摘要

### 3.1 按鍵對照

**需求**：沿用舊版習慣的 pane 導覽、分割、縮放、分頁按鍵；新版沒有對應指令的項目明確記錄，不假裝已遷移。

**現況**：

| 舊版 config.toml | 新版 `keys.json`（global） | 備註 |
|---|---|---|
| `focus_pane_up/down`（`alt+up/down`） | `pane.go:up` / `pane.go:down` | 新版原本把這兩鍵用於 `agent.next/prev`，已改回切 pane |
| `zoom`（`alt+z`、`prefix+z`） | `pane.zoom`（僅 `alt+z`） | 新版無 prefix 機制，`prefix+z` 無法遷移 |
| `split_vertical`／`split_horizontal` | `pane.split:right` / `pane.split:down` | — |
| `close_pane` | `pane.close` | — |
| `new_tab`／`close_tab` | `tab.new` / `tab.close` | — |
| `resize_pane_*` | 無 | 新版沒有 `pane.resize` 指令 |
| `rename_pane`（`alt+shift+p`） | `pane-named.rename`（自訂） | 見 3.2 |

`alt+left/right`（`pane.go`）與 `alt+]/[`（切換分頁）新版本來就有，未變動。

### 3.2 Pane 命名

**需求**：新版沒有內建的 pane 改名功能，需補回。

**現況**：四種觸發方式——`alt+shift+p`、雙擊 pane 標題、hover pane 時點鉛筆圖示、右鍵選單「Rename」。清空名稱還原自動命名；自訂名稱以強調色顯示。實作上以 `shared("pane.names")` 儲存（新版無 `pane.rename` 指令），由 `pane-rename`／`pane-named`／`pane-menu`（皆為自訂副本，非改動原廠 mod）分別負責對話框、標題顯示、右鍵選單項目。

### 3.3 Space/Tab/Pane 骨架重建與 session resume

**需求**：把舊版執行中的工作空間結構與對應的 AI 對話搬到新版，避免遺失進行中的工作。

**現況**：依舊版 `session.json` 重建 2 個 space、9 個 tab、約 20 個 pane 的骨架（新版 `pane.split` 無 ratio 參數，分割比例一律變 50/50，與舊版不同）。比對 session 標題字串，Claude（`claude-me`）與 Codex 的對話分別用 `claude --resume`／`codex resume` 接回；已知至少 1 筆 Codex session 標題撞名，取最新一筆但未經使用者二次確認是否正確。

### 3.4 左右側欄與個別頁籤釘選

**需求**：

- 工作區左右皆提供可自動隱藏的 Side Panel。左側以「空間／代理」頁籤承載 Spaces／Agents，右側以「檔案／變更／餘額」頁籤承載對應內容；原本上方重複的 Files／Changes／Usage 按鈕不再顯示。
- 未釘選項目排列在各側的常駐直向頁籤列，全文旋轉 90 度、13px 繁中向量字形，使用一般前景色（`t.foreground`）。頁籤依字形計算尺寸，文字兩側留白與外層列寬同步調整。
- Hover 僅提供暫時預覽：滑鼠停在頁籤本身才保持展開，離開頁籤後依檢查間隔與延遲收合，移入內容不會延長預覽。
- 點擊頁籤後的暫時駐留必須涵蓋整個側欄：點選側欄內容項目、空白處、底部橫向釘選頁籤列，以及左側 Settings／Add Machine 區塊，都不視為失焦，不得被收合。只有點擊到整個側欄外部（pane／menu 等）才解除點擊保持狀態；解除後若同側仍有釘選項目則顯示釘選內容，否則隱藏。
- 圖釘針對目前頁籤獨立生效，不是整個側欄的共同開關。釘選後，該項目從外側直向列移入同側的橫向釘選頁籤列；可釘選多個項目並切換。圖釘以強調色標示目前項目的釘選狀態，並提供操作提示。
- 橫向列放在側欄內容下方：左側位於 Settings／Add Machine 區塊正上方，右側位於側欄最下方。全部取消釘選後，該側橫向列隱藏。
- 已釘選內容不因外部點擊而隱藏。若同側尚有釘選項目，未釘選預覽結束或點擊保持狀態解除時，回到該側釘選內容；沒有釘選項目才隱藏整側。兩側的選取、預覽與釘選狀態互不干擾。
- 取消目前頁籤的釘選後，仍維持點擊展開狀態，直到點擊外部；其他已釘選頁籤仍保留在橫向列。原廠模組不直接改動，使用自訂副本。

**現況**：`panel-control` 以 `side: "left" | "right"` 管理兩側，`rail` 與 `pinnedTabs` 分別選擇直向列及橫向列呈現。各側以 `left-panel.pins`／`right-panel.pins` 儲存頁籤 ID 清單，`clicked`／`trigger`／`content` 狀態亦依側別隔離。初始化透過 `props()` 取得設定，確保左側的計時器與頁籤列控制指向左側節點。

side header 的 `on_mouse_down_out` 改用 `insidePanel(side, event)` 判斷：直接拿該次點擊事件的 `event.bounds`／`event.position` 與 viewport 比對整側範圍（左側含 brand／footer，右側排除底部 status），取代原本依賴跨 mod 共用的 content hover 旗標來判斷點擊是否落在側欄內。旗標式判斷在旗標短暫為 `false` 時會誤判側欄內點擊為外部點擊而關閉；改為以座標範圍直接判定後不再有此問題。事件缺少 `bounds`／`position` 時退回原本的 content 狀態判斷。

左側使用 `panel-spaces`／`panel-agents` 自訂副本；右側使用 `panel-files`／`panel-changes`／`ai-usage`。布局中的 `left-pinned-tabs` 位於 `left-panel-body` 與 `sidebar-footer` 之間，`right-pinned-tabs` 位於 `panel-body` 之後。

### 3.5 AI 用量／餘額面板

**需求**：

- 涵蓋 Claude 訂閱（claude-me）、Claude API 帳號、Codex、Antigravity（agy）。`sources.json` 優先保留自訂名稱、順序與多帳號，疊合本機已安裝項目並去重；未知工具可列出但不假造額度。
- 只顯示剩餘額度、重置時間、更新時間，不顯示 token 用量或估算費用；剩餘百分比不是美元餘額，不從消耗 token 反推訂閱額度。
- Claude 訂閱讀官方 statusline 回報的 `five_hour`／`seven_day`；agy 讀官方 statusline 回報的各模型群組 quota；Codex 讀本機 session rollout 的 `rate_limits`；三者都不直接讀取或傳送 OAuth 憑證，不發出網路請求。API Key 帳號沒有額度可讀時清楚標示無法取得。
- 本機定時重新讀取（Claude statusline 已設 `refreshInterval` 60 秒），快照檔變更時可立即觸發重讀；清楚區分「本機重新讀取」與「服務端是否有新額度」是兩回事——本機會照週期重跑 statusline／重掃 log，但抓不抓得到新數字取決於對應 CLI 當下有沒有新資料回報；過期或缺值時顯示 `--%`，不假造 100%。五小時／每週可各自獨立缺省，缺一個不影響另一個仍有效的視窗。
- 卡片第一列：圖示／標題，最右放最後更新時間。每個額度第二列：左為類別、右為確切的本地重置日期時間；第三列：左為縮短分段的進度條、右為剩餘百分比，未知/過期顯示 `--%`。多個額度重複同樣的兩列結構。
- 只放大本面板字體，不改整體 Herdr 字級；標題 16px、百分比 15px、類別 13px、次要資訊 12/11px。文字與進度條間距、額度區塊間距是各自獨立、使用者可調的參數，**目前數值以使用者已手動調整過的設定檔現況為準**，不預設特定數字。剩餘 >50% 用一般主題色、≤50% 黃色、≤25% 紅色，色條與數字一致。

**現況**：

- `sources.json`（使用者已手動調整，現況即是最新結果，不是建議值）：

  ```json
  {
    "sources": [
      { "id": "claude-work", "label": "Claude (API Key)", "kind": "claude", "dir": ".claude" },
      { "id": "claude-me", "label": "Claude (claude-me)", "kind": "claude", "dir": ".claude-me",
        "quotaFile": "C:/Users/p10320115/.config/herdr-app/data/ai-usage/claude-me.json" },
      { "id": "codex", "label": "Codex", "kind": "codex" },
      { "id": "agy", "label": "Antigravity (agy)", "kind": "agy",
        "quotaFile": "C:/Users/p10320115/.config/herdr-app/data/ai-usage/agy.json" }
    ]
  }
  ```

  讀取順序：`sources.json` 非空時作為基礎清單，再用 `knownAgents()` 依 `id`／`kind` 去重後補進本機偵測到但未列出的項目；`sources.json` 為空才整個改用 `knownAgents()`；都沒有時退到 Herdr 目前執行中的 agent（僅顯示筆數，無額度）。`claude-work`（API Key）刻意沒有 `quotaFile`，固定顯示「額度無法取得」。

- 三個資料來源與掛載位置：
  - **Claude 訂閱（claude-me）**：`~/.claude-me/settings.json` 的 `statusLine.command` 呼叫 `mods/ai-usage/capture-claude-usage.cjs`，`refreshInterval` 60 秒；由官方 statusline 事件的 stdin 取得 `rate_limits.five_hour`／`seven_day`，原子寫入 `data/ai-usage/claude-me.json`。
  - **Antigravity（agy）**：`C:/Users/p10320115/.gemini/antigravity-cli/settings.json` 的 `statusLine.command` 呼叫 `mods/ai-usage/capture-agy-usage.cjs`（`enabled: true`），寫入 `data/ai-usage/agy.json`。
  - **Codex**：`ai-usage` mod 直接掃描本機 `~/.codex/sessions/**/*.jsonl` 最近的 `rate_limits` 快照，不另外落地檔案。
  - 兩個 statusline 腳本都只處理 stdin 收到的官方資料，不讀取、不傳送 OAuth token。Claude 接收器寫入快照時，若本次事件缺某個視窗，會保留前一份快照中仍未過期的對應視窗；agy 接收器目前依當次回報的模型群組更新快照，不宣稱具備相同的逐視窗保留機制。
- `ai-usage` mod 每 60 秒輪詢，並用 `watchFolder` 監看 `data/ai-usage/` 目錄，快照檔一變動即重讀。
- 卡片呈現：圖示＋標題＋最後更新時間（一列）；每個額度類別＋重置時間（一列）、20 格分段進度條＋剩餘百分比（一列）。字級：標題 16px、百分比 15px、類別 13px、重置時間 12px、更新時間 11px，符合需求。配色：剩餘 >50% 用主題「完成」色、≤50% 黃色、≤25% 紅色。

## 4. 可調參數現況

以下為目前設定檔的實際值（含使用者已手動調整過的項目），非建議值：

| 參數 | 位置 | 目前值 |
|---|---|---|
| Rail 文字左右留白 | `mods/panel-control/main.js` 常數 `TAB_TEXT_PADDING` | 5px |
| Rail 各項目字形寬度／高度 | 同上 `WIDTH`／`HEIGHT` | 空間／代理 12×34px；檔案／變更／餘額約 11.5×34.4px，依字形微調 |
| Rail 項目間距 | 同上 rail render() 的 `gap(2)` | 2px |
| 橫向釘選頁籤列 | `left-pinned-tabs`／`right-pinned-tabs` | 32px 高；有釘選項目才顯示 |
| 頁籤釘選清單 | `left-panel.pins`／`right-panel.pins` | 各側獨立的頁籤 ID 陣列 |
| Rail 頁籤文字顏色 | 同上 render() | `t.foreground`，與一般文字同色 |
| 收合檢查間隔 | 同上 `init()` 的 `cx.timer.every(...)` | 200ms（獨立參數） |
| 收合延遲 | 同上收合判定後的等待時間 | 200ms（獨立參數，目前與檢查間隔恰好同值，可分別調整） |
| 卡片上下外距 | `mods/ai-usage/main.js` `row()` 的 `my()` | 5px |
| 額度區塊（同卡片內多個額度列）間距 | 同上 `gap()` | 6px |
| 單一額度內「類別/時間列」與「進度條/百分比列」間距 | 同上 `meter()` 的 `gap()` | 2px |
| 進度條與百分比數字間距 | 同上 | 10px |
| 剩餘額度配色門檻 | 同上 `meter()` | >50% 主題「完成」色；≤50% 黃；≤25% 紅 |
| 卡片字級 | 同上 | 標題 16px／百分比 15px／類別 13px／重置時間 12px／更新時間 11px |
| Claude statusline 重讀頻率 | `~/.claude-me/settings.json` → `statusLine.refreshInterval` | 60 秒 |
| Antigravity statusline | `C:/Users/p10320115/.gemini/antigravity-cli/settings.json` → `statusLine` | `command` 指向 `capture-agy-usage.cjs`，`enabled: true` |
| 左側面板寬度 | `layouts/custom.json` → `left-panel.size.px`／`min`／`max` | 268／220／600 |
| 右側面板寬度 | 同上 `panel.size.px`／`min`／`max` | 368／280／900 |
| Rail 寬度 | `left-panel-rail`／`panel-rail`（載入時依字形寬度及留白自動設定）／`min`／`max` | 自動（約 22）／12／200 |

## 5. 驗收重點

- Pane 命名：四種觸發方式皆可開啟對話框，存檔即時生效、清空還原自動命名。
- 骨架重建：舊版 space/tab/pane 結構於新版重現，對應的 Claude／Codex 對話可用標題比對 resume。
- 雙側欄：左側「空間／代理」、右側「檔案／變更／餘額」正常顯示；hover 僅頁籤本身才預覽、離開即依檢查間隔與延遲收合；點擊頁籤後整個側欄（內容、空白、橫向釘選列、左側 Settings／Add Machine）皆視為駐留範圍，僅點擊側欄外部（pane／menu 等）才解除；左右狀態互不干擾。
- 個別釘選：同側可釘選多個頁籤，項目從直向列移到橫向列；點外部仍顯示釘選內容；全部取消後橫向列隱藏。左側橫向列在 Settings／Add Machine 上方，右側在側欄底部。
- 左側初始化：即使 `init()` 第一個參數缺省，也應由 `props()` 取得 side，釘選列顯示及 hover 收合不得誤控右側。
- AI 用量面板：claude-me 顯示 5 小時／每週兩個額度、可各自缺省；Codex 顯示對應 `rate_limits`；agy 顯示各模型群組；claude-work（API Key）固定顯示額度無法取得；60 秒定時重讀＋快照變更即時重讀；過期/缺值顯示 `--%`，不假造 100%。

## 6. 已知限制／未決事項

1. **`tabs-usage` 有未使用的程式碼**：檔案裡仍定義著原本上方 Files/Changes/Usage 按鈕的邏輯，但目前版面樹已不呼叫它，不影響現況行為，但容易誤導後續維護，建議之後清理。
2. **部分面板文案仍是英文**：例如面板頂端列、額度無資料時的提示文字，與 rail 上已中文化的「檔案/變更/餘額」不一致，是否要在地化待確認。
3. **Session resume 以標題字串比對，非唯一 ID**：已知至少 1 筆 Codex session 標題撞名，取最新一筆但未經二次確認。
4. **分割比例遺失**：舊版 split 比例重建後一律變 50/50，新版 `pane.split` 無 ratio 參數可用。
5. **獨立視窗與跨視窗頁籤尚未完成**：使用者曾看過獨立視窗範例，仍待確認版本與做法。已安裝介面目前只確認主視窗內浮動視窗，尚未確認可從右鍵選單開啟獨立桌面視窗或跨視窗拖曳合併；不據此斷言所有 Herdr 版本都無法實現。
6. **拖曳停駐遮罩暫緩**：拖入側欄時顯示藍色半透明落點遮罩、放開後加入並預設釘選，依使用者指示待獨立視窗需求釐清後再處理，目前未實作。
7. 本文件所有「現況」描述截至本次對話；Herdr 設定檔可能在之後持續被修改，若與本文件不符，以當下檔案為準並更新本文件。

## 7. 檔案／mod 對照表

| 項目 | 路徑 |
|---|---|
| 使用中的 layout | `C:/Users/p10320115/.config/herdr-app/layouts/custom.json`（clone 自 `main`） |
| 按鍵設定 | `C:/Users/p10320115/.config/herdr-app/keys.json` |
| Pane 命名 | `mods/pane-rename/`、`mods/pane-named/`、`mods/pane-menu/` |
| 雙側欄控制（直向列／橫向釘選列／收合） | `mods/panel-control/` |
| 空間／代理面板 | `mods/panel-spaces/`、`mods/panel-agents/` |
| 檔案／變更面板 | `mods/panel-files/`、`mods/panel-changes/` |
| AI 用量面板 | `mods/ai-usage/`（`main.js`、`sources.json`、`capture-claude-usage.cjs`、`capture-agy-usage.cjs`） |
| AI 用量快照 | `data/ai-usage/claude-me.json`、`data/ai-usage/agy.json` |
| 頂端分頁列（現況僅剩分頁清單與視窗控制，Files/Changes/Usage 按鈕邏輯未被渲染） | `mods/tabs-usage/` |
| Claude（claude-me）statusline 設定 | `C:/Users/p10320115/.claude-me/settings.json` → `statusLine` |
| Antigravity statusline 設定 | `C:/Users/p10320115/.gemini/antigravity-cli/settings.json` → `statusLine` |

## 8. 驗證紀錄

- `herdr-app check`：`panel-control`、`panel-spaces`、`panel-agents` 通過；套用布局後 `status.errors` 為空。
- 控制邏輯回歸：兩側釘選隔離、預覽結束回到釘選內容、無釘選時隱藏、保留目前釘選項目；另涵蓋 `init(undefined, cx)` 仍正確控制左側、左側釘選列出現、hover 離開收合與點擊保持的差異。
- `insidePanel(side, event)` 的 bounds 判斷回歸：涵蓋 content hover 旗標為 `false` 時仍接受側欄內點擊、左側 brand／footer 區塊、雙側底部橫向釘選列皆視為側欄內，外側 pane 與右側 status 區塊正確排除在側欄外。
- 已檢視雙側欄收起的實際畫面；使用者已確認右側正常並回報左側差異，左側初始化問題已修正。橫向列位置調整後布局載入無錯誤。上述證據不等於所有滑鼠操作情境均已實測。

## 轉換紀錄

（尚未轉為 Spec Kit change；暫無紀錄。）
