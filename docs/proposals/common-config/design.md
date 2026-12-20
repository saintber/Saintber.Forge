# 共通組態讀取工具：直接開發設計

- 狀態：部分已發行（見發行紀錄）
- 類型：一般 topic；階段：採納與封存（直接開發 A）；Owner：Hub（hub，裁決者 saintber）。
- baseline-commit: `f5992b30bc072d280cd64cb27abf8975c53b5a9d`（本次實作及驗證基線，見 [驗證紀錄](verification.md)）。
- 目前決策：2026-12-19 使用者採直接開發 A，任何層級型別衝突失敗。最新裁決為共通能力跨專案、每工具自己管理，`--global`/`-g` 選跨專案範圍，維持 R11；預設查詢完整有效值包含 Secret，指定來源才查原始值；優先轉譯舊組態並盡量整合既有工具。依 PM 傳達當日對話（pending，未提交）與 [需求分析](intent.md) C1–C12。
- 本次範圍：通用組態讀寫 API、各工具自身的管理介面、Hub 與 Probe 必須整合、其他消費者可行整合、優先轉譯舊組態及取消舊讀取；各工具專屬業務整合另由其負責。
- 尚未實作：task-team 自身的組態選取、初始化與 persist 業務整合；見「尚未發行」。

## 1. 目標與主稿承接

判斷 **reuse**。同一 topic 的需求稿仍未發行、未轉換；核對工作包、正式 Intent、封存與有效規格索引後，在同目錄新增本方案探索稿。讀取及疊合共通組態、保留來源資訊、管理各來源、避免專案寫回污染是本能力的責任。團隊執行期資料儲存交由 [task-team-storage](../task-team-storage/intent.md) 定義。

依使用者裁決及 [開發流程](../../developer-guide/development-workflows.md) 採 A（直接開發），本文承載確定需求、技術方案及驗收，完成後依 POL-SPEC-001 R9a 採納有效規格，另以 saintber-archive 標記發行；本次不建立 Spec Kit 工作包。

## 2. Windows 位置及 Hub home

> 已發行：2026-12-20，見「發行紀錄」第 1 列。

| 方案 | 位置 | 取捨 |
|---|---|---|
| A（已選定） | 共通組態、Secret 與預設 Hub home 同在 `%LOCALAPPDATA%\saintber` | 單一預設根目錄；適合含本機路徑、模型環境和本機覆寫的設定 |
| C | Hub home 於 Local，組態及 Secret 於 `%APPDATA%\saintber` | 適合需要設定隨 Windows 使用者漫遊的環境；本次未提出漫遊需求，且需維護兩處根目錄 |

預設目錄表示如下。`config.json` 是固定本機共通組態檔；資料結構見 §4.1。

```text
%LOCALAPPDATA%\saintber\
  config.json
  secrets\
    <GUID>\
      meta.json
      <工具>.json
  cache\
  trust\
  locks\
```

`--home`、`SAINTBER_HOME` 維持 Hub 執行期位置的優先順序。變更 Hub home 時 cache、trust、locks 等依 Hub 規則定位；固定共通組態及 Secret 仍由 LOCALAPPDATA 定位。`--global`/`-g` 明確選擇當前工具的跨專案固定組態；project 範圍則由工具自身選定單一專案基底檔。呼叫者明示 project 基底時，固定 config.json 不疊入結果。POSIX 使用 `~/.saintber` 對齊現行 Hub 預設；Windows LOCALAPPDATA 未設定或為空時用 `os.homedir()/AppData/Local`，非空必須為絕對路徑，無效則報錯。兩平台固定根目錄與 Hub home 獨立解析。

| 概念 | 定位與責任 |
|---|---|
| global | 同一個工具在所有專案間共用的基底，由固定檔內該工具命名空間提供；`--global`/`-g` 選擇此範圍 |
| project | 同一個工具在特定專案中的基底，由工具自身公開規則選定或由使用者明示路徑；其定位不由 Hub 注入 |
| Secret | 所選 global/project 基底以 GUID 選擇的本機工具片段；只跟隨該基底，不是第三種基底範圍 |
| resolved | 所選一份 global 或 project 基底，加上其可選的一份 Secret；讀取與管理都使用同一疊合規則 |

## 3. 共用能力交付方式（Q4）

> 已發行：2026-12-20，見「發行紀錄」第 1 列（Shared、Hub 與 Probe 已驗證範圍）。

| 候選 | 優點 | 限制 |
|---|---|---|
| Hub 公開 CLI 作為唯一組態讀取器 | 任何語言可呼叫；統一管理介面 | 獨立工具需要額外 Hub 執行檔、處理程序與輸出契約，測試及業務驗證更複雜 |
| 版本化 Shared 套件 + 各工具自身 CLI 管理（已定） | Node 消費者可直接呼叫同一套 API，自行注入驗證器，獨立/委派操作可共用實作 | 需要套件版本、相依打包、公開契約及多消費者整合 |
| 各模組各自維護讀取器 | 開始時變更較小 | 重複疊合、定位、寫回邏輯，增加行為分歧；無法滿足 C11 的共用目的 |

採第二項，套件放 `packages/common-config/`，由 Hub 持有 owner、semver、公開 API 文件與 CHANGELOG。依 [POL-STRUCT-001 R5–R6](../../governance/policy/project-structure.md)，至少兩個實際消費者使用共用能力：本次必須整合 Hub 與 Probe，並盡量整合 task-team 的通用存取部分。交付採 vendoring（詳 §10），Shared 不以獨立 npm 套件對外發佈，各工具維持獨立套件；各工具自己供應驗證器與 config 命令，Hub 按 [POL-INVOKE-001 R11](../../governance/policy/invocation-contract.md) 原樣委派，遵守 Hub 憲章 I–III。

## 4. 讀取、來源與驗證（Q1、Q3、Q5）

> 已發行：2026-12-20，見「發行紀錄」第 1 列。

行為流程如下。

