# task-team 思考深度設定

- 狀態：已實作（結案）
- 目前決策：使用者 2026-10-19 同意加入 task-team 思考深度設定；未設定時保留各 CLI 原生預設，不替使用者選擇層級。既有 closed proposal `task-team-design.md` 保持唯讀，本次另開 topic。
- 本次範圍：在每個模型條目上設定可選的思考深度；Codex、Claude、Gemini 三種 CLI 各自轉譯；加入組態驗證、說明、測試與有效規格，更新 task-team 使用手冊與提案索引。
- 尚未實作：無。模型是否支援指定值仍由各 CLI／模型判定；task-team 不保證模型相容性，也不啟用 CLI 自動 fallback。
- baseline-commit：`f6811c8`（2026-10-19 開始）；開始時工作樹有既存 `.team/` 執行狀態，以及 `tooling/team/lib/controller.mjs`、`tooling/team/test/launch.test.mjs` 的未提交變更，均不屬本 topic，須保留。
- 受影響 capability：`task-team`。

## 行為設計

> 已發行：2026-10-19，見「發行紀錄」第 1 列。

思考設定屬於模型條目本身，包含 `defaultModel` 與 `roles.<roleId>.models[]`。沒有 `thinking` 欄位時，task-team 不傳思考設定，讓所選 CLI 與模型使用其原生預設。每個條目各自設定，不跨角色或同一角色的其他模型項目繼承。

```json
{
  "provider": "codex",
  "model": "gpt-6.1-sol",
  "thinking": { "effort": "high" }
}
```

支援格式依 provider 區分：

