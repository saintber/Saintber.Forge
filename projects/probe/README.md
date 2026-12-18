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