1. 呼叫者明確傳入基底路徑、工具識別、是否略過 Secret 及最終業務驗證器；使用固定共通檔的消費者傳入 §2 的預設路徑。
2. 讀取基底 JSON，確認可解析且為物件。從原始基底取出 `secretsId`、`secretsName`，使用原始 GUID 決定本次唯一 Secret 路徑。
3. GUID 未設定或明示略過時，直接採基底。若已選定 Secret，檔案缺失、權限不足、JSON 損壞時以可診斷錯誤停止；`meta.json` 只提供顯示名稱，缺少或不一致時提示並維持原 GUID 定位。詳 §4.1。
4. 兩份物件遞迴合併；陣列整段取代；`null` 為獨立型別及值。任何層級同位置已存在值的 JSON 型別不一致，整次疊合失敗，詳 §4.2。即使疊合改變 `secretsId`，同次讀取仍使用原 GUID。
5. 累積來源資訊。最小粒度為 JSON 葉節點及整體替換的陣列，空物件和純量保留節點來源。有效值來自基底或 Secret；另保留實際定位 GUID／路徑，使使用者辨別最後值與讀取位置。
6. 將最終有效組態交由消費者做完整 schema 與權限規則驗證，通過才成功。Secret 片段只要求 JSON 和結構可讀，覆寫治理欄位仍依消費者契約檢核。

共通讀取 API 嚴格處理明示缺少的基底。固定 global 檔不存在或工具節點未建立時，唯讀以空基底表達未設定狀態，不建立檔案及目錄；實際寫入才按 §4.1 建立。指定 project 基底缺檔一律報錯；工具若有自己約定的可選預設 project 檔，缺檔語意由其整合規則定義。Hub 執行逾時及輸出色彩仍按既有契約在使用值時套用業務預設，Probe 未設定 label 維持既有未設定結果。共通 API 只回傳實際基底與 Secret 疊合值，不將消費者預設注入組態或來源映射。

輸出包含有效值、原始基底、選定 Secret 的識別資訊及來源映射；精確 API 見 §4.3。

### 4.1 資料格式與定位

固定共通檔採 UTF-8 JSON，下例 GUID 為示意；`tools` 的每個鍵是工具識別，值為該工具的基底組態。根 `schemaVersion` 是共通容器版本（固定 1）；內部工具自身的 schemaVersion 如 task-team 的版本 2 由工具驗證，兩者不混用。

```json
{
  "schemaVersion": 1,
  "tools": {
    "hub": { "schemaVersion": 1, "network": { "timeoutMs": 30000 } },
    "probe": { "schemaVersion": 1, "label": "example" },
    "task-team": {
      "secretsId": "018f037e-c234-48de-bc75-8a998e6d3821",
      "secretsName": "local project"
    }
  }
}
```

`task-team` 節點僅示意 metadata，實際消費者校驗仍需原本角色、模型等完整欄位。每個工具在其程式內固定自己的工具識別，不能在公開 config 命令用參數切換其他工具。固定檔中只有本工具的節點會進入疊合，其他工具資料原樣保留。呼叫者明示專案基底時，該文件為單一工具的直接組態物件（例如現有 team.config.json）；不要求套 `tools` 容器。task-team `--config <檔案>` 具體預設、參數與作用由該消費者整合階段確立，共通套件只接收選定的絕對基底路徑。

`secretsId` 和 `secretsName` 為選定基底物件的頂層欄位，兩者要同時存在或同時省略；GUID 接受標準 8-4-4-4-12 十六進位字串並轉小寫定位，名稱須為非空字串。工具識別限小寫英數及單一連字號分隔的名稱（`^[a-z0-9]+(?:-[a-z0-9]+)*$`），最長 64 字元；拒絕 Windows 保留裝置名（con、prn、aux、nul、com1–9、lpt1–9）及 `meta`。目錄與檔名不允許藉路徑符號逸出。Secret 檔是同工具的直接 JSON 物件片段，可包含同型別的 `secretsId`／`secretsName` 覆寫，原基底的 GUID 已在讀取前固定，最終名稱不限與 metadata 相同。驗證器仍收到含這兩欄的有效組態（消費者驗證時明確認得這兩欄）。

`meta.json` 格式為 `{"schemaVersion":1,"secretsName":"local project"}`。首次透過 Secret 管理指令建立對應 GUID 目錄時，以基底名稱建立 metadata；同 GUID 由多工具共用。已有 metadata 名稱不符、缺少、損壞或無法讀取時以警告回報（不帶原檔內容）；讀取定位維持原 GUID。不得為了讀取而建立 metadata 或 Secret 檔；使用者可用一般檔案操作調整既有 metadata，管理指令不另提供重新命名 GUID 目錄的能力。

固定檔首次使用：檔案不存在時，唯讀回傳空基底與 `baseExists:false`、空來源映射；工具節點不存在時回傳空基底及 `toolExists:false`。消費者的必填規則仍有效。管理 `path`、get/list/show、執行工具讀取、`--dry-run` 均不建立檔案、目錄或鎖。首次實際固定檔寫入才在記憶體建立 `{"schemaVersion":1,"tools":{}}`，套用資料與驗證後一次原子提交；移除不存在欄位不建立檔案。指定專案檔不存在不初始化。固定檔已存在但舊平面格式、JSON 損壞、容器不符或無權限時報錯且保留原檔；舊資料轉譯依 §7 完成，不加入執行期舊格式讀取器。固定檔預設根目錄若位於 symlink，解析並固定其真實根；Secret 目錄及檔案拒絕 symlink/junction 逸出已解析根，禁止不安全的非一般檔替換。

### 4.2 嚴格型別疊合

JSON 型別明確區分 `object`（非 null 且非陣列）、`array`、`null`、`string`、`boolean`、`number`。有限數字同一型別（整數、小數、負數、指數表示法），不做字串轉換、布林轉換或 null 特例；拒絕解析後非有限數值，消費者可再限制區間、整數或精度。根兩份皆須物件。檢查所有出現於兩來源的物件鍵，遞迴使用以下一致規則。錯誤回報 JSON Pointer 與雙方型別，不包含值。

| 基底與 Secret 同位置 | 結果 |
|---|---|
| 只存在其中一層 | 複製存在的值，來源是該層 |
| object / object | 遞迴合併每個自有鍵；空物件參與遞迴，不刪除原有鍵 |
| array / array | 完整取代為 Secret 陣列，陣列內元素是同一次整體替換，不逐索引疊合或比對型別；所有元素仍須為合法 JSON |
| null / null | 有效值 null，來源為 Secret |
| number / number、string / string、boolean / boolean | 取 Secret 值，即使相等也記 Secret 來源 |
| 任意不同型別（包括 null / 任何非 null） | `CONFIG_TYPE_CONFLICT`，整次失敗，無有效組態也無寫入 |

