import { HubError, formatHubSuccessJson } from "../contracts/output.mjs";
import { ALLOWED_CONFIG_KEYS } from "../storage/config.mjs";

export function runConfigCommand({ parsed, configStore, io }) {
  const { globals, action, key, value } = parsed;

  if (action === "help") {
    const text = [
      "Hub 設定指令（僅管理 Hub 自身設定，不讀取或寫入工具設定）：",
      "  sai config get <key>",
      "  sai config set <key> <value>",
      "  sai config remove <key>",
      "  sai config list",
      "  sai config show",
      "  sai config path",
      "",
      `允許的鍵：${Array.from(ALLOWED_CONFIG_KEYS).join(", ")}`,
      "",
    ].join("\n");
    if (globals.json) {
      io.stdout.write(
        `${formatHubSuccessJson("config", { allowedKeys: Array.from(ALLOWED_CONFIG_KEYS) })}\n`,
      );
    } else {
      io.stdout.write(text);
    }
    return 0;
  }

  if (action === "path") {
    if (globals.json) {
      io.stdout.write(`${formatHubSuccessJson("config", { path: configStore.path })}\n`);
    } else {
      io.stdout.write(`${configStore.path}\n`);
    }
    return 0;
  }

  if (action === "list" || action === "show") {
    const cfg = configStore.list();
    if (globals.json) {
      io.stdout.write(`${formatHubSuccessJson("config", cfg)}\n`);
    } else {
      io.stdout.write(`${JSON.stringify(cfg, null, 2)}\n`);
    }
    return 0;
  }

  if (action === "get") {
    const val = configStore.get(key);
    if (val === undefined) {
      throw new HubError("HUB_USAGE", `Hub 設定鍵尚未設定：${key}`);
    }
    if (globals.json) {
      io.stdout.write(`${formatHubSuccessJson("config", { key, value: val })}\n`);
    } else {
      io.stdout.write(`${String(val)}\n`);
    }
    return 0;
  }

  if (action === "set") {
    if (globals.dryRun) {
      const validated = configStore.validate(key, value);
      if (globals.json) {
        io.stdout.write(`${formatHubSuccessJson("config", { dryRun: true, key, value: validated })}\n`);
      } else {
        io.stdout.write(`[dry-run] 將設定 ${key}=${String(validated)}\n`);
      }
      return 0;
    }
    const saved = configStore.set(key, value);
    if (globals.json) {
      io.stdout.write(`${formatHubSuccessJson("config", { key, value: saved })}\n`);
    } else {
      io.stdout.write(`${key}=${String(saved)}\n`);
    }
    return 0;
  }

  if (action === "remove") {
    if (globals.dryRun) {
      if (globals.json) {
        io.stdout.write(`${formatHubSuccessJson("config", { dryRun: true, key, action: "remove" })}\n`);
      } else {
        io.stdout.write(`[dry-run] 將移除設定鍵 ${key}\n`);
      }
      return 0;
    }
    const removed = configStore.remove(key);
    if (globals.json) {
      io.stdout.write(`${formatHubSuccessJson("config", { key, removed })}\n`);
    } else {
      io.stdout.write(removed ? `已移除 ${key}\n` : `${key} 未設定\n`);
    }
    return 0;
  }

  throw new HubError("HUB_USAGE", `不支援的 config 子命令：${action}`);
}
