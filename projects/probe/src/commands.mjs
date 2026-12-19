import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import {
  PROBE_VERSION,
  atomicWriteJson,
  createMarkerData,
  markerPath,
  readMarkerState,
  resolveDataDir,
} from "./state.mjs";
import { readProbeConfig, validateConfigEntry, writeProbeConfig } from "./config.mjs";
import {
  buildProbePlan,
  computePreconditionsDigest,
  validatePlanForApply,
} from "./plan.mjs";

export function parseExitCodeArg(raw) {
  if (typeof raw !== "string" || !/^(0|[1-9]\d*)$/.test(raw)) {
    return { ok: false, error: "exit 參數必須為 0–255 的十進位整數" };
  }
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 0 || num > 255) {
    return { ok: false, error: "exit 參數超出範圍（須為 0–255）" };
  }
  return { ok: true, code: num };
}

export function formatProbeHelp() {
  return [
    `probe ${PROBE_VERSION} - Saintber 呼叫契約診斷範例工具`,
    "",
    "用法：",
    "  probe [--data-dir <abs-path>] <command> [args...]",
    "",
    "指令：",
    "  ping                         輸出 pong",
    "  echo [args...]               以 JSON 陣列原樣輸出剩餘參數",
    "  exit <0-255>                 以指定退出碼結束",
    "  install [options]            初始化 probe marker（支援 --plan / --apply-plan / --yes）",
    "  update [options]             更新已安裝的 probe marker（支援 --plan / --apply-plan / --yes）",
    "  configure                    互動式設定 label",
    "  run [ping|echo ...]          無參數等價 ping，或執行 ping / echo",
    "  status [--json]              查詢安裝狀態（支援 statusJson: 1）",
    "  config get|set|list [...]    管理 probe 設定（僅支援 label）",
    "  doctor                       唯讀診斷自身環境、設定與 marker",
    "  uninstall [--yes]            移除未修改的 marker（保留設定與其他檔案）",
    "",
  ].join("\n");
}

function parseGlobalPrefix(argv) {
  let i = 0;
  let dataDirArg;
  let yes = false;
  let nonInteractive = false;
  while (i < argv.length) {
    const token = argv[i];
    if (token === "--") {
      i += 1;
      break;
    }
    if (token === "--data-dir") {
      if (i + 1 >= argv.length) {
        throw Object.assign(new Error("--data-dir 需要絕對路徑參數"), { exitCode: 2 });
      }
      dataDirArg = argv[i + 1];
      i += 2;
      continue;
    }
    if (token === "--yes" || token === "-y") {
      yes = true;
      i += 1;
      continue;
    }
    if (token === "--non-interactive") {
      nonInteractive = true;
      i += 1;
      continue;
    }
    if (token === "--help" || token === "-h") {
      return { command: "--help", args: [], dataDirArg, yes, nonInteractive };
    }
    if (token === "--version" || token === "-v") {
      return { command: "--version", args: [], dataDirArg, yes, nonInteractive };
    }
    if (token.startsWith("-")) {
      throw Object.assign(new Error(`未知的全域選項：${token}`), { exitCode: 2 });
    }
    break;
  }
  const command = argv[i];
  const args = argv.slice(i + 1);
  return { command, args, dataDirArg, yes, nonInteractive };
}

function parseSubOptions(args, allowedValueFlags, allowedBoolFlags) {
  const opts = {};
  const positionals = [];
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (token === "--") {
      positionals.push(...args.slice(i + 1));
      break;
    }
    if (allowedBoolFlags.has(token)) {
      opts[token] = true;
      continue;
    }
    if (allowedValueFlags.has(token)) {
      if (i + 1 >= args.length) {
        throw Object.assign(new Error(`選項 ${token} 需要參數值`), { exitCode: 2 });
      }
      opts[token] = args[i + 1];
      i += 1;
      continue;
    }
    if (token.startsWith("-")) {
      throw Object.assign(new Error(`未知選項：${token}`), { exitCode: 2 });
    }
    positionals.push(token);
  }
  return { opts, positionals };
}