例如 `{a:{b:1}}` + `{a:{b:1.5}}` 成功；`{a:{b:1}}` + `{a:{b:"1"}}` 在 `/a/b` 失敗；`{a:[1]}` + `{a:["1",null]}` 成功；`{a:null}` + `{a:{}}` 在 `/a` 失敗；若基底缺少 a 而 Secret 有 `{a:null}`，則成功保留 null。C6 的陣列原子替換規則使陣列元素不成為雙層同位置，因此任一層級的型別一致性涵蓋所有實際遞迴配對節點。禁止任意層鍵 `__proto__`、`prototype`、`constructor`，只遍歷 own keys，避免合併及欄位操作污染原型。

### 4.3 Shared 公開 API（Node 24、ESM，同步檔案操作）

套件名 `@saintber/common-config`，開發初版 `0.1.0`；以 package.json 為版本正本，正式發行依既有授權流程確立版本。公開入口 `index.mjs`，消費者以版本化套件入口匯入。資料物件以 `structuredClone` 或等價安全複製，避免呼叫者修改讀取快照。

| API | 參數與結果 |
|---|---|
| `resolveConfigLocations({env,platform,homedir})` | 回傳 `{root,configPath,secretsDir}`，預設 process.env/process.platform/os.homedir()；不讀寫檔案 |
| `resolveConfig({tool,scope,basePath,locations,skipSecret=false,validate})` | `scope` 為 `global` 或 `project`；global 不接受 basePath，project 必須傳入工具選定的絕對 basePath。回傳 `{value,base,secret,sources,basePath,baseExists,toolExists,secretPath,secretsId,warnings}`；base/secret 為本工具原始快照，secret 未選為 null。`validate(value)` 為消費者同步驗證器，拋錯即失敗。唯讀，不建檔 |
| `readConfigSource({tool,scope,basePath,locations,source})` | `source` 為 `base` 或 `secret`；回原始指定來源及 metadata、path、exists。原始 Secret 僅依基底定位，未選 Secret 報 `CONFIG_INVALID_TARGET`；原始片段做 JSON/結構檢查，不做兩層衝突及最終業務 schema 驗證；適用診斷衝突與維護 |
| `mergeConfig(base,secret=null)` | 純函式，回傳 `{value,sources}`，按 §4.2 驗證及疊合；不修改入參；secret 不選時傳 null（與已選且為空物件有別），來源全部標 base |
| `updateConfig({tool,scope,basePath,locations,skipSecret,layer,changes,validate,dryRun=false})` | `layer` 必須為 `base` 或 `secret`，changes 為 `{op:'set',pointer,value}` 或 `{op:'remove',pointer}` 陣列。原始層讀取、記憶體套用、重算有效結果並驗證、原子提交。回傳與 resolve 相同資料加 `changed`；dryRun 不落地；詳 §5.1。通用 API 不認識角色或批准 |
| `listConfig({tool,scope,basePath,locations,source,validate})` | 本工具有效值與來源，或指定來源的原始值；只讀、可回傳警告，不列其他工具資料 |
| `linkSecret({tool,scope,basePath,locations,secretsId,secretsName,create=false,validate,dryRun=false})` / `unlinkSecret({tool,scope,basePath,locations,validate,dryRun=false})` | 成對修改基底 metadata；按 §5.1 在同一寫回交易處理定位、空片段建立與有效結果驗證，回傳 `{changed,basePath,secretPath,warnings}`；unlink 不刪 Secret |
| `configPaths({tool,scope,basePath,locations,skipSecret})` | 回傳實際或預期基底、Secret 路徑及存在布林值；基底缺檔仍可回報基底路徑；有合法 GUID 才回報 Secret 路徑。不建立檔案 |

`sources` 是 RFC 6901 JSON Pointer 到 `base` 或 `secret` 的映射（根 pointer `""`，`~` 為 `~0`，`/` 為 `~1`）。每個純量、null、空物件及整段陣列單一來源；非空物件由其葉節點表達，可由子樹來源判斷混合。兩份實際選定的空物件疊合時記 Secret 來源；原基底有非空物件且 Secret 空物件時葉仍來自基底。未選 Secret（包含 skipSecret）以 null 表示，不建立虛擬空 Secret、不產生 Secret 來源；實際空基底存在時記 base，固定檔或工具節點不存在而使用空基底時 sources 為空。Secret 不選時 `secretPath` 為 null，`secretsId` 仍可回報基底識別（已略過）。錯誤 `ConfigError` 具有 `code`、`message`、`details`，details 只包含安全診斷欄位（path/pointer/type），不得帶組態值。代碼 `CONFIG_NOT_FOUND`、`CONFIG_IO`、`CONFIG_INVALID_JSON`、`CONFIG_INVALID_FORMAT`、`CONFIG_INVALID_TARGET`、`CONFIG_TYPE_CONFLICT`、`CONFIG_VALIDATION_FAILED`、`CONFIG_BUSY`。消費者轉為自身公開錯誤契約。

## 5. 管理指令與寫回（Q2）

> 已發行：2026-12-20，見「發行紀錄」第 1 列（Hub、Probe 與 Shared 通用契約）。

共通管理能力同次交付 `set`、`list`、`remove`、`path`、`show --resolved` 及來源標示。

| 能力 | 語意 |
|---|---|
| set | 明確指定專案或 Secret 層、欄位路徑與 JSON 值，先在記憶體套用變更至該來源並驗證疊合後的有效結果，通過後再原子寫回指定來源；型別維持 JSON 語意 |
| list | 列本工具完整有效值與來源資訊；指定 base/secret 則列該來源原始值 |
| remove | 明確移除指定層的欄位；整檔或整個 GUID 刪除不在本次 CLI 範圍 |
| path | 依指定來源回報實際或預期檔案位置，標明存在狀態 |
| show --resolved | 顯示本工具完整有效值（含 Secret）及來源；`show` 預設即 resolved |

採各自管理：`sai config` 管 Hub 自身，`sai <工具> config` 原樣委派至相應工具，由工具提供自己的公開入口及完整業務驗證。維持 POL-INVOKE-001 R11，不存在 Hub 管理其他工具的 --tool 選項。

寫回必須選定目標來源，只讀取並修改該層原始文件，不能序列化 effective config 到專案檔。原子寫入、並行更新衝突偵測、失敗保留原檔；在業務規則允許後才持久化。非該次明示變更的欄位保持既有資料，專案中的已覆寫基底值保持原值。task-team persist 特定業務由消費者整合階段處理，通用套件不實作角色或批准判斷。

