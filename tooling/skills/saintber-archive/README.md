# saintber-archive

本 repo 開發用的**採納與封存**階段技能（原 `speckit-hub-archive`，已更名並移出 Spec Kit 擴充；舊入口已移除，需重新安裝）。實作完成並驗證後：

- 把需求分析稿／設計稿**已實作的範圍**標為「已發行」（逐範圍；只完成一部分就標「部分已發行（見發行紀錄）」，其餘保持原狀並列出）；
- B 流程（`specs/<NNN-name>/` 工作包）另呼叫封存腳本，把工作包與輸入移到 `archive/changes/<NNN-name>/`；
- 偵測實作偏離設計稿（違背、設計外內容），列引用與選項，由使用者決定。

指令邏輯正本是 [SKILL.md](SKILL.md)；設計與決策歷史見 [`design.md`](../../../docs/proposals/saintber-archive/design.md)，流程用詞見 [開發流程手冊](../../../docs/developer-guide/development-workflows.md)（§12.6），驗證與未驗證項目見 [交付驗證](../../../docs/proposals/saintber-archive-delivery/verification.md)。本文只說明安裝、使用與限制。

**不限 Spec Kit**：A 流程（直接開發，只有稿件）與 B 流程都適用；技能與腳本不依賴 `.specify/` 的 Spec Kit 指令。與 [`saintber-intent`](../saintber-intent/README.md)、[`saintber-design`](../saintber-design/README.md) 各有獨立安裝器，可分別安裝。

## 它是什麼、不是什麼

- **是**：階段級技能（讀檔判斷、由代理執行）加上機械的腳本。「已發行」＝該範圍**實作完成並驗證的定版**。
- **不是**語意版本號、release 號，也不等同轉換或凍結；發行不自動產生轉換紀錄。
- **不是** adopt：技能**不自行改有效規格**。A 依 POL-SPEC-001 R9a 手動採納；B 由 `speckit-hub-adopt` 採納。採納未完成或被拒絕時，稿件狀態與發行紀錄都不改。
- **不會** stage、commit、push；不改 `archive/changes/` 內容；不替使用者選偏離處置；ADR-0006 仍是 Proposed，**技能存在不代表治理採納**。

## 安裝

在所屬 worktree 的 Hub 根目錄執行：

```powershell
node tooling/skills/saintber-archive/install.mjs --project-dir .
node tooling/skills/saintber-archive/install.mjs --project-dir projects/forge-explorer
```

目標必須已有 `AGENTS.md` 和 `docs/governance/policy/README.md`；沒有 Spec Kit 依賴。安裝器產生以下入口，並把 `scripts/`（含 `scripts/lib/`）隨入口一起安裝到各自的 `scripts/`，全部納入 `.agents/skills/saintber-archive/installation.json` 的受管雜湊（手改會被拒絕覆蓋；來源不再提供的受管檔案在未被修改時移除）：

| 代理 | 呼叫 | 專案內的入口 |
|---|---|---|
| Codex | `$saintber-archive` | `.agents/skills/saintber-archive/SKILL.md` |
| Claude Code | `/saintber-archive` | `.claude/skills/saintber-archive/SKILL.md` |
| Gemini CLI | `/saintber-archive` | `.gemini/commands/saintber-archive.toml` |

Gemini 沒有 Spec Kit 指令，其入口只保證 A 流程與 `check.mjs`；B 流程只保證 Claude／Codex 的工作包情境。

## 腳本

| 腳本 | 用途 |
|---|---|
| `scripts/check.mjs` | **唯讀**機械檢查：目標解析（A 不要求 `.specify/`，B 沿用 `resolveProject`）、稿件狀態與是否已結案、續做狀態（`resumable`／`complete`）、baseline 與驗證紀錄、變更檔清單（已提交、staged、unstaged、untracked）與設計外檔案候選、B 的採納狀態與封存完整性。只提供事實與候選，**不下是否違背的結論**。結束碼 0＝可進行、2＝已結案或需釐清 |
| `scripts/archive.mjs` | B 的封存腳本（由 `speckit-hub-archive` 搬來，行為與 `archive.md` 格式不變）：`--change <NNN-name> --status adopted\|cancelled\|superseded`；可重試、不覆蓋、失敗回復。匯出唯讀的 `verifyArchiveReadonly` 與 `adoptionState` 供 `check.mjs` 使用 |
| `scripts/lib/` | 共用 lib 副本與本技能專用的 `target.mjs`、`draft.mjs` |

```text
node check.mjs (--proposal <topic|路徑> | --change <NNN-name>) [--purpose released|withdrawn] [--root <dir>] [--project <id>] [--json]
```

## 共用 lib 與同步

adopt（Spec Kit 擴充）與 archive（本技能）共用的程式碼（`git`、`markdown`、`project`、`requirements`、`safety`、`workpackage`）正本在 [`tooling/lifecycle/lib/`](../../lifecycle/lib/)。**不要直接改副本**：

```powershell
node tooling/lifecycle/sync.mjs          # 複製到 tooling/speckit/extension/scripts/lib 與本技能的 scripts/lib
node tooling/lifecycle/sync.mjs --check  # 唯讀比對檔案集合與內容
```

adopt 專用的 `spec-index.mjs` 只在擴充；archive 專用的 `target.mjs`、`draft.mjs` 只在技能。兩邊安裝後互不依賴（只裝其中一邊也能獨立執行）。

## 測試

```powershell
node tooling/skills/saintber-archive/tests/run-all.mjs [unit|integration|all]
node --test tooling/skills/saintber-archive/install.test.mjs
node --test tooling/lifecycle/sync.test.mjs
```

## 限制

- 技能是讀檔判斷，**沒有機械狀態鎖**；偏離偵測的語意部分不保證完整；部署測試通過不等於行為驗收。
- 安裝器沒有跨程序鎖或多檔原子交易；中途失敗可能留下部分更新的入口，修正後重跑。
- 舊的已結案稿沒有發行紀錄時視為已整份結案，不補標記；沒有 Manifest 的舊封存回報 `needs-clarification`。
- Codex 與 Gemini CLI 沒有實機端到端驗收，見交付驗證。
