# Herdr 個人化客製化需求與架構說明書

- 狀態：實作中（頂端應用內選單列、檢視面板清單、面板隱藏機制與浮動停駐系統已完成正式部署並通過獨立複查結案；Herdr-App 已升級至 0.1.13 / Core 0.1.18；對話紀錄與工作組面板已正式部署並整合入「檢視」選單，工作組拖曳排序、狀態小欄、Logo 接線與 KA Fallback、Session 標題快取來源驗證 Provenance 與 Render 無 I/O 經程式碼與 Fixture 獨立複查驗收通過；真實 AI Session 恢復、真 Logo 視覺渲染、真點擊與 GPUI 焦點事件等端對端情境尚待實測）
- 目前決策：依「功能模組與使用者體驗」為核心視角維護本文件（採導覽目錄、版面配置圖、表格化對照、打勾式驗收清單），去重後只保留最新結果，不保留版本編號或調整流水帳。
- 本次範圍：彙整「Herdr 應用程式個人化客製化」（頂端應用內選單列與原生設定呼叫、雙側邊欄檢視選單與面板隱藏機制、左右面板自由搬移與浮動停駐、工作區總覽全模型折疊釘選與 Space 拖曳排序、多模型 AI 額度面板、多模型 AI 對話紀錄中繼管理與安全啟動、工作組持續觀察與分頁集合還原、Pane 命名、快捷鍵對照、Session 重建、Herdr 0.1.13 升級部署與行程保留成果）目前的需求與現況；不含程式修改、不含驗證執行、不影響 Hub 任何有效規格（`docs/specifications/`）。
- 尚未實作：見第 8 節「已知限制與後續待辦」。

> **範圍說明**：本文件描述使用者**個人電腦上 Herdr 終端機多工器應用程式**（`~/.config/herdr-app`）的客製化，與 Saintber Hub 的產品／工具開發無關，不是已採納的 Hub 產品規格，也不建立新 Tool。依指示暫存於本 Hub 的 `docs/proposals/`（直接開發軌），以取得文件治理與索引的落點。
>
> **文件維護方式**：依使用者最新明確指示，本主題文件保持**只由作家（Gemini）執筆修改唯一正本**，中控負責彙整需求，實作代理不再自行修改。去重後只保留最新結果，不另開第二份主稿、不自行編號版本。

---

## 快速導覽目錄