安全設計限制 GUID、工具識別與路徑逃逸；以安全物件方式合併，避免 prototype pollution；Secret 目錄遵守本機存取權限。使用者主動 get/list/show 查詢的成功標準輸出包含實際 Secret 值，不預設遮罩；錯誤、警告、寫入回執及 log 不得意外輸出 Secret 值。C9 的明文 Secret 仍遵守 [POL-SEC-001 R4](../../governance/policy/security-baseline.md)，不允許秘密資訊進版本控制。團隊執行期有效組態的持久化問題由另一 topic 負責。

### 5.1 寫回交易

欄位編輯使用 RFC 6901 非空 JSON Pointer（例如 `/network/timeoutMs`），只允許遍歷物件；陣列整體更新，拒絕索引、`-` 及根替換。set 可在缺少物件路徑時建立中間物件，現有非物件中間節點報錯；remove 缺欄位回傳 `changed:false`，不建空物件、不自動清理現有父物件。set 可更改指定層原始欄位的型別，重算兩來源時仍須符合 §4.2。有選定 Secret 時只驗證疊合後的有效結果；沒有選定 Secret 時，有效結果即基底本身。任一原始層都不單獨做完整 schema 驗證。`secretsId`/`secretsName` 可透過同一次 API batch 更新；CLI 提供 `link`/`unlink`（§5.2）確保成對，個別修改後不合規即失敗。固定容器根 `schemaVersion` 和工具選取結構由 API 管理，工具業務 `schemaVersion` 依自身契約唯讀。

更新時對基底和已選 Secret 使用跨程序同一鎖協議（鎖名為同目錄 `<檔名>.lock`，使用 `open('wx')` 排他、固定排序取得多檔鎖、finally 釋放自身鎖；衝突回 CONFIG_BUSY，無限等待不允許；異常終止留下的鎖須由使用者確認無活躍程序後手動移除）。在鎖內重讀資料及定位，若新 GUID 使所鎖 Secret 位置不同則釋放重取，保證驗證視角與實際寫回一致；link/unlink 的新舊位置一併鎖定。讀取不取鎖但讀完整檔（原子 rename）。非共通 API 的外部寫入以讀取指紋比對提交前檔案，若發現差異回 CONFIG_BUSY；一般 OS 原子 rename 不保證對不遵守鎖的任意外部寫入完全隔離，外部編輯應避開其他寫入。對指定來源以同目錄隨機暫存檔、排他建立、UTF-8 JSON、flush/fsync、rename 原子替換，失敗只清理自身暫存檔，保留既有檔。建立新固定/Secret 目錄使用私有目錄權限（POSIX 0700）及新檔 0600，Windows 不新增 ACL 管理，沿用使用者 profile 權限。原始層的未編輯欄位與其他工具命名空間語意保持一致。

一般已選 Secret 缺檔時讀取報錯。管理目標 Secret 的首次 `set` 允許在已設定合法 GUID 時以空片段預演、驗證後建立新檔；`link` 可選用已存在 Secret，若不存在則須明示 `--create` 並以空片段預演，無法通過最終驗證時不建立。建立 metadata 為輔助操作：先用排他方式寫入（已存在則保留），再提交 Secret/基底；若後續失敗，只清理此次建立且未被其他工具使用的暫存檔。孤立 metadata 或已建立空 Secret 保留並回報警告，重試可沿用。既有 Secret 檔更新、單檔基底寫回均不改其他來源。link 使用多檔時，先準備空 Secret，最後提交基底才能將其變為活動來源；中途失敗保留既有基底，孤立新空 Secret 可安全重試。unlink 只移除基底兩個定位欄位、不刪 Secret 檔，重算僅基底有效結果後寫回。Shared 的 `skipSecret:true` 與 `layer:'secret'` 互斥；一般管理寫入不使用 skipSecret，確保完整有效結果通過驗證。明示原始來源查詢可略過另一層且不寫入。既有衝突可使用指定原始層的 set/remove 修正，交易讀取原始層時不先要求舊有效組態能成功疊合，僅最終結果須通過校驗。

### 5.2 命令語法與輸出

既有 Hub `sai config get <key>`、`set <key> <value>`、`remove <key>`、`list`、`show`、`path` 管理 Hub 自身；已採納鍵的型別限制及既有字串值轉型保持。各工具各自管理 config，Shared 提供通用讀寫行為而不解析工具路由。`sai <Tool> config ...` 原樣委派，工具直接呼叫時參數解讀一致。禁止 `sai config --tool <id>`、跨工具 list/讀/寫、Hub 代替其他工具 schema 驗證。

各工具的共通管理語法如下，`<command>` 是 `sai`（Hub）或工具本身的公開命令（可由 `sai <Tool>` 委派）。`--global`/`-g` 在 config 動詞後表明跨專案範圍；`--file` 明示 project 基底路徑（相對 cwd 或絕對），與 `--global` 互斥。未提供二者時由各工具選定現行專案組態，若工具本身沒有 project 預設選取規則，使用其 global 基底（Hub/Probe 現有命令的預設適用此相容行為）。task-team 的現有 --config 路徑業務於其整合階段處理，Shared 不注入路徑或自行搜尋專案。

```text
<command> config [--global|-g|--file <path>] show [--resolved|--source base|secret]
<command> config [--global|-g|--file <path>] get <key-or-pointer> [--source base|secret]
<command> config [--global|-g|--file <path>] list [--source base|secret]
<command> config [--global|-g|--file <path>] path [--source base|secret]
<command> config [--global|-g|--file <path>] [--source base|secret] set <key-or-pointer> <value>
<command> config [--global|-g|--file <path>] [--source base|secret] remove <key-or-pointer>
<command> config [--global|-g|--file <path>] link <guid> <name> [--create]
<command> config [--global|-g|--file <path>] unlink
```

`--json`、`--dry-run` 等原有 Hub 全域旗標維持動詞前；各工具依其既有公開全域參數規則。`--global` 和 `-g` 同義，不得同時使用；重複或互斥參數報 usage。Hub/Probe 舊鍵語法由自己的 adapter 映射 JSON Pointer，通用 pointer set 值為完整 JSON token（Shell 引號須保留 JSON 字串引號），舊鍵語法維持原工具既有值型別處理。

