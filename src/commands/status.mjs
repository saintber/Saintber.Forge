import { formatHubSuccessJson } from "../contracts/output.mjs";
import { parseStrictJson } from "../contracts/schema.mjs";
import { validateToolStatusJson } from "../contracts/status.mjs";
import { resolveDescriptor } from "../catalog/resolve.mjs";
import { lookupVerifiedCachedEntry, readActivePointer } from "../entry/acquire.mjs";
import { resolveEntryExecution } from "../execution/resolve-runtime.mjs";
import { acquireEntryLease } from "../storage/lease.mjs";
import {
  signalToExitCode,
  spawnCaptureStatusJson,
  spawnToolInherited,
} from "../execution/spawn.mjs";

export async function queryStructuredToolStatus({
  tool,
  home,
  hubConfig,
  consentStore,
  devWorkspace,
  entryVersion,
}) {
  const active = readActivePointer(home, tool.toolId);
  let descriptor;
  try {
    descriptor = resolveDescriptor(tool, {
      entryVersion,
      activeVersion: active?.entryVersion,
    });
  } catch (err) {
    return {
      source: "tool",
      toolId: tool.toolId,
      kind: tool.kind,
      origin: tool.origin,
      state: "unknown",
      reason: err.message,
    };
  }

  if (descriptor.revoked) {
    return {
      source: "tool",
      toolId: tool.toolId,
      kind: tool.kind,
      origin: tool.origin,
      state: "unknown",
      reason: `revoked: ${descriptor.revoked.reason}`,
    };
  }

  if (descriptor.origin === "third-party" && !consentStore.hasConsent(descriptor.tupleToken)) {
    return {
      source: "tool",
      toolId: tool.toolId,
      kind: tool.kind,
      origin: tool.origin,
      state: "unknown",
      reason: "third-party-consent-required",
    };
  }

  const cached = lookupVerifiedCachedEntry({ home, descriptor, devWorkspace });
  if (!cached.found) {
    return {
      source: "tool",
      toolId: tool.toolId,
      kind: tool.kind,
      origin: tool.origin,
      state: "unknown",
      reason: cached.reason || "entry-not-cached",
    };
  }

  if (!cached.manifest.operations.includes("status")) {
    return {
      source: "tool",
      toolId: tool.toolId,
      kind: tool.kind,
      origin: tool.origin,
      state: "unknown",
      reason: "status-operation-unsupported",
    };
  }

  if (cached.manifest.capabilities?.statusJson !== 1) {
    return {
      source: "tool",
      toolId: tool.toolId,
      kind: tool.kind,
      origin: tool.origin,
      state: "unknown",
      reason: "structured-status-unsupported",
    };
  }

  let execInfo;
  try {
    execInfo = resolveEntryExecution({
      entryRoot: cached.entryRoot,
      entrypoint: cached.manifest.entrypoint,
      runtimeRequirements: cached.manifest.runtimeRequirements,
      hubConfig,
    });
  } catch (err) {
    return {
      source: "tool",
      toolId: tool.toolId,
      kind: tool.kind,
      origin: tool.origin,
      state: "unknown",
      reason: err.message,
    };
  }

  const lease =
    descriptor.source.type === "local-dev"
      ? { release() {} }
      : acquireEntryLease(home.leasesDir, descriptor.toolId, cached.digest);

  try {
    const res = await spawnCaptureStatusJson({
      executable: execInfo.executable,
      args: [...execInfo.baseArgs, "status", "--json"],
      cwd: process.cwd(),
      env: process.env,
      timeoutMs: hubConfig.status?.timeoutMs ?? 5000,
    });
    if (!res.ok) {
      return {
        source: "tool",
        toolId: tool.toolId,
        kind: tool.kind,
        origin: tool.origin,
        state: "unknown",
        reason: res.reason || "status-command-failed",
        ...(res.toolExitCode !== null ? { toolExitCode: res.toolExitCode } : {}),
        ...(res.signal ? { signal: res.signal } : {}),
      };
    }
    let parsedJson;
    try {
      parsedJson = parseStrictJson(res.stdout.trim(), { label: `${tool.toolId} status --json` });
    } catch {
      return {
        source: "tool",
        toolId: tool.toolId,
        kind: tool.kind,
        origin: tool.origin,
        state: "unknown",
        reason: "invalid-status-json",
        toolExitCode: res.toolExitCode,
      };
    }
    const validated = validateToolStatusJson(parsedJson);
    if (!validated.ok) {
      return {
        source: "tool",
        toolId: tool.toolId,
        kind: tool.kind,
        origin: tool.origin,
        state: "unknown",
        reason: validated.reason,
        toolExitCode: res.toolExitCode,
      };
    }
    return {
      source: "tool",
      toolId: tool.toolId,
      kind: tool.kind,
      origin: tool.origin,
      state: validated.value.state,
      ...(validated.value.version ? { version: validated.value.version } : {}),
      ...(validated.value.reason ? { reason: validated.value.reason } : {}),
      toolExitCode: res.toolExitCode,
    };
  } finally {
    lease.release();
  }
}

