# `saintber` 操作手冊

`saintber`（短名 `sai`）是 Saintber 工具集的共用入口：找工具、取得並驗證入口、把命令原樣交給工具。行為正本見[有效規格](../specifications/hub-cli/spec.md)。

> [!NOTE]
> 目前版本 `0.2.0`，只在 Windows 驗證過（Linux 未實機驗證）。catalog 目前只有範例工具 `probe`。

## 安裝

前提：**Node.js 24.x**。其他 major 版本會直接報錯，`saintber` 不會幫你安裝 Node。

```bash
node --version                 # 必須是 v24.x

npm install -g saintber        # 常駐安裝
npx saintber list              # 一次性執行
```

安裝後有兩個相同的指令：`saintber` 與 `sai`。一次性執行一律寫完整套件名 `npx saintber`；`sai` 只是別名，npm 上的同名套件與本專案無關。

亦可從原始碼安裝（在 repo 根目錄）：

```bash
node scripts/release/pack-hub.mjs                 # 會先 build，產出 dist/saintber-0.2.0.tgz
npm install -g ./dist/saintber-0.2.0.tgz
```

## 3 步驟確認安裝成功

```bash
sai --version        # 1. 應顯示 0.2.0
sai list --include-samples   # 2. 應看到 probe
sai probe ping       # 3. 應輸出 pong
```

第 3 步使用套件內附的入口，不需要網路。

## 命令怎麼寫

```text
sai [Hub 旗標] <Hub 命令> [參數]
sai [Hub 旗標] <工具> [工具參數]
```

**位置很重要**：Hub 旗標放在最前面；工具名之後的所有內容（含 `--help`、`--json`）都原樣交給工具。

## 命令總覽

### 說明與探索

```bash
sai                              # 顯示說明（同 sai help）
sai --version
sai help probe                   # catalog 資訊，不執行工具
sai list                         # 只列 product（目前為空）
sai list --include-samples       # 含範例工具
sai list --include-samples --installed   # 附安裝狀態
sai info probe                   # 來源、版本、雜湊、tupleToken
sai which probe                  # 已快取入口的路徑；沒有顯示 missing
```

### 安裝與更新工具

```bash
sai install probe                # 執行 probe install（會詢問確認）
sai install probe --yes          # --yes 在工具名之後，交給 probe
sai upgrade probe --yes          # 對應 probe 的 update
sai uninstall probe --yes        # 移除 marker，保留設定
sai --dry-run install probe      # 只看 Hub 計畫
```

`sai --yes install probe` 的 `--yes` 只給 Hub，**不會**傳給工具；要讓工具免詢問，請寫在工具名之後。

### 狀態與診斷

```bash
sai status probe                 # 由工具自己回報
sai status --include-samples     # 彙整
sai --json status probe
sai doctor                       # 檢查 Hub 環境；有問題時退出碼 1
```

還沒用過工具時狀態會是 `unknown (entry-not-cached)`；`status` 不會為了查詢而下載。

### Hub 設定

```bash
sai config -g path
sai config -g list
sai config -g set network.timeoutMs 60000
sai config -g get network.timeoutMs
sai config -g remove network.timeoutMs
sai config --file ./project-config.json set output.color never
sai config --file ./project-config.json link 12345678-1234-4234-8234-123456789abc demo --create
sai config --file ./project-config.json show --source base
sai config --file ./project-config.json set network.timeoutMs 60000 --source secret
sai config --file ./project-config.json unlink
```

| 鍵 | 值 | 預設 |
|---|---|---|
| `network.timeoutMs` | 1000–120000 | 30000 |
| `status.timeoutMs` | 100–60000 | 5000 |
| `output.color` | `auto`／`never` | `auto` |
| `runtimePaths.node`／`npmCli`／`git` | 已存在的絕對檔案路徑 | 未設 |

Hub 執行期資料放在 `%LOCALAPPDATA%\saintber`（Linux：`~/.saintber`），可用 `--home` 或 `SAINTBER_HOME` 改位置。跨專案共通組態固定放在同一預設根目錄的 `config.json`，不隨 Hub home 改變；`--global`/`-g` 選擇本工具共通組態，`--file <path>` 選擇明示專案基底，兩者不疊合。若基底具有 `secretsId`、`secretsName`，讀取同根目錄的 `secrets/<GUID>/<工具>.json` 並疊合；`get`、`list`、`show` 預設顯示包括 Secret 在內的完整有效值，`--source base` 或 `--source secret` 只查所選原始層。寫入預設改基底，也可明示 `--source secret`。查詢不建立缺少的共通檔。

**注意：** get、list、show 的有效值可能含有 Secret。請避免將輸出寫入公開日誌或分享給他人；可用 show --source base 查詢基底。Windows 全域設定檔為 `%LOCALAPPDATA%\saintber\config.json`。link 使用 GUID 與名稱，--create 可建立對應 Secret；unlink 解除連結。

**不相容變更：** 舊平面格式需轉譯為 `{"schemaVersion":1,"tools":{"hub":{}}}`，將原 Hub 欄位完整移入 `tools.hub`；Probe 另有 `tools.probe`。請保留原檔備份。一次性轉譯腳本只隨開發 checkout 提供，不包含在發佈套件；可執行 `node scripts/dev/translate-common-config.mjs hub <舊檔> <新共通檔>` 預演並確認目的地，再加 `--write` 轉譯。若目的檔已存在，修改前會保留唯一命名的 `.legacy-backup.<識別>`；重試相同的轉譯不重複寫入。正常執行期不再讀舊格式。