get/list/show 無 `--source` 即查完整 resolved（含 Secret，無預設遮罩），`show --resolved` 是明確同義式。`--source base`/`--source secret` 只讀該層原始資料，不執行跨層疊合；此選項可診斷型別衝突。原始層僅做格式與結構檢查，尤其 Secret 片段不做完整消費者 schema 驗證。完整 resolved 查詢始終執行所屬工具業務驗證。無 GUID/未選 Secret 時，明示 `--source secret` 報錯（不是空 Secret）；有 GUID 而 Secret 缺檔亦報錯，path 可回報預期位置和存在狀態。`set`/`remove` 無來源旗標時以選定 global/project 基底為目標；可明示 Secret 寫入。寫入先在記憶體修改原始目標層，驗證有效結果後原子提交。

`path` 回傳 `{base:{path,exists},secret:null|{path,exists}}`，明示來源可限輸出對象，未選 Secret 而明示其來源報錯；明確基底存在但格式無效仍報錯。get/list/show 的完整資料與來源以各工具約定的成功輸出表達；通用 JSON payload 為 resolved `{value,sources,scope,basePath,secretPath,secretsId,warnings}`、get `{pointer,value,source,scope}`（物件多來源為 `mixed` 並附該子樹來源映射）、list `{value,sources,scope}`，原始查詢以 `source` 標明 `base` 或 `secret`。get 查未設定欄位回 2；list/show 僅列實際兩層提供的設定，不列未提供的業務預設值。寫入回 `{changed,dryRun,layer,path,scope}`，不回顯修改值。Hub `--json` 使用現有 `formatHubSuccessJson('config',data)` 封裝，保留舊簡單鍵可辨識的結果形式，其他工具使用各自公開輸出契約。錯誤依工具既有契約轉換：Hub usage/無效旗標或目標回 2，JSON/格式/型別衝突/有效驗證失敗回 5，讀寫不存在或權限 I/O 回 6，鎖或並行衝突回 7，正常回 0；`details.configCode` 附 Shared 代碼，不含值。預設查詢輸出完整值是受使用者要求的行為；不在錯誤、警告、寫入回執或日誌回顯密值。

## 6. 既有程式盤點與預計替換（Q6）

> 已發行：2026-12-20，見「發行紀錄」第 1 列（Hub 與 Probe 的替換範圍）。

| 現有位置 | 已觀察的用途 | 建議整合 |
|---|---|---|
| [src/storage/config.mjs](../../../src/storage/config.mjs) | Hub JSON 讀寫、欄位驗證、預設與 ConfigStore | 通用存取改用 Shared；Hub 的領域驗證和業務預設留在消費者，依契約裁決調整 |
| [src/commands/config.mjs](../../../src/commands/config.mjs) | Hub config get/set/list/remove/path/show | 依 §5 管理契約調整，透過共用 API 寫回 |
| [src/storage/home.mjs](../../../src/storage/home.mjs)、[src/app.mjs](../../../src/app.mjs) | `home.configFile` 耦合 Hub home；啟動讀取組態 | 共通位置獨立解析；維持執行期 home 選項 |
| [tooling/team/lib/config.mjs](../../../tooling/team/lib/config.mjs) | JSON 載入、角色/模型/門檻驗證及 effectiveModels | 替換 `loadConfig` 內的通用讀取及驗證呼叫；保留領域校驗、選模函式 |
| [tooling/team/cli.mjs](../../../tooling/team/cli.mjs)、[tooling/team/lib/team.mjs](../../../tooling/team/lib/team.mjs) | start/auth 讀取組態；persist 讀原始專案與角色權限 | 作為整合參考，通用讀寫替換可行的部分；`--config` 定位、persist 業務及批准規則由 task-team 整合處理 |
| [projects/probe/src/config.mjs](../../../projects/probe/src/config.mjs)、[projects/probe/src/state.mjs](../../../projects/probe/src/state.mjs) | Probe `label` 讀寫及 dataDir 路徑 | 改用固定 `tools.probe`，保留 label 規則；dataDir 只管執行期 marker 等資料 |
| [tooling/team/test/config.test.mjs](../../../tooling/team/test/config.test.mjs) | 驗證角色與模型組態 | 保留領域回歸測試；共通讀寫測試移至 Shared 驗收 |

淘汰以責任為單位。共通 API 完成並由原呼叫端驗證後，刪除同責任的舊讀寫、疊合和定位程式；業務驗證、公開命令與其他既有能力依核准設計延續或變更。上述既有模組有執行中的相依，交付前需完成相依替換與測試。

### Hub 設定鍵去留

[Hub CLI 有效規格](../../specifications/hub-cli/spec.md) REQ-HC-011 的七個設定鍵保留。`schemaVersion` 唯讀；網路逾時、狀態逾時、輸出色彩、runtimePaths 三鍵維持既有驗證和執行語意。`runtimePaths.node`／`git` 由 [resolve-runtime.mjs](../../../src/execution/resolve-runtime.mjs) 用於 Node major 與 git 可執行檔選取；`runtimePaths.npmCli` 由 [resolve-owner.mjs](../../../src/npm/resolve-owner.mjs) 用於可信 npm CLI 解析、自我管理。Hub 消費固定 `tools.hub` 及其可選 Secret，通用管理可指定其他專案檔但其資料不自動套到 Hub 執行期。消費者領域驗證允許頂層 metadata 欄位，維持業務 schema。`schemaVersion` 缺少時採領域既定版本；若存在但值不相容則失敗。網路逾時 1000–120000、狀態逾時 100–60000、整數；output.color `auto`/`never`；runtime 路徑非空絕對檔案路徑及現有契約的存在性檢查。裸命令原有字串值轉型規則留在 Hub adapter。實際執行使用預設 30000/5000/auto，resolved 顯示實際兩層值而非業務預設。

### 消費者切換與業務驗證界線