export async function runStatusCommand({
  parsed,
  catalog,
  home,
  hubConfig,
  consentStore,
  devWorkspace,
  io,
}) {
  const { globals, mode, tool, toolArgs = [], includeSamples } = parsed;

  // 1. 單工具人讀模式（§3.4）：不帶 --json 時，已驗證且已同意則原樣委派
  if (mode === "single-human") {
    const active = readActivePointer(home, tool.toolId);
    const descriptor = resolveDescriptor(tool, {
      entryVersion: globals.entryVersion,
      activeVersion: active?.entryVersion,
    });

    if (descriptor.revoked) {
      io.stdout.write(`${tool.toolId}: unknown (revoked: ${descriptor.revoked.reason})\n`);
      return 0;
    }
    if (descriptor.origin === "third-party" && !consentStore.hasConsent(descriptor.tupleToken)) {
      io.stdout.write(`${tool.toolId}: unknown (third-party-consent-required)\n`);
      return 0;
    }

    const cached = lookupVerifiedCachedEntry({ home, descriptor, devWorkspace });
    if (!cached.found) {
      io.stdout.write(`${tool.toolId}: unknown (${cached.reason || "entry-not-cached"})\n`);
      return 0;
    }
    if (!cached.manifest.operations.includes("status")) {
      io.stdout.write(`${tool.toolId}: unknown (status-operation-unsupported)\n`);
      return 0;
    }

    if (globals.dryRun) {
      io.stdout.write(`[dry-run] 將委派執行 ${tool.toolId} status ${toolArgs.join(" ")}\n`);
      return 0;
    }

    const execInfo = resolveEntryExecution({
      entryRoot: cached.entryRoot,
      entrypoint: cached.manifest.entrypoint,
      runtimeRequirements: cached.manifest.runtimeRequirements,
      hubConfig,
    });
    const lease =
      descriptor.source.type === "local-dev"
        ? { release() {} }
        : acquireEntryLease(home.leasesDir, descriptor.toolId, cached.digest);
    try {
      const res = await spawnToolInherited({
        executable: execInfo.executable,
        args: [...execInfo.baseArgs, "status", ...toolArgs],
        cwd: process.cwd(),
        env: process.env,
        stderr: io.stderr,
      });
      if (res.signal) {
        return signalToExitCode(res.signal);
      }
      return res.exitCode ?? 1;
    } finally {
      lease.release();
    }
  }

  // 2. 結構化查詢模式（單工具 --json 或無工具名彙整）
  const targets =
    mode === "single-json"
      ? [tool]
      : catalog.tools.filter((t) => includeSamples || t.kind !== "sample");

  const rows = [];
  for (const t of targets) {
    if (globals.dryRun) {
      rows.push({
        source: "tool",
        toolId: t.toolId,
        kind: t.kind,
        origin: t.origin,
        state: "unknown",
        reason: "dry-run",
      });
      continue;
    }
    const obs = await queryStructuredToolStatus({
      tool: t,
      home,
      hubConfig,
      consentStore,
      devWorkspace,
      entryVersion: globals.entryVersion,
    });
    rows.push(obs);
  }

  if (globals.json) {
    io.stdout.write(`${formatHubSuccessJson("status", { tools: rows })}\n`);
    return 0;
  }

  if (rows.length === 0) {
    io.stdout.write("目前沒有可查詢狀態的 product 工具（可加 --include-samples 包含範例工具）。\n");
    return 0;
  }
  for (const r of rows) {
    const ver = r.version ? ` (${r.version})` : "";
    const reason = r.reason ? ` - ${r.reason}` : "";
    io.stdout.write(`${r.toolId} [${r.kind}/${r.origin}]: ${r.state}${ver}${reason}\n`);
  }
  return 0;
}
