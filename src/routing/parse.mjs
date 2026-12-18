import path from "node:path";
import { HubError } from "../contracts/output.mjs";
import { SEMVER_RE } from "../contracts/schema.mjs";
import { HUB_IMPLEMENTED_VERBS, isReservedFirstToken } from "./reserved.mjs";
import { matchPrefixTrie, matchToolSelector } from "./prefix-trie.mjs";

const GLOBAL_BOOL_FLAGS = new Set(["--yes", "--non-interactive", "--dry-run", "--json", "--offline"]);
const GLOBAL_VALUE_FLAGS = new Set(["--accept-source", "--entry-version", "--home", "--dev-workspace"]);

export function parseArgv(argv, trie) {
  const globals = {
    yes: false,
    nonInteractive: false,
    dryRun: false,
    json: false,
    offline: false,
    acceptSources: [],
    entryVersion: undefined,
    home: undefined,
    devWorkspace: undefined,
  };

  let idx = 0;
  let endOfGlobalFlags = false;
  while (idx < argv.length) {
    const token = argv[idx];
    if (token === "--") {
      idx += 1;
      endOfGlobalFlags = true;
      break;
    }
    if (token === "--help" || token === "-h") {
      return { kind: "hub", command: "help", globals, args: argv.slice(idx + 1) };
    }
    if (token === "--version" || token === "-v") {
      if (idx + 1 < argv.length) {
        throw new HubError("HUB_USAGE", "--version 不接受額外參數");
      }
      return { kind: "hub", command: "version", globals, args: [] };
    }
    if (GLOBAL_BOOL_FLAGS.has(token)) {
      if (token === "--yes") globals.yes = true;
      if (token === "--non-interactive") globals.nonInteractive = true;
      if (token === "--dry-run") globals.dryRun = true;
      if (token === "--json") globals.json = true;
      if (token === "--offline") globals.offline = true;
      idx += 1;
      continue;
    }
    if (GLOBAL_VALUE_FLAGS.has(token)) {
      if (idx + 1 >= argv.length) {
        throw new HubError("HUB_USAGE", `選項 ${token} 需要參數值`);
      }
      const val = argv[idx + 1];
      if (token === "--accept-source") {
        if (!/^[0-9a-f]{64}$/.test(val)) {
          throw new HubError(
            "HUB_USAGE",
            `--accept-source 必須為 info 顯示的 64 位小寫 SHA-256 摘要（不接受 all 或萬用字元）：${val}`,
          );
        }
        globals.acceptSources.push(val);
      } else if (token === "--entry-version") {
        if (!SEMVER_RE.test(val)) {
          throw new HubError("HUB_USAGE", `--entry-version 必須為確切 semver 版本（不接受 range 或 latest）：${val}`);
        }
        globals.entryVersion = val;
      } else if (token === "--home") {
        if (!path.isAbsolute(val)) {
          throw new HubError("HUB_USAGE", "--home 必須為絕對路徑");
        }
        globals.home = val;
      } else if (token === "--dev-workspace") {
        if (!path.isAbsolute(val)) {
          throw new HubError("HUB_USAGE", "--dev-workspace 必須為絕對路徑");
        }
        globals.devWorkspace = val;
      }
      idx += 2;
      continue;
    }
    if (token.startsWith("-")) {
      throw new HubError("HUB_USAGE", `未知的 Hub 選項：${token}`);
    }
    break;
  }

  const rest = argv.slice(idx);
  if (rest.length === 0) {
    return { kind: "hub", command: "help", globals, args: [] };
  }

  const first = rest[0];

  // 保留字優先（即使在 -- 之後，第一 token 仍是 Hub 命令或工具前綴；保留字不得作為工具前綴）
  if (isReservedFirstToken(first)) {
    if (!HUB_IMPLEMENTED_VERBS.has(first)) {
      throw new HubError("HUB_UNSUPPORTED", `首版尚未支援指令 '${first}'`);
    }
    return parseHubVerb(first, rest.slice(1), globals, trie);
  }

  // 非保留字：走前綴 trie
  const matched = matchPrefixTrie(trie, rest);
  if (matched.kind === "tool") {
    if (globals.json && !globals.dryRun) {
      throw new HubError(
        "HUB_USAGE",
        "純委派執行工具時不支援 Hub 全域 --json（避免破壞工具 stdio）；請改用 --dry-run --json 或將 --json 置於工具前綴之後",
      );
    }
    return {
      kind: "delegate",
      tool: matched.tool,
      toolArgs: matched.remainingArgs,
      globals,
      endOfGlobalFlags,
    };
  }
  if (matched.kind === "group") {
    return {
      kind: "hub",
      command: "group-help",
      prefix: matched.prefix,
      tools: matched.tools,
      globals,
    };
  }

  throw new HubError("HUB_USAGE", `未知指令或工具前綴：${first}`);
}

