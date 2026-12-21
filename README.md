# Saintber.Forge

一個**工具集的入口專案**：用 `saintber`（短名 `sai`）命令發現、驗證、安裝、設定與啟動各種獨立工具。各工具的初期開發也在這個 repo 進行，規模變大後會遷到獨立專案，但仍然可以透過 `saintber` 取得。

> ## 目前狀態：Hub CLI（`saintber` / `sai`）與官方範例工具 `probe` v0.2.0
>
> - 共用安裝入口 **Hub CLI（`saintber` / `sai`，v0.2.0）** 與官方範例診斷工具 **`probe`** 已整合共通組態管理（需 **Node.js 24.x**，零第三方 runtime 依賴）。
> - 舊 .NET 內容已搬到 `forge-explorer`，Hub 的基本目錄、治理與文件位置已建立；遷移基準見 [遷移狀態](docs/migration-status.md)。
> - 依需求性質選擇開發流程：直接開發、Spec Kit 單次功能、完整 Tool 方向，見 [開發流程：三種顆粒度](docs/developer-guide/development-workflows.md)。

## 安裝

前提：**Node.js 24.x**（Hub CLI 不會自動安裝 Node.js，且不含任何 `preinstall`／`postinstall` 腳本）。

```bash
# 全域安裝（同時提供 saintber 與短名 sai 兩個指令）
npm install -g saintber

# 或以正式套件名一次性執行（不需預先全域安裝）
npx saintber --version
```

## 快速開始與常用命令

```bash
# 檢查版本與環境診斷
sai --version
sai doctor

# 探索 catalog 工具（預設隱藏 sample，可加 --include-samples 展開）
sai list
sai list --include-samples
sai info probe

# 透過官方範例工具 probe 快速驗證入口（離線即可解包內附資產）
sai --offline probe ping
sai probe echo "hello world" --json

# 便利動詞（由 Hub 取得並驗證入口後委派給工具執行）
sai install probe
sai status
sai upgrade probe
sai uninstall probe

# Hub 自身設定與快取管理（與工具自身設定完全隔離）
sai config list
sai config --global set network.timeoutMs 60000
sai probe config --global set label example
sai cache clean
```

## v0.2.0 組態變更

Hub 與 Probe 共用 common-config 格式，各自管理 tools.hub 與 tools.probe。可使用全域或明示專案設定檔，並連結選用的 Secret 設定。舊版平面組態與新版格式不相容，升級前請備份，依操作手冊執行轉譯。有效值查詢可能顯示 Secret，分享輸出前請確認內容。

## 使用手冊

完整安裝、旗標作用域、第三方來源精確同意機制、系統相依雙重授權與疑難排解，見 [**Hub CLI 操作手冊**](docs/user-guide/hub-cli.md) 與 [`docs/user-guide/`](docs/user-guide/README.md)。

## 工具

| 工具 | 說明 | 狀態 |
|---|---|---|
| [`probe`](projects/probe/) | 官方呼叫契約診斷範例工具（`kind=sample`、`origin=first-party`） | **首版已實作**；內附於 Hub CLI `assets/`，支援離線驗證 |
| [`forge-explorer`](projects/forge-explorer/) | 原 Saintber.Forge 探索性工具集（.NET / Blazor Server），繼續開發並改名 | 已搬遷；**尚無 `saintber` 入口**；`001-portal-home` 已完成並封存 |
| `ai-assistant` | AI 助理 | 規劃中 |
| `ai-queue` | AI 工作佇列 | 規劃中 |
| `ai-skills` | AI 技能（可安裝的資源與可執行的能力） | 規劃中 |
| `pwsh-tools` | PowerShell 工具 | 規劃中 |
| `node-tools` | Node.js 工具 | 規劃中 |

「規劃中」的工具**沒有目錄**，只是計畫。

## 並行開發的目錄基準

| 位置 | 責任 |
|---|---|
| `src/`、`tests/` | Hub CLI（`saintber` / `sai`）原始碼與單元／整合／平台測試 |
| `catalog/`、`schemas/`、`assets/`、`manifest/` | 內嵌 catalog、JSON Schema v1、內附工具入口包與建置期 `self-files.json` |
| `projects/<id>/` | 各工具自己的程式、文件、治理與測試 |
| `packages/` | 版本化 Shared 的位置，目前包含 private 的 common-config |
| `scripts/{bootstrap,dev,ci,release}/` | 開發建置、CI 契約／測試與發佈打包驗證腳本 |
| `tooling/speckit/`、`tooling/skills/`、`tooling/scaffold/`、[`tooling/herdr/`](tooling/herdr/README.md) | 開發工具、repo 自製 skill 正本、Tool 靜態範本與 Herdr pane 輔助腳本 |
| `docs/`、`specs/`、`archive/changes/` | Hub 文件、候選工作包與歷史；Tool 在自己目錄有相同邊界 |

操作見 [worktree 並行開發](docs/developer-guide/parallel-development.md)。總體設計快照提供方向；每次詳細需求重新討論，不把快照當成完整需求。完整 Spec Kit 擴充仍有未完事項，不阻擋其他開發。

## 開發者常用作業

### 建置與測試 Hub CLI

```bash
npm run build
npm run check:contracts
npm test
npm run test:integration
npm run test:probe-integration
```

### 開發 forge-explorer（.NET）

```text
cd projects/forge-explorer
dotnet build Saintber.Forge.sln
dotnet test tests/Saintber.Forge.BlazorServer.UnitTests
```

整合測試是瀏覽器 E2E 測試，需要另外的環境，見 [`projects/forge-explorer/tests/Saintber.Forge.BlazorServer.IntegrationTests/README.md`](projects/forge-explorer/tests/Saintber.Forge.BlazorServer.IntegrationTests/README.md)。

### 使用 Spec Kit 開發

在**專案目錄內**執行技能，例如 Claude 的 `/speckit-specify`、Codex 的 `$speckit-specify`；該專案必須已初始化自己的 `.specify/`。範圍清楚的工作可直接開發，設計與驗證紀錄放在所屬專案的 `docs/proposals/`，不建立工作包；適用治理與必要驗證仍須遵守（[開發流程](docs/developer-guide/development-workflows.md)）。細節見 [`docs/developer-guide/speckit-workflow.md`](docs/developer-guide/speckit-workflow.md)。

## 文件

| 想知道 | 看這裡 |
|---|---|
| Hub CLI 操作手冊 | [`docs/user-guide/hub-cli.md`](docs/user-guide/hub-cli.md) |
| 文件總導覽 | [`docs/README.md`](docs/README.md) |
| 為什麼這樣設計 | [`ADR-0001`](docs/architecture/decisions/0001-hub-and-project-split.md)、[`ADR-0007`](docs/architecture/decisions/0007-hub-cli-npm-distribution-and-contract-updates.md) |
| 規範（Policy） | [`docs/governance/policy/`](docs/governance/policy/README.md) |
| 憲章（**Active v1.0.0**） | [`.specify/memory/constitution.md`](.specify/memory/constitution.md) |
| 給 AI 代理的指引 | [`AGENTS.md`](AGENTS.md) |

## 授權

本專案採用 [MIT License](LICENSE)。
