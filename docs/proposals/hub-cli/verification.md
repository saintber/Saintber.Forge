# Hub CLI：驗證紀錄（流程 A）

- **變更 ID／範圍**：`hub-cli-design`；Hub CLI（`saintber`／`sai`）與範例工具 `probe`
- **設計**：[`design.md`](design.md) r5；需求：[`intent.md`](intent.md) r2
- **baseline-commit**：`4163d85`（實作提交）。實作前的父提交為 `74738cb`；`git diff 74738cb 4163d85 -- docs` 無差異
- **紀錄者**：SA1（Claude），2026-12-18
- **最終狀態**：**`Blocked: Manual Verification`**（Gate B 未完成）

## 1. 工作目錄狀態

SA1 開始時 `git status` 為乾淨；作業期間出現下列**未提交**變更（不是 SA1 所做）：

| 檔案 | 內容 |
|---|---|
| `src/commands/cache.mjs` | `cache clean` 對 `entries/<toolId>` 本身拒絕 symlink／junction |
| `scripts/release/pack-entry.mjs` | 既有 catalog 無法解析或結構無效時中止，不覆寫 |
| `tests/hub-cli-integration/security-and-trust.test.mjs` | 上述兩項的回歸測試 |
| `manifest/self-files.json` | 更新 `cache.mjs` 雜湊與大小 |

有效規格以 `4163d85` 加上述變更為準。第 2 節的結果是否涵蓋這些變更**未確認**；提交前須重跑 Gate A。

## 2. 結果

**來源**：下表「回報」欄是指派本次文件任務時提供的資訊。SA1 嘗試重跑 `npm test`、`check:contracts` 與整合／平台測試，但執行指令未獲授權，**沒有任何一項由 SA1 重跑**；repo 與 `.team/` 內也找不到 hub-cli 的 QA 或審閱原始紀錄。指派資訊只列項目名稱時，通過與否標為「未附輸出」。SA1 只確認本機 `node --version` 為 `v24.19.0`，並讀過對應測試原始碼。

### 2.1 建置與契約檢查

| 指令 | 回報 |
|---|---|
| `npm run build` | 列為本次已執行；未附輸出 |
| `npm run check:contracts` | 列為本次已執行；未附輸出 |
| `node scripts/release/verify-release.mjs` | 列為本次已執行；未附輸出 |

### 2.2 自動化測試

| 單位 | 指令 | 涵蓋 | 回報 |
|---|---|---|---|
| `hub-cli-unit` | `npm run test:hub-unit` | 路由、schema／SRI、tuple、撤銷、路徑政策 | 列為本次已執行；未附輸出 |
| `probe-unit` | `npm run test:probe-unit` | `ping`／`echo`／`exit`／`run`、設定、計畫驗證 | 同上 |
| `hub-cli-integration` | `npm run test:integration` | A02–A15（分布見測試名稱；並非每一編號都完整涵蓋） | 同上 |
| `probe-integration` | `npm run test:probe-integration` | 生命週期、獨立副本打包（A14） | 同上 |
| `hub-cli-platform` | `node --test tests/hub-cli-platform/platform.test.mjs` | 含空白與繁體中文路徑、cwd 內假 `node.cmd`／`npm.cmd` | 同上 |

### 2.3 QA 實機煙霧驗證

| 步驟 | 預期 | 回報 |
|---|---|---|
| `--version` | Hub 版本 `0.1.0` | 列為已執行；未附 actual |
| `list` | 不含 sample | 同上 |
| `list --include-samples` | 含 `probe` | 同上 |
| `--offline probe ping` | `pong` | `pong` |
| `probe echo …` | 參數 JSON 陣列 | 列為已執行；未附 actual |
| `probe exit 7` | 退出碼 7 | 列為已執行；未附 actual |

QA 的作業系統、shell 與啟動方式（全域安裝或 `node src/cli.mjs`）未提供。這份煙霧驗證不等於設計 §13.3 的 Gate B。

### 2.4 SD2 獨立安全與架構審閱

r1 **NEEDS FIX** → 修補 B1–B3 → r2 **PASS**（回報；審閱原文未附）。從測試可辨識的回歸項：B1 `cache clean` 不穿透入口子目錄的 junction；B2 `info` 輸出來源與 integrity；B3 打包 `probe` 時保留 catalog 其他工具與撤銷欄位。第 1 節的未提交修補是否經 SD2 複審，未知。

## 3. 尚未驗證

- Linux x64、Linux arm64 實機（含 POSIX 訊號、symlink 行為、`~/.saintber`）。
- 發布至 npm registry；`saintber` 套件名可用性與發佈權限；`npx saintber`。
- 全域安裝後的雙 bin shim、PowerShell／`cmd` 呼叫 shim 的參數保真。
- 實際 `self-update`／`self-uninstall` 與失敗復原（A13 只測拒絕與 `--dry-run`）。
- 人工 TTY：`probe configure`、第三方同意提示、`Ctrl+C`。
- `release` 實際 HTTPS 下載、`git` 取得與 `prepare`、`native` 入口。

## 4. 與設計的偏離與缺口（SA1 靜態比對，非完整審閱）

以下**尚無核准紀錄**，請 owner 決定修正或接受：

1. 設計 §5.1 把 `cache clean` 列為 `--yes` 涵蓋的一般變更；實作不詢問即清理。
2. `config` 多出 `remove`、`show`、`path`（設計只列 `get`／`set`／`list`）。
3. 設計 §3.3 要求 `doctor` 診斷 npm 安裝來源；實作只檢查 `npm-cli.js`，不驗全域所有權。
4. `probe` 尚未登錄 `workspace.json`；`projects/probe/` 沒有 `docs/`（設計 §10.1、§13.3 要求獨立工具規格，本次依指派併入 `hub-cli` 有效規格的 `REQ-PB-*`）。
5. 沒有 `package-lock.json`（零依賴）；設計 §13.3 的 `npm ci` 步驟因此不適用。
6. `probe config set` 遇到損壞的 `config.json` 會以新內容覆寫。
7. 根 `README.md` 仍寫「`saintber` 尚未可用」「授權待補」，且會被打包進 npm 套件。發布前應更新，並重跑 `npm run build`（檔案在 `self-files.json` 內）。

## 5. Docs Consistency

本次新增有效規格、索引列、使用手冊與導覽。**尚未更新**：根 `README.md`、`docs/architecture/` 現行說明、`CHANGELOG`、`catalog/README.md`、`schemas/README.md`、`migration-status.md`、`POL-INVOKE-001` 內「CLI 尚未實作」的敘述、ADR-0007 的同類註記（後兩者屬治理文件，需 owner 處理）。

## 6. 採納紀錄

- **依據**：POL-SPEC-001 R9a；指派指示「先採納、後標記」。採納時 Gate B 尚未完成，各條證據等級已逐條標示。
- **baseline／基線檢查**：`4163d85`；目標 capability 為新建，`docs/specifications/` 自 `74738cb` 起無其他變更。
- **capability**：`hub-cli`
- **ADDED**：REQ-HC-001–007、010–015、020–025、030–031；REQ-PB-001–003
- **Change Log 列**：2026-12-18 `hub-cli-design`
- **未做**：`intent.md`、`design.md` 未標記已發行；未執行 `saintber-archive`、stage、commit。