function parseHubVerb(verb, verbArgs, globals, trie) {
  if (verb === "help") {
    return { kind: "hub", command: "help", globals, args: verbArgs };
  }

  if (verb === "list") {
    let includeSamples = false;
    let installed = false;
    for (const tok of verbArgs) {
      if (tok === "--include-samples") includeSamples = true;
      else if (tok === "--installed") installed = true;
      else throw new HubError("HUB_USAGE", `list 不支援參數：${tok}`);
    }
    return { kind: "hub", command: "list", globals, options: { includeSamples, installed } };
  }

  if (verb === "info" || verb === "which") {
    if (verbArgs.length === 0) {
      throw new HubError("HUB_USAGE", `${verb} 需要指定工具名稱或前綴`);
    }
    const sel = matchToolSelector(trie, verbArgs);
    if (!sel || sel.remainingArgs.length > 0) {
      throw new HubError("HUB_USAGE", `找不到工具：${verbArgs.join(" ")}`);
    }
    return { kind: "hub", command: verb, globals, tool: sel.tool };
  }

  if (verb === "install" || verb === "upgrade" || verb === "uninstall") {
    if (verbArgs.length === 0) {
      throw new HubError("HUB_USAGE", `${verb} 必須明確指定工具名稱（不支援隱含全部工具）`);
    }
    if (globals.json && !globals.dryRun) {
      throw new HubError(
        "HUB_USAGE",
        `${verb} 實際執行工具時不支援 Hub 全域 --json；請搭配 --dry-run 使用`,
      );
    }
    const sel = matchToolSelector(trie, verbArgs);
    if (!sel) {
      throw new HubError("HUB_USAGE", `找不到工具：${verbArgs[0]}`);
    }
    return {
      kind: "hub",
      command: verb,
      globals,
      tool: sel.tool,
      toolArgs: sel.remainingArgs,
    };
  }

  if (verb === "status") {
    let includeSamples = false;
    const filtered = [];
    let i = 0;
    while (i < verbArgs.length) {
      if (filtered.length === 0 && verbArgs[i] === "--include-samples") {
        includeSamples = true;
        i += 1;
        continue;
      }
      filtered.push(...verbArgs.slice(i));
      break;
    }

    if (filtered.length === 0) {
      return {
        kind: "hub",
        command: "status",
        globals,
        mode: "aggregate",
        includeSamples,
      };
    }

    const sel = matchToolSelector(trie, filtered);
    if (!sel) {
      throw new HubError("HUB_USAGE", `找不到工具：${filtered[0]}`);
    }
    if (globals.json && sel.remainingArgs.length > 0) {
      throw new HubError("HUB_USAGE", "status --json 結構化查詢模式不接受額外工具參數");
    }
    return {
      kind: "hub",
      command: "status",
      globals,
      mode: globals.json ? "single-json" : "single-human",
      tool: sel.tool,
      toolArgs: sel.remainingArgs,
      includeSamples,
    };
  }

  if (verb === "doctor") {
    if (verbArgs.length > 0) {
      throw new HubError("HUB_USAGE", `doctor 不接受額外參數：${verbArgs[0]}`);
    }
    return { kind: "hub", command: "doctor", globals };
  }

  if (verb === "config") {
    const [action, key, value, ...extra] = verbArgs;
    if (!action) {
      return { kind: "hub", command: "config", globals, action: "help" };
    }
    if (action === "list" || action === "show" || action === "path") {
      if (verbArgs.length > 1) {
        throw new HubError("HUB_USAGE", `config ${action} 不接受額外參數`);
      }
      return { kind: "hub", command: "config", globals, action };
    }
    if (action === "get" || action === "remove") {
      if (!key || verbArgs.length > 2) {
        throw new HubError("HUB_USAGE", `config ${action} 需要單一 KEY 參數`);
      }
      return { kind: "hub", command: "config", globals, action, key };
    }
    if (action === "set") {
      if (!key || value === undefined || extra.length > 0) {
        throw new HubError("HUB_USAGE", "config set 需要 KEY 與 VALUE 兩個參數");
      }
      return { kind: "hub", command: "config", globals, action, key, value };
    }
    throw new HubError("HUB_USAGE", `config 不支援子命令：${action}`);
  }

  if (verb === "cache") {
    const [action, ...rest] = verbArgs;
    if (action !== "clean") {
      throw new HubError("HUB_USAGE", `cache 首版僅支援 clean（收到：${action || "無"}）`);
    }
    if (rest.length === 0) {
      return { kind: "hub", command: "cache-clean", globals, tool: null };
    }
    const sel = matchToolSelector(trie, rest);
    if (!sel || sel.remainingArgs.length > 0) {
      throw new HubError("HUB_USAGE", `cache clean 找不到工具：${rest.join(" ")}`);
    }
    return { kind: "hub", command: "cache-clean", globals, tool: sel.tool };
  }

  if (verb === "self-update") {
    let targetVersion;
    for (let i = 0; i < verbArgs.length; i += 1) {
      if (verbArgs[i] === "--version") {
        if (i + 1 >= verbArgs.length) {
          throw new HubError("HUB_USAGE", "self-update --version 需要確切 semver 版本");
        }
        const v = verbArgs[i + 1];
        if (!SEMVER_RE.test(v)) {
          throw new HubError("HUB_USAGE", `self-update --version 必須為確切 semver：${v}`);
        }
        targetVersion = v;
        i += 1;
        continue;
      }
      throw new HubError("HUB_USAGE", `self-update 不支援參數：${verbArgs[i]}`);
    }
    return { kind: "hub", command: "self-update", globals, targetVersion };
  }

  if (verb === "self-uninstall") {
    if (verbArgs.length > 0) {
      throw new HubError("HUB_USAGE", `self-uninstall 不接受額外參數：${verbArgs[0]}`);
    }
    return { kind: "hub", command: "self-uninstall", globals };
  }

  throw new HubError("HUB_UNSUPPORTED", `首版尚未支援指令 '${verb}'`);
}
