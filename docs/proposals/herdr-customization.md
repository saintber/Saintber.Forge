# Herdr 個人化客製化需求與架構說明書

- 狀態：實作中
- 目前決策：使用者已授權依「功能模組與使用者體驗」為核心視角重新編排本文件（沿用參考自 Gemini 草稿的版式：導覽目錄、版面配置圖、表格化對照、打勾式驗收清單），取代原本逐小節文字敘述版；內容整併自原文件與使用者最新需求，去重後只保留最新結果，不保留版本編號（v1/v2/v3 等）或調整流水帳。
- 本次範圍：彙整「Herdr 應用程式個人化客製化」（鍵盤對照、pane 命名、space/tab/pane 骨架重建、左右側欄與個別頁籤釘選、AI 用量/餘額面板）目前的需求與現況，供後續對話延續使用；不含程式修改、不含驗證執行、不影響 Hub 任何有效規格（`docs/specifications/`）。
- 尚未實作：見第 8 節「已知限制與後續待辦」。

> **範圍說明**：本文件描述使用者**個人電腦上 Herdr 終端機多工器應用程式**（`~/.config/herdr-app`）的客製化，與 Saintber Hub 的產品／工具開發無關，不是已採納的 Hub 產品規格，也不建立新 Tool。依指示僅暫存於本 Hub 的 `docs/proposals/`（直接開發軌），以取得文件治理與索引的落點。
>
> **文件維護方式**：本主題後續若有新需求，**在本份文件上修訂**，去重後只保留最新結果，不保留調整流水帳，不另開第二份主稿、不自行編號版本。

---

## 快速導覽目錄

