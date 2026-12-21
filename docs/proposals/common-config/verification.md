# 共通組態驗證紀錄

- 變更 ID：common-config（直接開發 A）
- baseline-commit：`f5992b30bc072d280cd64cb27abf8975c53b5a9d`
- 日期：2026-12-19 至 2026-12-20（採納前修正與最終重驗）
- 範圍：Shared 共通讀寫與 CLI adapter、Hub 與 Probe 自身管理整合、舊格式顯式轉譯、vendor 與入口打包。task-team 的專屬業務整合未切換，本次只做既有回歸。
- 環境：Windows 本機；系統 Node v26.14.0，另以 npm 暫存 cache 取得 Node v24.24.0 並作為正式測試執行環境；npm 11.21.3。測試組態放隔離暫存目錄。

## Gate A

| 項目 | 命令（以 Node 24 執行對應 Node/npm CLI） | 結果 |
|---|---|---|
| 還原 | 根及 `projects/probe` 各執行 `npm install --ignore-scripts --package-lock=false --offline` | Pass，均無第三方相依或漏洞 |
| Shared 副本 | `node scripts/dev/sync-common-config.mjs`；build 內執行 `--check` | Pass，Hub/Probe 副本與 Shared 正本版本及雜湊對齊 |
| 建置 | `node scripts/dev/build-cli.mjs` | Pass，56 個 mjs syntax check、Probe tarball、catalog integrity、96 項 self-files inventory |
| 契約 | `node scripts/ci/check-cli-contracts.mjs` | Pass，7 schemas、1 catalog tool、96 self-files |
| 自動測試 | `node scripts/ci/run-unit-tests.mjs` | Pass，Shared 7 + Hub unit 12（含新 Hub/Probe 接口與 QA 回歸測試）+ Probe unit 7，合計 26 |
| Hub 整合 | `node --test tests/hub-cli-integration/*.test.mjs` | Pass，12 |
| Probe 整合 | `node --test projects/probe/tests/probe-integration/*.test.mjs` | Pass，2 |
| 平台 | `node --test tests/hub-cli-platform/*.test.mjs` | Pass，1 |
| task-team 既有回歸 | `node --test tooling/team/test/*.test.mjs`；針對一項環境失敗再以正式桌面 PowerShell 7.7.1 執行 `node --test tooling/team/test/commandline.test.mjs` | 初次 159/160 Pass，沙盒不能啟動 pwsh 7 而採用 Windows PowerShell 5.1，native argv 空字串及雙引號不同。正常桌面 pwsh 7 重跑該套件 7/7 Pass；失敗已排除。未更改 task-team |
| 打包及獨立執行 | `npm pack --cache <暫存> --pack-destination <暫存>`；解壓 `saintber-0.1.0.tgz` 至暫存目錄，以 Node 24 執行內含 CLI 的 Hub `config -g set/get output.color` 與 `--offline probe config -g set/get label` | Pass，結果分別為合成值 `never`、`packed`；未依賴 checkout 父目錄 |
| 明示轉譯 | `node scripts/dev/translate-common-config.mjs hub <合成原檔> <合成新檔>` 先 dry-run，再加 `--write`；以 `probe` 轉譯獨立合成原檔至同一新檔，重試第二次轉譯 | Pass，dry-run 無寫入；兩個工具命名空間值均正確；原檔 SHA 保持、每次更新的唯一備份保留，完全相同的重試不重寫、不新增備份。鎖衝突、完整容器格式錯誤均拒絕寫入 |
| 差異 | `git diff --check` | Pass；Windows Git 行尾提示不影響結果 |

## Gate B

以實際 TTY 執行 Node 24 的 `projects/probe/src/cli.mjs --data-dir <隔離狀態路徑> configure`，輸入合成 label `tty-check`，確認 `y`，再用 `config -g get label` 讀取。預期互動接受確認並回傳 `tty-check`；實際 exit 0、讀回相同值，Pass。2026-12-20 三項交易修正後以合成 label `tty-final` 重跑，結果同為 exit 0 且讀回相同值，Pass。未讀取或改寫使用者既有本機組態。

## 驗收對照

