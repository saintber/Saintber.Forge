# Common config

各工具透過 `index.mjs` 使用同一套 global/project 基底與可選 Secret 疊合、來源查詢、原子更新 API。呼叫者固定 tool 識別並提供自己的最終組態驗證器。公開行為依 Forge 原始碼目錄的 `docs/proposals/common-config/design.md`；更新副本執行 `node scripts/dev/sync-common-config.mjs`。

`resolveConfig` / `readConfigSource` 均唯讀；`updateConfig` 只修改所選原始層並驗證最終有效結果。`translateLegacyConfig` 是明示一次性純轉譯函式，不用於一般讀取。

舊 Hub 平面組態 `{ "network": { "timeoutMs": 30000 } }` 轉譯為 `{ "schemaVersion": 1, "tools": { "hub": { "network": { "timeoutMs": 30000 } } } }`。Probe 的舊 label 平面組態放在 `tools.probe`。先備份舊檔，選擇適用值，保留其他工具節點並檢查目的地衝突；不要將 Secret 值抄入可提交的專案組態。新格式位於 `%LOCALAPPDATA%/saintber/config.json`（POSIX `~/.saintber/config.json`）。原有資料仍保留於舊位置；新讀取器不自動覆蓋或遷移它們。

一次性轉譯腳本只隨開發 checkout 提供，不包含在發佈套件。可執行 `node scripts/dev/translate-common-config.mjs hub <舊檔> <新共通檔>` 預演；確認後同一命令加上 `--write`，或以 `probe` 轉譯其舊設定。變更現有目的檔之前，以 `.legacy-backup.<唯一識別>` 保留獨立備份；相同轉譯可安全重試，不會建立多餘備份；與正常組態寫入使用同一鎖協議。