- Hub：`src/app.mjs` 使用本工具的 `hub` 命名空間，不再傳 `home.configFile`；help/version 與原始來源查詢不預先載入 Hub 有效組態，避免型別衝突無法診斷。其餘需要組態的路由讀取並驗證 Hub，業務 adapter 將缺省值映射為既有執行預設；既有 `configStore` 檔案讀寫改 Shared，保留 Hub 領域驗證與輸出協定。Hub 只管理自身組態，其他工具 config 原樣委派，禁止 Hub 載入工具內部原始碼。
- Probe：本次必須整合 `src/commands.mjs` 的 config/configure/doctor，以本工具 `probe` 範圍使用 Shared，label 僅允許字串且 256 字元以下，不再由 `--data-dir` 或資料目錄環境變數定位組態。`--data-dir` 保留 marker 等原業務作用；set/configure 使用通用 base update，取消讀取錯誤後直接覆蓋的路徑。get 未設定回 2，list/show 無值成功且不列未提供的預設，doctor 將組態錯誤標為不通過。Probe 支援 `schemaVersion` 與 metadata，schemaVersion 如存在須為 1；label validator 及公開 CLI 由 Probe 自己管理。
- task-team：若本次可整合 `loadConfig(file)` 的通用讀取，使用 `resolveConfig({tool:'task-team',scope:'project',basePath:file,validate:validateConfig})` 作為候選轉接方式，實際 global/project、`--config`、組態初始化（包含必填角色與模型資料如何產生）、start/auth 公開參數及 persist 業務由 task-team 整合中確立。本次通用套件只提供來源分離、變更集寫回與最終驗證，不實作批准快照、角色來源追蹤、團隊 state 或 session 業務，不擅自改變 REQ-TT-022。若通用讀取切換會使現有 persist 業務失效，先保持 task-team 完整入口的既有行為，待消費者整合階段共同處理；回報其未整合範圍與理由。

## 7. 契約影響與遷移

> 已發行：2026-12-20，見「發行紀錄」第 1 列（已驗證契約與顯式轉譯工具；使用者本機實際資料未自動遷移）。

| 既有依據 | 變更影響 |
|---|---|
| [Hub CLI 有效規格](../../specifications/hub-cli/spec.md) REQ-HC-011 | Hub config 管理對象、鍵、預設、命令和錯誤契約可能需要修訂 |
| 同規格 REQ-HC-012 | home override 與共通設定路徑分離，需明確列入規格、驗收和描述性文件 |
| 同規格 REQ-PB-003 | Probe 必須整合並覆蓋 label、configure 及其公開 config 命令；轉譯位置、缺檔與來源選擇依本稿 |
| [task-team 有效規格](../../specifications/task-team/spec.md) REQ-TT-022 | 已批准快照及永久寫回授權不因共通套件改變；專屬業務整合階段確認與驗證 |
| [已發行 Hub CLI 設計](../hub-cli/design.md) D7 | 首版已決策不綁 common-config；新整合以本 topic 評估變更，歷史設計保留 |

優先轉譯舊組態成新格式，保留資料；未正式發行不維護舊格式。開發整合時先盤點 repo 內既有組態樣本、fixtures 與工具預設路徑，將可確認的舊欄位無損轉譯到新結構，以新格式更新範例、測試與文件，再移除舊讀取器。Hub 舊平面 JSON 包入固定 `tools.hub`，Probe 舊平面 label JSON 包入 `tools.probe`，既存單工具 project JSON 維持直接文件形式；GUID Secret 片段仍維持直接物件。每種轉譯先驗證舊 JSON 與新格式，保留原值、未知欄位報錯待工具確認，不猜測或丟棄；已有目的工具節點不同時拒絕覆蓋，無衝突則只新增本工具節點。舊檔如位於自訂 Hub home、Probe dataDir 或先前提案的 APPDATA Secret 位置，實作時確認哪些實際資料存在、哪些只是假設，整理可執行的轉譯方式及測試。對使用者本機檔案，以明示來源及目的地的一次性轉譯（或手動操作）先備份原檔、確認新值再原子提交，避免讀取時自動改寫；無授權時保留原檔。執行期只有新格式，遇舊平面同名檔或格式錯誤則報錯並指出轉譯方法、不 fallback；錯誤訊息提供不含真實組態值的新格式例 `{"schemaVersion":1,"tools":{"hub":{}}}`（Probe 對應 `tools.probe`）。已轉譯資料可用合成測試證明獨立工具原值與新值一致，保留備份；消費者未整合的舊資料不擅自遷移。

治理遵循 [Hub 憲章](../../../.specify/memory/constitution.md) IV、VI 及 [POL-SPEC-001](../../governance/policy/specification-lifecycle.md)。上述公開契約變更須取得 owner 核准，驗證後才採納變更至有效規格；若牽涉已採納架構決策，依憲章評估新增 ADR。共通能力的唯一 owner 建議為 Hub，消費者特定行為仍歸其能力規格。

## 8. 驗收方向（未執行）

> 已發行：2026-12-20，見「發行紀錄」第 1 列；已發行範圍的實際結果見 [verification.md](verification.md)。

- 共通 API：兩來源疊合、巢狀物件、空物件、陣列、null、型別衝突、原始 GUID 固定、來源資訊、無 Secret、明示略過、錯誤及最終驗證。
- 管理及寫回：選定 global/project、原始層精確更新、移除與 null 區別、原子寫入/並行衝突、錯誤失敗保留原檔、預設有效值包含 Secret、明示來源只查原值，通用寫回不以有效組態覆蓋基底。
- 路徑：兩個不同 `--home` 或 `SAINTBER_HOME` 指定值仍定位同一固定共通檔及 Secret；cache/trust/locks 各落在指定 Hub home；Windows 路徑及非 Windows 支援依 Q3；測試以暫存 LOCALAPPDATA/明確注入定位環境隔離，避免寫入使用者真實設定。現行 [Hub 整合測試](../../../tests/hub-cli-integration/bundled-and-delegation.test.mjs) 以 --home 隔離 config 的部分需調整。
- 回歸及打包：Hub、Probe 與實際整合的其他消費者通過公開 API 契約；Hub config、Node/git/npm 解析與維護命令，已整合工具之相關入口及 config/configure；獨立工具與 Hub 委派使用同一實作；入口包可於 checkout 之外執行，不依賴父目錄原始碼。task-team persist 的業務驗收由其整合階段處理。
- 轉譯：驗證舊資料依明確新格式轉譯、轉譯衝突拒絕、原資料保留、正式讀取僅接受新格式；測試使用合成資料。確認已整合消費者舊存取流程與無用程式碼移除。

## 9. 裁決對照

> 已發行：2026-12-20，見「發行紀錄」第 1 列（已裁決的通用需求及 Hub/Probe 整合範圍）。

