import { formatHubSuccessJson } from "../contracts/output.mjs";
import { matchToolSelector } from "../routing/prefix-trie.mjs";

export function runHelpCommand({ parsed, catalog, trie, hubVersion, io }) {
  const { globals, args = [] } = parsed;

  if (args.length > 0) {
    const sel = matchToolSelector(trie, args);
    if (sel && sel.remainingArgs.length === 0) {
      const t = sel.tool;
      const prefix = t.commandPrefix.join(" ");
      if (globals.json) {
        io.stdout.write(
          `${formatHubSuccessJson("help", {
            toolId: t.toolId,
            prefix: t.commandPrefix,
            kind: t.kind,
            origin: t.origin,
            description: t.description,
            delegateHelpExample: `sai ${prefix} --help`,
          })}\n`,
        );
        return 0;
      }
      io.stdout.write(
        [
          `${t.toolId} (${t.kind} / ${t.origin}) - ${t.description}`,
          `  命令前綴：${prefix}`,
          `  預設入口版本：${t.defaultVersion}`,
          `  查看工具自身說明（將委派執行工具）：sai ${prefix} --help`,
          "",
        ].join("\n"),
      );
      return 0;
    }
  }

  const lines = [
    `saintber / sai ${hubVersion} - Saintber 工具集共用入口`,
    "",
    "用法：",
    "  sai [hub-options] <command> [args...]",
    "  sai [hub-options] <tool-prefix> [tool-args...]",
    "",
    "Hub 全域選項（必須置於指令或工具前綴之前）：",
    "  --yes                       同意本次 Hub 一般操作（不代表同意第三方或系統變更）",
    "  --non-interactive           不讀取互動輸入；缺精確同意即回 4",
    "  --dry-run                   僅顯示 Hub 計畫，不下載、不寫入、不 spawn",
    "  --json                      Hub 查詢／維護指令輸出單一 JSON v1",
    "  --accept-source <sha256>    同意精確第三方來源 tuple 摘要（可重複）",
    "  --entry-version <semver>    指定 catalog 內確切入口版本",
    "  --offline                   Hub 不連網取得入口（無法限制工具自行連網）",
    "  --home <abs-path>           覆寫 Hub 資料根目錄",
    "  --dev-workspace <abs-path>  顯式載入本機開發 workspace overlay",
    "  --help / --version          顯示 Hub 說明或版本",
    "",
    "Hub 指令：",
    "  list [--include-samples] [--installed]  列出 catalog 工具（預設隱藏 sample）",
    "  info <tool>                             顯示工具來源、版本與 tuple 摘要",
    "  which <tool>                            顯示已驗證快取入口路徑（不下載）",
    "  install <tool> [args...]                取得入口並委派工具 install",
    "  upgrade <tool> [args...]                取得目標入口並委派工具 update",
    "  uninstall <tool> [args...]              委派工具 uninstall（保留設定與快取）",
    "  status [<tool> [args...]]               查詢工具安裝狀態（不下載）",
    "  doctor                                  診斷 Hub 環境、catalog 與快取",
    "  config [--global|-g|--file <path>] <get|set|list|remove|path|show|link|unlink> [--source base|secret]    管理 Hub 自身設定",
    "  cache clean [<tool>]                    清理 Hub 持有且未使用的入口快取",
    "  self-update [--version V]               透過 npm 全域管理更新 Hub",
    "  self-uninstall                          透過 npm 全域管理移除 Hub（保留 home）",
    "",
    "提示：執行 `sai list --include-samples` 可查看官方範例工具（如 probe）。",
    "",
  ];

  if (globals.json) {
    io.stdout.write(
      `${formatHubSuccessJson("help", {
        version: hubVersion,
        tools: catalog.tools.map((t) => ({
          toolId: t.toolId,
          prefix: t.commandPrefix,
          kind: t.kind,
          origin: t.origin,
        })),
      })}\n`,
    );
    return 0;
  }

  io.stdout.write(lines.join("\n"));
  return 0;
}

export function runGroupHelpCommand({ parsed, io }) {
  const { prefix, tools, globals } = parsed;
  if (globals.json) {
    io.stdout.write(
      `${formatHubSuccessJson("help", {
        groupPrefix: prefix,
        tools: tools.map((t) => ({
          toolId: t.toolId,
          prefix: t.commandPrefix,
          kind: t.kind,
          origin: t.origin,
          description: t.description,
        })),
      })}\n`,
    );
    return 0;
  }
  io.stdout.write(`群組 '${prefix.join(" ")}' 下的可用工具：\n`);
  for (const t of tools) {
    io.stdout.write(`  ${t.commandPrefix.join(" ")}  (${t.kind}, ${t.origin}) - ${t.description}\n`);
  }
  return 0;
}
