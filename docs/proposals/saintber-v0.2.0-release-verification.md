# saintber v0.2.0 發佈準備驗證紀錄

- 範圍：Hub 與 Probe 升版、共通組態文件、發佈白名單及 LF 正規化。
- baseline-commit：85bd6ece3995265ec34a74e8291c4e0ed005f29c。
- 依據：[Hub CLI 有效規格](../../specifications/hub-cli/spec.md)、[共通組態有效規格](../../specifications/common-config/spec.md)；本次修正發佈產物，不變更公開契約。
- 環境：Windows 本機、Node.js v24.19.0，TEMP/TMP 設為完整路徑。
- 最終狀態：Done（本次發佈準備範圍）。

## Gate A

| 命令 | 結果 |
|---|---|
| npm run build | PASS，56 個 MJS 語法檢查，69 個自我檔案清單項目 |
| npm run check:contracts | PASS，7 schemas、1 catalog tool、69 self-files |
| npm test | PASS，27 通過、0 失敗（common-config 7、Hub 13、Probe 7） |
| npm run test:integration | PASS，12 通過、0 失敗 |
| npm run test:probe-integration | PASS，2 通過、0 失敗 |
| node --test tests/hub-cli-platform/*.test.mjs | PASS，1 通過、0 失敗 |
| node scripts/release/verify-release.mjs | PASS，saintber-0.2.0.tgz 共 70 檔、0 外洩 |

無第三方 runtime dependency，無相依還原需求。全部自動測試 42 通過、0 失敗。新增殘檔回歸測試涵蓋陌生目錄、.NET 產物、暫存檔及未被 catalog 引用的資產。npm pack 自動納入 catalog/README.md，已明列於 package files 和自我檔案清單。

## Gate B 與文件一致性

本次驗收以自動化建置、契約、測試與打包清單為準。README、Hub 操作手冊、Probe CHANGELOG 已更新；Linux 實機及 registry 發佈不在本次驗證範圍。內嵌 common-config 保持 private 0.1.0，與來源同步驗證通過。