| Provider | 組態欄位 | CLI 套用方式 |
|---|---|---|
| Codex | `thinking.effort`：`none`、`minimal`、`low`、`medium`、`high`、`xhigh`、`max` | 在該次啟動 argv 傳 `--config model_reasoning_effort="<value>"`；見 [Codex advanced config](https://developers.openai.com/codex/config-advanced) 與 [model-dependent reasoning support](https://developers.openai.com/api/docs/guides/reasoning) |
| Claude Code | `thinking.effort`：`low`、`medium`、`high`、`xhigh`、`max` | 在該次啟動 argv 傳 `--effort <value>`；不支援 `ultracode`，因它會同時開啟其他工作模式；見 [Claude Code CLI reference](https://code.claude.com/docs/en/cli-usage) |
| Gemini CLI | `thinking.level`：`minimal`、`low`、`medium`、`high`，或 `thinking.budgetTokens`：整數 `-1` 以上，二擇一 | 為該角色的 task-team pane 建立獨立 system-defaults JSON，並在確認為 task-team 新建 pane 的 shell 後設定 `GEMINI_CLI_SYSTEM_DEFAULTS_PATH`；見 [Gemini CLI configuration](https://geminicli.com/docs/reference/configuration/) 與 [model configuration](https://geminicli.com/docs/cli/generation-settings/) |

所有 provider 若設定了不適用於自身的欄位或值，組態載入時拒絕。Gemini 的 budget 上限與 thinking level 支援依模型而異，由 Gemini CLI／模型回報不相容；task-team 不推斷型號能力。兩者不能同時設定。

Gemini system-defaults 使用 Gemini CLI 最低優先級設定層，符合模型的設定不覆蓋使用者、專案、環境或系統高優先級設定。只在 task-team 自己建立的空 pane、確認前景程序為受支援 shell（PowerShell、cmd、bash、sh、zsh）後才設定變數；shell 不明或 Herdr 無法確認執行成功就停止，不啟動該 agent。設定檔只寫入團隊工作目錄，不含認證資料；`thinking` 未設定時不建檔、不碰 pane 環境。

模型切換與交接依新選條目的 `thinking` 設定啟動 successor；游標、門檻、配額與既有安全邊界行為保持不變。思考層級只控制 CLI 支援的模型推理設定，不能保證 token 數、品質、可用性或實際生效狀態。

## 驗收方式

- 組態接受省略 `thinking`，保留原有行為；`defaultModel` 與角色模型條目都接受各自有效的 provider-specific thinking 設定。
- Claude 與 Codex 把有效 `effort` 轉為正確啟動 argv；省略時不增加 argv；沒有 fallback 參數。
- Gemini 將 `level` 或 `budgetTokens` 轉為精確 model override，並寫入團隊目錄；已建立的 task-team pane 依 shell 類別設定 `GEMINI_CLI_SYSTEM_DEFAULTS_PATH` 後才啟動。
- Gemini 未知／不支援 shell、不完整 process-info 或 `pane run` 失敗時 fail closed，且不呼叫 `startAgent`。
- 不接受跨 provider 欄位、未知欄位、無效值、非有限或非整數 budget、同時提供 Gemini level 與 budget。
- 交接時依 successor 的選定模型套用設定，不改變 cursor 只往後的原規則。
- 三份 provider 設定檔、實際 CLI 啟動旗標（除隔離 fake runner 測試外）與 Gemini CLI 實機套用不在本次實機驗證範圍；最終紀錄須明示。

## 驗證紀錄

### Verification Record — task-team-thinking-depth

#### Scope

- Summary：加入每個模型條目自己的可選思考深度組態與三家 provider adapter。
- Affected Projects：Hub `tooling/team/`、`tooling/skills/task-team/`。
- baseline-commit：`f6811c8ec638b1df1e2ee26ceb0916a6b904c17b`。

#### Environment

- Runner：本機 PowerShell。
- OS：Windows 11 專業版。
- Runtime：Node.js v24.19.0。
- Notes：task-team 無外部相依；測試使用注入的 fake Herdr／CLI。

#### Gate A — Automated

- Restore：不適用；tooling/team 使用 Node 內建模組，無外部相依或還原步驟。
- Build／語法：`node --check` 檢查 `tooling/team/lib/` 與 `tooling/team/test/` 的 33 個 `.mjs` 檔案，全部通過。
- Test：`node --test --test-reporter=tap "tooling/team/test/*.test.mjs"`，157/157 通過；`node --test tooling/skills/task-team/install.test.mjs`，12/12 通過。
- CLI：`node tooling/team/cli.mjs help` exit 0。
- Diff：`git diff --check` 通過；Git 對既有 LF 檔案顯示 LF→CRLF 提醒，無 whitespace error。

#### Gate B — Manual

- 未啟動真實 Claude／Codex／Gemini agent，也未建立實機 Herdr pane 測試；Gemini 在目前團隊組態停用，真實 provider 測試會消耗公司或個人用量。
- 已以隔離 fake runner 驗證 Claude `--effort`、Codex `--config model_reasoning_effort=...`、Gemini per-model system-defaults JSON 與 pane shell 注入；shell 不明、pane run 失敗時確認不呼叫 agent 啟動。
- 此結果只證明 adapter 輸出與控制流程，不宣稱真實 CLI 已接受設定、Gemini pane 環境變數在實機可傳遞，或任一模型支援所選值。官方文件確認 CLI 設定介面：Codex [advanced config](https://developers.openai.com/codex/config-advanced)、Claude [CLI reference](https://code.claude.com/docs/en/cli-usage)、Gemini [configuration](https://geminicli.com/docs/reference/configuration/) 與 [model configuration](https://geminicli.com/docs/cli/generation-settings/)。

#### Docs Consistency

- `tooling/team/README.md` 與唯一技能正本 `tooling/skills/task-team/SKILL.md` 已同步設定格式、預設行為與實機範圍；本 checkout 的 Codex／Claude／Gemini 入口已由既有安裝器更新。
- `tooling/team/config/team.example.json` 加入 Codex 與 Gemini 範例；使用者根目錄 `team.config.json` 未修改，省略欄位時保持原生預設。
- 有效規格與索引已依 R9a 手動加入 `REQ-TT-071`；連結、ID 唯一性與驗證項目核對通過。
- 原封存稿 `docs/proposals/task-team-design.md` 未修改。

## Final Status

- **Done**：完成設定格式、驗證、provider adapter、文件與有效規格採納；結論僅涵蓋上述自動測試與 adapter 契約。真實 CLI／模型支援與 Herdr pane 環境傳遞仍未實機驗證。

## 採納紀錄

依 POL-SPEC-001 R9a 手動採納到 Hub `task-team` capability：

- Baseline：`f6811c8ec638b1df1e2ee26ceb0916a6b904c17b`（2026-10-19）；候選 `spec.md` 與 `docs/specifications/README.md` 在 baseline 後沒有已提交、已暫存或工作樹差異。
- TEMP 候選：`%TEMP%\saintber-task-team-thinking-adopt-b3497d9c6a5c42f3b9f6f325af4fad98\`。完整候選包含原規格及索引；檢查 30 個 requirement ID 全部唯一、Change Log 恰一列，索引指向既有 `task-team/spec.md`，需要的證據檔案都存在。
- 套用前再次比對 baseline 與目標狀態；套用後逐檔 SHA-256 與 TEMP 候選相同：`spec.md` `F24392CCB920004EA8F2D03CEA9206BACF5CC839B02A3647B25112790393B098`；索引 `ACAE448D31C78AEDA9134BEF005E8E6710BBF1C88495C915E2C3C3A29A439AE0`。`git diff --check` 無 whitespace error。
- Change Log：2026-10-19 新增 `REQ-TT-071`，Archive 指向本稿；既有 001–070 不變。沒有 stage／commit；commit 欄待提交後補記。

## 發行紀錄

| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |
|---|---|---|---|---|---|---|
| 2026-10-19 | 思考深度設定（本稿整份） | `task-team-thinking-depth`（直接開發） | 本稿「驗證紀錄」 | `f6811c8` → pending（未提交） | `REQ-TT-071` | 已採納並驗證；不代表真實 CLI／模型支援實機通過 |