| 對應需求 | 已裁決方向 | 技術依據 |
|---|---|---|
| Q1 | 指定基底/Secret 讀取失敗即停止，metadata 問題提示 | §4.1、§4.3 |
| Q2 | 各工具自身 config、global/project 選擇、原始來源及有效值查詢含 Secret | §5 |
| Q3 | Windows 同一固定根目錄、原始 GUID 固定 | §2、§4.1 |
| Q4 | Shared + 各工具管理，Hub 與 Probe 必做，其他既有消費者盡量整合 | §3、§6、§10 |
| Q5 | 任一實際配對層級型別衝突失敗；業務驗證與來源資訊 | §4.2–4.3 |
| Q6 | 各工具具名命名空間、保留 runtimePaths、優先轉譯並替換舊讀取 | §4.1、§6–7 |

技術細節由本文補定，交 PM 審閱後作為直接開發 A 的實作依據。本文不宣告已驗證或已採納。

## 10. 版本化套件與交付

> 已發行：2026-12-20，見「發行紀錄」第 1 列（Shared、Hub 與 Probe 的 vendor 及打包範圍）。

Shared 採 vendoring，以 `packages/common-config/` 為唯一實作正本，`package.json` 定義 name、version 0.1.0、private、type:module、Node 24 engines、exports 入口，README 及 CHANGELOG 提供公開契約。套件僅依賴 Node 標準庫。依 POL-STRUCT-001 R5，消費端各有可獨立運作的版本化 vendor 副本，例如 `vendor/common-config/`，包括 package.json、公開入口及其實作、授權與 CHANGELOG；Hub 位於 `src/vendor/common-config/`，Probe 位於 `projects/probe/src/vendor/common-config/`，task-team 整合時位於 `tooling/team/vendor/common-config/`。以各副本公開入口引用（公開 vendored 套件、與自身 checkout 內其他專案的原始碼無直接相依）；禁止消費端手改副本。

新增一個 Hub 開發期同步腳本，從正本檔案白名單複製至已整合消費者清單，產生確定的內容、版本/雜湊紀錄；`--check` 比對副本所有指定檔案及版本、拒絕 stale/missing/意外檔。正本單元測試、各副本及依賴相容性驗證由 build/CI 呼叫；副本與正本同次版本更新納入交付；獨立發行/遷出只需其副本，無需 parent 路徑。消費者 README 記錄 vendor 更新方式與版本。

Hub `npm run build` 先執行 vendor check（由實作/更新流程主動同步），再執行現有 Probe pack、Node syntax check、catalog integrity 與 manifest/self-files 產生。擴充 [Probe 打包白名單](../../../projects/probe/scripts/pack-entry.mjs) 包含其 vendor 內容及版本紀錄，維持確定性 tarball；[Hub build](../../../scripts/dev/build-cli.mjs) 更新 Probe bundling SHA、self-files manifest，確保 Hub package.files 收錄 Hub vendor。現有 npm package 與 Probe release/bundled entry 仍各自打包，無額外 npm registry 發行。若 Probe 既有版本資產已發行，依 release 契約需新版本與新 integrity，禁止覆寫同版本已發行內容；版本升級及發佈由既有授權流程處理。task-team 的獨立使用檔案集合包含 vendor，技能安裝路徑須於正常入口找到它。套件及各消費者沒有第三方新相依。

## 11. 實作順序與驗收基準

> 已發行：2026-12-20，見「發行紀錄」第 1 列；最終 Gate A/B 與 V1–V5 證據見 [verification.md](verification.md)。

1. Shared 正本與公開 API，嚴格型別疊合、路徑、來源、交易及管理基礎；正本單元測試通過後同步 vendor。
2. 優先轉譯既有組態，Hub 與 Probe 必須整合路徑與自身管理；盡量整合 task-team 可替換的通用存取部分，刪除已切換消費者的舊讀寫程式，保留領域 validator。依 POL-STRUCT-001 R5 至少兩個實際消費者方可採納 Shared；task-team `--config` 與 persist 專屬業務另在其整合階段確立，若不在本次整合則記錄後續事項，不阻斷其他可行整合。
3. 完成打包、help/README、錯誤說明、舊資料轉譯與保留方式；完成 Gate A、必要 Gate B 及文件一致性檢查。Hub 與 Probe 任一未通過即不能完成本次驗收；逐項記錄其他實際整合範圍及未整合理由，避免把未驗證消費者宣告完成。

| 驗收 ID | 可重現檢核及預期 |
|---|---|
| V1 C2/C4/C5/C6/C7/C8 | 單元測試覆蓋 6×6 同/異型別矩陣（所有不同型別失敗）、嵌套及根層、缺值/空物件/空陣列、integer/decimal、null、原始 GUID 覆寫、無 Secret/明示略過/實際空 Secret 的不同來源、JSON Pointer escaping、最終 schema 錯誤及非法鍵；沒有第三層，錯誤/log 無值洩漏 |
| V2 C3/C11/C12 | 固定 config 不同工具互隔且跨專案共用；不同 project 各只疊自身 Secret，global/project 不疊合；Windows LOCALAPPDATA 或 POSIX home 不受 `--home`/SAINTBER_HOME/Probe dataDir 影響；任一工具更新保留其他工具值。舊格式轉譯驗證前後值、來源 SHA 與衝突保留；執行期拒絕舊平面檔 |
| V3 C10/C12 | CLI 各 action、global/-g 同義、合法/非法旗標、Hub 拒絕 --tool、原樣委派；預設有效值含 Secret、指定原始層、不選 Secret 時明示查 Secret 錯誤；唯讀缺檔/--dry-run 無新增檔案；JSON 型別、來源、exit code、局部原子 update、remove/missing、link/unlink、初次建立、並行衝突及失敗後安全重試；型別或 validator 失敗時原檔 SHA 不變、錯誤/log 不回顯值 |
| V4 C1/C8/C11 | Hub get/set/list/remove/path/show 與 runtimePaths、Node/git/npm、原 timeout/color 執行語意；Probe 必須驗證 direct/Hub delegated config/get/set/list/configure/doctor、既有業務驗證及 --data-dir marker；整合 task-team 時依該階段確立 `--config`/persist 公開業務與驗收。通用測試不假設 task-team 已完成業務整合 |
| V5 C1 | vendor check、正本與已整合副本版本/雜湊一致；npm pack Hub、Probe tgz deterministic、catalog integrity/self-files，安裝或解壓至獨立暫存目錄執行，無 parent 來源與未打包依賴 |