### 清理快取

```bash
sai --dry-run cache clean
sai cache clean                  # 全部；不會詢問
sai cache clean probe
```

只清 Hub 自己放的入口檔案，**不是**解除安裝工具。陌生或改過的檔案會保留；使用中的入口會跳過（退出碼 7）。

### 更新與移除 Hub

```bash
sai self-update                  # 或 sai self-update --version <版本>
sai self-uninstall               # 保留 Hub 資料與工具資料
sai --dry-run self-uninstall
```

只支援 `npm install -g` 的安裝。`npx`、`npm link`、原始碼目錄或其他套件管理器會回退出碼 3，請用原來的方式處理。非互動環境需加 `--yes`（放在命令前）。

### 直接呼叫工具（純委派）

```bash
sai probe ping
sai probe echo "hello world" --json
sai probe --help                 # 工具自己的說明
sai probe config -g set label demo
sai probe config -g get label
sai probe config --file ./project-config.json set label project-demo
sai probe config --file ./project-config.json show --source base
sai probe configure              # 互動精靈，需要終端機
```

`sai config`（Hub 設定）與 `sai <工具> config`（工具設定）互不影響。

## Hub 旗標

都要放在命令或工具名**之前**。

| 旗標 | 作用 |
|---|---|
| `--yes` | 同意 Hub 本身的操作（如 `self-update`）。不代表信任第三方，也不代表同意系統變更 |
| `--non-interactive` | Hub 不提問，缺同意就失敗（4） |
| `--dry-run` | 只顯示 Hub 計畫，不下載、不寫入、不執行工具 |
| `--json` | Hub 查詢／維護命令輸出單一 JSON。實際執行工具時不能用（除非加 `--dry-run`） |
| `--offline` | Hub 不連網；內附入口仍可用。管不到工具自己的連網 |
| `--entry-version <版本>` | 指定入口版本。純委派時只影響這一次 |
| `--accept-source <tupleToken>` | 同意某個第三方來源，可重複 |
| `--home <絕對路徑>` | 覆寫 Hub 資料目錄 |
| `--dev-workspace <絕對路徑>` | 開發用：載入本機 workspace |

`NO_COLOR` 是環境變數（PowerShell：`$env:NO_COLOR = "1"`）；`saintber` 遵守它，工具也會原樣收到。

## 第三方工具與系統相依

目前 catalog 沒有第三方工具；以下是加入後的操作方式。

### 第三方來源同意

第一次使用第三方工具時，Hub 會顯示發布者、來源、版本、雜湊與風險，需輸入 `yes`。自動化環境：

```bash
sai info <工具>                                    # 取得 tupleToken
sai --accept-source <tupleToken> <工具> <參數>
```

`--yes` 不能代替。來源、版本、雜湊或發布者改變時要重新同意。同意不是沙箱：工具以你的權限執行，並看得到你的環境變數。

### 系統相依的獨立授權

需要改動系統的步驟由**工具**自己詢問，不由 Hub 代答。支援機器可讀計畫的工具用法如下；這些是**工具旗標，寫在工具名之後**（放前面 Hub 會回報未知選項）：

```bash
sai <工具> install --plan --json > plan.json       # 只看計畫
sai <工具> install --apply-plan <plan.json 絕對路徑> \
  --approve-plan <planDigest> \
  --approve-system-plan <planDigest>               # 有系統步驟時必填
```

`probe` 沒有系統步驟，所以只需要 `--approve-plan`。在 Windows PowerShell 5.1 用 `>` 存檔會產生 UTF-16，工具可能讀不了；請用 PowerShell 7 或 `cmd`。

## 退出碼

| 碼 | 意義 | 常見處理 |
|---|---|---|
| 0 | 成功 | |
| 1 | 內部錯誤；`doctor` 發現問題 | 執行 `sai doctor` |
| 2 | 命令或參數寫錯 | 檢查旗標位置 |
| 3 | 不支援（Node 版本、平台、操作、安裝方式） | 看錯誤訊息的前提 |
| 4 | 缺少同意或被取消 | 互動確認，或用對應的授權旗標 |
| 5 | 來源驗證失敗或已撤銷 | 快取損壞時 `sai cache clean <工具>` |
| 6 | 網路或檔案 I/O 失敗 | 檢查連線與權限 |
| 7 | 忙碌或使用中 | 稍後重試 |

工具自己的退出碼會原樣回傳，可能與上表重疊。錯誤訊息以 `saintber:` 開頭的才是 Hub 的錯誤。

## 維護者：發布到 npm

> [!WARNING]
> 發布前請確認建置、契約與測試驗證紀錄。發布後版本號不能重用。

在 repo 根目錄依序執行，任一步失敗就停止：

```bash
node --version                   # v24.x
npm whoami                       # 確認登入帳號（建議啟用 2FA）
npm view saintber                # E404 表示名稱尚未被使用；若被他人使用，停止
npm run build
git status --short               # build 會重寫 catalog、assets、manifest；有差異先審閱並提交
npm test
npm run test:integration
npm run test:probe-integration
node --test tests/hub-cli-platform/platform.test.mjs
npm run check:contracts
node scripts/release/verify-release.mjs
npm publish --dry-run            # 檢查檔案清單
npm publish
```

發布後在乾淨環境驗證：`npx saintber --version`、`npm install -g saintber`、`sai probe ping`。
