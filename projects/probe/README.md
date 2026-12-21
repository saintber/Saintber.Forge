# probe

`probe` 是 Saintber 工具集的官方範例與呼叫契約診斷工具（`kind=sample`，`origin=first-party`）。

## 直接執行

```bash
node src/cli.mjs ping
node src/cli.mjs echo "hello world" --json
node src/cli.mjs status --json
```

## 經由 Hub 執行

```bash
sai probe ping
sai install probe
sai status probe
```

## 組態

`probe config` 管理 Probe 自身組態。`--global`（`-g`）選跨專案共通組態；`--file <path>` 選專案組態，兩者不可同時使用。預設全域基底位於 `%LOCALAPPDATA%/saintber/config.json` 的 `tools.probe`（POSIX 為 `~/.saintber/config.json`），與 `--data-dir` 的 marker 狀態分離。若基底設定 Secret GUID，查詢會顯示疊合後的有效值；`--source base` 或 `--source secret` 可讀取或寫入指定來源。所有寫入會驗證有效組態。

```bash
sai probe config -g set label demo
sai probe config -g show
sai probe config --file project.json get label
sai probe config -g path
```