async function askConfirmation(promptText, io) {
  if (!io.stdin.isTTY) {
    return { confirmed: false, nonTty: true };
  }
  const rl = readline.createInterface({ input: io.stdin, output: io.stderr });
  try {
    const answer = await rl.question(`${promptText} [y/N]: `);
    const normalized = answer.trim().toLowerCase();
    return { confirmed: normalized === "y" || normalized === "yes", nonTty: false };
  } catch {
    return { confirmed: false, nonTty: false };
  } finally {
    rl.close();
  }
}

export async function dispatchProbe(argv, io = { stdin: process.stdin, stdout: process.stdout, stderr: process.stderr, env: process.env }) {
  let parsed;
  try {
    parsed = parseGlobalPrefix(argv);
  } catch (err) {
    io.stderr.write(`probe: ${err.message}\n`);
    return err.exitCode ?? 2;
  }

  const { command, args, dataDirArg, yes: globalYes, nonInteractive: globalNonInteractive } = parsed;

  if (!command || command === "--help" || command === "help") {
    io.stdout.write(formatProbeHelp());
    return 0;
  }
  if (command === "--version") {
    io.stdout.write(`${PROBE_VERSION}\n`);
    return 0;
  }

  if (command === "ping") {
    io.stdout.write("pong\n");
    return 0;
  }

  if (command === "echo") {
    io.stdout.write(`${JSON.stringify(args)}\n`);
    return 0;
  }

  if (command === "exit") {
    if (args.length !== 1) {
      io.stderr.write("probe: exit 需要單一 0–255 整數參數\n");
      return 2;
    }
    const check = parseExitCodeArg(args[0]);
    if (!check.ok) {
      io.stderr.write(`probe: ${check.error}\n`);
      return 2;
    }
    return check.code;
  }

  if (command === "run") {
    if (args.length === 0) {
      io.stdout.write("pong\n");
      return 0;
    }
    const sub = args[0];
    if (sub === "ping") {
      io.stdout.write("pong\n");
      return 0;
    }
    if (sub === "echo") {
      io.stdout.write(`${JSON.stringify(args.slice(1))}\n`);
      return 0;
    }
    io.stderr.write(`probe: run 僅支援 ping 或 echo，不支援：${sub}\n`);
    return 2;
  }

  let dataDir;
  try {
    dataDir = resolveDataDir({ dataDirArg, env: io.env });
  } catch (err) {
    io.stderr.write(`probe: ${err.message}\n`);
    return err.exitCode ?? 2;
  }

  if (command === "status") {
    let sub;
    try {
      sub = parseSubOptions(args, new Set(["--data-dir"]), new Set(["--json"]));
      if (sub.opts["--data-dir"]) {
        dataDir = resolveDataDir({ dataDirArg: sub.opts["--data-dir"], env: io.env });
      }
    } catch (err) {
      io.stderr.write(`probe: ${err.message}\n`);
      return err.exitCode ?? 2;
    }
    const markerState = readMarkerState(dataDir);
    let payload;
    if (markerState.status === "valid") {
      payload = {
        schemaVersion: 1,
        state: "installed",
        version: markerState.marker.version,
        reason: "marker verified",
      };
    } else if (markerState.status === "missing") {
      payload = {
        schemaVersion: 1,
        state: "not-installed",
        reason: "marker not found",
      };
    } else {
      payload = {
        schemaVersion: 1,
        state: "unknown",
        reason: markerState.reason || "marker invalid",
      };
    }
    if (sub.opts["--json"]) {
      io.stdout.write(`${JSON.stringify(payload)}\n`);
      return 0;
    }
    io.stdout.write(
      `probe status: ${payload.state}${payload.version ? ` (${payload.version})` : ""} - ${payload.reason}\n`,
    );
    return 0;
  }

  if (command === "install" || command === "update") {
    let sub;
    try {
      sub = parseSubOptions(
        args,
        new Set(["--data-dir", "--apply-plan", "--approve-plan", "--approve-system-plan"]),
        new Set(["--plan", "--json", "--yes", "-y", "--non-interactive"]),
      );
      if (sub.opts["--data-dir"]) {
        dataDir = resolveDataDir({ dataDirArg: sub.opts["--data-dir"], env: io.env });
      }
    } catch (err) {
      io.stderr.write(`probe: ${err.message}\n`);
      return err.exitCode ?? 2;
    }
    const isYes = globalYes || Boolean(sub.opts["--yes"] || sub.opts["-y"]);
    const isNonInteractive = globalNonInteractive || Boolean(sub.opts["--non-interactive"]);
    const markerState = readMarkerState(dataDir);

    if (command === "update" && markerState.status !== "valid") {
      io.stderr.write("probe: 尚未安裝或 marker 無效，無法執行 update；請先執行 install\n");
      return 1;
    }

    if (sub.opts["--plan"]) {
      const plan = buildProbePlan({ operation: command, dataDir, markerState });
      if (sub.opts["--json"]) {
        io.stdout.write(`${JSON.stringify(plan)}\n`);
        return 0;
      }
      io.stdout.write(`計畫 (${plan.operation})：\n`);
      io.stdout.write(`  摘要：${plan.targetSummary}\n`);
      for (const step of plan.steps) {
        io.stdout.write(`  - [${step.scope}] ${step.summary}\n`);
      }
      io.stdout.write(`  planDigest: ${plan.planDigest}\n`);
      return 0;
    }

    if (sub.opts["--apply-plan"]) {
      const planFile = sub.opts["--apply-plan"];
      if (!path.isAbsolute(planFile)) {
        io.stderr.write("probe: --apply-plan 必須為絕對路徑\n");
        return 2;
      }
      let planObj;
      try {
        planObj = JSON.parse(fs.readFileSync(planFile, "utf8"));
      } catch (err) {
        io.stderr.write(`probe: 無法讀取計畫檔：${err.message}\n`);
        return 2;
      }
      const currentPreconditionsDigest = computePreconditionsDigest({
        operation: command,
        dataDir,
        markerStatus: markerState.status,
        currentVersion: markerState.status === "valid" ? markerState.marker.version : null,
      });
      const check = validatePlanForApply({
        plan: planObj,
        expectedOperation: command,
        currentPreconditionsDigest,
        approvePlanToken: sub.opts["--approve-plan"],
        approveSystemPlanToken: sub.opts["--approve-system-plan"],
      });
      if (!check.ok) {
        io.stderr.write(`probe: ${check.error}\n`);
        return check.exitCode;
      }
      if (command === "install" && markerState.status === "valid") {
        io.stdout.write(`probe ${markerState.marker.version} 已初始化（no-op，保留既有設定）\n`);
        return 0;
      }
      const nextMarker = createMarkerData(
        PROBE_VERSION,
        markerState.status === "valid" ? markerState.marker : null,
      );
      atomicWriteJson(markerPath(dataDir), nextMarker);
      io.stdout.write(`probe ${command} 完成（版本 ${PROBE_VERSION}）\n`);
      return 0;
    }

    if (command === "install" && markerState.status === "valid") {
      io.stdout.write(`probe ${markerState.marker.version} 已初始化（no-op，保留既有設定）\n`);
      return 0;
    }

    const plan = buildProbePlan({ operation: command, dataDir, markerState });
    io.stderr.write(`probe ${command} 計畫：\n`);
    for (const step of plan.steps) {
      io.stderr.write(`  - [${step.scope}] ${step.summary}\n`);
    }

    if (!isYes) {
      if (isNonInteractive || !io.stdin.isTTY) {
        io.stderr.write("probe: 非互動模式缺少確認，請提供 --yes 或使用 --plan / --apply-plan\n");
        return 4;
      }
      const { confirmed } = await askConfirmation(`確定執行 probe ${command}？`, io);
      if (!confirmed) {
        io.stderr.write("probe: 使用者已取消\n");
        return 4;
      }
    }

    const nextMarker = createMarkerData(
      PROBE_VERSION,
      markerState.status === "valid" ? markerState.marker : null,
    );
    atomicWriteJson(markerPath(dataDir), nextMarker);
    io.stdout.write(`probe ${command} 完成（版本 ${PROBE_VERSION}）\n`);
    return 0;
  }

  if (command === "uninstall") {
    let sub;
    try {
      sub = parseSubOptions(args, new Set(["--data-dir"]), new Set(["--yes", "-y", "--non-interactive"]));
      if (sub.opts["--data-dir"]) {
        dataDir = resolveDataDir({ dataDirArg: sub.opts["--data-dir"], env: io.env });
      }
    } catch (err) {
      io.stderr.write(`probe: ${err.message}\n`);
      return err.exitCode ?? 2;
    }
    const isYes = globalYes || Boolean(sub.opts["--yes"] || sub.opts["-y"]);
    const isNonInteractive = globalNonInteractive || Boolean(sub.opts["--non-interactive"]);
    const markerState = readMarkerState(dataDir);

    if (markerState.status === "missing") {
      io.stdout.write("probe 尚未安裝，無需移除 marker；既有設定與其他檔案已保留。\n");
      return 0;
    }
    if (markerState.status !== "valid") {
      io.stderr.write(`probe: marker 已被外部修改或損壞（${markerState.reason}），為安全起見保留該檔案與所有設定。\n`);
      return 1;
    }

    io.stderr.write(`probe uninstall 計畫：\n  - 移除 ${markerState.path}\n  - 保留設定檔與其他檔案\n`);
    if (!isYes) {
      if (isNonInteractive || !io.stdin.isTTY) {
        io.stderr.write("probe: 非互動模式缺少確認，請提供 --yes\n");
        return 4;
      }
      const { confirmed } = await askConfirmation("確定執行 probe uninstall？", io);
      if (!confirmed) {
        io.stderr.write("probe: 使用者已取消\n");
        return 4;
      }
    }

    fs.unlinkSync(markerState.path);
    io.stdout.write("probe uninstall 完成：已移除 marker，並保留設定檔與其他檔案。\n");
    return 0;
  }

  if (command === "config") {
    let sub;
    try {
      sub = parseSubOptions(args, new Set(["--data-dir"]), new Set(["--json"]));
      if (sub.opts["--data-dir"]) {
        dataDir = resolveDataDir({ dataDirArg: sub.opts["--data-dir"], env: io.env });
      }
    } catch (err) {
      io.stderr.write(`probe: ${err.message}\n`);
      return err.exitCode ?? 2;
    }
    const [action, key, value] = sub.positionals;
    if (action === "get") {
      if (!key) {
        io.stderr.write("probe: config get 需要 key\n");
        return 2;
      }
      const check = validateConfigEntry(key, "");
      if (!check.ok) {
        io.stderr.write(`probe: ${check.error}\n`);
        return 2;
      }
      const readRes = readProbeConfig(dataDir);
      if (!readRes.ok) {
        io.stderr.write(`probe: ${readRes.error}\n`);
        return 1;
      }
      if (readRes.config[key] === undefined) {
        io.stderr.write(`probe: 設定鍵未設定：${key}\n`);
        return 1;
      }
      io.stdout.write(`${readRes.config[key]}\n`);
      return 0;
    }
    if (action === "set") {
      if (!key || value === undefined) {
        io.stderr.write("probe: config set 需要 key 與 value\n");
        return 2;
      }
      const check = validateConfigEntry(key, value);
      if (!check.ok) {
        io.stderr.write(`probe: ${check.error}\n`);
        return 2;
      }
      const readRes = readProbeConfig(dataDir);
      const current = readRes.ok ? readRes.config : { schemaVersion: 1 };
      current[key] = value;
      writeProbeConfig(dataDir, current);
      io.stdout.write(`${key}=${value}\n`);
      return 0;
    }
    if (action === "list") {
      const readRes = readProbeConfig(dataDir);
      if (!readRes.ok) {
        io.stderr.write(`probe: ${readRes.error}\n`);
        return 1;
      }
      const { schemaVersion: _v, ...rest } = readRes.config;
      if (sub.opts["--json"]) {
        io.stdout.write(`${JSON.stringify(rest)}\n`);
        return 0;
      }
      for (const [k, v] of Object.entries(rest)) {
        io.stdout.write(`${k}=${v}\n`);
      }
      return 0;
    }
    io.stderr.write("probe: config 僅支援 get / set / list\n");
    return 2;
  }

  if (command === "configure") {
    let sub;
    try {
      sub = parseSubOptions(args, new Set(["--data-dir"]), new Set(["--non-interactive"]));
      if (sub.opts["--data-dir"]) {
        dataDir = resolveDataDir({ dataDirArg: sub.opts["--data-dir"], env: io.env });
      }
    } catch (err) {
      io.stderr.write(`probe: ${err.message}\n`);
      return err.exitCode ?? 2;
    }
    const isNonInteractive = globalNonInteractive || Boolean(sub.opts["--non-interactive"]);
    if (isNonInteractive || !io.stdin.isTTY) {
      io.stderr.write("probe: configure 需要互動式 TTY；非互動環境請改用 `probe config set label <value>`\n");
      return 4;
    }
    const rl = readline.createInterface({ input: io.stdin, output: io.stderr });
    try {
      const label = await rl.question("請輸入 label（最多 256 字元）：");
      const check = validateConfigEntry("label", label);
      if (!check.ok) {
        io.stderr.write(`probe: ${check.error}\n`);
        return 2;
      }
      const confirm = await rl.question(`將寫入 label=${JSON.stringify(label)}，是否確認？ [y/N]: `);
      const normalized = confirm.trim().toLowerCase();
      if (normalized !== "y" && normalized !== "yes") {
        io.stderr.write("probe: 已取消，未寫入設定\n");
        return 4;
      }
      writeProbeConfig(dataDir, { label });
      io.stdout.write(`已設定 label=${label}\n`);
      return 0;
    } finally {
      rl.close();
    }
  }

  if (command === "doctor") {
    let sub;
    try {
      sub = parseSubOptions(args, new Set(["--data-dir"]), new Set(["--json"]));
      if (sub.opts["--data-dir"]) {
        dataDir = resolveDataDir({ dataDirArg: sub.opts["--data-dir"], env: io.env });
      }
    } catch (err) {
      io.stderr.write(`probe: ${err.message}\n`);
      return err.exitCode ?? 2;
    }
    const nodeMajor = Number(process.versions.node.split(".")[0]);
    const markerState = readMarkerState(dataDir);
    const configState = readProbeConfig(dataDir);
    const report = {
      toolId: "probe",
      version: PROBE_VERSION,
      node: process.versions.node,
      nodeSupported: nodeMajor === 24,
      dataDir,
      marker: markerState.status,
      configOk: configState.ok,
    };
    const ok = report.nodeSupported && report.configOk && markerState.status !== "corrupt" && markerState.status !== "modified";
    if (sub.opts["--json"]) {
      io.stdout.write(`${JSON.stringify({ ok, ...report })}\n`);
    } else {
      io.stdout.write(`probe doctor (${ok ? "ok" : "issues found"}):\n`);
      io.stdout.write(`  node: ${report.node} (supported=${report.nodeSupported})\n`);
      io.stdout.write(`  dataDir: ${report.dataDir}\n`);
      io.stdout.write(`  marker: ${report.marker}\n`);
      io.stdout.write(`  configOk: ${report.configOk}\n`);
    }
    return ok ? 0 : 1;
  }

  io.stderr.write(`probe: 未知指令：${command}\n`);
  return 2;
}
