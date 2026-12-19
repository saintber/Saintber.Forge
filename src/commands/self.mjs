import fs from "node:fs";
import readline from "node:readline/promises";
import { HubError, formatHubSuccessJson } from "../contracts/output.mjs";
import { verifyNpmGlobalOwnership } from "../npm/resolve-owner.mjs";
import {
  DEFAULT_NPM_REGISTRY,
  downloadVerifiedNpmTarball,
  planSelfUninstall,
  planSelfUpdate,
} from "../npm/plan.mjs";
import { runIsolatedNpmHelper } from "../npm/helper.mjs";

async function confirmGeneralHubAction(promptText, { yes, nonInteractive, io }) {
  if (yes) return true;
  if (nonInteractive || !io.stdin?.isTTY) {
    throw new HubError(
      "HUB_CONSENT_REQUIRED",
      "非互動模式執行 Hub 自我維護操作需要明確提供 --yes",
    );
  }
  const rl = readline.createInterface({ input: io.stdin, output: io.stderr });
  try {
    const answer = await rl.question(`${promptText} [y/N]: `);
    const norm = answer.trim().toLowerCase();
    if (norm !== "y" && norm !== "yes") {
      throw new HubError("HUB_CONSENT_REQUIRED", "使用者已取消操作");
    }
    return true;
  } finally {
    rl.close();
  }
}

export async function runSelfUpdateCommand({
  parsed,
  home,
  hubConfig,
  hubPackageRoot,
  hubVersion,
  io,
  registryUrl = DEFAULT_NPM_REGISTRY,
  tlsOptions = {},
}) {
  const { globals, targetVersion } = parsed;

  // R14: --dry-run 不得啟動 npm 或連網，僅輸出預計步驟
  if (globals.dryRun) {
    const dryPlan = {
      dryRun: true,
      operation: "self-update",
      packageName: "saintber",
      currentVersion: hubVersion,
      targetVersion: targetVersion || "unknown (not fetched in dry-run)",
      packageRoot: hubPackageRoot,
      note: "僅更新 Hub CLI，不更新任何工具本體；dry-run 不啟動 npm 亦不連線 registry。",
    };
    if (globals.json) {
      io.stdout.write(`${formatHubSuccessJson("self-update", dryPlan)}\n`);
    } else {
      io.stdout.write(
        [
          `[dry-run] self-update 計畫：`,
          `  目前版本：${dryPlan.currentVersion}`,
          `  目標版本：${dryPlan.targetVersion}`,
          `  套件根目錄：${dryPlan.packageRoot}`,
          `  說明：${dryPlan.note}`,
        ].join("\n") + "\n",
      );
    }
    return 0;
  }

  const ownership = verifyNpmGlobalOwnership({
    packageRoot: hubPackageRoot,
    hubConfig,
    hubHomeRoot: home.root,
  });

  if (globals.offline) {
    throw new HubError("HUB_IO", "--offline 模式下無法連網執行 self-update");
  }

  const plan = await planSelfUpdate({
    currentVersion: hubVersion,
    targetVersion,
    registryUrl,
    timeoutMs: hubConfig.network?.timeoutMs ?? 30000,
    tlsOptions,
  });

  io.stderr.write(
    `saintber: 準備更新 saintber ${plan.currentVersion} -> ${plan.targetVersion}（prefix: ${ownership.globalPrefix}；失敗復原指令：npm install -g saintber@${plan.currentVersion}）\n`,
  );
  await confirmGeneralHubAction("確定執行 self-update？", {
    yes: globals.yes,
    nonInteractive: globals.nonInteractive,
    io,
  });

  const tarballPath = await downloadVerifiedNpmTarball({
    plan,
    destDir: home.stagingDir,
    timeoutMs: hubConfig.network?.timeoutMs ?? 30000,
    tlsOptions,
  });

  try {
    runIsolatedNpmHelper({
      stagingDir: home.stagingDir,
      nodeExecPath: ownership.nodeExecPath,
      npmCliPath: ownership.npmCliPath,
      npmArgs: [
        "install",
        "--global",
        "--prefix",
        ownership.globalPrefix,
        tarballPath,
        "--ignore-scripts",
      ],
    });
  } finally {
    try {
      fs.unlinkSync(tarballPath);
    } catch {
      // ignore
    }
  }

  if (globals.json) {
    io.stdout.write(`${formatHubSuccessJson("self-update", { updated: true, ...plan })}\n`);
  } else {
    io.stdout.write(`saintber 已更新至 ${plan.targetVersion}。\n`);
  }
  return 0;
}

export async function runSelfUninstallCommand({
  parsed,
  home,
  hubConfig,
  hubPackageRoot,
  hubVersion,
  io,
}) {
  const { globals } = parsed;

  // R14: --dry-run 不得啟動 npm 或執行外部程序，僅輸出預計步驟
  if (globals.dryRun) {
    const dryPlan = {
      dryRun: true,
      operation: "self-uninstall",
      packageName: "saintber",
      currentVersion: hubVersion,
      packageRoot: hubPackageRoot,
      preservedHubHome: home.root,
      note: "將保留 Hub home（設定、收據、快取）與所有工具資料，不移除 Node.js；dry-run 不啟動 npm。",
    };
    if (globals.json) {
      io.stdout.write(`${formatHubSuccessJson("self-uninstall", dryPlan)}\n`);
    } else {
      io.stdout.write(
        [
          `[dry-run] self-uninstall 計畫：`,
          `  移除套件：saintber@${dryPlan.currentVersion}`,
          `  保留 Hub home：${dryPlan.preservedHubHome}`,
          `  ${dryPlan.note}`,
        ].join("\n") + "\n",
      );
    }
    return 0;
  }

  const ownership = verifyNpmGlobalOwnership({
    packageRoot: hubPackageRoot,
    hubConfig,
    hubHomeRoot: home.root,
  });

  const plan = planSelfUninstall({
    currentVersion: hubVersion,
    globalPrefix: ownership.globalPrefix,
    hubHomeRoot: home.root,
  });

  io.stderr.write(
    `saintber: 準備移除全域 saintber@${plan.currentVersion}（將保留 ${plan.preservedHubHome} 與所有工具資料）\n`,
  );
  await confirmGeneralHubAction("確定執行 self-uninstall？", {
    yes: globals.yes,
    nonInteractive: globals.nonInteractive,
    io,
  });

  runIsolatedNpmHelper({
    stagingDir: home.stagingDir,
    nodeExecPath: ownership.nodeExecPath,
    npmCliPath: ownership.npmCliPath,
    npmArgs: ["uninstall", "--global", "--prefix", ownership.globalPrefix, "saintber"],
  });

  if (globals.json) {
    io.stdout.write(`${formatHubSuccessJson("self-uninstall", { uninstalled: true, ...plan })}\n`);
  } else {
    io.stdout.write(
      `saintber 已移除。Hub home（${plan.preservedHubHome}）與所有工具資料已保留。\n`,
    );
  }
  return 0;
}