1. [系統全貌與版面配置](#1-系統全貌與版面配置)
2. [雙側邊欄、頂端選單列與面板狀態系統](#2-雙側邊欄頂端選單列與面板狀態系統)
3. [多模型 AI 額度監控與對話紀錄（AI Sessions）](#3-多模型-ai-額度監控與對話紀錄ai-sessions)
4. [Pane 自訂命名與管理](#4-pane-自訂命名與管理)
5. [快捷鍵遷移、Session 復原與工作組（Workgroups）](#5-快捷鍵遷移session-復原與工作組workgroups)
6. [可調參數速查手冊](#6-可調參數速查手冊)
7. [檔案與模組架構對照表](#7-檔案與模組架構對照表)
8. [已知限制與後續待辦](#8-已知限制與後續待辦)
9. [驗收標準與驗證成果](#9-驗收標準與驗證成果)

---

## 1. 系統全貌與版面配置

使用者從舊版 Herdr（`%APPDATA%\herdr\config.toml`）遷移至基於 GPUI-Kit 的新版 Herdr（`herdr-app` + `herdr-core`，目前本機已升級至 App 0.1.13 / Core 0.1.18）。新版沒有原廠設定遷移工具，部分舊功能在新版沒有對應內建指令，透過自訂 Layout（`custom.json`）與自訂 Mod 補回；之後進一步要求能看到本機多個 AI CLI（Claude 訂閱、Claude API、Codex、Antigravity）目前的剩餘額度。

本文件的需求來源有二，**一併視為使用者本人的需求，不分主次或先後**：本對話中使用者對按鍵遷移、pane 命名、space/tab/pane 骨架重建的要求；以及使用者彙整提供的最新需求（頂端應用內選單列、左右側欄檢視與隱藏互動、AI 用量/餘額面板的呈現與資料來源）。

包含範圍：頂端 30px 應用內選單列（檢視／設定）、左側欄底部簡化（僅留 Add Machine，40px）、雙側邊欄檢視選單（狀態分類、重開、搬側與停駐）、面板多途徑「隱藏面板」（保留狀態不刪行程）、鍵盤快捷鍵對照、space/tab/pane 骨架重建與 session resume、pane 命名、左右側欄（總覽／空間／代理、檔案／變更／餘額）的觸發、收合與個別頁籤釘選行為、總覽全模型與 Space 拖曳排序、AI 用量／餘額面板的內容與資料來源、多模型 AI 對話紀錄（AI Sessions）中繼管理與安全啟動、工作組（Workgroups）分頁集合持續觀察與還原管理、左右面板自由搬移與主視窗內浮動停駐系統（含交易鎖與意圖收尾可靠性機制）、Herdr 0.1.13 / Core 0.1.18 升級程序連續性驗證。不包含：Herdr 應用程式以外的其他個人化；不包含本次之後才提出、尚未整理進本文件的新需求。

### 1.1 畫面空間配置圖

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [頂端選單列] 檢視 (View) | 設定 (Settings)                                (30px Menubar)│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [頂端分頁列] Tab 1 | Tab 2 (Z) | Tab 3 ...                           [—] [□] [✕] (Win)│
├───────────────┬────────────────────────────────────────────────────────┬───────────────┤
│ [左側邊欄]    │ [中央主要工作區]                                       │ [右側邊欄]    │
│ Brand 標題列  │                                                        │ 檔案 / 變更 / │
│ ───────────── │ ┌────────────────────────────────────────────────────┐ │ 餘額 內容區   │
│ 總覽 (Worksp.)│ │ Pane 1（標題可命名）                                │ │               │
│ 空間 (Spaces) │ ├────────────────────────────────────────────────────┤ │               │
│ 代理 (Agents) │ │ Pane 2                                             │ │               │
│ ───────────── │ └────────────────────────────────────────────────────┘ │ ───────────── │
│ 橫向釘選頁籤列│                                                        │ 橫向釘選頁籤列│
│ ───────────── │                                                        │ ───────────── │
│ Add Machine   │                                                        │ (直向導覽軌)  │
│ (直向導覽軌)  │                                                        │ [檔][變][餘]  │
├───────────────┴────────────────────────────────────────────────────────┴───────────────┤
│ [底部狀態列] 工作區狀態與連線資訊                                                      │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

> [!NOTE]
> Windows 視窗按鈕（`[—] [□] [✕]`）依 GPUI 原生視窗架構配置於 `tabs-usage` 分頁列，非最頂端的應用內選單列。此為結構設計現況，兩者互不干擾。

### 1.2 客製核心功能摘要

| 模組編號 | 功能名稱 | 核心目標 | 實作方案 |
|:---:|---|---|---|
| **#1** | **雙側邊欄、頂端選單列、面板自由搬移與浮動停駐** | 頂端新增 30px 應用內選單列（檢視／設定），左下側欄簡化為 Add machine（40px）；左右直向導覽軌移除 Hover 自動展開預覽（保留純視覺樣式與拖曳，改為點擊暫留展開與幾何失焦收合）；提供側欄「檢視」面板清單（依側別分類、狀態指示、重開/搬移/停駐）；左側整合「總覽」全模型樹狀面板（Space 拖曳排序、折疊釘選）；兩側直向軌與釘選列支援自由拖曳互搬、浮窗拖回停駐、多途徑「隱藏面板」（保留狀態不刪行程）、單側搬空與空 rail 找回、頁籤獨立釘選搬側轉移、交易鎖與意圖收尾可靠性機制 | `mods/app-menubar/`、`sidebar-footer/`、`panel-control/`、`panel-workspace/`、`workspace-menu/` + 自訂面板副本 |
| **#2** | **多模型 AI 額度面板** | 整合 Claude 訂閱/API、Codex、Antigravity，顯示剩餘 %、重置時間與進度條 | `mods/ai-usage/` + 本地 statusline 擷取 |
| **#3** | **Pane 自訂命名** | 補回新版缺少的 Pane 改名功能，支援雙擊、快捷鍵、右鍵與 Hover 圖示 | `mods/pane-rename/`、`pane-named/`、`pane-menu/` |
| **#4** | **快捷鍵對照遷移** | 沿用舊版慣用的 Pane 導覽、分割、縮放按鍵 | `keys.json` 全域鍵盤對照 |
| **#5** | **舊版 Session 重建** | 復原 2 個空間、9 個分頁、約 20 個 Pane 骨架，接回 CLI 歷史對話 | `session.json` 骨架還原 + `--resume` 指令 |
| **#6** | **多模型 AI 對話紀錄（AI Sessions）** | 列出各家 AI Session 中繼資料；Provider 與餘額設定同源優先＋已安裝來源疊合，保留多 Profile 並共用 `lib/ai-sessions` 讀取；純 Metadata（不讀對話、不碰憑證）；白名單/UUID 驗證、環境變數隔離啟動 | `mods/panel-history/`、`lib/ai-sessions/` |
| **#7** | **工作組（Workgroups）分頁集合管理** | 持續記錄觀察到的 Tab 及 Pane 集合（pane/cwd/provider/profile/session）；支援置頂星號（被點選後以黃色顯示）、同區拖曳排序（持久 order 欄位、5px 門檻、60s 逾期拒絕、焦點還原、CAS 語意重套與變 pin 取消）、三層結構呈現（工作組 → 狀態分組 → Pane 橫向列：狀態小欄、Provider Logo、自訂名稱、對話標題，已開依 Needs you→Done→Working→Idle→未確認→其他排序、已關閉統一「未開啟」，Pane 名稱持久化於 tpl.name 不退回 provider）、Pane 運行狀態圓圈（working spinner/Needs you/idle/done，未開啟中性灰圓帶 tooltip）、Provider Logo（runtime 標記識別、原生彩色、非 AI 留白對齊）、Session 標題雙重來源驗證（Provenance、canonical store 相符、不污染原 profile）與 Render 無 I/O 快取架構（定時刷新、render 純讀快取）、Tombstone 防自動重建、雙向 Rename；單擊跨 Space 切換 Live Tab、雙擊還原至焦點 Space；未知 Session 強制指定、部分失敗補開與 CAS 原子保存防衝突 | `mods/panel-groups/`、`lib/ai-sessions/` |

---

## 2. 雙側邊欄、頂端選單列與面板狀態系統

為釋放中央編輯區域並提升全域視窗操控性，系統整合了頂端 30px 應用內選單列、左右可自動收合側欄、面板自由跨側互搬、獨立釘選、浮窗彈出停駐以及多途徑「隱藏面板」機制。

### 2.1 兩側承載內容與頂端選單列整合

- **頂端應用內選單列（`mods/app-menubar/`）**：
  - 於版面最頂端新增高度 30px 之應用內選單列，常駐提供「檢視（View）」與「設定（Settings）」快顯選單。
  - 點擊「設定」直接調用 Herdr 原生指令 `run("app.settings")` 開啟系統設定面板。
  - Windows 原生視窗控制項（`[—] [□] [✕]`）依架構配置於下一層之 `tabs-usage` 分頁列，選單列不重複繪製視窗按鈕。
- **左側欄底部簡化（`mods/sidebar-footer/`）**：
  - 因設定已移至頂端選單列，左側邊欄底部移除原 Settings 齒輪按鈕，僅保留「Add Machine」按鈕，高度設定為 40px。
  - 採用自建之 `sidebar-footer` 模組，完全不更動 Herdr 原廠 shipped 之 `workspace-chrome`。
- **Root Column 版面骨架保護**：
  - `custom.json` 根節點組織為 column `[menubar, shell]`，精準保留原本 `shell` 內部所有 node id、尺寸與 `.state` 狀態檔，避免版面尺寸回退。
- **左側邊欄**：預設承載「總覽（Workspace）」、「空間（Spaces）」、「代理（Agents）」與「工作組（Groups）」，底部常駐 Add Machine 操作區。
- **右側邊欄**：預設承載「檔案（Files）」、「變更（Changes）」、「餘額（Usage）」與「對話紀錄（History）」。
- **面板自由搬移與單側搬空**：所有面板均可透過直向導覽軌（Rail）或橫向釘選列跨側拖曳互換，左右兩側允許單側完全搬空；單側搬空時 rail 維持常駐最小寬度，並保留右鍵選單以找回（recover）已浮動的面板。
- **頂端列清理**：原分頁列右側重複出現的 Files／Changes／Usage 按鈕已停用，僅保留分頁與視窗控制項。

### 2.2 頁籤互動行為矩陣

| 操作觸發 | 直向導覽軌（Rail） | 側欄展開狀態 | 解除／收合時機 | 說明與邊界條件 |
|---|---|---|---|---|
| **懸停（Hover）** | 滑鼠移入直向頁籤 | 維持原狀（不展開側欄） | 滑鼠離開頁籤 | **正式移除垂直 Rail 上之 Hover 自動展開預覽與定時收合邏輯**；保留純視覺按鈕 hover 樣式、tooltip 與 drag-and-drop handler；游標經過絕不改動面板 stack active 與顯示狀態。 |
| **點擊（Click）** | 點選直向未 pin 頁籤 | 駐留展開（show 並進入 clicked 狀態） | 僅在滑鼠點擊**側欄幾何外部**（menu bar／中央工作區／對側側欄等）時解除（dismiss） | 點擊未 pin 頁籤立即 show 並暫留；點擊側欄內任一處（內容項、空白處、橫向釘選列、左側 Add Machine）皆視為側欄內部，絕不收合；僅在經 `insidePanel` 判定點擊點位於側欄幾何外部時才觸發解除（dismiss 退回可見 pin，無 pin 才收合隱藏整側）。**失焦嚴格限定為點擊側欄外部，不擴張為鍵盤焦點暫切或 OS 視窗失焦**。 |
| **釘選（Pin）** | 點擊圖釘 | 移出直向軌，轉入底部橫向釘選列 | 常駐顯示，不受外部點擊影響 | 針對目前頁籤獨立生效，非整欄開關；可同時釘選多個頁籤並切換；圖釘優先於其他狀態。 |
| **取消釘選** | 點擊已釘選圖釘 | 移回直向導覽軌 | 點擊側欄外部後才收合 | 取消後仍維持點擊展開狀態直到點擊外部；若同側尚有其他釘選項目則回到釘選內容，否則隱藏整側。 |
| **隱藏面板（Hide Panel）** | 點擊側欄標題列最右側「✕」、橫向釘選頁籤末端「✕」或頁籤右鍵快顯選單「隱藏面板」（垂直 rail 完全不設關閉鈕） | 關閉面板顯示；若同側無其他可見項則自動收合側欄 | 點擊當下立即生效；可自頂端「檢視」選單隨時重開 | **僅隱藏顯示，不刪除 block、不關閉終端行程、不刪除內容**；若關閉當前活躍項，優先自動切換至同側其他可見項（優先選釘選項）；`dock.hidden` 分區持久化，`rawPins` 保留釘選記錄，巡檢不自動復活。 |
| **搬側轉移（Move Side）** | 拖曳直向頁籤／橫向釘選項目跨側至對向 rail 或釘選列放開 | 區塊搬移至目標側 | 放開時即時寫入 layout 並轉移釘選狀態 | 拖曳放開即觸發交易鎖與輪詢提交；若該頁籤原為釘選，搬移後釘選狀態自動轉移至目標側橫向釘選列。 |
| **浮動（Float Out）** | 點擊面板浮動按鈕或右鍵選單「浮動視窗」 | 脫離側欄，開啟為 Herdr 內不透明浮窗 | 依使用者操作停駐或關閉 | 非 OS 獨立桌面視窗；不透明背景，標題列具備左右停駐與關閉按鈕；浮動期間原側欄空出或收起。 |
| **浮窗收回停駐（Dock Back）** | 點擊浮窗標題列「✕」或左右停駐按鈕，或拖曳浮窗標題回 rail / 釘選列 | 關閉浮窗，回填至目標側欄或原出發側欄 | 立即關閉浮窗並重入側欄 | **浮窗標題「✕」為停駐收回原側**，tooltip 清楚標示為停駐，與側欄內部之「隱藏面板（✕）」在語意與行為上明確區隔。 |
| **搬空與找回（Recover）** | 將單側所有頁籤搬至對側或全部浮動 | 側欄維持最小軌道寬度 | 隨時可自空 rail 找回浮窗或搬回頁籤 | 單側搬空時 rail 維持常駐；空 rail 保留右鍵選單，點擊「找回浮動面板」可將畫面外或遺失之浮窗重置回預設位置（`{340, 120}`）。 |
| **「檢視」選單操作（View Menu）** | 點擊頂端「檢視」選單中的面板項目（重開同側／搬至指定側／停駐） | 依指令顯示、跨側移動或停駐浮窗 | 點擊後由 `dock.req` 派送交易，成功 commit 即時生效 | 顯示面板即時狀態（已顯示/已關閉/在對側/浮動）；重開時自動取消 hidden 並展開該側欄。 |

### 2.3 核心技術機制

1. **直向導覽軌視覺與直排排版**：
   - **字形、全名化與直排機制**：垂直導覽軌（Rail）標籤名稱與橫向釘選列完全一致，history 統一使用全名「**對話紀錄**」（不再使用「紀錄」簡稱）；「總覽」、「對話紀錄」、「工作組」之 `PLAIN_LABEL` 採用純文字直排，中文 label 不插入人為字間空格，以 `gap(0)` 與 `13px line-height` 呈現緊連直排，並保留原字型、字級、直排方向與必要頁籤 padding；既有「空間」、「代理」、「檔案」、「變更」、「餘額」維持 13px 繁體中文 SVG 單 path 向量字形（旋轉 90 度，未改字形），寬高依字形動態計算。
   - **色彩、留白與左／右間距**：統一採一般前景色（`t.foreground`），文字兩側留白與外層軌道寬度同步（留白 `5px`）；直向頁籤按鈕之垂直間距為**左側 `5px`、右側維持 `2px`**；左側導覽軌頂端獨立增加 `2px` 留白（`pt(2)`），與頂端邊框維持視覺緩衝。
   - **移除 Hover 自動展開預覽**：全面移除直向 rail 項目上滑鼠 hover 觸發 show/trigger 自動展開與定時延遲收合邏輯；保留純視覺按鈕 hover 樣式、tooltip 與拖曳放置（drag drop）handler。游標滑過頁籤絕不改動面板 stack active 與側欄顯示狀態。
   - **無關閉鈕防誤觸**：**垂直導覽軌（Rail）頁籤完全不設關閉「✕」按鈕**，以保持簡潔、防止滑鼠移入時誤觸關閉；面板關閉統一透過側欄標題列、橫向釘選列或右鍵選單操作。
2. **以座標範圍動態判定側欄內外（`insidePanel(side, event)`）**：side header 的 `on_mouse_down_out` 直接拿該次點擊事件的 `event.bounds`／`event.position` 與 viewport 比對整側範圍——動態讀取 `brand` 節點之實際高度計算整側頂端，**精確自適應頂端新增 30px 應用內選單列後的座標位移**。左側包含 brand 與 footer（40px），右側排除底部 status。改以實際螢幕座標判定，徹底避免狀態旗標在短暫切換時造成誤關閉；事件缺少 `bounds`／`position` 時才退回 content 狀態判斷。**點擊側欄外幾何判定為失焦解除（dismiss）唯一來源**，點擊內部任一內容、空白處或底部列均不收合；dismiss 時優先退回可見 pin，無 pin 才收合隱藏整側；失焦絕不擴張為鍵盤焦點暫切或 OS 視窗失焦。保留 window drag、點擊暫留、釘選與拖曳浮動等所有既有規則。
3. **左右側狀態獨立隔離**：`panel-control` 以 `side: "left" | "right"` 管理兩側，釘選清單分存於 `left-panel.pins`／`right-panel.pins`，`clicked`／`trigger`／`content` 狀態亦依側別隔離；初始化透過 `props()` 取得設定，確保左側計時器與頁籤列控制指向左側節點（即使 `init()` 第一個參數缺省）。
4. **自訂副本架構**：頂端使用 `app-menubar`（選單列）；左側底端使用 `sidebar-footer`（Add Machine）；左側內容使用 `panel-workspace`（總覽）、`panel-spaces`（空間）、`panel-agents`（代理）與 `panel-groups`（工作組）；右側內容使用 `panel-files`、`panel-changes`、`ai-usage` 與 `panel-history`（對話紀錄）；布局中 `left-pinned-tabs` 位於 `left-panel-body` 與 `sidebar-footer` 之間，`right-pinned-tabs` 位於 `panel-body` 之後。原廠模組不直接改動。

### 2.4 總覽（Workspace）全模型、折疊釘選與 Space 拖曳排序

「總覽」是左側欄的 `workspace` 面板（`mods/panel-workspace/`，clone 自 `agents`），已重構為包含 Space、Tab、Pane 的完整資料模型（`spaces -> tabs -> panes`）：

- **全模型呈現（含純 Shell）**：所有 Space、Tab 與底層 Pane 均完整列出，無 Agent 狀態之純 Shell 或 Mod Pane 以第 0 分組「Shell」（`otherRow`）獨立呈現，解決了純 Shell 分頁在總覽中不可見的問題；Agent 狀態（Needs you / Done / Working / Idle）僅作為進階裝飾。
- **標題列操作與控制項順序**：
  - **Spaces 標題**：標題常駐保持在左側。
  - **右側控制項最終順序**：由左至右精準為**「計數 → 全部折疊 → ＋」**：
    1. **項目計數（`total`）**：顯示目前總 Pane 數量。
    2. **全部折疊按鈕（`wk-foldall`）**：採用雙 chevron 向量圖示 `mods/panel-workspace/collapse-all.svg`，點擊執行全部折疊，附「全部折疊（已釘選的 tab 保持展開）」操作提示。
    3. **新增空間按鈕（`wk-newspace`）**：最右側「＋」圖示，點擊執行 `run("space.new", {})`，附「新增工作空間」操作提示。
  - **標題列右鍵選單**：標題列點擊滑鼠右鍵開啟快顯選單（`mods/workspace-menu/`，`tab: "workspace"`），提供「全部折疊」項目，透過 `shared("workspace.cmd")` 發送 `{ type: "foldall", at: Date.now() }` 通知面板。
- **空白區域右鍵選單（`workspace-blank`）**：
  - 在清單空白處點擊右鍵開啟 `workspace-menu`（`tab: "workspace-blank"`），提供：
    - 「新增工作空間」：執行 `space.new`。
    - 「新增分頁」：執行 `tab.new`，帶入作用中 Space（或包含作用中 Tab 的 Space）參數 `{ space: cur?.id }`；若當前無任何作用中 Space 則不帶 space 參數依原生命令行為建立。
- **Space 節點操作（拖曳排序、新增分頁與右鍵選單）**：
  - **Space 拖曳排序（Drag-to-Reorder）**：
    - **位移判定門檻**：滑鼠左鍵按下 Space 標題記錄起始座標 `(x, y)`，位移 $\ge 5\text{px}$（`Math.hypot >= 5`）才正式進入拖曳狀態，避免日常點選與微小位移誤觸。
    - **即時視覺指示**：拖曳進行時，被拖曳之 Space 列呈現半透明（`opacity(0.5)`）；落點 Space 列上下緣即時繪製 2px 主題強調色指示線（`div().h(2).bg(t.accent)`，由上往下拖曳標記於列底 `bottom(0)`，由下往上拖曳標記於列頂 `top(0)`）。
    - **跨主機邊界防護**：僅限在**相同 machine**（`space.machine`）之間拖曳排序；跨 machine 不允許放置（`overIndex` 設為 -1，不繪製落點線）。
    - **系統真實順序變更**：左鍵釋放時，若有效落點非自身節點，調用 Herdr 原生指令 `run("space.move", { id: g.id, index: g.overIndex + 1 })`，直接變更系統底層真實的 Space 順序，不只是前端面板的視覺重排。
    - **防衝突與狀態清理保護**：
      - 拖曳釋放時設定 `suppressClick = true`，徹底防止拖曳放開誤觸 Space 折疊／展開點擊事件。
      - Space 列最右側「＋」按鈕與 Tab 圖釘均阻止左鍵冒泡，點擊不會誤啟動拖曳。
      - 滑鼠移出 Workspace 面板（`on_hover(false)`）、面板空白處釋放左鍵、或點擊右鍵開啟選單時，均主動清理並重置 `drag` 狀態，避免拖曳狀態殘留卡死。
  - **新增分頁按鈕**：每個 Space 列最右側設有「＋」按鈕（DOM id 為 `"wk-newtab-" + space.id`），點擊執行 `run("tab.new", { space: space.id })` 並停止事件冒泡，直接在該指定空間內建立新分頁（機器歸屬由 Space 本身決定，不傳遞多餘參數）。
  - **Space 節點右鍵選單**：右鍵重用 Herdr 原廠選單（`mod: "menu"`, `props: { tab: "space", target: { id: space.id } }`），提供原生的 Rename、Worktree 與 Close 等完整功能；右鍵事件停止冒泡，避免被空白處選單覆蓋。
- **Tab 節點操作（獨立釘選與右鍵選單）**：
  - 每個 Tab 項目列提供圖釘按鈕，支援單鍵切換釘選。狀態持久化於 `shared(...)`（自 `localStorage` 遷移），與側欄外層頁籤釘選（`left-panel.pins`）為完全獨立的不同狀態。
  - **釘選連動展開**：點擊釘選時，若該 Tab 或其所屬父 Space 處於折疊狀態，會立即觸發展開。
  - Tab 節點點擊右鍵重用 Herdr 原廠選單（`mod: "menu"`, `props: { tab: "tab", target: { id: tab.id, space: space.id } }`），提供原生的 Rename、New tab、Close 等功能；右鍵事件停止冒泡。
- **清單版型與左側固定進度欄（20px Fixed Column）**：
  - **版型配置**：總覽既有進度指示（Progress Indicator）不再位於各項目列尾端，改為列表左側的**共同 20px 固定欄**（保留面板既有 padding 內距）。
  - **對齊機制**：**先繪製 20px 進度欄，其後方才套用樹狀階層縮排**；因此不同巢狀層級（折疊 Tab、Agent、Sub-agent）的進度指示均統一精準對齊清單左緣，而不是僅移到文字前方。
  - **適用項目範圍**：精準適用於現有具備進度之三種列：
    1. **折疊 Tab（Collapsed Tab）**
    2. **Agent 列**
    3. **Sub-agent 列**
  - **無進度項目維持原狀**：Space、展開的 Tab（Expanded Tab）、第 0 分組 Shell（`otherRow`）及普通 Pane 原本即無進度指示，本次維持原樣、未新增無效進度欄位。
  - **文字縮排與其他互動規則不變**：各層級名稱與展開收合箭頭的原縮排起點完整保留；進度含義（狀態指示）、圖釘按鈕（pin）、更新時間、計數數量，以及節點點擊展開/收合、右鍵快顯選單、Space 拖曳排序等既有行為與規則完全維持不變。
- **折疊規則與操作邊界**：
  - **全部折疊（Fold All）行為**：批次折疊僅針對「未釘選」的 Tab；凡含有已釘選 Tab 的 Space 均豁免保持展開，其餘無釘選 Tab 的 Space 則一併折疊。
  - **手動收合權限（重要）**：Tab 釘選僅作為批次「全部折疊」時的展開豁免旗標，**不等於禁止手動折疊**。使用者平時依然可自由手動點擊已釘選的 Tab 標題進行個別收合或展開。
  - **視覺狀態隔離**：所有折疊/展開僅變更樹狀清單的顯示狀態，絕不影響底層執行中的 Tab 或 Terminal 行程。

### 2.5 面板自由搬移與浮動視窗系統（已正式部署）

為讓使用者依當前任務自由調配操作空間，左右側欄已全面升級為支援面板跨側自由拖曳搬移、主視窗內獨立浮動與停駐還原之完整系統。本系統已正式部署於 `custom.json` 與 `mods/panel-control/`，並通過獨立針對性複查結案：

#### 2.5.1 互動流程與視覺規範

1. **左右側導覽軌與釘選列雙向拖曳（L / R Rail Drag-and-Drop）**：
   - 使用者可直接按住直向 rail 上的頁籤按鈕或底部橫向釘選列項目進行跨側拖曳。
   - 目標側 rail 或橫向釘選列接收到 `mouseup` 後，區塊歸屬即時變更並寫回版面布局。
   - 拖曳過程被拖曳項目呈現半透明反饋，目標區域提供落點高亮指引。
2. **面板浮動（Float Out）為 Herdr 內不透明浮窗**：
   - 觸發方式：點擊面板標題列浮動按鈕，或在頁籤右鍵選單中點選「浮動視窗」。
   - 視窗性質：透過 `openOverlay` 建立於 **Herdr 主視窗內部之不透明浮動視窗**（非作業系統原生獨立視窗，不會在工作列建立新按鈕，不脫離 Herdr 主架構）。
   - 標題列控制項：浮窗頂部提供面板標題、拖曳抓手（Drag Handle）、左側停駐按鈕（「⇽」）、右側停駐按鈕（「⇾」）與關閉按鈕（「✕」）。點擊「✕」自動收回原出發側。
3. **浮窗拖回停駐還原（Dock In）與「✕」停駐語意**：
   - 使用者可按住浮窗標題列直接拖回左側或右側之直向 rail 或橫向釘選列，落點區域收到 `mouseup` 後立即停駐還原並自動調用 `closeOverlay` 關閉浮窗。
   - 點擊浮窗標題列的「✕」**固定為收回出發側停駐**，按鈕之 tooltip 明確標註為停駐回側欄，在語意與功能上與側欄內部的「隱藏面板（✕）」嚴格區分。
   - 多輪浮動、停駐往返操作下，版面結構與項目保持絕對唯一（無重複節點 `dup = false`）。
4. **半透明預覽正式取消**：
   - 經實測調研，拖曳途中動態開啟浮窗會吞噬 `mouseup` 事件，且全螢幕透明圖層存在 z 軸遮蔽衝突。**依使用者裁決，拖曳中之動態半透明預覽浮窗（ghost preview follower）正式取消，不再列為待實作需求**；互動統一採放開落點直接建窗或點擊按鈕方案。
5. **落點防護與三層清理備援**：
   - 釋放落點僅接受具備接收 handler 的區域（左右 rail、橫向釘選列與浮窗標題）；main 終端區與視窗外（如第二螢幕）原生無 `mouseup` 保證。
   - 全面實作三層防殘留機制：
     1. `Esc` 鍵即時取消拖曳狀態。
     2. 下一次滑鼠按下（`on_mouse_down`）自動檢查並強制清理殘留 drag。
     3. 10 秒超時定時器（`timeout: 10000ms`）自動清理殘留拖曳狀態。
     4. 提供明確的「浮動／停駐按鈕」作為純點擊操作備援。
6. **單側搬空與空 Rail 找回（Recover）**：
   - 系統允許左側或右側面板完全搬空（例如所有面板均移至右側或全部浮動）。
   - 單側搬空時，該側直向 rail 維持最小寬度常駐顯示，並保留右鍵快顯選單。
   - 若浮動視窗被關閉或因螢幕解析度變更移至畫面外，點擊空 rail 右鍵選單的「找回浮動面板」，可一鍵將浮窗重置回預設位置（`{ x: 340, y: 120 }`）並開啟。
7. **每頁籤獨立釘選與搬側轉移**：
   - 每個面板頁籤維持完全獨立的釘選狀態。
   - 當已釘選的頁籤被拖曳跨側搬移時，其釘選屬性自動轉移至目標側的橫向釘選列，維持直覺一致。
8. **多途徑「隱藏面板」機制（保留狀態不殺行程）**：
   - **觸發途徑與控制項位置**：
     - **垂直 Rail 頁籤完全無「✕」**：垂直導覽軌頁籤不設關閉按鈕，維持純粹預覽與點擊展開功能，徹底防誤觸。
     - **側欄標題列關閉鈕**：位於標題列最右側，釘選按鈕位於其左側（由左至右：釘選 → 關閉）。
     - **橫向釘選列關閉鈕**：位於每個橫向釘選頁籤的最後控制項（最右側）。
     - **按鈕規格與樣式**：標題列與橫向釘選列之關閉鈕均採用與 Pane 同款之 `close.svg`（14px 向量圖示、`p(3)` 內距，約 20px 點擊命中區）及相同之 hover 樣式。
     - **右鍵快顯選單**：在頁籤項目上點擊右鍵選擇「隱藏面板」。
   - **核心語意**：**所有隱藏操作僅關閉顯示，絕不刪除 layout 中的 block、絕不終止背景終端與 agent 行程、絕不關閉 Space/Tab、絕不刪除面板內部資料或重置狀態**。
   - **活躍面板關閉與自動收合**：若關閉的是當前作用中（展開）的面板，系統自動轉向選取同側其他可見面板（釘選項優先）；若同側已無任何可見面板，則自動將側欄收合為最小寬度。

#### 2.5.2 儲存、可靠性與交易鎖架構（Reliability Architecture）

面板搬移牽涉 Herdr 底層 `layout.set` 與跨模組非同步通訊，`panel-control` 實作了嚴謹的軟體交易架構以保證版面與資料完整性：

1. **`layout.set` 狀態保護（基於 resolved 樹深拷貝）**：
   - **實證破壞現象**：若直接以磁碟 layout 檔或自行拼裝的 JSON 結構呼叫 `layout.set`，Herdr 會重置並清空該 layout 的 `.state` 點擊狀態檔，導致使用者手動調整之面板尺寸（如 LS 寬度縮放）與折疊狀態（`H.hidden`）回退遺失。
   - **正確保存機制**：必須以 mod 內部調用 `layout()` 所取得之 **resolved 記憶體樹**為底進行深拷貝（Deep Clone），將異動後的 block 結構替換入樹狀圖中，再呼叫 `layout.set`。此做法會將使用者 click state 原生整合入 layout 並安全清理 `.state`，實測證實可完整保留使用者自訂尺寸與折疊狀態。操作時禁止手動編輯磁碟上的 `.state` 檔。
2. **軟體交易鎖與非同步輪詢提交（`transact` 機制）**：
   - Herdr 原生指令 `run("layout.set", ...)` 返回值固定為 `null` 且為底層非同步處理。
   - `panel-control` 封裝 `transact(action, fn)` 軟體交易：
     - **Token 鎖保護**：交易開始時產生唯一 token 並設定鎖（超時 6 秒自動失效防卡死）。
     - **非同步輪詢驗證**：呼叫 `layout.set` 後，以非同步計時器定時輪詢核心 `layout()` 是否已反映新樹（`isNew` 判定）；確認反映後才執行 `commit`。
     - **失敗還原路徑**：若輪詢超時（約 2 秒）仍未反映，立即以快照之 `old` 樹進行還原，並再次輪詢確認 `isOld`，確認後才清除交易標記並拋出警告；還原期間發生例外具備完整安全解鎖保障。
3. **Layout 分區隔離與切換防護**：
   - 交易開始時固定捕捉當前版面名稱（`lay = LAY()`），釘選清單（`pins`）與浮窗紀錄（`dock.floats`）均依 layout 名稱嚴格分區隔離。
   - 交易輪詢與提交過程中，若使用者切換 layout（`LAY() !== lay`），交易立即中止，**嚴禁將舊 layout 的樹寫入新 layout**，亦不提交 pins 與 floats，保留意圖記錄（`intent`）交由原 layout 巡檢收尾。
4. **單槽防覆寫保護（Intent Protection）**：
   - `transact` 進入前優先檢查 `shared(INTENT + LAY())`：若前次操作尚未完成收尾，直接返回警告「上一個操作還在收尾，請稍候」，嚴防快速連點破壞狀態。
   - `intent` 記錄異動元資料（`{ id, from, side, pinned, block, at }`），在 commit 成功或還原確認後清除；未收尾之意圖由常駐巡檢機制接管。
5. **選單委派常駐左 Rail 處理（`dock.req`）**：
   - **Task Owner 問題**：快顯選單（popup menu）點擊後即關閉；若在選單的 view 內啟動非同步交易，選單關閉會導致 GPUI 將該 Task 當作棄置而中斷取消，造成區塊已自版面移除卻未開窗或未記錄之狀態半殘風險。
   - **委派機制**：選單點擊後不直接執行交易，而是透過 `shared(REQ)` 發送帶有時間戳與 layout 識別之請求物件 `{ tab, to, at: Date.now(), lay: LAY() }`。
   - **常駐執行端**：常駐於左側 rail 的 250ms 定時器輪詢消費請求。執行端檢查新鮮度：超時 3 秒直接丟棄、跨 layout 請求直接丟棄；消費前先清空 `REQ`，並在 spawn 交易時指定 `{ owner: null }` 保證非同步生命週期存活。
6. **浮窗去重與位置管理**：
   - 浮動視窗 `openOverlay` **不帶動態 `key`**，避免 `windows.json` 空間無限膨脹，改依追蹤之 overlay id 進行單窗去重。
   - 找回浮窗（recover）固定定位於 `{ x: 340, y: 120 }` 並進行螢幕邊界夾取（clamp），徹底避免兩槽記憶皆在畫面外導致無法看見的問題。
   - 浮窗統一設定 `keep: false`；版面切換時浮窗隨之關閉，切回時由巡檢機制依 shared 之 floats 記錄自動重開。
   - **重要聲明**：完整 App 重啟恢復尚未實測，不得宣稱支援跨 App 重啟自動恢復。
7. **「檢視」選單狀態派送與 `dock.hidden` 持久化**：
   - **選單分類與狀態指示**：頂端「檢視」選單按「左側邊欄」與「右側邊欄」分類，各側列出總覽、空間、代理、工作組、檔案、變更、餘額、對話紀錄等面板，即時標註「已顯示」、「已關閉（已隱藏）」、「在對側」、「浮動」四大狀態。
   - **單一歸屬與跨側控制**：每種面板在全域維持單一實體歸屬；選單支援「重開同側」、「搬至指定側」與「浮動面板停駐」。
   - **請求派送與交易提交**：選單指令生成帶有 `at: Date.now()` 與 `lay: LAY()` 之 `dock.req`，委派左 rail 執行非同步交易。僅在交易成功 `commit` 時才取消隱藏（自 `dock.hidden` 移除該 ID）並展開側欄；若驗證超時或交易失敗，精確還原原有之 `wasHidden` 狀態，並清空 `inst.hov` 防止 hover 殘留。
   - **隱藏狀態分區持久化**：`dock.hidden` 依 layout 分區持久儲存於 `shared`；`rawPins` 完整保留被隱藏面板的釘選屬性，確保重開時能無損恢復釘選；巡檢（reconcile）機制嚴格尊重手動隱藏標記，絕不自動復活已隱藏的項目。
   - **全隱藏重開自癒**：即使左右兩側面板全數被隱藏、側欄完全收合，使用者仍可隨時點擊頂端「檢視」選單點選任意面板重開，側欄將順暢還原展開。

#### 2.5.3 狀態遷移架構（LocalStorage 至 Shared）

GPUI-Kit 的 `localStorage` 屬 per-mod-copy 機制，同一模組在不同區塊或浮窗實例間相互隔離，無法跨實例共享：

1. **遷移至全域 `shared(...)`**：
   - `panel-workspace`、`panel-spaces`、`panel-agents` 的持久化狀態（包含折疊清單 `foldedSpace`、`foldedTab`、釘選清單 `pinnedTab`、選中項 `changed`）已全數自 `localStorage` 遷移至 `shared(...)`。
   - 面板無論身處左側、右側或獨立浮窗，均讀寫同一份全域共享狀態，達成 Single State Owner 架構。
2. **多實例隔離保護（`self.seen`）**：
   - 修正模組層全域 `SEEN` 變數；改為實例屬性 `self.seen`，確保多個面板實例共存時（如左右側各開一個 workspace），各自獨立追蹤異動，不發生判定「已讀」而漏更新或互相覆蓋問題。
3. **歷史設定平滑相容**：
   - 遷移採一次性遷入原則：啟動時若 `shared` 無資料但 `localStorage` 存在舊值，自動讀取並寫入 `shared`，同時在原 `localStorage` 保留備份複本，確保使用者現有折疊與釘選設定不遺失。

#### 2.5.4 適用範圍限制與邊界說明

1. **常駐 Rail 依賴限制**：
   - 選單請求（`dock.req`）消費與未收尾意圖（`intent`）之 reconcile 巡檢，依賴於 layout 內具備左側導覽軌（`left-panel-rail`）實例執行定時器。
   - 現行 `custom.json` 具備固定左 rail，故完全適用且穩定運作；若未來切換至完全無左 rail 的個人 layout，選單操作與異常收尾將缺乏執行者。
2. **驗證邊界誠實揭露**：
   - 完整 Herdr 應用程式重啟後之浮窗與 reconcile 行為、真正終端鍵盤焦點收鍵、spaces/agents 雙實例並存、commit 例外故障路徑、`layout.set` 尚未套用即切換 layout、兩側全空選單及 pinned 取消完整流程屬未實機測試之邊界，文件誠實記載。

---

## 3. 多模型 AI 額度監控與對話紀錄（AI Sessions）

在右側邊欄建立一站式 AI 額度監控面板（`ai-usage`）與多模型對話紀錄面板（`panel-history`），涵蓋多帳號、多模型 CLI 的額度水位與歷史 Session 管理。

### 3.1 核心設計原則

- **只顯示額度水位，不估算費用**：只呈現剩餘百分比、重置時間、更新時間；不顯示 token 用量或估算費用，剩餘百分比不是美元餘額，不從消耗 token 反推訂閱額度。
- **完全本地讀取，不經手憑證**：不直接讀取或傳送 OAuth 憑證，不發出網路請求；純粹透過本地官方 statusline 鉤子或 session 日誌讀取。
- **視窗各自缺省容錯**：五小時／每週可各自獨立缺省，完全無歷史資料時標示 `--%`，不假造 100%。
- **缺漏與耗盡時的最後已知數值保留（Last-Known Quota Preservation）**：三家 AI 額度若暫時讀不到新資料（如 Codex 用量耗盡後其 rollout 日誌不再帶 `rate_limits`、或 Antigravity 某模型群組耗盡後該次 statusline 事件不再回報該群組），面板不應清空落回 `--%`，應在該來源所含各額度視窗的最晚重置時間（`maxResetMs()`）內保留最後一次成功讀取到的數值；一旦超過最晚重置時間即視為該週期結束並走回無資料處理，避免無限期殘留過期數值。
- **涵蓋範圍與去重**：涵蓋 Claude 訂閱（claude-me）、Claude API 帳號、Codex、Antigravity（agy）；`sources.json` 優先保留自訂名稱、順序與多帳號，疊合本機已偵測到的項目並去重；未知工具可列出但不假造額度。
- **多 claude-me 帳號 session 共用快照檔時的數字保護**：使用者允許同時在多個 Herdr pane 開啟多個 claude-me 帳號 session，這些 session 共用同一份 `~/.claude-me/settings.json` 的 `statusLine` 設定與同一份快照檔。若不加處理，閒置／過期 session 仍會照 60 秒週期用自己手上較舊、較低的用量覆寫其他較活躍 session 剛寫入的較新數字，造成面板百分比在新舊數字間跳動。因此同一計費視窗（`resets_at` 相同）內的用量寫入**只接受遞增**，不接受較低值覆寫；`resets_at` 不同（進入新視窗）才直接採用新值。
- **Claude 覆寫規則採「同視窗用量遞增比大小」而非「時間戳比較」之設計評估**：statusline 事件觸發時間（哪個 pane 的 60 秒計時器剛好最近 fire）與其資料實際新鮮度（上次真正呼叫 API 取得 `rate_limits` 的時間）無必然關聯——閒置 pane 觸發計時器時可能送出久未動作的舊快取，而剛送出訊息的活躍 pane 資料才是真正最新。因此同一帳號同一計費視窗（`resets_at` 相同）內用量只會遞增，以數值大小遞增作為可靠的新鮮度代理；若進入新視窗（`resets_at` 變更），現有邏輯已無條件採用新值（重置後用量回降、剩餘百分比升高已受正確處理），不需亦不建議改用時間戳比較。
- **不追蹤 Pane 最後執行時間之技術評估**：經查 `herdr.d.ts`，`panes()`、`agents()` 與 `terminals()` 皆無提供絕對時間戳（`agents()` 僅有 `seq` 相對排序）。更關鍵的是，終端活動時間僅代表終端有輸出或被使用，不等於該 session 上次向 API 取得 `rate_limits` 的時間。各 capture 腳本寫入的 `asOf` 時間戳是本機接收到 statusline 事件的當下時間，雖不等於服務端 API 資料實際產生的精準刷新時間，但已是本地架構能取得的最佳時間參考；追蹤 Pane 執行時間無助於判定配額真實新鮮度，因此不另外進行 Pane 執行時間追蹤。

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
        B2 -->|未過期群組合併，原子寫入| C2["agy.json"]
    end

    subgraph Mod_UI ["Herdr UI (mods/ai-usage/main.js)"]
        C1 -->|watchFolder + 60s 輪詢| D["AI Usage 面板渲染<br/>(含 this.lastKnown 記憶體防清空)"]
        C2 -->|watchFolder + 60s 輪詢| D
        B3 -->|直接掃描最近快照| D
        B4 --> D
    end
```

- **雙層數值保留防護機制（記憶體快取 ＋ 磁碟快照合併）**：
  - **記憶體快取層（`mods/ai-usage/main.js`）**：View 內建 `this.lastKnown`（以 source `id` 為鍵）。每次 `load()` 讀取後，狀態為 `ok` 的來源寫入 `lastKnown`；狀態為 `no-data` 但 `lastKnown` 有歷史資料者，透過輔助函式 `maxResetMs()` 檢查該快取所含所有額度視窗的最晚重置時間（Claude/Codex 之 `resets_at`、agy 之 `reset_time`）：若目前時間尚未超過最晚重置時間，才沿用上次資料顯示；一旦超過最晚重置時間，代表該計費視窗已結束，快取立即失效並走回無資料處理（顯示 `--%` / `No local quota data`），不會無限期顯示已過期的舊視窗數字。此機制統一套用於 Claude／Codex／Antigravity 三種來源。
  - **磁碟快照合併層（`mods/ai-usage/capture-agy-usage.cjs`）**：解決原本每次收到 statusline 事件即整份覆寫 `agy.json` 導致本次未回報群組消失之問題。寫入前先讀取舊快照，將本次事件未回報但 `reset_time` 尚未過期的群組合併保留，防止落地快照遺失資料。
  - **互補架構**：`this.lastKnown` 負責程式重啟前的即時記憶體快取，`capture-agy-usage.cjs` 負責磁碟快照本身的完整性，兩者構成雙層互補防護。
- **Claude 訂閱（claude-me）**：`~/.claude-me/settings.json` 的 `statusLine.command` 呼叫 `capture-claude-usage.cjs`，`refreshInterval` 60 秒；由官方 statusline 事件的 stdin 取得 `rate_limits.five_hour`／`seven_day`，原子寫入 `claude-me.json`。寫入前先套用 3.1 所述的同視窗遞增規則；若本次事件缺某個視窗，保留前一份快照中仍未過期的對應視窗。
- **Antigravity（agy）**：`C:/Users/p10320115/.gemini/antigravity-cli/settings.json` 的 `statusLine.command` 呼叫 `capture-agy-usage.cjs`（`enabled: true`），寫入 `agy.json`；寫入前先讀取舊快照合併未過期群組，解決模型耗盡時群組從快照中消失的問題。
- **Codex**：`ai-usage` mod 直接掃描本機 `~/.codex/sessions/**/*.jsonl` 最近的 `rate_limits` 快照，不另外落地檔案；若額度耗盡導致日誌無配額資訊，由 `this.lastKnown` 保持最後數值。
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

### 3.5 多模型 AI 對話紀錄（AI Sessions，`mods/panel-history/`）管理規範

為提供跨模型 CLI（Claude、Codex、Antigravity 等）的一站式歷史對話檢視與安全重啟，系統已部署「對話紀錄」面板模組（`mods/panel-history/`，標題「對話紀錄」，可自頂端「檢視」選單開啟），並由共用腳本模組 `lib/ai-sessions/` 提供底層支援。

#### 3.5.1 Provider 來源整合與三面板共用架構
- **三面板 Canonical 來源同步**：「AI 額度（`ai-usage`）」、「對話紀錄（`panel-history`）」與「工作組（`panel-groups`）」三大面板統一共用相同的标准（canonical）Provider 定義與解析邏輯，確保跨面板資訊完全一致。
- **設定優先＋安裝疊合規則**：以設定檔來源優先（Profile-explicit sources，如 `sources.json`），疊合本機已安裝/已偵測到的來源（Installed sources discovery），完整保留不同 Profile（如個人訂閱與工作 API 設定檔）。
- **非法輸入結構化錯誤與探測失敗提示**：
  - 若傳入非法的 `knownAgents` 輸入，系統回傳結構化錯誤，防止無效資料混入或導致模組崩潰。
  - 當來源探測失敗時，介面**明確顯示不完整或 fallback 狀態提示，而非當作空清單靜默隱藏**。
- **共用讀取腳本**：底層共用 `lib/ai-sessions/` 模組庫（含 `sessions.cjs`、`launch.cjs`、`shell.cjs`、`groups.cjs`），統一負責各家 AI CLI 之 Session 讀取與命令拼裝。

#### 3.5.2 中繼資料邊界與隱私保護原則
- **純中繼資料讀取（Metadata Only）**：面板僅讀取與呈現 Session 中繼資料（如 Session ID、更新時間戳記、模型/代理類型、對話輪數或自訂標籤等）。
- **絕不碰觸對話內容**：**嚴格禁止擷取或讀取對話首句、對話歷程、上下文或使用者輸入內容**，徹底杜絕敏感代碼或商業資訊外洩。
- **絕不讀取或儲存憑證**：**嚴格禁止讀取、快取或儲存使用者之 OAuth Token、API Key 或任何認證憑證（Credentials）**。
- **共享儲存歸屬判定原則**：若多個 Profile 共享同一個 Claude session store，在帳號/Profile 歸屬未獲得明確證據確認前，**必須提示使用者手動顯式選擇 Profile**；**嚴禁直接依據 `quotaFile` 的路徑或 `owner` 之 boolean 旗標粗暴推斷帳號歸屬**。

#### 3.5.3 Session 安全啟動與各 CLI 環境規範（Launch Security）
- **Launch Profile 顯式指定與白名單驗證**：啟動時必須明確指定目標 Profile；目標執行檔與 CLI 必須符合固定白名單（Allowlist），Session ID 必須通過 UUID 格式驗證，並全面校驗 Profile、Account 與 Root 目錄合法性。
- **各 CLI 目錄與環境專屬規則**：
  1. **預設 Claude 目錄（`.claude`）**：啟動時明確 `unset CLAUDE_CONFIG_DIR`，確保回歸官方預設目錄行為。
  2. **非預設 Claude 目錄（如 `.claude-me`）**：啟動時固定指定該專屬 `CLAUDE_CONFIG_DIR` 路徑。
  3. **Codex**：固定使用預設 `HOME` 目錄。
  4. **Antigravity（agy）**：非預設 root 目錄明確標示為不支援（來源不支援明示）。
- **雙 Claude Mode 環境隔離與政策檢查**：兩種 Claude 模式均**嚴格隔離父行程之 Auth、Backend 與 Session 環境變數**（防止父行程憑證、後端位址或既有 Session 污染新行程），並依 Profile 明確設定政策檢查（Policy Check）；**此機制僅確保本地啟動環境隔離與政策合規，不宣稱驗證遠端帳號登入成功**。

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

## 5. 快捷鍵遷移、Session 復原與工作組（Workgroups）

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

### 5.3 工作組（Workgroups，`mods/panel-groups/`）持續記錄與分頁集合還原系統

為彌補 Herdr 缺乏跨 Session 完整工作分頁組合保存與還原的缺口，系統已部署「工作組」面板模組（`mods/panel-groups/`，標題「工作組」，可自頂端「檢視」選單開啟），支援持續自動觀察目前開啟的 Tab 與 Pane 結構，並提供可靠的手動/自動還原與切換功能。

#### 5.3.1 核心機制、穩定映射與生命週期獨立性
- **穩定 `record ↔ tab` 映射與持續觀察**：啟用後，工作組建立穩定之紀錄與分頁（`record ↔ tab`）雙向映射，持續自動觀察環境中的 Tab 及其包含的所有 Pane 集合，完整記錄 `pane / cwd / provider / profile / session` 等中繼資料。
- **重要工作組置頂（Pin）星號樣式與雙向名稱同步（Bidirectional Rename）**：支援以星號將關鍵工作組置頂（Pin）；置頂星號在被點選（啟用置頂狀態）後以**黃色（Yellow）**顯示；工作組名稱與 Live Tab 名稱深度雙向連動，任一端更名即時同步至另一端。
- **生命週期解耦與 Tombstone 防誤重建**：
  - **刪除保存紀錄絕不影響執行狀態**：刪除工作組保存紀錄時，**絕不關閉目前開啟中的對應 Tab，亦絕不刪除底層之 AI Session**。
  - **墓碑標記（Tombstone）**：手動刪除紀錄時寫入 Tombstone 標記，防止觀察器（Observer）在後續輪詢時將被刪項目再次自動重建。
- **舊版資料平滑遷移（v1 Migration）**：支援將 v1 格式之 `live / closed` 紀錄自動遷移至新版結構，並完整保留既有綁定之 Session 資訊。

#### 5.3.2 呈現層次改造與狀態分組（三層階層結構）
- **三層階層架構**：工作組呈現結構全面規範為直觀的三層架構：
  **「工作組 → 狀態分組 → Pane 名稱（角色名稱）」**。
- **已開啟工作組（Live）狀態分組排序與白名單語意**：
  - **排序嚴格比照總覽**：已開啟工作組之即時狀態分組順序嚴格比照 Workspace 總覽邏輯排序：
    **`Needs you` → `Done` → `Working` → `Idle` → `未確認` → `其他`**（若該狀態下無任何 Pane，**空分組不顯示**）。
  - **狀態分組語意與歸屬白名單**：
    - 已知 Agent 依即時運作狀態歸入 `Needs you`、`Done`、`Working` 或 `Idle`。
    - 未知或無法解析之 Agent 狀態一律歸入**「未確認」**。
    - 無 Agent 關聯之純終端或 Mod 分組一律歸入**「其他」**（或 Shell）。
    - 內部生命週期標記 `created` 與證據等級 `unverified` 屬模板與還原進度屬性，**絕不作為 runtime 狀態分組名稱**。
- **已關閉工作組（Closed / Offline）「未開啟」展示與 Pane 名稱持久化**：
  - 當工作組對應之 Live Tab 處於關閉狀態時，狀態分組名稱依 SA 裁決定義統一為**「未開啟」**。
  - **Pane 名稱持久化存續**：於「未開啟」分組下列出該工作組依 `tpl.name`（保存 `pane.names` 自訂名稱，live title 僅作顯示 fallback 不持久化）所保存之有效 Pane 名稱（角色名稱），**不退回預設 provider 名稱**，且**絕不顯示過期舊狀態**，確保介面語意真實、自訂命名在 Tab 關閉後完整存續。
- **Pane 運行狀態圓圈與中性符號規範**：
  - **每 Pane 最前固定狀態小欄**：各 Pane 名稱左側設有固定小欄，統一沿用 `panel-workspace` 現行 `statusEl` 語意、顏色與原生動畫：
    - **Working**：原生旋轉動畫 spinner（進程處理中）。
    - **Needs you**：blocked / error 之 Needs you 警告圖示（等待使用者互動）。
    - **Idle**：空心圓（空閒待命中）。
    - **Done**：實心圓（任務完成）。
    - **統一狀態 Normalization**：runtime 來源與既有狀態分組桶（status bucket）完全共用相同之狀態正規化邏輯；顯示維持使用 Pane 自訂名稱，絕不強制替換成 agent 名稱。
  - **未開啟工作組與中性符號**：
    - **未開啟工作組**：一律以**中性灰空心圓**呈現，並帶有明確標記與 tooltip「**未開啟**」，絕不混淆標示為運行中之 Idle。
    - **無 Agent 之純 Shell / Mod**：呈現**中性灰圓**並附 tooltip「**非Agent／其他**」。
    - **狀態未知（Unknown）**：呈現**中性灰圓**並附 tooltip「**狀態未確認**」。
    - **失聯項目**：呈現中性圈與失聯標記。
    - **無障礙圖示備援**：所有圖示均具備相應之樣式、形狀或文字備援，絕不只依賴顏色區分。
  - **恢復進度次文字與點擊穿透**：
    - 內部還原進度與證據狀態（`created`、`unverified`、`failed`）一律維持次文字（secondary text）顯示，**絕不冒充為 runtime working 或 done 狀態**；未開啟工作組絕不抓取過期舊狀態。
    - 最前端之狀態符號小欄**絕不攔截整列點擊事件**，點擊仍正常觸發 Space / Tab 切換或跳轉。
- **Pane 列橫向排列與 Provider Logo / Session 標題規範**：
  - **橫向排列階層與緊湊間距**：各 Pane 列統一依序呈現：
    `[14px 狀態小欄] → [14px Provider Logo 欄] → [Pane 自訂角色名稱] → [ · 對話標題] 次文字`。
    各欄位之間維持約 **4px 間距（gap）**，保持單列緊湊橫向排版，**不更動整體 row 階層架構**。
  - **AI 識別原則與 Provider Family 規範**：
    - **禁止依自訂名或外層 pwsh 臆斷**：嚴格禁止僅按自訂名稱（如含有 "Gemini"）或外層 `pwsh.exe` 推斷為 AI；優先依據 live terminal / pane 官方 runtime Agent 標記（如 `status.app`、已識別之 `program`）；外層包裹之 `pwsh.exe` 絕不蓋過內部明確的 `antigravity` / `gemini` 狀態；無明確 runtime 證據時一律維持 nonAI 留白 14px。
    - **agy / antigravity 家族一致性**：若 runtime 為 `agy` / `antigravity`，其 session 與 provider family 一律沿用 `agy`，**絕不擅自竄改為另一獨立的 gemini CLI**。
  - **Provider Logo 接線規格與非 AI 留白**：
    - **圖示映射、KA Fallback 與原生彩色**：由 live pane / terminal 映射取得完整 Program 物件或明確 icon metadata；Live 優先採用原生圖示（native icon），`knownAgents` 為 fallback（Claude / Codex / agy 等正確映射，切換 profile 不改變 provider logo）；`agy` / `antigravity` 允許使用 Gemini / Antigravity 原生圖示；**若 `knownAgents` 物件存在但其 `icon` 為 `null`，必須回退至內建 SVG fallback 圖示**；**保留原生彩色圖示**，絕不強制套用 `t.foreground` 或 `muted` 單色化。
    - **panes 欄位驗證邊界**：panes 欄位（`PaneInfo.app`、完整 `Program` 物件）已由獨立代理核對型別與實際 API 存在；Runtime `pwsh + app antigravity` 識別、原 Session 保護、完整 Program 物件接線、Render 純讀快取、async 換綁皆已通過驗證，**不再列為僅型別推定**（真實 Logo 視覺渲染維持未測限制保留）。
    - **非 AI 留白對齊**：非 AI 關聯之純 Shell / Mod Pane 絕不放置假 AI logo，該欄**留白 14px** 維持垂直齊平對齊；若圖示缺失，以中性 placeholder 搭配 provider tooltip 作為 fallback 呈現。
    - **事件純透無干擾**：Provider Logo 純作視覺展示，無獨立 click handler，**絕不攔截拖曳重排與整列 row click 事件**。
  - **Session 對話標題定義、來源驗證與 Render 無 I/O 架構**：
    - **對話標題定義與 Pane 名稱優先**：共用 `ai-sessions` 解析之明確對話標題（title），非以內部 UUID 為主，且嚴格不讀取對話首句或使用者憑證；Pane 名稱仍由 `pane.names` / 保存模板優先，**嚴禁將 session title 覆寫或混淆為 Pane 名稱**。
    - **標題快取雙重來源驗證（Provenance）**：
      - **雙重來源證明**：不論精確快取（exact）或借用標題（alias），皆**必須具備且嚴格驗證 `provider` + 來源 `canonical store`（連同 `profile + UUID`）雙重來源證明**。
      - **成功 Listing 失效舊快取**：當次成功之 listing 查詢**僅依當次有效來源驗證並更新**，同時自動**失效舊 store / provider 之快取**；**絕不沿用舊快取，亦絕不以新 store 重新標記舊值**。
      - **真正的查詢失敗保護**：僅在遭遇真正的查詢失敗（如磁碟暫時無法讀取）時，才允許安全保留**可核對同來源之 `lastKnownSessionTitle`** 供介面顯示；當 sessionId 或 profile 變更時主動清空舊 title 快取。
    - **精確 Profile 優先與 Canonical Store Alias 解析**：
      - 查詢標題時以精確 `profile + sessionId` 優先。
      - **Canonical Store 跨 Profile Alias**：僅在共用 `ai-sessions` 可確認兩 profile 之 sessions 根目錄 `realpath` / canonical store 相符時，才得以 `(canonical store id, provider family, UUID)` 作為 metadata-only alias 查詢 title；**絕不讀取 auth / settings credential 或對話首句**。
      - **Alias 僅借用顯示，絕不污染資料**：alias 查得之標題**絕不污染或修改 `record.profile`、`sessionId`、`evidence` 或 `auth`**；同 store 跨 profile 僅借用 title 供介面顯示；後續 launch 仍要求原 profile 明確選定／驗證，**嚴禁為修復 title 將 profile 擅改為 `claude-work`**。
      - **舊 Alias 衝突防護**：同 Store Metadata Alias 若遇同一 store + UUID 出現多標題衝突時，立即失效並退回 fallback，絕不繞過衝突顯示過期或錯誤快取。
    - **Render 絕不啟動 I/O 架構**：
      - **徹底移除 render 內調用 `refreshTitles` / `exec` 外部程序的邏輯**；
      - 改由 `init()` 載入完成或既有 tick / 定時器觸發（TTL 60s / 單一有界 batch / 在途 guard）；
      - **Render 階段純讀取記憶體快取**，保障介面渲染流暢無卡頓與競態。
    - **Codex / Gemini「待指定」能力限制與邊界 Fallback**：
      - **缺乏行程證據能力限制**：目前系統架構**缺乏自 live terminal 映射至精確 Session ID 的可靠行程證據**（Claude 具備 `pid-file` 可自動精準對映；Codex 與 agy 官方 CLI 均無此機制）。依既有設計規範，Codex 與 Gemini (agy) 於啟動時保持 `sessionId = undefined`，列尾次文字呈現『`· 待指定`』。
      - **嚴禁臆測猜配**：必須由使用者透過工作組既有之『指定 session』操作入口手動選定，**嚴格禁止單憑 cwd、最近 Session 時間或 Pane 自訂名稱猜配綁定**。
      - **顯示格式與 Fallback 規則**：
        - 呈現格式統一為 `Pane名稱 · Session標題`（同列空間不足時 truncate，後段對話標題以 `t.dim` 較淡次文字呈現）。
        - 有 `sessionId` 但無有效對話標題：顯示『未命名對話 · <ID前8碼>』。
        - AI Pane 但尚無 `sessionId`（或缺乏可靠行程證據）：顯示『待指定』。
        - 非 AI 之 Shell / Mod：保持原樣，不附加任何 session 標題尾綴。

#### 5.3.3 工作組拖曳排序與分區持久化規範（Drag-to-Reorder）
> [!NOTE]
> 本節之拖曳互動機制、焦點生命週期還原、60s 逾期拒絕、CAS expectedPinned 變 pin 取消與 dense normalize 補正已獲程式碼與 Fixture 獨立複查驗收通過（真實滑鼠拖曳點擊與真 GPUI 焦點事件順序維持未測限制保留）。
- **Pinned 與分區排序規則**：
  - **置頂優先**：已釘選（pinned）工作組在清單渲染中永遠維持在未 pin 項目之上。
  - **分區獨立重排**：僅允許在**同分區內部**進行拖曳重排（即 pinned 區內互相重排，或未 pin 區內互相重排）；**跨分區 drop 一律視為無效**，且**絕不改變項目的 pin 狀態**（嚴格禁止透過拖曳隱式切換 pin）。
  - **切換 Pin 之落點**：使用者點選星號取消 pin 或設定 pin 時，該項目直接加入目標分區尾端，其他項目相對順序保持不變。
- **持久 `order` 欄位與向下相容**：
  - 每個工作組紀錄採用持久化的 `order` 欄位維護排序權重（record id 保持穩定，新增欄位向後相容）；歷史舊資料依其原 `createdAt` 進行穩定初始化。
  - 渲染排序規則統一為：**Pin 群組 → `order` 權重 → `createdAt` / `id` fallback**；絕不依賴 store 陣列的記憶體偶然順序或擅自竄改 `createdAt`，徹底避免 observer 輪詢或 CAS 重寫時發生意外重排。
- **拖曳互動機制、焦點生命週期與防誤觸**：
  - 比照既有 Space 拖曳機制：滑鼠位移 $\ge 5\text{px}$ 門檻才正式啟動拖曳（未過門檻前保留既有單擊切換與雙擊還原）、落點處繪製 accent 主題色上下落點指示線（2px）、被拖曳項目來源呈半透明 `opacity(0.5)`。
  - **焦點生命週期嚴格保護**：僅在跨越 5px 門檻之**真 drag 發生時才能奪取焦點**，普通 click 絕不搶奪焦點；拖曳結束（drop）或取消時，**系統自動還原按下前的 pane 焦點**。
  - **視覺指示即刻清理**：遭遇取消、按 `Esc` 鍵、逾期超時或下次按下（`nextpress`）時，一律即刻清除上下落點指示線與來源半透明樣式。
  - **60s 有界逾期拒絕提交**：`dragEnd` 時嚴格檢查 60 秒（60s）有界逾期；若拖曳超過 60s 則**明確拒絕提交排序儲存**，但仍保留點擊抑制（`suppressClick = true`），防止滑鼠釋放時誤觸分頁還原或切換。
  - 各功能按鈕（星號 pin、改名 rename、刪除 delete、重試 retry、手動指定 session 等）點擊均阻止冒泡，絕不誤啟動拖曳；按 `Esc` 鍵或滑鼠移出面板空白處自動取消拖曳。
- **CAS 嚴格驗證與 Dense Normalization**：
  - 拖曳排序之 CAS 操作以語意化 `{ sourceId, targetId, position: "before" | "after" }` 為依據；`dragStart` 時記錄雙方之 `expectedPinned` 狀態。
  - **變更 Pin 嚴格取消**：提交與 CAS 重套時，兩筆 record 之 pin 狀態均必須與起始分區嚴格一致；**任一紀錄變更 pin 狀態則取消該次重排**（若兩者一起換區亦同樣取消），並向使用者提示。
  - **Dense Normalization**：若 `order` 欄位出現過大值或非安全整數（non-safe integer），自動稠密正規化（dense normalize）為同分區之連續顯示順序。
  - 若重套時目標 record 已被刪除，系統自動取消該次排序並提示使用者；新增之工作組紀錄自動附加於未 pin 分區之尾端。

#### 5.3.4 點擊切換、雙擊還原與補開語意
- **已開啟狀態（Live Tab 存在）—— 單擊切換 Space + Tab**：
  - 當工作組對應的 Live Tab 處於開啟狀態時，**滑鼠單擊立即跨 Space 切換至該既有 Space 與 Tab**，絕不重複建立分頁。
- **未開啟狀態（Offline / Closed）—— 雙擊在觸發 Space 還原**：
  - 當工作組目前無對應 Live Tab 時，**滑鼠雙擊在觸發當下的焦點 Space 恢復 Pane 集合**。
- **無歷史資料邊界限制**：工作組僅自功能啟用後的觀察資料起算，**無歷史資料前絕不宣稱能找回過去所有歷史 Tab**。
- **未知 Session 指定與 `pending` 補開機制**：
  - 若還原時某 Pane 的 AI Session 未知，系統**必須提示使用者指定，嚴禁靜默啟動新對話**。
  - **指定後轉 `pending` 可補開**：使用者完成 Session 指定後，原本未 live 之項目自動轉為 `pending` 狀態，支援直接補開。
  - **去重與補開邊界**：已成功 `created` 之 Pane 具備嚴格去重保障，補開時絕不重複開啟；**補開主要限於無 live 終端的 `failed / blocked / pending` 項目，若某項目已有 live 終端但內部 CLI 程序啟動失敗，系統不保證自動修復**。

#### 5.3.5 狀態分離、失聯保護與 CAS 儲存防護
- **`tpl / live / prog` 三層狀態分離與穩定 `paneKey`**：
  - **保存模板（`tpl`）**、**觀察中的 Live 狀態（`live`）**、**還原進度（`prog`）**三者資料結構嚴格分離，各 Pane 採用持久穩定的 `paneKey` 追蹤。
- **Pane 名稱持久化規範（`tpl.name` 與 `pane.names` 來源）**：
  - 常駐觀察器（recorder）依據穩定之 `paneKey`，將即時運行中來自 `shared("pane.names")` 最後已知之**有效自訂 Pane 名稱**保存於模板（`tpl.name`）。
  - **Live Title 不持久化**：運行中終端即時之 Live Title 僅作為介面顯示時之 fallback，**絕不持久化至保存模板（`tpl.name`）**，嚴防動態終端輸出標題覆蓋或污染使用者命名意圖。
  - 當 Live Tab 關閉後，工作組清單於「未開啟」分組下依然直接列出**所保存之 Pane 名稱**，**絕不退回預設 provider 名稱**，確保使用者自訂名稱在 Tab 關閉後完整存續。
- **失聯（`> 10s`）與關閉之模板保護**：
  - 部分恢復失敗或單一 Pane 失聯**絕不刪除保存模板（`tpl`）**。
  - 當某 Pane 失聯超過 10 秒（`> 10s`）時，系統僅將其標記為「失聯（missing）」，並提供**明確的手動移除入口**，不自動抹除模板項目。
  - 當整個 Live Tab 被關閉時，系統完整保留其 `tpl` 保存模板，供日後雙擊還原。
- **超容量拒寫與禁自動刪歷史**：**嚴格禁止自動刪除未 pin 的歷史紀錄**；當達到容量上限時，系統**明確拒絕寫入並向使用者發出警告提示**。
- **CAS 衝突重套與 `opId / lease / intent` 防重複**：
  - 儲存採用 CAS（Compare-And-Swap）原子機制，發生寫入衝突時自動重新讀取並重套操作（Re-apply）。
  - 結合唯一操作識別碼（`opId`）、租約鎖（`lease`）與意圖標記（`intent`）大幅減少並發或重試時的重複建立（註：此為降低重複建立之同步保護，**非完整系統崩潰恢復保證**）。

#### 5.3.6 目前能力限制與版面邊界
- **公開 API 缺乏 Split Tree 與比例控制**：Herdr / GPUI-Kit 公開 API 無原分割方向與分割比例（Ratio）還原介面；工作組**僅恢復 Pane 集合與 `cwd`**，並按預設 `right / down` 分割規則展開，**不保證原分割方向與比例**。
- **架構邊界原則**：堅持不讀寫 Herdr core 內部私有的 layout document（`docs.json` / `doc.set`）。

#### 5.3.7 Evidence 證據等級與 `expect` 模板保護
- **使用者指定一律 `unverified`**：凡由使用者手動指定的 Session（含缺乏可靠 live session evidence 之 Codex 與 Antigravity），一律標記為 `unverified`（未驗證），**嚴禁妄稱「已恢復（resumed）」**。
- **`resumed` 嚴格判定條件**：僅限具備**本輪 Claude runtime `pid-file` 證據**，且 `profile / provider / session / gen` 四項全數吻合一致時，才標記為 `resumed`（設定目錄 config dir 本身不等於帳號歸屬證明）。
- **`expect` 防污染保護**：透過 `expect` 期望值比對，防止錯誤或過期的執行期證據反向修改或污染保存模板（`tpl`）。

---

## 6. 可調參數速查手冊

以下為目前設定檔的實際值（含使用者已手動調整過的項目），非建議值。

### 表 1：側邊欄導覽軌與動畫參數（`mods/panel-control/main.js`）

| 參數項目 | 程式碼變數／位置 | 目前數值 | 說明 |
|---|---|:---:|---|
| 頂端應用內選單列高度 | `mods/app-menubar/` | 30px | 頂端常駐 menubar，提供「檢視」與「設定」選單 |
| 左側底部工具列高度 | `mods/sidebar-footer/` | 40px | 移除 Settings 齒輪，僅保留 Add machine 按鈕 |
| 左側導覽軌頂端留白 | `mods/panel-control/main.js` 的 `pt(2)` | 2px | 僅左側導覽軌生效，與頂端邊框維持視覺緩衝 |
| 導覽文字左右留白 | `TAB_TEXT_PADDING` | 5px | 直向文字兩側邊界緩衝 |
| 總覽／對話紀錄／工作組 直排文字規格 | `PLAIN_LABEL` | `gap(0)`、`13px line-height` | 垂直 rail 標籤與橫向一致，history 統一全名「對話紀錄」（不用「紀錄」簡稱）；中文 label 不插入人為字間空格，緊連直排，保留原字型／字級方向與必要頁籤 padding |
| 空間／代理 SVG 字形尺寸 | `WIDTH`／`HEIGHT` | 12×34px | 既有 SVG 單 path 向量字形（未改字形），依左側字形計算的框高 |
| 檔案／變更／餘額 SVG 字形尺寸 | `WIDTH`／`HEIGHT` | 約 11.5×34.4px | 既有 SVG 單 path 向量字形（未改字形），依右側字形微調 |
| 導覽項目間距 | `rail.render()` 的 `gap(...)` | 左側 5px／右側 2px | 直向頁籤按鈕間垂直間距（左側為 5px，右側維持 2px） |
| Rail 頁籤文字顏色 | 同上 `render()` | `t.foreground` | 與一般文字同色 |
| 收合檢查間隔 | `panel-control` 的 `insidePanel` | 點擊外部即刻生效 | 垂直 rail 已移除 hover 自動展開；展開後僅在點擊側欄幾何外部時解除暫留並收合（優先退回可見 pin，無 pin 隱藏）；失焦不擴張為鍵盤焦點或 OS 視窗 |
| 收合檢查延遲備援 | 收合定時器參數 | 200ms | 獨立延遲備援參數（垂直 rail hover 自動展開已移除，僅供特定動態邊界定時器收合復原） |
| 橫向釘選列高度 | `left-pinned-tabs`／`right-pinned-tabs` | 32px | 有釘選項目才顯示 |
| 頁籤釘選清單 | `left-panel.pins`／`right-panel.pins` | 各側獨立的頁籤 ID 陣列 | — |
| Space 拖曳啟動位移門檻 | `mods/panel-workspace/main.js` | 5px | 滑鼠位移 $\ge 5\text{px}$ 進入拖曳，防點擊誤觸 |
| Space 拖曳落點指示線高 | 同上 `div().h(2).bg(t.accent)` | 2px | 拖曳落點列上下緣強調色指示線 |
| Space 拖曳中列透明度 | 同上 `el.opacity(0.5)` | 0.5 (50%) | 被拖曳 Space列之半透明效果 |
| 總覽進度欄固定寬度 | 同上 `mods/panel-workspace/main.js` | 20px | 清單左側固定進度欄，後方套用樹狀縮排以確保三層進度左緣齊平 |
| `dock.req` 請求有效時限 | `mods/panel-control/main.js` | 3000ms (3s) | 超過 3 秒或跨 layout 之選單請求直接丟棄，防陳舊重播 |
| 交易鎖（Token Lock）超時時限 | 同上 `LOCK` | 6000ms (6s) | 防止例外或熱重載導致交易鎖永久卡死 |
| 巡檢收尾（Reconcile）週期 | 同上定時器 | 2000ms (2s) | 左側 rail 定時巡檢收尾未完成之 intent |
| 選單請求輪詢週期 | 同上定時器 | 250ms | 常駐左側 rail 定時檢查並消費 `dock.req` |
| 浮窗找回（Recover）預設座標 | 同上 `openFloat` / `recover` | `{ x: 340, y: 120 }` | 找回浮窗之安全預設位置，含螢幕邊界夾取（clamp）防出界 |
| 拖曳狀態防殘留超時 | 同上 `drag` 清理定時器 | 10000ms (10s) | 視窗外或終端區放開無 `mouseup` 時之防卡死定時清理 |
| 工作組置頂星號樣式 | `mods/panel-groups/` | 黃色（Yellow） | 工作組置頂（Pin）星號在被點選後以黃色醒目顯示 |
| 工作組呈現層次結構 | 同上 `mods/panel-groups/` | 三層結構 | 工作組 → 狀態分組 → Pane 橫向列（狀態小欄、Provider Logo、自訂名稱、對話標題）；已開依 Needs you → Done → Working → Idle → 未確認 → 其他排序（空分組不顯，created/unverified 不作 runtime 狀態）；已關閉統一「未開啟」且保存 pane.names 自訂名稱（live title 僅作顯示 fallback 不持久化），不退回 provider、不顯過期狀態 |
| 工作組 Pane 橫向欄位排版與間距 | 同上 `mods/panel-groups/` | 4px gap | 橫向依序：[14px 狀態小欄] → [14px Provider Logo 欄] → [Pane 自訂角色名稱] → [ · 對話標題] 次文字（各欄間隔 4px gap，不更動整體 row 階層） |
| 工作組 Provider Logo 規格 | 同上 `mods/panel-groups/` | 14px 原生彩色圖示 | 由 live pane/terminal 映射完整 Program 物件或 icon metadata（Live 優先 native icon，knownAgents fallback，若 knownAgents 存在但 icon 為 null 則回退內建 SVG fallback；Claude/Codex/agy 正確映射，agy/antigravity 可使用原生圖示，profile 不改 provider logo）；panes 欄位（PaneInfo.app、完整 Program 物件）已核對型別與實際 API 存在通過驗證，非僅型別推定（真實 Logo 視覺渲染維持未測限制保留）；AI 識別優先依 runtime Agent 標記（status.app/program），禁依自訂名含 Gemini 或外層 pwsh 臆斷（agy 家族沿用 agy 不擅改 gemini CLI）；無 runtime 證據維持 nonAI 留白 14px；缺圖 placeholder+tooltip；純展示無 click 不攔拖曳與整列點擊 |
| 工作組 Session 標題格式、來源驗證與 Render 無 I/O 架構 | `lib/ai-sessions/`、`mods/panel-groups/` | 有界 TTL 快取／Render 純讀 | `Pane名稱 · Session標題`（t.dim 次文字）；精確 profile+id 優先，不論 exact 或 alias 皆須具備且嚴格驗證 provider + canonical store 雙重來源證明（provenance）；成功 listing 僅依當次有效來源驗證並失效舊 store/provider 快取（絕不沿用舊快取或以新 store 重標舊值，僅真失敗才保留可核對同來源之 lastKnown）；canonical store 相符時以 (store id, provider family, UUID) 作 metadata-only alias 查 title（同 store+UUID 遇多標題衝突立即失效退回 fallback；不讀憑證/首句，不污染 profile/id/evidence/auth，launch 仍須原 profile，禁擅改 profile 為 claude-work）；Codex / Gemini 缺乏 live terminal -> 精確 Session ID 行程證據，保持 sessionId = undefined 顯『· 待指定』，須由使用者手動指定，嚴禁單憑 cwd/最近 session/自訂名猜配；Render 絕不啟動 I/O（徹底移除 render 調用 refreshTitles/exec，改由 init load 或定時 tick/timer 觸發，TTL 60s／單一有界 batch／在途 guard，render 純讀快取）；保存 lastKnownSessionTitle 供 closed 顯示，變更 profile/id 清舊 title；fallback『未命名對話 · <ID前8碼>』／『待指定』／非 AI 無尾綴 |
| 工作組拖曳啟動位移門檻 | 同上 `mods/panel-groups/` | 5px | 滑鼠位移 $\ge 5\text{px}$ 進入真 drag 奪取焦點，拖曳結束或取消還原按下前 pane 焦點；未達門檻普通 click 絕不搶奪焦點，保留單擊切換與雙擊還原 |
| 工作組拖曳逾期拒絕時限 | 同上 `mods/panel-groups/` | 60000ms (60s) | dragEnd 檢查 60s 有界逾期，超過則拒絕提交保存，但仍保留 suppressClick 防誤觸 |
| 工作組拖曳落點指示線高 | 同上 `mods/panel-groups/` | 2px | 拖曳落點上下緣主題 accent 強調色指示線；取消、Esc、60s 逾期、下次按下 nextpress 即刻清除指示線與來源半透明 |
| 工作組拖曳中來源透明度 | 同上 `mods/panel-groups/` | 0.5 (50%) | 被拖曳工作組列呈現半透明視覺反饋 |
| 工作組分區排序規則與 CAS 嚴格驗證 | 同上 `mods/panel-groups/` | 同區重排／order 持久化 | pinned 永在未 pin 之上；同區重排，跨區 drop 無效且不改變 pin；切換 pin 加入目標區尾端；render 依 pin group → order → createdAt/id 排序；dragStart 記 expectedPinned，任一變 pin（含一起換區）或目標刪除則取消；order 過大或非安全整數 dense normalize |
| Pane 運行狀態符號小欄 | 同上 `mods/panel-groups/` | 固定小欄圖示 | 沿用 panel-workspace statusEl：working spinner、Needs you、idle 空心圓、done 實心圓；未開啟以中性灰空心圓＋tooltip『未開啟』，非 Agent shell/mod 帶『非Agent／其他』，unknown 帶『狀態未確認』；不攔整列點擊 |
| 工作組 Pane 失聯標記門檻 | `mods/panel-groups/store.js` | 10000ms (10s) | Pane 失聯超過 10 秒僅標記失聯並提供手動移除入口，不自動刪除保存模板 `tpl` |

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
| `this.lastKnown` 記憶體快取 | `mods/ai-usage/main.js` | 狀態為 `no-data` 且未超過 `maxResetMs()` 最晚重置時間時沿用上次 `ok` 資料 | 統一套用於 Claude／Codex／agy；超過最晚重置時間自動失效落回 `--%`，不無限期殘留 |
| Claude statusline 重讀頻率 | `~/.claude-me/settings.json` → `statusLine.refreshInterval` | 60 秒 | — |
| Claude 快照同視窗覆寫規則 | `mods/ai-usage/capture-claude-usage.cjs` | 同一 `resets_at` 下以 `used_percentage` 遞增判定新鮮度（不採時間戳），較低值不覆寫既有快照 | 見第 3.1、3.2 節 |
| Antigravity 快照合併規則 | `mods/ai-usage/capture-agy-usage.cjs` | 寫入前讀取舊快照，合併本次未回報但 `reset_time` 尚未過期之群組 | 防止模型群組自磁碟快照遺失 |
| Antigravity statusline | `C:/Users/p10320115/.gemini/antigravity-cli/settings.json` → `statusLine` | `command` 指向 `capture-agy-usage.cjs`，`enabled: true` | — |

### 表 3：版面寬度與系統設定（`layouts/custom.json`）

| 參數項目 | 設定檔路徑 | 目前數值 | 說明 |
|---|---|:---:|---|
| 版面根節點結構 | `custom.json` 的 `root` | column `[menubar, shell]` | menubar 高 30px，shell 保留原 node id、尺寸與 `.state` |
| 左側面板寬度 | `left-panel.size.px`／`min`／`max` | 268／220／600 | — |
| 右側面板寬度 | `panel.size.px`／`min`／`max` | 368／280／900 | — |
| Rail 寬度 | `left-panel-rail`／`panel-rail`／`min`／`max` | 自動（約 22）／12／200 | 載入時依字形寬度及留白自動設定；單側搬空時維持常駐 |

---

## 7. 檔案與模組架構對照表

本案不更動 Herdr 原廠附帶之任何內建模組，全數採用 Clone 獨立複本或全新外掛實現：

| 功能類別 | 本地檔案路徑 | 職責說明 |
|---|---|---|
| 使用中的 layout | `~/.config/herdr-app/layouts/custom.json`（clone 自 `main`） | 整體工作區、雙側欄、直向導覽軌與橫向頁籤母版，root column `[menubar, shell]`，支援區塊跨側搬移與隱藏 |
| 按鍵設定 | `~/.config/herdr-app/keys.json` | 全域快捷鍵對照與 Mod 指令觸發 |
| 頂端選單列 | `mods/app-menubar/` | 頂端 30px 應用內選單列，常駐提供「檢視」與「設定」快顯選單；調用原生指令 `app.settings` 與派送 `dock.req` |
| 左側底部 | `mods/sidebar-footer/` | 左側邊欄底部單一「Add Machine」按鈕自訂複本（高 40px，未改動 shipped `workspace-chrome`） |
| 側欄與浮動控制 | `mods/panel-control/` | 直向導覽軌（左側頂端 2px 留白、頁籤間距左 5px／右 2px、`PLAIN_LABEL` 緊連直排、完全無✕）、橫向釘選列（末端 close.svg 關閉鈕）、側欄標題列（最右 close.svg 關閉鈕，釘選在左）、面板自由搬移（L/R 雙向拖曳）、主視窗內浮動停駐狀態機核心（含交易鎖 `transact`、`dock.req` 請求委派、`dock.hidden` 隱藏持久化、`rawPins` 釘選保護、`intent`＋`reconcile` 巡檢收尾、空 rail 找回） |
| 左側內容 | `mods/panel-workspace/`、`mods/panel-spaces/`、`mods/panel-agents/` | 總覽全模型清單（Spaces）、空間清單、執行中 Agent 清單自訂複本；持久狀態（折疊/釘選/選中）全數遷移至 `shared`，模組 `SEEN` 改為 `self.seen` 實例隔離，舊 `localStorage` 一次性遷入並保留回復副本 |
| 右側內容 | `mods/panel-files/`、`mods/panel-changes/`、`mods/ai-usage/` | 檔案總管、Git 變更檢視、AI 額度監控自訂複本（含 `this.lastKnown` 與 `maxResetMs()` 逾期失效防清空） |
| 總覽面板 | `mods/panel-workspace/`、`mods/workspace-menu/` | 總覽全模型樹狀清單（左側共同 20px 固定進度欄、三層巢狀進度左緣齊平、Space 拖曳排序、全部折疊向量圖示、tab 釘選、Space/Tab 節點右鍵重用原廠選單、Space 新增分頁、純 Shell 顯示、標題＋新增空間）與快顯選單（標題全部折疊、空白處新增空間/分頁，clone 自 `menu`） |
| 備份索引總檔 | `~/.config/herdr-app/backups/BACKUP-INDEX.md` | 歷史客製化、搬移複查與正式部署之操作備份索引清單總檔 |
| 更新前環境快照 | `backups/preupdate-20261105-121912/` | 升級至 Herdr 0.1.13 前環境完整快照與 hash 驗證備份 |
| 總覽排序前備份 | `backups/panel-workspace-before-spacesort-20261105.js` | 實作 Space 拖曳排序前之歷史安全複本 |
| 面板搬移部署備份 | `backups/panel-docking-20261105/` | 面板自由搬移、浮動停駐與選單隱藏系統五至七輪複查與部署安全複本（含 `main.round5.bak.js` 等歷史檔案） |
| 對話紀錄與工作組備份 | `backups/history-groups-20261106/` | 對話紀錄（`panel-history`）、工作組（`panel-groups`）與 `lib/ai-sessions` 部署與修復安全複本 |
| 最終拖曳與布局驗證備份 | `backups/final-drag-20261105/` | 真 Herdr layout 區塊拖曳、openOverlay 浮窗與 layout.set resolved 樹保留驗證備份檔 |
| 總覽折疊圖示 | `mods/panel-workspace/collapse-all.svg` | 全部折疊專用之雙 chevron 向量圖示 |
| 對話紀錄面板 | `mods/panel-history/` | 多模型 AI Session 歷史清單面板自訂模組；純中繼資料展示，安全隔離啟動 |
| 工作組面板 | `mods/panel-groups/` | 工作組分頁集合管理面板自訂模組；持續觀察、雙向命名、單擊跳轉、雙擊焦點還原、去重補開 |
| AI Session 共用函式庫 | `lib/ai-sessions/` | 跨面板共用之 Provider 解析、Session 讀取與啟動指令拼裝模組（含 `sessions.cjs`、`launch.cjs`、`shell.cjs`、`groups.cjs` 等） |
| Pane 命名 | `mods/pane-rename/`、`mods/pane-named/`、`mods/pane-menu/` | 改名對話框、標題高亮渲染、右鍵選單「Rename」 |
| 頂端分頁 | `mods/tabs-usage/` | 現況僅剩分頁清單與視窗控制，Files/Changes/Usage 按鈕邏輯未被渲染 |
| Statusline 接收器 | `mods/ai-usage/capture-claude-usage.cjs`、`mods/ai-usage/capture-agy-usage.cjs` | Claude（同視窗遞增）／Antigravity（未過期群組合併）本地接收器，原子寫入快照 |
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
| 5 | 【已正式部署】左右側欄自由搬移與浮動停駐系統（部署於 custom.json） | 左右側 rail 與橫向釘選列雙向拖曳搬移、選單/按鈕浮動開窗、浮窗拖回停駐還原、左右停駐按鈕與「✕」收回原側已正式部署；半透明預覽取消；`layout.set` 以 resolved 樹深拷貝保留自訂尺寸（LS 210）與折疊狀態並清除 `.state`；交易鎖、`dock.req` 委派常駐左 rail（3s 逾期/跨 layout 丟棄）、intent 單槽防覆寫與 reconcile 巡檢機制均通過獨立針對性複查結案。無左 rail 之 layout 沒有請求/意圖恢復執行者屬適用範圍限制（現行 custom layout 具備固定左 rail，不受影響）。完整 App 重啟後恢復尚未實測 | 低 | 現行 custom layout 正常運作；跨 App 重啟恢復待後續版本實測 |
| 6 | 【已實作防護】終端區與視窗外釋放之三層清理備援 | 拖曳放開在 main 終端區或視窗外（如第二螢幕）無 block 收到 `mouseup` 事件；已全面部署限定 handler 落點、`Esc` 取消、下次按下清殘留、10 秒超時清理，並提供明確的「浮動／停駐按鈕」作為操作備援 | 無 | 防護機制已落實，無需額外處置 |
| 7 | 現況描述的時效性 | 本文件所有「現況」描述截至本次對話；Herdr 設定檔可能在之後持續被修改 | — | 若與本文件不符，以當下檔案為準並更新本文件 |
| 8 | 【已修復】總覽面板純 Shell 可見性 | 原過濾邏輯僅顯示 Agent 狀態項目的限制已修復；現採用全模型（`spaces -> tabs -> panes`），純 Shell 分頁與 Mod Pane 均列於「Shell」分組 | 無 | 已修復納入全模型渲染 |
| 9 | Company 空間出現未具名分頁（待釐清） | 測試期間發現 Company 空間出現名稱為「3」的分頁，未擅自關閉或歸因，待使用者確認是否為其手動開啟之正常分頁 | 低 | 待使用者確認，不擅自定性為 Bug |
| 10 | 【已升級至 0.1.13 / Core 0.1.18】版本升級現況與模組相容性評估 | 已由 Codex 透過官方 `app.update` 成功升級至 App 0.1.13 / Core 0.1.18；升級前後核對 21 個 pane 一致、24 個終端行程及前景 PID 不變、custom layout 與焦點保留、4 個側欄 mod 通過 check。此實證驗證了更新重啟保留現存程序（session / process continuity），**不等於完整系統冷重啟（cold boot）恢復保證**。客製 keys.json 未自動獲得新預設（`ctrl-shift-f` / `ctrl-?` 需手動加）；客製 clone 模組官方修復（如 `panel-agents` 忙碌重繪修正 #485、`panel-files` Windows 路徑修正）尚未移植，官方 spaces worktree 自動排序會改原生順序**未部署** | 低 | 現況運行穩定；後續依需求手動補齊 keys.json 與移植 panel-agents 忙碌修復 |
| 11 | Windows 視窗按鈕位置與頂端選單列分層（架構觀察） | Windows 視窗控制按鈕（`[—] [□] [✕]`）依 GPUI 架構配置於下一層之 `tabs-usage` 分頁列，非最頂選單列；頂端選單列與分頁列各自獨立運作，非錯誤 | 低 | 維持現行分層設計，頂端選單列不重複繪製視窗按鈕 |
| 12 | 【架構限制】工作組無法恢復精確分割方向與比例 | Herdr / GPUI-Kit 公開 API 無查詢或設定 Pane Split Tree 拓撲與分割比例接口；工作組僅恢復 Pane 集合與 `cwd`，依預設 `right / down` 布局展開，無法保證原分割方向與比例；堅持未採讀寫 core `docs.json` 或 `doc.set` 內部未公開 schema | 低 | 維持公開外掛邊界，待 Herdr 官方提供版面比例公開介面 |
| 13 | 【證據限制】AI Session 活性證據等級、PID Reuse 與帳號歸屬邊界 | 使用者手動指定一律標記為 `unverified`；僅本輪 Claude runtime `pid-file` 且 `profile / provider / session / gen` 四項全數一致才標記為 `resumed`（透過 `expect` 防止錯誤證據竄改模板，config dir 本身不等於帳號證明）；Codex 與 Gemini (agy) 因目前架構缺乏 live terminal -> 精確 Session ID 的可靠行程證據，依既有規範保持 `sessionId = undefined` 顯『· 待指定』，嚴格禁止單憑 cwd、最近 Session 或 Pane 自訂名稱猜配，須由使用者手動選定；runtime PID 驗證中 reader 端尚未獨立比對 Win32 `CreationDate`，未全面排除極端 PID reuse；已有 live 終端但內部程序啟動失敗不保證自動修復（補開主要限無 live 的 `failed / blocked / pending`） | 中 | 嚴守證據標示（unverified vs resumed），共享 Claude store 歸屬未明時強制手動選擇 Profile |
| 14 | 【操作邊界】代理技能規範與中控派工 ID 操作限制（非產品需求） | 舊 `~/.agents/skills/herdr` 之 `HERDR_ENV` 屬舊版 TUI 規範，非新版 herdr-core 技能，本機未改動原檔，現依 `hc --skill` / `herdr-app --skill`；工具 `HC_TERMINAL_ID` 曾因分頁切換為其他 pane `t12`，不得逕自當派工中控，需核對具名代理／Space／Tab 顯式以 Terminal ID 派工（本對話中控 `t1n`，PG `t1v`）；此屬代理協作操作邊界限制，不轉寫為 Herdr 產品需求 | 低 | 中控調度時顯式核對 Terminal ID 與代理名稱 |

---

## 9. 驗收標準與驗證成果

### 9.1 驗收重點清單

- [x] **頂端應用內選單列與設定開啟**：頂端 30px 應用內選單列（檢視／設定）正常顯示；點擊「設定」正確開啟原生 `app.settings`；左下側欄 Settings 圖示移除，僅保留 Add machine（40px）；root column `[menubar, shell]` 保留原 node id 與尺寸/狀態。
- [x] **「檢視」選單分類與狀態派送實測**：「檢視」選單按左右側欄分類列出六大面板，即時反映已顯示、已關閉、在對側、浮動狀態；重開同側、搬至指定側、浮動面板停駐操作正常；每種面板單一歸屬；`dock.req` 帶 lay/at 交左 rail 交易，成功 commit 才取消 hidden，失敗保留原 hidden 狀態。
- [x] **面板隱藏機制、關閉/隱藏語意與直向 Rail 排版驗證**：垂直 rail 完全不設關閉鈕（截圖確認無✕）；垂直 rail 標籤名稱與橫向釘選列一致，history 統一全名「對話紀錄」（不再使用「紀錄」簡稱）；左側垂直頁籤間距設為 `5px`、右側維持 `2px`；中文 label 不插入人為字間空格，總覽／對話紀錄／工作組之 `PLAIN_LABEL` 以 `gap(0)`、`13px line-height` 呈現緊連直排（原字型/字級方向與必要頁籤 padding 保留），既有空間／代理／檔案／變更／餘額 SVG 單 path 未改字形（`herdr-app check` 與 `status` 通過，截圖確認單一「總覽」緊連直排；多頁籤 `5px` 間距與 `history`／`groups` 實際外觀尚未目視，不宣稱全測）；面板關閉由側欄標題列最右側「✕」（釘選在其左）、橫向釘選頁籤末端「✕」或頁籤右鍵快顯選單「隱藏面板」觸發；二者關閉鈕均採用 pane 同款 `close.svg`（14px 向量圖示、`p(3)` 內距，約 20px 命中區與相同 hover 樣式）；各途徑均僅關閉顯示，不刪 block、不關終端/space/tab、不刪內容；`dock.hidden` 按 layout 隔離持久保存；關閉活躍項自動切換其他可見項（優先釘選），無可見項自動收合側欄；`rawPins` 保留隱藏 pin，reconcile 不復活手動隱藏項；兩側全隱藏可自「檢視」選單重開；浮窗「✕」維持收回原側停駐，tooltip 與隱藏語意明確區隔。
- [x] **Herdr 0.1.13 / Core 0.1.18 升級程序連續性驗證**：官方 `app.update` 升級前後核對 21 個 pane 對應一致、24 個終端及其前景 PID 不變、custom layout 與焦點保留、4 個側欄 mod check 通過。
- [x] **Pane 命名**：四種觸發方式皆可開啟對話框，存檔即時生效、清空還原自動命名。
- [x] **骨架重建**：舊版 space/tab/pane 結構於新版重現，對應 Claude／Codex 對話可用標題比對 resume。
- [x] **直向 Rail 移除 Hover 自動展開與點擊駐留／失焦收合驗收**：直向 rail 正式移除 hover 自動展開與延遲收合邏輯（游標經過不改 stack active 與顯示狀態，保留純視覺 hover 樣式、tooltip 與拖曳放置）；點選未 pin 頁籤立即 show 並 clicked 駐留展開；側欄內任意處（內容、空白、橫向釘選列、左側 Add Machine）均不收合；僅在滑鼠點擊側欄幾何範圍外部（menu bar／中央工作區／對側側欄等，經 insidePanel 判定）才觸發解除（dismiss 退回可見 pin，無 pin 才收合隱藏整側）；失焦嚴格限定為點擊側欄外部，不擴張為鍵盤焦點暫切或 OS 視窗失焦；左右側狀態獨立隔離。
- [x] **左側初始化**：即使 `init()` 第一個參數缺省，仍由 `props()` 取得 side，釘選列顯示及 hover 收合不誤控右側。
- [x] **個別釘選**：同側可釘選多個頁籤，項目從直向列移到橫向列；點外部仍顯示釘選內容；全部取消後橫向列隱藏。左側橫向列在 Add Machine 上方，右側在側欄底部。
- [x] **總覽全模型與純 Shell 顯示驗證**：載入層與截圖驗證 spaces → tabs → panes 完整階層，非 agent 終端與一般 mod 分頁於「Shell」分組（rank 0）下列出（未逐一操作所有 mod 分頁）。
- [x] **總覽控制項順序與折疊實測**：Spaces 標題保持在左，右側控制項最終順序為「計數 → 全部折疊 → ＋」（`herdr-app check mods/panel-workspace` 通過、截圖確認按鈕順序與無錯誤）；點擊標題雙 chevron 折疊圖示（`collapse-all.svg`），未釘選項目折疊、釘選項目保持展開（按鈕實際點擊尚未逐項端對端實測）。
- [x] **總覽標題新增空間實測**：點擊標題「＋」按鈕能正確調用 `space.new` 建立空間（測試之 `feature02` 空間已於實測後刪除關閉）。
- [x] **Spaces 拖曳排序實測**：建立自有暫存空間 `tmp-t1v-a`、`tmp-t1v-b` 實測，拖動 b 到 a 上顯示半透明與落點 accent 指示線，`herdr-app ls` 驗證空間真實順序由 a, b 變更為 b, a，放開未誤觸折疊；暫存空間已於測後刪除清理。
- [x] **總覽左側 20px 固定進度欄與多層對齊驗證**：總覽既有進度指示由列尾改至列表左側共同 20px 固定欄，進度欄後方才套用樹狀縮排；`herdr-app check mods/panel-workspace` 通過，截圖核實折疊 Tab、Agent、Sub-agent 三層進度左緣一致（保留面板既有 padding）；名稱與展開箭頭縮排起點保留；Space／展開 Tab／Shell 分組／普通 pane 維持無進度；未修改布局結構，狀態值有變；進度之實際點擊與所有狀態外觀未逐項實測。
- [x] **多模型 AI 對話紀錄與三面板 Provider/Launch 程式與 VM 驗收**：對話紀錄與工作組已正式部署並整合入「檢視」選單可開啟；三面板共用 canonical 設定優先＋安裝疊合、非法 `knownAgents` 結構化錯誤、探測失敗顯示不完整/fallback 提示（非當空清單）、launch profile 明選、共享 Claude store 歸屬未確認須選 profile、各 CLI 目錄規則（預設 Claude `unset CLAUDE_CONFIG_DIR`、非預設固定 dir、Codex 固定 `HOME`、agy 非預設 root 不支援）及雙 Claude mode 環境變數隔離與政策檢查，均通過純 VM 測試（13 PASS / 0 FAIL）與靜態核對（**此為程式與 VM 驗收，不宣稱驗證遠端帳號登入成功或真實 AI 對話恢復**）。
- [x] **工作組（Workgroups）核心邏輯、呈現層次、Fixture 與自建 Shell Tab 驗收**：通過獨立針對性複查結案（無阻擋問題）；Fixture 與自建測試 Shell Tab 已實測涵蓋：穩定 `record ↔ tab` 映射、三層呈現層次（工作組 → 狀態分組 → Pane 名稱/角色名稱，已開依 Needs you → Done → Working → Idle → 未確認 → 其他排序且空分組不顯、未知 agent 歸「未確認」、無 agent shell 歸「其他/Shell」、created/unverified 不作 runtime 狀態；已關閉統一「未開啟」且保存 `pane.names` 自訂名稱於 `tpl.name`、live title 僅作顯示 fallback 不持久化，不退回 provider、不顯過期舊狀態）、置頂（Pin）星號在被點選後以黃色顯示、已開單擊跨 Space 切換不重複、未開雙擊於觸發 Space 恢復 Pane 集合、雙向 rename／delete＋Tombstone、未知 Session 指定後未 live 項轉 `pending` 補開、已 `created` 不重開、`tpl / live / prog` 分離與 `paneKey` 穩定、部分恢復或失聯 `> 10s` 僅標記失聯保留模板並提供明確移除入口、Tab 整體關閉保留 `tpl`、超容量拒寫提示與禁自動刪歷史、CAS 衝突重套操作、唯一 `opId / lease / intent` 鎖接管、user 指定僅 `unverified` 與 `expect` 防錯證據改模板、v1 `live / closed` 紀錄平滑遷移保留 Session（**此為程式邏輯與 Fixture／Shell Tab 驗收，不代表真實 AI Session 恢復已全面實測**）。
- [x] **工作組拖曳排序與分區持久化規範驗證**：同區獨立重排（pinned 區內或未 pin 區內重排，跨區 drop 無效且不變更 pin 狀態）；點選星號切換 pin 加入目標區尾端；持久化 `order` 欄位（以 pin group → order → createdAt/id 排序，不靠 store 陣列偶然順序或改 createdAt）；比照 Space 拖曳之 5px 移動門檻、accent 上下落點指示線、來源半透明 0.5、mouseup 提交 CAS 保存、拖曳後 suppress click 防誤觸；按鈕阻止冒泡不啟動 drag；dragEnd 檢查 60s 有界逾期，超時拒絕提交但保留 suppressClick；僅跨 5px 真 drag 奪取焦點，普通 click 絕不搶焦點，結束或取消時還原按下前 pane 焦點；取消／Esc／逾期／nextpress 清除指示線與半透明；CAS 採 record id + before/after 語意重套，dragStart 記錄 expectedPinned，任一變 pin（含一起換區）或目標刪除則取消；order 過大或非安全整數 dense normalize 為同區顯示順序（**程式碼與 Fixture 獨立複查驗收通過**）。
- [x] **工作組 Pane 運行狀態圓圈與中性符號規範驗證**：每 Pane 最前固定狀態小欄，沿用 panel-workspace statusEl 語意、顏色與原生動畫（working spinner、Needs you、idle 空心圓、done 實心圓），使用 Pane 自訂名不強制換 agent 名；未開啟工作組以中性灰空心圓帶 tooltip『未開啟』，絕不混淆為 Idle；無 agent shell/mod 帶『非Agent／其他』，unknown 帶『狀態未確認』，失聯帶中性圈與失聯標記；圖示具備樣式/文字備援不只靠顏色；created/unverified/failed 維持次文字不冒充 runtime 狀態；符號小欄不攔整列點擊（**程式碼與 Fixture 獨立複查驗收通過**）。
- [x] **工作組 Provider Logo 與 Session 對話標題規範驗證**：橫向欄位依序為 `[14px 狀態小欄] → [14px Provider Logo 欄] → [Pane 自訂角色名稱] → [ · 對話標題]` 次文字（各欄間隔 4px gap，不更動整體 row 階層）；AI 識別禁止依自訂名稱（如含 Gemini）或外層 pwsh.exe 臆斷，優先依 status.app / program runtime 標記（外層 pwsh 不蓋過明確 antigravity/gemini 狀態，無證據留白 14px；agy/antigravity 沿用 agy 家族不擅改 gemini CLI）；panes 欄位（`PaneInfo.app`、完整 Program 物件）已由獨立代理核對型別與實際 API 存在，Runtime pwsh+app antigravity 識別、原 Session 保護、完整 Program 物件接線、Render 純讀、async 換綁皆已通過驗證，不再列為僅型別推定；Provider Logo 由 live pane/terminal 映射取得完整 Program 物件或 icon metadata（Live 優先 native icon，knownAgents fallback，若 knownAgents 存在但 icon 為 null 回退內建 SVG fallback，agy/antigravity 可使用原生圖示，profile 不改 provider logo），保留原生彩色圖示不強制單色化，非 AI shell/mod 留白 14px 維持垂直齊平，缺圖中性 placeholder+tooltip，Logo 純展示無 click handler 不攔拖曳與整列 click；Session 標題精確 profile+id 優先，不論 exact 或 alias 皆須嚴格驗證 provider + canonical store 雙重來源證明（provenance），成功 listing 僅依當次有效來源驗證並失效舊 store/provider 快取（絕不沿用舊快取或以新 store 重標舊值，僅真失敗才保留同來源 lastKnown），canonical store 相符時以 (store id, provider family, UUID) 作 metadata-only alias 查 title（同 store+UUID 遇多標題衝突立即失效退回 fallback；不讀憑證/首句，alias 絕不污染或修改 profile/id/evidence/auth，同 store 跨 profile 僅借 title 顯示，launch 仍須原 profile 明選驗證，禁擅改 profile 為 claude-work）；Codex / Gemini 目前架構缺乏 live terminal -> 精確 Session ID 的可靠行程證據，保持 sessionId = undefined 顯『· 待指定』，嚴格禁止單憑 cwd、最近 Session 或 Pane 自訂名稱猜配，需由使用者自既有入口手動選定；Render 絕不啟動 I/O 架構（徹底移除 render 內調用 refreshTitles/exec，改由 init load 完成或既有 tick/timer 觸發，TTL 60s / 單一有界 batch / 在途 guard，render 純讀快取）；格式為 `Pane名稱 · Session標題`（t.dim 次文字）；邊界 fallback（有 ID 無有效標題顯『未命名對話 · <ID前8碼>』、無 ID 之 AI 顯『待指定』、非 AI shell/mod 不加 session 尾綴；**程式碼與 Fixture 獨立複查驗收通過**）。
- [ ] **Spaces 拖曳排序邊界測試**：跨 machine 拖曳拒絕放置、拖出面板外自動取消拖曳狀態，尚未實體操作驗收。
- [ ] **總覽節點與空白處右鍵選單端對端操作**：Space 節點右鍵、Tab 節點右鍵重用原廠選單，空白處右鍵彈出 `workspace-blank` 選單（新增空間/分頁）；因實體滑鼠操作干擾防護，尚未逐項實測端對端驗收。
- [ ] **Space 列新增分頁與 Close 行為端對端實測**：Space 列最右「＋」按鈕新增分頁（DOM id `wk-newtab-[space.id]`）、關閉空間/分頁原生 Close 調用（未包含二次確認彈窗，依原廠 run 行為）尚未逐項實測端對端驗收。
- [ ] **Tab 圖釘切換與持久化實測**：Tab 圖釘點擊切換、`shared` 持久化與手動展開/收合之端對端操作待使用者實測驗收。
- [x] **真 layout 區塊拖曳、浮窗生成與停駐還原原型實測**：使用真 layout block（`tmp-t1v-dnd2`）＋ `openOverlay window` 實測，L/R rail 雙向拖曳搬移、L 拖 DZ 放開建不透明浮窗、浮窗標題拖回直向 rail 或橫向 H 停駐還原（`closeOverlay`）、`shared` 保存 pin/折疊狀態、LOG 收 up 取消、Esc 取消皆通過；項目維持唯一（`dup = false`）；原型已清理（MD5 吻合）。
- [x] **`layout.set` 與 click-state 保存技術驗證**：實證直接以磁碟檔或自組 tree 替換會清除 click-state 檔（尺寸 LS 210 回 170、`H.hidden` 遺失）；實證以 `layout()` resolved 樹深拷貝為基底可完整保留尺寸與折疊狀態並寫回。
- [x] **正式側欄面板自由搬移與浮動停駐部署**：左右側 rail 與橫向釘選列雙向拖曳搬移、選單/按鈕浮動開窗、浮窗拖回直向 rail 或橫向釘選列停駐還原（`closeOverlay` 關窗）、浮窗左右停駐按鈕與「✕」收回原側已正式部署於 `custom.json` 與 `panel-control`；每頁籤獨立釘選且搬側自動轉移；單側搬空與空 rail 找回（recover）實測通過；項目維持唯一（`dup = false`）。
- [x] **交易鎖、選單請求委派與意圖收尾可靠性實測**：軟體交易鎖（Token Lock）＋輪詢確認 commit、驗證失敗還原確認、快速連點防護、操作中途切換 layout 隔離防覆寫、選單 `dock.req` 委派常駐左 rail（3 秒過期／跨 layout 丟棄）、單槽 intent 防覆寫與左 rail reconcile 巡檢收尾已實測通過。
- [x] **雙 Workspace 實例並存與雙向折疊狀態同步實測**：工作區、空間與代理狀態已全面遷移至 `shared`，模組改採 `self.seen` 實例欄位隔離；實測兩個 `panel-workspace` 實例並存時雙向折疊狀態即時同步且不互相覆蓋。
- [x] **終端區與視窗外釋放防殘留備援**：限定落點接收、`Esc` 取消、下次按下清理殘留、10 秒超時清理與按鈕停駐備援已實作通過。
- [ ] **浮窗、選單與側欄未測邊界驗收**：
  - 側欄標題列最右關閉鈕、橫向釘選頁籤末端關閉鈕與 Spaces 右側控制項之實際點擊未逐項實測（以 check 通過、status.errors 為空、截圖確認順序與 rail 完全無 X 為準）。
  - 左側導覽軌多頁籤同時顯示時之 `5px` 垂直間距，以及 `history`（對話紀錄）／`groups`（工作組）頁籤於直向 rail 上的實際渲染外觀尚未目視實測（截圖僅確認目前單一「總覽」緊連直排，不宣稱全測）。
  - 總覽進度指示之實際點擊與所有狀態外觀未逐項實測（以 check 通過、status.errors 為空、截圖確認三層左緣對齊為準）。
  - 例外故障路徑（commit/reconcile 拋錯時的精確還原）與 hover 殘留 UI 未單獨實測。
  - DPI 與特殊螢幕高度適應未實測。
  - 完整系統冷重啟（cold boot）恢復未測（本次僅驗證更新重啟保留現存程序）。
  - GPUI 真正終端鍵盤收鍵/焦點恢復未測。
  - spaces / agents 雙實例並存未測。
  - commit 拋出例外之故障路徑未測。
  - `layout.set` 尚未套用即切換 layout 未測。
  - 兩側全空選單及 pinned 取消完整流程未測。
  - 工作組與對話紀錄之真實 AI Session resume、遠端帳號登入、API 計費扣款與真實 Claude `resumed` 完整證據流程未端對端實測（嚴禁宣稱所有 pane/session 恢復皆已實測）。
  - 工作組拖曳排序、工作組 Provider Logo 與 Session 標題之實體 UI 滑鼠點擊（單擊跳轉、雙擊還原、Pin、Rename、失聯移除、補開等）未逐項端對端實測；真實 Logo 視覺渲染、真實點擊、真 GPUI 焦點事件順序、真 resume 未測限制，以及 Codex / agy 官方 CLI 缺乏 PID-file 行程證據依規格維持『待指定』需手動指定之能力限制明確保留，不宣稱全端到端已測。
  - 工作組與對話紀錄跨完整 App 冷重啟（cold boot）與非預期崩潰恢復未測。
  - 在途 `exec` 超過 `lease` 租約時限後的副作用、未知 `tabId` 崩潰時間窗口未測；runtime PID 驗證中 reader 尚未獨立比對 Win32 `CreationDate`（未全面排除極端 PID reuse）；已有 live 終端但內部程序啟動失敗不保證自動修復（補開主要限無 live 的 `failed / blocked / pending`）。
- [x] **AI 用量面板基本顯示**：claude-me 顯示 5 小時／每週兩個額度、可各自缺省；Codex 顯示對應 `rate_limits`；agy 顯示各模型群組；claude-work（API Key）固定顯示額度無法取得；60 秒定時重讀＋快照變更即時重讀；過期/缺值顯示 `--%`，不假造 100%。
- [ ] **多 claude-me session 遞增規則的實際多重情境驗證**：規則已實作且通過靜態驗證（見 9.2），但尚未以真實多重 session 併發寫入情境實際操作驗證，不宣稱已實測。
- [ ] **缺漏與耗盡時最後已知數值保留**：Codex 日誌缺 `rate_limits` 或 agy 某群組未回報時，`main.js` 透過 `this.lastKnown` 於 `maxResetMs()` 最晚重置時間內沿用上次資料（逾期自動失效）、`capture-agy-usage.cjs` 合併未過期群組；邏輯與語法通過靜態驗證，尚未以 quota 真正耗盡情境進行端對端實測。

### 9.2 驗證通過紀錄

1. **模組合法性**：`herdr-app check` 對 `panel-control`、`panel-spaces`、`panel-agents`、`app-menubar`、`sidebar-footer` 通過；套用布局後 `status.errors` 為空。
2. **`insidePanel(side, event)` 座標判斷回歸**：涵蓋 content hover 旗標為 `false` 時仍接受側欄內點擊、左側 brand（適應頂端 30px menubar）／footer（40px）區塊、雙側底部橫向釘選列皆視為側欄內，外側 pane 與右側 status 區塊正確排除在側欄外。
3. **兩側隔離驗證**：兩側釘選陣列、展開狀態與定時器各自獨立；預覽結束回到釘選內容、無釘選時隱藏、保留目前釘選項目；`init(undefined, cx)` 仍正確控制左側。
4. **Claude 快照遞增規則**：修改後的 `capture-claude-usage.cjs` 通過語法檢查（`node -c`）與 `herdr-app check mods/ai-usage`，`herdr-app status` 無錯誤；**未實際重現多 session 併發寫入情境做功能驗證**。
5. **雙層數值保留防護（`this.lastKnown`、`maxResetMs()` 與 agy 快照合併）**：`capture-agy-usage.cjs` 合併未過期群組與 `main.js` `this.lastKnown`（結合 `maxResetMs()` 逾期失效）機制，通過語法檢查與 `herdr-app check mods/ai-usage`，`herdr-app status` 無錯誤；**未實際重現「quota 真正耗盡」情境做端對端驗證**。
6. 已檢視雙側欄收起的實際畫面；使用者已確認右側正常並回報左側差異，左側初始化問題已修正。橫向列位置調整後布局載入無錯誤。上述證據不等於所有滑鼠操作情境均已實測。
7. **總覽面板動作、控制項順序、左側 20px 固定進度欄與全模型驗證**：`mods/panel-workspace`、`mods/workspace-menu`、`mods/panel-control` 通過 `herdr-app check` 檢查，`herdr-app status` 無錯誤（`errors = []`）；截圖確認 Spaces 標題保持在左，右側控制項最終順序為「計數 → 全部折疊 → ＋」；截圖確認垂直 rail 頁籤完全無「✕」；截圖確認折疊 Tab、Agent、Sub-agent 三層進度指示左緣精準一致（列表左側共同 20px 固定欄，進度欄後方套用樹狀縮排，保留面板既有 padding）；名稱與展開箭頭縮排起點保留；Space／展開 Tab／Shell 分組／普通 pane 維持原狀無進度；進度含義、pin／時間／數量與排序規則不變；已藉由載入層與截圖驗證 spaces → tabs → panes 全模型及無 agent 狀態之普通 Shell / Mod Pane 於「Shell」分組渲染；已實際點擊全部折疊驗證釘選豁免行為；已實際點擊標題「＋」成功建立空間；未修改布局結構（block 結構無異動，僅狀態值有變，未呼叫 `layout.set`）；操作備份已登錄至 `~/.config/herdr-app/backups/BACKUP-INDEX.md`；**其餘 Space 列新增分頁、節點/空白右鍵選單、按鈕實際點擊及所有進度狀態外觀因避免干擾使用者操作，尚未逐項端對端實測**。
8. **Spaces 拖曳排序實測**：`mods/panel-workspace/main.js` 實作通過檢查，備份至 `backups/panel-workspace-before-spacesort-20261105.js`；實際建立暫存空間 `tmp-t1v-a` 與 `tmp-t1v-b` 實測，拖動 b 到 a 上顯示半透明與落點 accent 指示線，`herdr-app ls` 確認真實順序變更為 b, a 且無誤折疊；實測後已清理暫存空間；**跨 machine 拒絕放置與拖出面板外自動取消尚未實際測試**。
9. **左右面板搬移（`layout.set`）與 click-state 保存實測**：於暫存 personal layout 實測 `layout.set` 成功搬移既有 mod block（`agents` 從左移至右），重繪正常且 `status.errors` 為空，終端行程無中斷；實測證實 GPUI-Kit 之 `localStorage` 屬 per-mod copy 完全隔離，跨實例需走 `shared`；**重大實證**：直接從磁碟檔或自組 tree 替換會清除 click-state 檔（尺寸 LS 210 回 170、`H.hidden` 變回顯示），必須以 mod 內調用 `layout()` 之 resolved 樹深拷貝為基礎，方能完整保留使用者尺寸（LS 210）與折疊狀態並寫回；PG 實測回報比對 `custom.json` MD5（`5e78ffb5c1f7864bc4b6a9408d57a4ed`）與 `layouts/.state` 確認原設定未受損，暫存布局測後已清理。
10. **真 Layout 原型（`proto-dnd2` / `tmp-t1v-dnd2`）拖曳驗證記錄**：採用真實 Herdr layout block ＋ `openOverlay` window 驗證，成功實測 L/R rail 雙向拖曳搬移、DZ 放開建浮窗、浮窗標題拖回直向 rail 或橫向 H 停駐還原（`closeOverlay` 關窗）；多輪往返與按「✕」關閉回 L 側項目維持唯一（`dup = false`）；以 `shared` 作為 Single State Owner 在浮動/停駐往返中成功保存 pin 與折疊狀態；非目標 LOG 收 up 取消與 Esc 取消皆通過（備份於 `backups/final-drag-20261105/`）；半透明預覽因吞 up 事件已正式取消；原型測後全數清理。
11. **正式側欄部署實測通過項目**：
    - 依據 PG 實測報告與獨立複查，確認側欄搬移與浮動停駐全套機制已收斂部署且無阻擋問題：
      1. 右鍵選單／按鈕 → 浮動視窗 → 拖回停駐還原（直向 rail 與橫向釘選列均通過）。
      2. 跨側搬移（L ↔ R rail 與釘選列雙向拖曳）及釘選狀態隨之轉移。
      3. 釘選往返與多輪浮動停駐，節點保持唯一（`dup = false`）。
      4. Recover 連按單窗去重與預設座標（`{340, 120}`）防出界。
      5. `layout.set` 拒絕與超時還原確認（包含 old 樹輪詢確認）。
      6. 快速連點防衝突與交易鎖保護（6 秒過期機制）。
      7. 已套用未 commit 時切換 layout，中止交易、保留 intent，切回後巡檢恢復。
      8. 陳舊請求（超過 3 秒）與跨 layout 請求丟棄保護。
      9. 單槽 `intent` 阻擋新交易（防狀態覆寫）。
      10. **雙實例同步實測**：兩個 `panel-workspace` 實例並存且雙向折疊同步已實測通過。
12. **Herdr 0.1.13 / Core 0.1.18 升級部署與相容性實測成果**：
    - **正式升級完成**：本機已由 Codex 透過官方指令 `app.update` 成功更新至 App 0.1.13 / Core 0.1.18。
    - **行程與設定連續性驗證**：升級前後比對核對 21 個 pane 對應一致、24 個終端及其前景 PID 完全不變、`custom.json` 與焦點狀態完整保留，4 個側欄 mod 執行 `herdr-app check` 全數通過。
    - **重要邊界限制**：此實證僅證明本次更新重啟能保留現存程序（session / process continuity），**不等於完整系統冷重啟（cold boot）恢復保證**。
    - **未移植修復評估保留**：客製 `keys.json` 未自動加入新預設（`ctrl-shift-f` / `ctrl-?` 需手動加）；客製 clone 模組之官方修復（如 `panel-agents` 忙碌重繪修正 #485、`panel-files` Windows 路徑修正）尚未移植；官方 `spaces` 新增之 worktree 子空間自動排序（`ordered()` 會調用 `space.move`）會變更原生空間順序，**採用需另外決策，未部署**。
13. **頂端選單列、檢視選單、面板隱藏機制與直向 Rail 排版實測**：
    - **隔離 Layout 實測**：設定面板開啟（`app.settings`）、選單正常渲染顯示、跨側移動／重開、標題最右「✕」與橫向釘選末端「✕」（截圖確認垂直 rail 完全無「✕」）、浮動 → 檢視停駐、快速請求一致性；兩側全隱藏狀態透過 `shared` 注入模擬驗證通過。
    - **真 custom Layout 與左 Rail 排版實測**：選單與設定可正常開啟、未修改布局結構（block 結構未變，僅側欄寬度/rail 寬度/active 等狀態值有變，未呼叫 `layout.set`）、`herdr-app check` 通過、`status.errors` 為空、`overlays` 為空；垂直 rail 標籤名稱與橫向釘選列一致，history 統一全名「對話紀錄」（不再使用「紀錄」簡稱）；左側垂直頁籤間距設為 `5px`、右側維持 `2px`，中文 label 不插入人為字間空格，總覽／對話紀錄／工作組之 `PLAIN_LABEL` 以 `gap(0)`、`13px line-height` 呈現緊連直排（保留原字型/字級方向與必要頁籤 padding，既有空間／代理／檔案／變更／餘額 SVG 單 path 未改字形）；截圖確認目前單一「總覽」緊連直排、控制項順序「計數 → 全部折疊 → ＋」與垂直 rail 完全無「✕」；操作備份已登錄至 `~/.config/herdr-app/backups/BACKUP-INDEX.md`。
    - **邏輯複查收斂**：獨立審閱無阻擋問題，並針對精確還原 `wasHidden` 及清理 `inst.hov` 完成邏輯複查收斂結案。
    - **未測限制誠實記錄**：左側導覽軌多頁籤同時顯示時之 `5px` 間距與 `history`（對話紀錄）／`groups`（工作組）頁籤於直向 rail 上的實際外觀尚未目視實測（不宣稱全測）；標題列最右關閉鈕、橫向釘選頁籤末端關閉鈕與 Spaces 右側控制項之實際點擊未逐項實測；例外故障路徑（commit/reconcile 拋錯時的精確還原）與 hover 殘留 UI 未單獨實測；DPI/高度邊界適應、完整系統冷重啟、實際 GPUI 鍵盤焦點未測。
    - **適用範圍限制**：無左 rail 的 layout 沒有請求/意圖恢復執行者是適用範圍限制，現 custom 有固定左 rail，不受影響。
14. **對話紀錄與工作組部署、獨立複查結案與程式／Fixture 驗收成果**：
    - **正式部署與檢視整合**：「對話紀錄（`mods/panel-history`）」與「工作組（`mods/panel-groups`）」已正式部署並整合入頂端「檢視」選單可正常開啟；操作備份均已登錄至 `~/.config/herdr-app/backups/BACKUP-INDEX.md`。
    - **Provider 與 Launch 純 VM 驗收通過（13 PASS / 0 FAIL）**：三面板共用 canonical 設定優先＋安裝疊合邏輯、非法 `knownAgents` 結構化錯誤回傳、來源探測失敗顯示不完整/fallback 提示（非當空清單）、各 CLI 目錄規則（預設 Claude `unset CLAUDE_CONFIG_DIR`、非預設固定 dir、Codex 固定 `HOME`、agy 非預設 root 不支援）及雙 Claude mode 環境變數隔離與政策檢查，均通過純 VM 測試（13 PASS / 0 FAIL）與靜態核對。
    - **工作組核心獨立針對性複查結案（無阻擋問題）**：透過 Fixture 與自建測試 Shell Tab 實測驗證：穩定 `record ↔ tab` 映射、三層呈現層次（工作組 → 狀態分組 → Pane 名稱/角色名稱，已開依 Needs you → Done → Working → Idle → 未確認 → 其他排序且空分組不顯、未知 agent 歸未確認、無 agent 歸其他、created/unverified 不作 runtime 狀態；已關閉統一「未開啟」且保存 `pane.names` 自訂名稱於 `tpl.name`、live title 僅作顯示 fallback 不持久化，不退回 provider、不顯過期舊狀態）、置頂（Pin）星號在被點選後以黃色醒目顯示、部分恢復（Partial Restore）、已開單擊跨 Space 切換不重複、未知 Session 指定後轉 `pending` 補開、已 `created` 不重開、CAS 衝突重套操作、容量上限拒寫提示、唯一 `opId / lease / intent` 鎖接管防重複、失聯 `> 10s` 僅標記失聯保留模板並提供移除入口、Tab 整體關閉保留 `tpl`、`expect` 防錯證據改模板、v1 `live / closed` 紀錄平滑遷移保留 Session。狀態分組排序與自訂名稱持久化兩項補正已正式複查驗收結案；工作組拖曳排序補正（focus 接線、60s expiry、expectedPinned 變 pin 取消、dense normalize）、狀態小欄、Logo 接線（KA Fallback）、Session 標題快取來源驗證（Provenance）與 Render 無 I/O 之實作狀態**已獲程式碼與 Fixture 獨立複查驗收通過**。
    - **重要驗證邊界聲明（程式/Fixture 驗收，非真實 AI 恢復全測）**：上述成果屬**程式邏輯與 Fixture／自建 Shell Tab 驗收，不代表真實 AI Session 恢復已端對端驗證，嚴禁宣稱所有 Pane／Session 恢復皆已實測**。未測邊界明確保留：真 Logo 視覺渲染、真實點擊、真 GPUI 焦點事件順序、真實 AI resume／計費／真 Claude `resumed` 證據流程、完整 App 重啟／崩潰、在途 `exec` 超 `lease` 副作用、未知 `tabId` 崩潰窗口、Win32 `CreationDate` 獨立比對（未全面排除 PID reuse），以及已有 live 終端但內部程序啟動失敗之自動修復（補開主要限無 live 的 `failed / blocked / pending`）；Codex / agy 官方 CLI 缺乏 PID-file 行程證據依規格維持『待指定』需由使用者手動指定之能力限制，不宣稱全端到端已測。

---

## 轉換紀錄

（尚未轉為 Spec Kit change；暫無紀錄。）
