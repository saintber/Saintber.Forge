import { HubError, formatHubSuccessJson } from "../contracts/output.mjs";
import { resolveDescriptor } from "../catalog/resolve.mjs";
import { assertNotRevoked } from "../security/revocation.mjs";
import {
  acquireVerifiedEntry,
  lookupVerifiedCachedEntry,
  readActivePointer,
} from "../entry/acquire.mjs";
import { resolveEntryExecution } from "../execution/resolve-runtime.mjs";
import { signalToExitCode, spawnToolInherited } from "../execution/spawn.mjs";

export async function runToolInvocationCommand({
  parsed,
  home,
  hubConfig,
  consentStore,
  hubPackageRoot,
  devWorkspace,
  io,
  tlsOptions,
}) {
  const { globals, tool } = parsed;
  const isDelegate = parsed.kind === "delegate";
  const hubVerb = isDelegate ? "delegate" : parsed.command;
  const forUpgrade = hubVerb === "upgrade";

  const active = readActivePointer(home, tool.toolId);
  const descriptor = resolveDescriptor(tool, {
    entryVersion: globals.entryVersion,
    activeVersion: active?.entryVersion,
    forUpgrade,
  });

  // 撤銷檢查永遠優先
  assertNotRevoked(descriptor);

  // 計算要傳給工具的 argv
  let mappedOp = null;
  let finalToolArgs;
  if (isDelegate) {
    finalToolArgs = [...parsed.toolArgs];
  } else if (hubVerb === "install") {
    mappedOp = "install";
    finalToolArgs = ["install", ...parsed.toolArgs];
  } else if (hubVerb === "upgrade") {
    mappedOp = "update";
    finalToolArgs = ["update", ...parsed.toolArgs];
  } else if (hubVerb === "uninstall") {
    mappedOp = "uninstall";
    finalToolArgs = ["uninstall", ...parsed.toolArgs];
  } else {
    throw new HubError("HUB_INTERNAL", `未預期的工具命令：${hubVerb}`);
  }

  // --dry-run：絕不下載、不寫快取或收據、不 prepare、不 spawn
  if (globals.dryRun) {
    const cached = lookupVerifiedCachedEntry({ home, descriptor, devWorkspace });
    const needsConsent =
      descriptor.origin === "third-party" && !consentStore.hasConsent(descriptor.tupleToken);
    const plan = {
      dryRun: true,
      mode: hubVerb,
      toolId: descriptor.toolId,
      kind: descriptor.kind,
      origin: descriptor.origin,
      entryVersion: descriptor.entryVersion,
      sourceType: descriptor.source.type,
      tupleToken: descriptor.tupleToken,
      cached: cached.found,
      needsThirdPartyConsent: needsConsent,
      mappedOperation: mappedOp,
      switchActive:
        hubVerb === "install" || hubVerb === "upgrade"
          ? true
          : (isDelegate || hubVerb === "uninstall") && Boolean(globals.entryVersion)
            ? false
            : !active,
      toolInternalPlan: "unknown",
    };
    if (globals.json) {
      io.stdout.write(`${formatHubSuccessJson(hubVerb, plan)}\n`);
    } else {
      io.stdout.write(
        [
          `[dry-run] Hub 計畫 (${hubVerb})：`,
          `  工具：${plan.toolId}@${plan.entryVersion} (${plan.kind}/${plan.origin})`,
          `  來源：${plan.sourceType} (cached=${plan.cached})`,
          `  第三方同意需求：${plan.needsThirdPartyConsent ? "yes" : "no"}`,
          `  切換 active：${plan.switchActive ? "yes" : "no"}`,
          `  工具內部計畫：unknown（dry-run 不會執行工具）`,
        ].join("\n") + "\n",
      );
    }
    return 0;
  }

  // 決定 optional switch active 模式（§7.1）：
  // install / upgrade 永久切換 active；純委派或 uninstall 帶 --entry-version 不切換亦不建立 active
  let switchActiveMode = "default";
  if (hubVerb === "install" || hubVerb === "upgrade") {
    switchActiveMode = "always";
  } else if ((isDelegate || hubVerb === "uninstall") && globals.entryVersion) {
    switchActiveMode = "never";
  }

  const verified = await acquireVerifiedEntry({
    descriptor,
    home,
    hubConfig,
    consentStore,
    hubPackageRoot,
    devWorkspace,
    offline: globals.offline,
    acceptSources: globals.acceptSources,
    nonInteractive: globals.nonInteractive,
    switchActiveMode,
    requiredOperation: mappedOp,
    io,
    tlsOptions,
  });

  try {
    // local-dev 分支未經 acquire 內部驗證時於此補驗 operations 與 runtime
    if (mappedOp && !verified.manifest.operations.includes(mappedOp)) {
      throw new HubError(
        "HUB_UNSUPPORTED",
        `工具 ${descriptor.toolId}@${descriptor.entryVersion} 未宣告公開操作 '${mappedOp}'（不可由其他操作替代）`,
        { toolId: descriptor.toolId, operation: mappedOp },
      );
    }

    const execInfo =
      verified.execInfo ||
      resolveEntryExecution({
        entryRoot: verified.entryRoot,
        entrypoint: verified.manifest.entrypoint,
        runtimeRequirements: verified.manifest.runtimeRequirements,
        hubConfig,
      });

    const result = await spawnToolInherited({
      executable: execInfo.executable,
      args: [...execInfo.baseArgs, ...finalToolArgs],
      cwd: process.cwd(),
      env: process.env,
      stderr: io.stderr,
    });

    if (result.signal) {
      return signalToExitCode(result.signal);
    }
    return result.exitCode ?? 1;
  } finally {
    verified.lease.release();
  }
}