每段可交付變更跑 Gate A（POL-DOD-001 R3/R5），最後執行完整矩陣：Node 24；有 lockfile 時執行 `npm ci`，目前無第三方相依且未提供 lockfile 時，以 `npm install --ignore-scripts --package-lock=false` 還原並記錄結果；不因臨時驗證新增未要求 lockfile。Hub/Probe 各自執行；Shared、task-team 為標準庫-only，驗證實際套件及 vendor 檔案完整。`node --test packages/common-config/test/*.test.mjs`、`npm run build`、`npm test`、`npm run test:integration`、`npm run test:probe-integration`、`npm run check:contracts`、`node --test tooling/team/test/*.test.mjs`、`node --test tests/hub-cli-platform/*.test.mjs` 及實際 npm pack/解壓 smoke。將 Shared 單元測試加入既有 `scripts/ci/run-unit-tests.mjs`，整合範圍內的回歸測試在標準 CI 正常入口執行；未整合消費者跑既有回歸以確認無旁及影響，仍記錄未驗證的新能力。測試應隔離 env、homedir、LOCALAPPDATA、Hub home、Probe dataDir 及測試專案路徑；不實際讀取使用者 Secret 或寫使用者設定。若有真實人工 configure/TTY 或其他外部環境需驗證，按 Gate B 記錄步驟、預期、實際結果；不能驗證即記對應受阻狀態。

本次實作的 Verification Record 保存於 `docs/proposals/common-config/verification.md`，記 baseline commit、範圍、環境、命令與結果、Gate A/B、V1–V5 對照、文件一致性和最終狀態；目前尚未執行測試與實作，不先填通過結果。

## 12. 採納與封存

> 已發行：2026-12-20，見「發行紀錄」第 1 列及下方採納紀錄。

驗證完成後依 POL-SPEC-001 R9a 手動採納，共通組態能力以 `docs/specifications/common-config/spec.md` 建立唯一 Hub owner 有效規格，分配穩定 requirement IDs 與驗證證據；在有效規格索引登錄，並針對實際受影響的 REQ-HC-011/012、已整合工具的既有 requirement 修訂或補證據，每份規格的 Change Log Archive 欄指向本 proposal。維持 POL-INVOKE-001 R11，無須為跨工具管理修改 Policy；task-team REQ-TT-022 由其業務整合階段另行處理。若既有 ADR 有需變更的已採納決策，依憲章原則 VI 確認 owner 裁決並新增 ADR；歷史設計保留。同步描述性架構、README、CLI help、Shared CHANGELOG、消費者操作說明與轉譯指引。以實際結果與 verification.md 檢核，再依 saintber-archive 對本 A 稿標記已發行範圍；不執行 Spec Kit 工作包封存。stage/commit 依使用者另外授權。

## 採納紀錄（R9a）

- 採納日期：2026-12-20。已依直接開發 A 與 POL-SPEC-001 R9a 實施；baseline-commit `f5992b30bc072d280cd64cb27abf8975c53b5a9d`，發行 commit `pending（未提交）`。依 [verification.md](verification.md) 的 Final Status Done 及 PM 驗收。
- 基線檢查：目標有效規格 `hub-cli/spec.md` 與索引自 baseline 至套用前無其他變更；新 capability `common-config` 不存在。先在系統暫存區產生完整候選，核對 64 個有效 requirement IDs 無重複、新增 REQ-CC-001–008、所有本次相關連結可解析；重查基線後套用三份文件。
- [common-config 有效規格](../../specifications/common-config/spec.md)：ADDED REQ-CC-001–008；Change Log 2026-12-20 `common-config` 列。
- [hub-cli 有效規格](../../specifications/hub-cli/spec.md)：MODIFIED REQ-HC-011、REQ-HC-012、REQ-PB-003；Change Log 2026-12-20 `common-config` 列。[規格索引](../../specifications/README.md) 已更新。task-team REQ-TT-022 維持既有契約及原採納紀錄。
- 語意偏離檢查：§4.1–4.3 對 `packages/common-config/index.mjs` 的 `validateContainer`、`readBase`、`resolveConfig`、`mergeConfig`；§5.1–5.2 對 `plan`（L326）、`updateConfig`（L350）、`linkSecret`、`cli.mjs`；§6–7 對 `src/app.mjs`、`src/storage/config.mjs`、`projects/probe/src/config.mjs` 與 `scripts/dev/translate-common-config.mjs`；§10 對同步、Probe pack、Hub build 與 integrity。採納前發現的三項交易偏離已依 PM 裁決回復原設計實作，新增回歸及 Node 24 Gate A/B 通過。其餘沒有未處理的實質偏離。
- 機械候選確認：`config.json`、`meta.json` 為本機資料名稱；JSON Pointer、套件名、版本、命名空間及 runtimePaths 為範例或欄位；`src/commands.mjs` 為 Probe 相對路徑，task-team vendor 尚未整合。兩份 schema 檔實現 §4.1 資料格式／§6 領域驗證，同屬已核准範圍；check.mjs 因其它稿件也提及而列出的 Hub/Probe 程式、測試、文件、vendor、pack 與 integrity 變更仍是本次實作所需，依 §§6、10、11 核對，未另開功能。架構固定位置由使用者原已裁決，另以 [ADR-0008](../../architecture/decisions/0008-common-config-scope-and-location.md) 記錄與 ADR-0007 的局部決策更新，維持 R11。

## 轉換紀錄

尚無轉換。

## 發行紀錄

| 日期 | 已發行範圍 | 對應 change／實作 | 驗證紀錄 | baseline → 發行 commit | 有效規格 | 備註 |
|---|---|---|---|---|---|---|
| 2026-12-20 | §§2–12 的 Shared 通用組態、Hub/Probe 整合、管理、轉譯、打包及驗證範圍 | `docs/proposals/common-config/design.md`（A） | [verification.md](verification.md) | `f5992b30bc072d280cd64cb27abf8975c53b5a9d` → pending（未提交） | [common-config](../../specifications/common-config/spec.md)、[hub-cli](../../specifications/hub-cli/spec.md) | R9a 已採納；三項設計偏離依原核准設計修正並重驗，無未處理實質偏離；task-team 業務整合留後續 |

### 尚未發行（本次標記時）

- §6 task-team 專屬組態選取、初始化與 persist，連同其所需 vendor 整合及專屬驗收；維持既有契約，依後續消費者整合處理。