1. [系統全貌與版面配置](#1-系統全貌與版面配置)
2. [雙側邊欄與頁籤釘選系統](#2-雙側邊欄與頁籤釘選系統)
3. [多模型 AI 額度與用量監控](#3-多模型-ai-額度與用量監控)
4. [Pane 自訂命名與管理](#4-pane-自訂命名與管理)
5. [快捷鍵遷移與 Session 復原](#5-快捷鍵遷移與-session-復原)
6. [可調參數速查手冊](#6-可調參數速查手冊)
7. [檔案與模組架構對照表](#7-檔案與模組架構對照表)
8. [已知限制與後續待辦](#8-已知限制與後續待辦)
9. [驗收標準與驗證成果](#9-驗收標準與驗證成果)

---

## 1. 系統全貌與版面配置

使用者從舊版 Herdr（`%APPDATA%\herdr\config.toml`）遷移至基於 GPUI-Kit 的新版 Herdr（`herdr-app` + `herdr-core`）。新版沒有原廠設定遷移工具，部分舊功能在新版沒有對應內建指令，透過自訂 Layout（`custom.json`）與自訂 Mod 補回；之後進一步要求能看到本機多個 AI CLI（Claude 訂閱、Claude API、Codex、Antigravity）目前的剩餘額度。

本文件的需求來源有二，**一併視為使用者本人的需求，不分主次或先後**：本對話中使用者對按鍵遷移、pane 命名、space/tab/pane 骨架重建的要求；以及使用者彙整提供的最新需求（左右側欄互動、AI 用量/餘額面板的呈現與資料來源）。

包含範圍：鍵盤快捷鍵對照、space/tab/pane 骨架重建與 session resume、pane 命名、左右側欄（空間／代理、檔案／變更／餘額）的觸發、收合與個別頁籤釘選行為、AI 用量／餘額面板的內容與資料來源。不包含：Herdr 應用程式以外的其他個人化；不包含本次之後才提出、尚未整理進本文件的新需求。

### 1.1 畫面空間配置圖

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [頂端分頁列] Tab 1 | Tab 2 (Z) | Tab 3 ...                           [—] [□] [✕] (Win)│
├───────────────┬────────────────────────────────────────────────────────┬───────────────┤
│ [左側邊欄]    │ [中央主要工作區]                                       │ [右側邊欄]    │
│ Brand 標題列  │                                                        │ 檔案 / 變更 / │
│ ───────────── │ ┌────────────────────────────────────────────────────┐ │ 餘額 內容區   │
│ 空間 (Spaces) │ │ Pane 1（標題可命名）                                │ │               │
│               │ ├────────────────────────────────────────────────────┤ │               │
│ 代理 (Agents) │ │ Pane 2                                             │ │               │
│               │ └────────────────────────────────────────────────────┘ │               │
│ ───────────── │                                                        │ ───────────── │
│ 橫向釘選頁籤列│                                                        │ 橫向釘選頁籤列│
│ ───────────── │                                                        │ ───────────── │
│ Settings/機器 │                                                        │ (直向導覽軌)  │
│ (直向導覽軌)  │                                                        │ [檔][變][餘]  │
├───────────────┴────────────────────────────────────────────────────────┴───────────────┤
│ [底部狀態列] 工作區狀態與連線資訊                                                      │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 五大客製核心摘要

| 模組編號 | 功能名稱 | 核心目標 | 實作方案 |
|:---:|---|---|---|
| **#1** | **雙側邊欄與獨立釘選** | 左右提供可自動隱藏的側欄，支援直向導覽軌、懸停預覽、點擊駐留、個別頁籤橫向釘選 | `mods/panel-control/` + 自訂面板副本 |
| **#2** | **多模型 AI 額度面板** | 整合 Claude 訂閱/API、Codex、Antigravity，顯示剩餘 %、重置時間與進度條 | `mods/ai-usage/` + 本地 statusline 擷取 |
| **#3** | **Pane 自訂命名** | 補回新版缺少的 Pane 改名功能，支援雙擊、快捷鍵、右鍵與 Hover 圖示 | `mods/pane-rename/`、`pane-named/`、`pane-menu/` |
| **#4** | **快捷鍵對照遷移** | 沿用舊版慣用的 Pane 導覽、分割、縮放按鍵 | `keys.json` 全域鍵盤對照 |
| **#5** | **舊版 Session 重建** | 復原 2 個空間、9 個分頁、約 20 個 Pane 骨架，接回 CLI 歷史對話 | `session.json` 骨架還原 + `--resume` 指令 |

---

## 2. 雙側邊欄與頁籤釘選系統

為釋放中央編輯區域，左右兩側皆改為可自動收合的 Side Panel，取代原本頂端重複占位的功能按鈕。

### 2.1 兩側承載內容

- **左側邊欄**：承載「空間（Spaces）」與「代理（Agents）」，底部常駐 Settings 與 Add Machine 快捷操作區。
- **右側邊欄**：承載「檔案（Files）」、「變更（Changes）」與「餘額（Usage）」。
- **頂端列清理**：原分頁列右側重複出現的 Files／Changes／Usage 按鈕已停用，僅保留分頁與視窗控制項。

### 2.2 頁籤互動行為矩陣

| 操作觸發 | 直向導覽軌（Rail） | 側欄展開狀態 | 解除／收合時機 | 說明與邊界條件 |
|---|---|---|---|---|
| **懸停（Hover）** | 滑鼠移入頁籤 | 暫時展開預覽 | 滑鼠**離開頁籤**後依檢查間隔與延遲收合（目前皆 200ms） | 滑鼠移入側欄內容**不會**延長預覽，僅頁籤本身觸發。 |
| **點擊（Click）** | 點選直向頁籤 | 駐留展開 | 僅在點擊**整個側欄外部**（pane／menu 等）時解除 | 點擊側欄內任一處（空白、內容項、橫向釘選列、左側 Settings／Add Machine）皆視為側欄內，不得被當成失焦而收合。 |
| **釘選（Pin）** | 點擊圖釘 | 移出直向軌，轉入底部橫向釘選列 | 常駐顯示，不受外部點擊影響 | 針對目前頁籤獨立生效，非整欄開關；可同時釘選多個頁籤並切換；圖釘優先於其他狀態。 |
| **取消釘選** | 點擊已釘選圖釘 | 移回直向導覽軌 | 點擊側欄外部後才收合 | 取消後仍維持點擊展開狀態直到點擊外部；若同側尚有其他釘選項目則回到釘選內容，否則隱藏整側。 |

### 2.3 核心技術機制

1. **直向導覽軌視覺**：頁籤文字旋轉 90 度，13px 繁體中文向量字形，一般前景色（`t.foreground`）；寬高依字形動態計算，文字兩側留白與外層軌道寬度同步。
2. **以座標範圍判定側欄內外（`insidePanel(side, event)`）**：side header 的 `on_mouse_down_out` 直接拿該次點擊事件的 `event.bounds`／`event.position` 與 viewport 比對整側範圍——左側含 brand／footer，右側排除底部 status——取代原本依賴跨 mod 共用的 content hover 旗標。旗標式判斷在旗標短暫為 `false` 時會誤判側欄內點擊為外部點擊而關閉；改為座標直接判定後不再有此問題。事件缺少 `bounds`／`position` 時才退回原本的 content 狀態判斷。
3. **左右側狀態獨立隔離**：`panel-control` 以 `side: "left" | "right"` 管理兩側，釘選清單分存於 `left-panel.pins`／`right-panel.pins`，`clicked`／`trigger`／`content` 狀態亦依側別隔離；初始化透過 `props()` 取得設定，確保左側計時器與頁籤列控制指向左側節點（即使 `init()` 第一個參數缺省）。
4. **自訂副本**：左側使用 `panel-spaces`／`panel-agents`；右側使用 `panel-files`／`panel-changes`／`ai-usage`；布局中 `left-pinned-tabs` 位於 `left-panel-body` 與 `sidebar-footer` 之間，`right-pinned-tabs` 位於 `panel-body` 之後。原廠模組不直接改動。

---

## 3. 多模型 AI 額度與用量監控

在右側邊欄建立一站式 AI 額度監控面板（`ai-usage`），涵蓋多帳號、多模型 CLI 的額度水位。

### 3.1 核心設計原則

- **只顯示額度水位，不估算費用**：只呈現剩餘百分比、重置時間、更新時間；不顯示 token 用量或估算費用，剩餘百分比不是美元餘額，不從消耗 token 反推訂閱額度。
- **完全本地讀取，不經手憑證**：不直接讀取或傳送 OAuth 憑證，不發出網路請求；純粹透過本地官方 statusline 鉤子或 session 日誌讀取。
- **視窗各自缺省容錯**：五小時／每週可各自獨立缺省，過期或缺值一律標示 `--%`，不假造 100%。
- **涵蓋範圍與去重**：涵蓋 Claude 訂閱（claude-me）、Claude API 帳號、Codex、Antigravity（agy）；`sources.json` 優先保留自訂名稱、順序與多帳號，疊合本機已偵測到的項目並去重；未知工具可列出但不假造額度。
- **多 claude-me 帳號 session 共用快照檔時的數字保護**：使用者允許同時在多個 Herdr pane 開啟多個 claude-me 帳號 session，這些 session 共用同一份 `~/.claude-me/settings.json` 的 `statusLine` 設定與同一份快照檔。若不加處理，閒置／過期 session 仍會照 60 秒週期用自己手上較舊、較低的用量覆寫其他較活躍 session 剛寫入的較新數字，造成面板百分比在新舊數字間跳動。因此同一計費視窗（`resets_at` 相同）內的用量寫入**只接受遞增**，不接受較低值覆寫；`resets_at` 不同（進入新視窗）才直接採用新值。

### 3.2 資料來源與擷取架構

```mermaid
flowchart TD
    subgraph Local_CLI_Agents ["本地 AI CLI 工具"]
        A1["Claude Code (claude-me)"] -->|Statusline 60s| B1["mods/ai-usage/capture-claude-usage.cjs"]
        A2["Antigravity (agy)"] -->|Statusline Hook| B2["mods/ai-usage/capture-agy-usage.cjs"]
        A3["Codex CLI"] -->|本地 Session 日誌| B3["~/.codex/sessions/**/*.jsonl"]
        A4["Claude (API Key)"] -->|純 API 模式| B4["無 quotaFile，固定顯示無法取得"]
    end

    subgraph Data_Snapshots ["本地快照落地 (data/ai-usage/)"]
        B1 -->|同視窗僅遞增，原子寫入| C1["claude-me.json"]
        B2 -->|原子寫入| C2["agy.json"]
    end

    subgraph Mod_UI ["Herdr UI (mods/ai-usage/main.js)"]
        C1 -->|watchFolder + 60s 輪詢| D["AI Usage 面板渲染"]
        C2 -->|watchFolder + 60s 輪詢| D
        B3 -->|直接掃描最近快照| D
        B4 --> D
    end
```

- **Claude 訂閱（claude-me）**：`~/.claude-me/settings.json` 的 `statusLine.command` 呼叫 `capture-claude-usage.cjs`，`refreshInterval` 60 秒；由官方 statusline 事件的 stdin 取得 `rate_limits.five_hour`／`seven_day`，原子寫入 `claude-me.json`。寫入前先套用 3.1 所述的同視窗遞增規則；若本次事件缺某個視窗，保留前一份快照中仍未過期的對應視窗。
- **Antigravity（agy）**：`C:/Users/p10320115/.gemini/antigravity-cli/settings.json` 的 `statusLine.command` 呼叫 `capture-agy-usage.cjs`（`enabled: true`），寫入 `agy.json`；目前依當次回報的模型群組更新快照，不宣稱具備與 Claude 接收器相同的逐視窗保留／遞增機制。
- **Codex**：`ai-usage` mod 直接掃描本機 `~/.codex/sessions/**/*.jsonl` 最近的 `rate_limits` 快照，不另外落地檔案。
- 兩個 statusline 腳本都只處理 stdin 收到的官方資料，不讀取、不傳送 OAuth token。
- **讀取順序**：`sources.json` 非空時作為基礎清單，用 `knownAgents()` 依 `id`／`kind` 去重後補進本機偵測到但未列出的項目；`sources.json` 為空才整個改用 `knownAgents()`；都沒有時退到 Herdr 目前執行中的 agent（僅顯示筆數，無額度）。`claude-work`（API Key）刻意沒有 `quotaFile`，固定顯示「額度無法取得」。

### 3.3 卡片排版視覺與字級規範

AI 用量面板採獨立放大字級設計，不影響 Herdr 整體應用字體設定：

```text
┌─────────────────────────────────────────────────────────────┐
│ [Icon] Claude (claude-me)                      Updated 2m ago│ (標題 16px / 更新時間 11px)
│   5h Limit                              Resets 11/04 14:30  │ (類別 13px / 重置時間 12px)
│   [████████████░░░░░░░░]                           56% left │ (20 格進度條 / 百分比 15px)
│                                                             │
│   Weekly Limit                          Resets 11/07 09:00  │
│   [██████████████████░░]                           82% left │
└─────────────────────────────────────────────────────────────┘
```

卡片結構：第一列圖示／標題＋最右最後更新時間；每個額度第二列為類別＋確切本地重置日期時間；第三列為 20 格分段進度條＋剩餘百分比，未知／過期顯示 `--%`。多個額度重複同樣的兩列結構。配色（剩餘比例與色條、數字一致）：

- **>50%**：主題「完成」色（`t.done`）。
- **≤50%**：警示黃（`t.ansi3`）。
- **≤25%**：危險紅（`t.blocked`）。

文字與進度條間距、額度區塊間距是各自獨立、使用者可調的參數，數值見第 6 節，皆以使用者已手動調整過的設定檔現況為準，不預設特定數字。

### 3.4 來源配置清單（`sources.json` 現況）

使用者已手動調整，現況即是最新結果，不是建議值：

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

---

## 4. Pane 自訂命名與管理

新版 Herdr 原廠未內建 Pane 改名功能，透過三個自訂 mod 補回。

### 4.1 四大命名觸發途徑

1. 鍵盤快捷鍵：`alt+shift+p`。
2. 滑鼠雙擊 Pane 標題文字。
3. Hover Pane 標題時，點右側鉛筆圖示。
4. 右鍵選單中選擇「Rename」。

### 4.2 命名行為與外觀

- **自動還原**：輸入框清空送出時，即刻恢復為系統預設的行程自動命名。
- **醒目高亮**：具自訂名稱的 Pane，標題以主題強調色顯示。
- **狀態持久化**：名稱狀態儲存於全域 `shared("pane.names")`（新版無 `pane.rename` 指令），由 `pane-named`（標題顯示）、`pane-rename`（輸入框）與 `pane-menu`（右鍵選單）協同驅動，不改動原廠核心模組。

---

## 5. 快捷鍵遷移與 Session 復原

### 5.1 鍵盤快捷鍵映射對照

| 操作功能 | 舊版 `config.toml` | 新版 `keys.json`（全域） | 遷移處置與備註 |
|---|---|---|---|
| 向上／下選取 Pane | `focus_pane_up/down`（`alt+up/down`） | `pane.go:up` / `pane.go:down` | 新版原本把這兩鍵用於 `agent.next/prev`，已改回切 pane |
| 向左／右選取 Pane | `alt+left` / `alt+right` | `pane.go:left` / `right` | 原生即支援，未變動 |
| 全螢幕縮放 Pane | `zoom`（`alt+z`、`prefix+z`） | `pane.zoom`（僅 `alt+z`） | 新版無 prefix 機制，`prefix+z` 無法遷移 |
| 水平／垂直分割 | `split_horizontal`／`split_vertical` | `pane.split:down` / `pane.split:right` | 鍵位對應 |
| 關閉 Pane | `close_pane` | `pane.close` | 鍵位對應 |
| 新增／關閉分頁 | `new_tab`／`close_tab` | `tab.new` / `tab.close` | 鍵位對應 |
| 切換分頁 | `alt+[` / `alt+]` | 原生支援 | 未變動 |
| Pane 命名 | `rename_pane`（`alt+shift+p`） | `pane-named.rename`（自訂） | 新版無內建指令，見第 4 節 |
| 調整 Pane 大小 | `resize_pane_*` | 無 | 新版核心無 `pane.resize` 指令，無法遷移 |

### 5.2 舊版 Session 骨架還原與對話接回

- **骨架佈局重建**：依舊版 `session.json` 重建 2 個 space、9 個 tab、約 20 個 pane 的骨架。
- **分割比例限制**：新版 `pane.split` 無 ratio 參數，所有分割初始化一律變 50/50，與舊版不對等比例不同。
- **CLI 對話接回**：比對舊版 session 標題字串，Claude（claude-me）用 `claude --resume`、Codex 用 `codex resume` 接回；已知至少 1 筆 Codex session 標題撞名，取最新一筆但未經使用者二次確認是否正確。

---

## 6. 可調參數速查手冊

以下為目前設定檔的實際值（含使用者已手動調整過的項目），非建議值。

### 表 1：側邊欄導覽軌與動畫參數（`mods/panel-control/main.js`）

| 參數項目 | 程式碼變數／位置 | 目前數值 | 說明 |
|---|---|:---:|---|
| 導覽文字左右留白 | `TAB_TEXT_PADDING` | 5px | 直向文字兩側邊界緩衝 |
| 空間／代理 字形尺寸 | `WIDTH`／`HEIGHT` | 12×34px | 依左側字形計算的框高 |
| 檔案／變更／餘額 字形尺寸 | `WIDTH`／`HEIGHT` | 約 11.5×34.4px | 依右側字形微調 |
| 導覽項目間距 | `rail.render()` 的 `gap(2)` | 2px | 直向標籤按鈕間垂直間距 |
| Rail 頁籤文字顏色 | 同上 `render()` | `t.foreground` | 與一般文字同色 |
| 收合檢查間隔 | `init()` 的 `cx.timer.every(...)` | 200ms | 定時巡檢滑鼠是否脫離頁籤，獨立參數 |
| 收合延遲 | 收合判定後的等待時間 | 200ms | 獨立參數，目前與檢查間隔恰好同值，可分別調整 |
| 橫向釘選列高度 | `left-pinned-tabs`／`right-pinned-tabs` | 32px | 有釘選項目才顯示 |
| 頁籤釘選清單 | `left-panel.pins`／`right-panel.pins` | 各側獨立的頁籤 ID 陣列 | — |

### 表 2：AI 用量面板排版與字級（`mods/ai-usage/main.js`）

| 參數項目 | 程式碼變數／位置 | 目前數值 | 說明 |
|---|---|:---:|---|
| 卡片上下外距 | `row()` 的 `my()` | 5px | 各工具卡片間垂直距離 |
| 額度區塊間距 | 同上 `gap()` | 6px | 同卡片內不同額度列的垂直間距 |
| 類別/時間列與進度條/百分比列間距 | `meter()` 的 `gap()` | 2px | — |
| 進度條與百分比文字間距 | 同上 | 10px | — |
| 標題字級 | 文字節點 `text_size()` | 16px | — |
| 百分比字級 | 同上 | 15px | — |
| 額度類別字級 | 同上 | 13px | 如「5h Limit」、「Weekly Limit」 |
| 重置時間字級 | 同上 | 12px | — |
| 最後更新時間字級 | 同上 | 11px | — |
| 剩餘額度配色門檻 | `meter()` | >50% 主題「完成」色；≤50% 黃；≤25% 紅 | 色條與數字一致 |
| Claude statusline 重讀頻率 | `~/.claude-me/settings.json` → `statusLine.refreshInterval` | 60 秒 | — |
| Claude 快照同視窗覆寫規則 | `mods/ai-usage/capture-claude-usage.cjs` | 同一 `resets_at` 下 `used_percentage` 只接受遞增，較低值不覆寫既有快照 | 見第 3.1、3.2 節 |
| Antigravity statusline | `C:/Users/p10320115/.gemini/antigravity-cli/settings.json` → `statusLine` | `command` 指向 `capture-agy-usage.cjs`，`enabled: true` | — |

### 表 3：版面寬度與系統設定（`layouts/custom.json`）

| 參數項目 | 設定檔路徑 | 目前數值 | 說明 |
|---|---|:---:|---|
| 左側面板寬度 | `left-panel.size.px`／`min`／`max` | 268／220／600 | — |
| 右側面板寬度 | `panel.size.px`／`min`／`max` | 368／280／900 | — |
| Rail 寬度 | `left-panel-rail`／`panel-rail`／`min`／`max` | 自動（約 22）／12／200 | 載入時依字形寬度及留白自動設定 |

---

## 7. 檔案與模組架構對照表

本案不更動 Herdr 原廠附帶之任何內建模組，全數採用 Clone 獨立複本或全新外掛實現：

| 功能類別 | 本地檔案路徑 | 職責說明 |
|---|---|---|
| 使用中的 layout | `~/.config/herdr-app/layouts/custom.json`（clone 自 `main`） | 整體工作區、雙側欄、直向與橫向頁籤母版 |
| 按鍵設定 | `~/.config/herdr-app/keys.json` | 全域快捷鍵對照與 Mod 指令觸發 |
| 側欄控制 | `mods/panel-control/` | 直向導覽軌、橫向釘選列、點擊與懸停狀態機核心 |
| 左側內容 | `mods/panel-spaces/`、`mods/panel-agents/` | 空間清單、執行中 Agent 清單自訂複本 |
| 右側內容 | `mods/panel-files/`、`mods/panel-changes/`、`mods/ai-usage/` | 檔案總管、Git 變更檢視、AI 額度監控自訂複本 |
| Pane 命名 | `mods/pane-rename/`、`mods/pane-named/`、`mods/pane-menu/` | 改名對話框、標題高亮渲染、右鍵選單「Rename」 |
| 頂端分頁 | `mods/tabs-usage/` | 現況僅剩分頁清單與視窗控制，Files/Changes/Usage 按鈕邏輯未被渲染 |
| Statusline 接收器 | `mods/ai-usage/capture-claude-usage.cjs`、`mods/ai-usage/capture-agy-usage.cjs` | Claude／Antigravity 額度本地接收器，原子寫入快照 |
| 額度快照 | `data/ai-usage/claude-me.json`、`data/ai-usage/agy.json` | 本地額度快照資料檔（由 `ai-usage` 監聽重讀） |
| Claude（claude-me）statusline 設定 | `~/.claude-me/settings.json` → `statusLine` | — |
| Antigravity statusline 設定 | `C:/Users/p10320115/.gemini/antigravity-cli/settings.json` → `statusLine` | — |

---

## 8. 已知限制與後續待辦

| 序號 | 項目 | 現況描述 | 影響等級 | 建議處置 |
|:---:|---|---|:---:|---|
| 1 | `tabs-usage` 殘留死碼 | 原頂端列 Files/Changes/Usage 按鈕邏輯未被 layout 渲染，但檔案內仍保留完整程式碼，不影響現況行為 | 低 | 之後清理，避免維護誤解 |
| 2 | 部分面板文案仍是英文 | AI 用量面板頂端列、額度無資料提示為英文，與 rail 上已中文化的「檔案/變更/餘額」不一致 | 低 | 是否在地化待確認 |
| 3 | Codex Session 撞名風險 | Session resume 依標題字串比對，非唯一 ID；已知至少 1 筆 Codex session 標題撞名，取最新一筆但未經二次確認 | 中 | 待使用者二次核對重要對話是否正確還原 |
| 4 | 分割比例遺失 | 新版 `pane.split` 無 ratio 參數，舊版不對等分割比例重建後一律變 50/50 | 低 | 屬架構限制，暫時維持 50/50 |
| 5 | 獨立視窗與跨視窗頁籤尚未完成 | 已安裝介面目前只確認主視窗內浮動視窗，尚未確認可從右鍵選單開啟獨立桌面視窗或跨視窗拖曳合併；不據此斷言所有 Herdr 版本都無法實現 | 中 | 待獨立視窗技術規格明確後再規劃 |
| 6 | 拖曳停駐遮罩暫緩 | 拖入側欄顯示藍色半透明落點遮罩、放開後加入並預設釘選，依指示待獨立視窗需求釐清後再處理，目前未實作 | 低 | 配合獨立視窗需求整合 |
| 7 | 現況描述的時效性 | 本文件所有「現況」描述截至本次對話；Herdr 設定檔可能在之後持續被修改 | — | 若與本文件不符，以當下檔案為準並更新本文件 |

---

## 9. 驗收標準與驗證成果

### 9.1 驗收重點清單

- [x] **Pane 命名**：四種觸發方式皆可開啟對話框，存檔即時生效、清空還原自動命名。
- [x] **骨架重建**：舊版 space/tab/pane 結構於新版重現，對應 Claude／Codex 對話可用標題比對 resume。
- [x] **雙側欄 hover／點擊**：hover 僅頁籤本身才預覽、離開即依檢查間隔與延遲收合；點擊頁籤後整個側欄（內容、空白、橫向釘選列、左側 Settings／Add Machine）皆視為駐留範圍，僅點擊側欄外部（pane／menu 等）才解除；左右狀態互不干擾。
- [x] **左側初始化**：即使 `init()` 第一個參數缺省，仍由 `props()` 取得 side，釘選列顯示及 hover 收合不誤控右側。
- [x] **個別釘選**：同側可釘選多個頁籤，項目從直向列移到橫向列；點外部仍顯示釘選內容；全部取消後橫向列隱藏。左側橫向列在 Settings／Add Machine 上方，右側在側欄底部。
- [x] **AI 用量面板基本顯示**：claude-me 顯示 5 小時／每週兩個額度、可各自缺省；Codex 顯示對應 `rate_limits`；agy 顯示各模型群組；claude-work（API Key）固定顯示額度無法取得；60 秒定時重讀＋快照變更即時重讀；過期/缺值顯示 `--%`，不假造 100%。
- [ ] **多 claude-me session 遞增規則的實際多重情境驗證**：規則已實作且通過靜態驗證（見 9.2），但尚未以真實多重 session 併發寫入情境實際操作驗證，不宣稱已實測。

### 9.2 驗證通過紀錄

1. **模組合法性**：`herdr-app check` 對 `panel-control`、`panel-spaces`、`panel-agents` 通過；套用布局後 `status.errors` 為空。
2. **`insidePanel(side, event)` 座標判斷回歸**：涵蓋 content hover 旗標為 `false` 時仍接受側欄內點擊、左側 brand／footer 區塊、雙側底部橫向釘選列皆視為側欄內，外側 pane 與右側 status 區塊正確排除在側欄外。
3. **兩側隔離驗證**：兩側釘選陣列、展開狀態與定時器各自獨立；預覽結束回到釘選內容、無釘選時隱藏、保留目前釘選項目；`init(undefined, cx)` 仍正確控制左側。
4. **Claude 快照遞增規則**：修改後的 `capture-claude-usage.cjs` 通過語法檢查（`node -c`）與 `herdr-app check mods/ai-usage`，`herdr-app status` 無錯誤；**未實際重現多 session 併發寫入情境做功能驗證**。
5. 已檢視雙側欄收起的實際畫面；使用者已確認右側正常並回報左側差異，左側初始化問題已修正。橫向列位置調整後布局載入無錯誤。上述證據不等於所有滑鼠操作情境均已實測。

---

## 轉換紀錄

（尚未轉為 Spec Kit change；暫無紀錄。）