| 驗收 | 結果 |
|---|---|
| V1 | Pass：6×6 型別矩陣、JSON Pointer、重複鍵／原型污染、非有限數、原始 GUID 固定、選／未選 Secret 來源、最終驗證、陣列及 null |
| V2 | Pass：global/project 基底二擇一、Hub/Probe 命名空間隔離、固定位置與 state 分離、合成舊資料原檔保留 |
| V3 | Pass：原始與有效讀取、無設定 get、原始層更新、原子失敗保留、忙碌鎖、dry-run 不寫、CLI scope 與 Hub 禁止跨工具管理。Secret 正常查詢以完整有效值返回；安全 metadata 警告在 get/set/remove/link/unlink 回執或 scalar stderr 保留，診斷與寫入回執不回顯值；Probe 舊 label 超長回 2。採納語意核對新增回歸：相同 metadata 且 Secret 缺檔的 link --create 成功、基底不重寫、首次建立 metadata 先於 Secret、GUID 在鎖內重讀後改變時釋放重取一次、反覆變更回 CONFIG_BUSY，全部 Pass |
| V4 | Pass（實作範圍）：Hub 與 Probe 正常入口、離線 delegate、既有功能回歸；task-team 專屬 `--config`、persist 及初始化未轉換，既有回歸已驗證 |
| V5 | Pass：vendor check、完整性清單、獨立 Probe pack、Hub npm pack 後離線委派 smoke |

## Docs Consistency (R6a)

- 核對 `intent.md`、`design.md`、Hub/Probe README、Hub 操作手冊、各自 help、Shared README/CHANGELOG、schema 與 Probe CHANGELOG。採用各工具自主管理，維持 POL-INVOKE-001 R11。
- `docs/specifications` 的有效規格及歷史 ADR 依要求尚未由 PG 修改；由 PM 於本次驗收通過後按 R9a 採納。未 stage、commit 或發行套件。
- task-team 保留既有讀取／persist 契約：切換 Secret 疊合涉及批准角色快照以及 `--config`、初始化的專屬整合，依設計留待該消費者處理。Shared 已供 Hub 與 Probe 兩個實際消費者使用。
- 舊格式轉譯已驗證於合成檔案；本次未取得實際使用者舊檔的明示來源／目的，故保留使用者既有資料，未做自動轉譯。
- Shared 版本 0.1.0，Hub/Probe 皆保留尚未正式發行版本並重建 bundled integrity；實際發佈及升版依授權流程處理。
- QA 首輪修正後以 Node 24 重新執行 vendor、build、契約、所有 Hub/Probe/Shared 單元與整合、Windows 平台測試，24+12+2+1 項全通過；再重新 `npm pack` 解壓驗證 Hub 與 offline Probe 正常操作兼確認轉譯腳本不在 npm 包內。task-team 沒有修改，維持先前回歸證據。
- 2026-12-20 採納語意核對發現 design §5.1 與 `packages/common-config/index.mjs` 的 `plan`、`updateConfig` 存在三項差異：已連結相同 GUID/name 但 Secret 檔缺失時 link --create 不建立；鎖內定位變更直接回 CONFIG_BUSY；首次 Secret 建立部分分支在 metadata 之前提交。PM 裁決依原已核准設計修正實作，未變更設計需求。修正後新增兩個 Shared 回歸案例，重跑還原、vendor/build、7 schemas/96 self-files、全部 Hub/Probe/Shared 單元（26）、Hub integration（12）、Probe integration（2）、Windows platform（1）、獨立 npm pack smoke 及真實 TTY，全部 Pass。task-team 原程式未修改，沿用既有回歸證據。重新核對 design §5.1 與 `plan`、`updateConfig`：同 metadata 建立 Secret 不重寫基底，鎖釋放後重取最多一次，建立 Secret 前先嘗試排他 metadata 寫入；三項差異均已消除。
- R9a 採納已完成：2026-12-20 建立 [common-config](../../specifications/common-config/spec.md) 有效規格、更新 [hub-cli](../../specifications/hub-cli/spec.md) 與索引，增加 [ADR-0008](../../architecture/decisions/0008-common-config-scope-and-location.md) 記錄已批准設定位置決策；驗證證據與採納基線見 [design.md](design.md) 的採納紀錄及發行紀錄。

## Final Status

- Done（2026-12-20；Shared、Hub 與 Probe 已實作且重新驗證通過）
- 2026-12-19 採納前曾因三項設計差異暫列 Not Done；依 PM 裁決修正實作並重驗後解除，前次測試及修正證據如上。task-team 專屬業務整合依本次設計另列後續事項。已依 R9a 與 saintber-archive 採納並標記驗證範圍，發行 commit 待提交。
