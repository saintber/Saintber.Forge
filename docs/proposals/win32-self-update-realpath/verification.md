# Windows self-update 所有權驗證修正

- 變更 ID：`fix/win32-self-update-realpath`
- Baseline commit：`a941c77a19375a4fe1f4c10e3ef8f0ad49996965`
- 範圍：Hub `self-update`／`self-uninstall` 共用的 npm 全域所有權驗證。
- 依據：[Hub CLI 設計 §8.2](../hub-cli/design.md#82-self-update-與-self-uninstall)、[REQ-HC-015](../../specifications/hub-cli/spec.md)。本次修正既有行為缺陷，有效規格無須變更。
- 差異：使用 native realpath 統一 Windows 實體路徑；核對兩個 `.cmd` shim 的實際 Node 入口，拒絕指向其他套件的 shim；重建發行檔案清單。

## 驗證紀錄

環境：本機 Windows，Node v24.19.0、npm 11.17.0，依指定設定 TEMP、TMP。

| 命令 | 結果 |
|---|---|
| `npm run build` | Pass，69 個發行檔案 |
| `npm run check:contracts` | Pass，7 個 schema、1 個 catalog tool、69 個發行檔案 |
| `npm test` | Pass，27 個測試 |
| `npm run test:integration` | Pass，13 個測試，含 Windows 隔離 prefix 實際 npm 安裝、磁碟機大小寫與雙 shim 錯誤目標拒絕 |
| `node --test tests/hub-cli-platform/*.test.mjs` | Pass，1 個測試 |

Gate A：Pass。Gate B：本次缺陷可由上述 Windows 自動化整合測試重現及驗證。

Docs Consistency：符合既有 §8.2 所有權驗證與 REQ-HC-015。既有公開命令及有效規格無須調整。

最終狀態：Done。
