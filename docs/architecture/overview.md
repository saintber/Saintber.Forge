# 架構概觀（現況）

> 只描述**已經完成**的部分。Hub CLI、官方範例 Probe 與共通組態的詳細行為見 [有效規格索引](../specifications/README.md)。
> 採納時的設計與尚未實作的規劃見 [ADR-0001](decisions/0001-hub-and-project-split.md)；那**不是**現況。

## Repo 的結構

```text
/                          Hub（根專案）
├─ workspace.json          登錄專案（hub、forge-explorer）
├─ catalog/index.json      工具索引，含 bundled Probe
├─ docs/                   Hub 的文件、Policy、ADR
├─ src/、tests/            Hub CLI 與測試
├─ packages/               Shared 正本位置，含 common-config
├─ specs/                  Hub 的工作包（001-stage1-speckit-extension 尚未採納）
├─ archive/changes/        Hub 工作包歷史位置，目前沒有封存包
├─ tooling/speckit/        上游 v1.1.0 版本紀錄、hub 擴充原始碼與安裝／驗證工具
├─ scripts/                開發、CI 與發行組裝腳本
├─ schemas/                Hub、工具與共通組態契約 schema
├─ .specify/               Hub 的 Spec Kit
└─ projects/
   ├─ forge-explorer/      .NET / Blazor Server 專案
   └─ probe/               官方 CLI 範例與呼叫契約診斷工具
```

## 專案

### Hub
已有憲章（Active v1.0.0）、八份 Policy、ADR-0001／0002 與 Spec Kit 設定，也有 `tooling/speckit/` 下的 Node 開發腳本、擴充原始碼與測試。三個擴充指令完成必要安全修正與本輪腳本驗證；完整設計仍待確認，工作包未採納，結果見 [`migration-status.md`](../migration-status.md)。

**saintber CLI**：根套件 `package.json` 提供 `saintber`、`sai` 雙 bin；`src/` 處理路由、catalog、可信入口取得及委派。Probe 入口以 bundled 資產隨 Hub 打包，工具的組態、安裝狀態與業務驗證由工具自身負責。詳細行為見 [Hub CLI 有效規格](../specifications/hub-cli/spec.md)。Tool 靜態範本在 `tooling/scaffold/project/`，repo skill 正本位置在 `tooling/skills/`。

### 共通組態

`packages/common-config/` 為具版本的 Shared 套件正本，Hub 與 Probe 各持有經版本及雜湊核對的 vendored 公開入口副本，支援獨立執行及打包。Windows 固定 global 檔為 `%LOCALAPPDATA%/saintber/config.json`，依工具命名空間隔離；POSIX 使用 `~/.saintber/config.json`。每次讀取同一工具的 global 或 project 基底，再疊合其 GUID 選定的可選 Secret；最終業務驗證由消費者提供。各工具管理自己的組態，Hub home override 只決定執行期位置。詳細行為與驗證見 [common-config 有效規格](../specifications/common-config/spec.md)；決策見 [ADR-0008](decisions/0008-common-config-scope-and-location.md)。task-team 的專屬整合仍待後續處理。

### forge-explorer
- 原 Saintber.Forge 的 .NET 內容，整體搬到 `projects/forge-explorer/`，**路徑以外沒有修改**（命名空間 `Saintber.Forge.*` 與 `Saintber.Forge.sln` 檔名不變）。
- 有自己的 `.specify/`、憲章（Active v1.1.0）、Policy、三份補建的有效規格與封存（`001-portal-home`）。規格的證據等級與缺口見該專案 [`有效規格索引`](../../projects/forge-explorer/docs/specifications/README.md)。
- **還沒有 saintber 入口**（`saintber.project.json` 與 install / configure / run），所以不在 `catalog/index.json` 中，不能被 `saintber` 呼叫。
- 建置與單元測試的結果見 [`../migration-status.md`](../migration-status.md)。

## 責任邊界（現況）

目前責任邊界：
- Hub 的 Policy（`docs/governance/policy/`）適用於 workspace 內的專案；forge-explorer 有自己的專屬 Policy。
- 憲章：Hub 與 forge-explorer 各一份。Hub 的憲章已於 2026-10-06 由使用者批准，**Active v1.0.0**。
- Hub 自身持有 runtime home 與自己的組態管理入口；Probe 自己持有操作、設定與 marker 狀態。共通組態透過 Shared 公開契約使用，Hub 原樣委派工具 config/configure。

## 待補的詳細架構文件

- saintber CLI 路由與入口包取得的完整架構說明。
- 安裝流程、部署與各工具入口的詳細說明。
