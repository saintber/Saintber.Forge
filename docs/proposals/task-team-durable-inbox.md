# Task Team：持久收件匣與監控恢復

狀態：已實作並手動採納（流程 A；未提交）。受影響 capability：Hub `task-team`。基線 `f6811c8ec638b1df1e2ee26ceb0916a6b904c17b`；本次調查開始時未先記錄基線，這是整理採納時補記的 HEAD，不能冒稱為事前基線。該 capability 在此時已有另一項已暫存、未提交的思考深度變更（REQ-TT-071）；本提案只修改收件與 watcher 恢復條款。

## 現場證據與問題

2026-10-20 唯讀檢查 `C:\Codes\Company\MAS_2026.worktrees\features01` 的 `team-dd1788f8`：SAClaude-1 的 outbox 有事件，`delivery.json` 中多筆事件為 `queued`、`attempts=0`、`receivedByController` 有時間。PM-1 的記錄停在 `pane-created`、沒有 agent session；現場 `w1:p8R` 的 Codex 代理有正確名稱、可互動，但 `herdr agent get` 沒有 `agent_session`。Herdr 的 `agent get` 曾回報 `blocked`，同時 `agent explain` 依 OSC title 判為 `idle`，畫面是一般輸入列。SAClaude-1 的 pane 顯示它已完成文件並知道 queued 事件未送達。

這些證據可確認：事件保存成功；投遞器因 PM 啟動紀錄未達 `prompted`，不把 pane 當目標，因而沒有進入 Herdr 送出嘗試。即使修復啟動紀錄，Herdr 對 `blocked` 的分類也可能使即時推送延遲。現場證據**不能**證明 Claude outbox 權限是本次主因，也不能證明 Herdr 的每次 `blocked` 都是誤判。

## 行為決定

既有唯一 watcher 繼續負責背景讀取、投遞重試、期限診斷；不另開第二個定期向 PM pane 發 prompt 的 loop。pane 推送是即時提醒，持久 outbox 是可查閱的事件來源。PM 在每回合開始與交付前先看 `status.attention`，再以 `inbox` 唯讀查看有效、尚未確認的 PM 事件，包含 `queued`／`uncertain` 及 watcher 停止期間尚未登記的 `unregistered`；heartbeat 不列入。確實閱讀後才以 `ack --via-inbox` 確認，必要時先登記 journal。接收紀錄寫 `receivedVia=inbox`，不補造 `sentAt`。一般 `ack` 只確認已經 `sent` 的事件；非 PM 收件與正在 `sending` 的項目不接受 inbox 確認。`inbox` 不觸發 Herdr prompt。

機器重啟後，入口或 PM 執行 `resume --team-dir`，沿用或啟動唯一 watcher，並看 PM 啟動異常與待讀事件數；不在 OS 設全域開機服務、不自動建立新 PM pane。`status.pmLaunchIssue` 明示工具啟動紀錄不完整，避免只看 pane 活著就宣稱完整啟動。Codex 的 Herdr session ID 缺失仍使自動 launch 恢復無法完成；在有可驗證的替代身分方案與測試前，不降低原本的 pane 領養／交接安全條件。

## 驗證與採納

- `node --test --test-isolation=none tooling/team/test/*.test.mjs`：159/159 通過（沙盒外；沙盒內有 6 項子程序啟動受 EPERM 限制）。
- `node --test --test-isolation=none tooling/skills/task-team/install.test.mjs`：12/12 通過；三個本機技能入口由安裝器更新。
- 新增 `inbox.test.mjs` 驗證 queued／unregistered 事件可讀、heartbeat 排除、一般 ack 不可把 queued 當 pane 收件、`--via-inbox` 不補造 `sentAt`、非 PM 訊息不可被 PM 接收；`entry.test.mjs` 驗證 `resume` 沿用唯一 watcher。
- 最後補強 watcher 停止時的 `unregistered` 路徑後，`entry.test.mjs`＋`inbox.test.mjs` 8/8 通過；此補強未重跑整套 160 項，完整回歸的最近一次紀錄仍是上述 159/159。
- 本次沒有修改公司團隊的 `.team` 狀態、pane 或工作檔案；沒有進行真實端到端收件驗收。

採納紀錄：在系統暫存目錄 `tt-inbox-adopt-20261020-codex/spec.md` 建候選，與原有效規格逐段比較；原檔在本次套用前無未暫存差異，已暫存差異僅為另一項 REQ-TT-071，與本提案的 REQ-TT-041／045／064 無衝突。套用前重新核對 HEAD、staged 與 unstaged，備份原檔後套用；套用後與候選逐位元相同，`git diff --check` 通過。修訂 REQ-TT-041，新增 REQ-TT-045 與 REQ-TT-064，Change Log 列指向本提案。未 stage、未 commit；提交 hash 不填。
