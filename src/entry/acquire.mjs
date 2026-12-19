import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import readline from "node:readline/promises";
import { HubError } from "../contracts/output.mjs";
import { assertNotRevoked } from "../security/revocation.mjs";
import { ensurePrivateDir } from "../storage/home.mjs";
import { acquireToolLock } from "../storage/lock.mjs";
import { acquireEntryLease } from "../storage/lease.mjs";
import { atomicWriteJsonFile, renameWithRetrySync } from "../storage/atomic.mjs";
import {
  buildEntryInventory,
  verifyEntryInventory,
  writeEntryInventory,
} from "../storage/inventory.mjs";
import { resolveEntryExecution } from "../execution/resolve-runtime.mjs";
import { spawnToolInherited } from "../execution/spawn.mjs";
import { loadAndVerifyEntryManifest } from "./manifest.mjs";
import { acquireBundledToStaging } from "./bundled-source.mjs";
import { acquireReleaseToStaging } from "./release-source.mjs";
import { acquireGitToStaging } from "./git-source.mjs";
import { resolveLocalDevEntryRoot } from "./local-source.mjs";

export function activePointerPath(home, toolId) {
  return path.join(home.activeDir, `${toolId}.json`);
}

export function readActivePointer(home, toolId) {
  const file = activePointerPath(home, toolId);
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    if (
      !parsed ||
      parsed.schemaVersion !== 1 ||
      parsed.toolId !== toolId ||
      typeof parsed.entryVersion !== "string" ||
      typeof parsed.digest !== "string"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeActivePointer(home, descriptor, digest) {
  ensurePrivateDir(home.activeDir);
  const pointer = {
    schemaVersion: 1,
    toolId: descriptor.toolId,
    entryVersion: descriptor.entryVersion,
    digest,
    tupleToken: descriptor.tupleToken,
    updatedAt: new Date().toISOString(),
  };
  atomicWriteJsonFile(activePointerPath(home, descriptor.toolId), pointer);
  return pointer;
}

export function getCachedEntryDir(home, toolId, digest) {
  return path.join(home.entriesDir, toolId, digest);
}

/**
 * 檢查並取得第三方精確 Tuple 同意（§5.1, §6.4, R13）。
 * 注意：同意前零下載、零寫入、零程序執行。
 */
export async function ensureThirdPartyConsent({
  descriptor,
  consentStore,
  acceptSources = [],
  nonInteractive = false,
  io = { stdin: process.stdin, stderr: process.stderr },
}) {
  if (descriptor.origin !== "third-party") {
    return { needed: false, granted: true };
  }
  if (consentStore.hasConsent(descriptor.tupleToken)) {
    return { needed: false, granted: true, method: "receipt" };
  }

  // 非互動或明確傳入 --accept-source
  if (acceptSources.includes(descriptor.tupleToken)) {
    consentStore.recordConsent({
      tupleToken: descriptor.tupleToken,
      tuple: descriptor.trustTuple,
      method: "accept-source-flag",
    });
    return { needed: true, granted: true, method: "accept-source-flag" };
  }

  if (nonInteractive || !io.stdin?.isTTY) {
    throw new HubError(
      "HUB_CONSENT_REQUIRED",
      `第三方工具 ${descriptor.toolId}@${descriptor.entryVersion} 尚未同意此來源 tuple；非互動模式請明確提供 --accept-source ${descriptor.tupleToken}（一般 --yes 不可替代）`,
      {
        toolId: descriptor.toolId,
        entryVersion: descriptor.entryVersion,
        origin: descriptor.origin,
        publisher: descriptor.publisher,
        tupleToken: descriptor.tupleToken,
      },
    );
  }

  // 互動式提示（R13：明示來源位址、發布者、精確版本與雜湊、環境變數與 stdio 繼承風險）
  const src = descriptor.source;
  const sourceLines = [`  來源類型：${src.type}`];
  if (src.type === "release") {
    sourceLines.push(`  來源位址：${src.url}`);
    sourceLines.push(`  完整性雜湊：${src.integrity}`);
  } else if (src.type === "git") {
    sourceLines.push(`  來源倉庫：${src.repo}`);
    sourceLines.push(`  固定 Commit：${src.commit}`);
    sourceLines.push(`  入口目錄：${src.entryRoot}`);
    sourceLines.push(`  樹雜湊（treeIntegrity）：${src.treeIntegrity}`);
  } else if (src.type === "bundled") {
    sourceLines.push(`  內附資產：${src.asset}`);
    sourceLines.push(`  完整性雜湊：${src.integrity}`);
  } else if (src.type === "local-dev") {
    sourceLines.push(`  開發工作區專案：${src.workspaceProjectId}`);
  }

  io.stderr.write(
    [
      `saintber: 即將取得並執行第三方工具入口，請確認來源與風險：`,
      `  工具：${descriptor.toolId} (${descriptor.entryVersion})`,
      `  發布者：${descriptor.publisher}`,
      ...sourceLines,
      `  Tuple 摘要：${descriptor.tupleToken}`,
      `  風險提示：此工具將以您目前的權限執行，並原樣繼承環境變數與 stdio（Hub 不是沙箱）。`,
    ].join("\n") + "\n",
  );

  const rl = readline.createInterface({ input: io.stdin, output: io.stderr });
  try {
    const answer = await rl.question("是否同意此精確來源並繼續？(請輸入 yes 確認，預設拒絕): ");
    if (answer.trim().toLowerCase() !== "yes") {
      throw new HubError(
        "HUB_CONSENT_REQUIRED",
        `使用者拒絕第三方工具 ${descriptor.toolId}@${descriptor.entryVersion} 的執行同意`,
        { toolId: descriptor.toolId, tupleToken: descriptor.tupleToken },
      );
    }
  } finally {
    rl.close();
  }

  consentStore.recordConsent({
    tupleToken: descriptor.tupleToken,
    tuple: descriptor.trustTuple,
    method: "interactive",
  });
  return { needed: true, granted: true, method: "interactive" };
}

/**
 * 查詢既有已驗證快取入口（絕不下載、不執行 prepare、不詢問同意），供 status / which 使用。
 */
export function lookupVerifiedCachedEntry({ home, descriptor, devWorkspace }) {
  if (descriptor.source.type === "local-dev") {
    try {
      const entryRoot = resolveLocalDevEntryRoot({ descriptor, devWorkspace });
      const manifest = loadAndVerifyEntryManifest(entryRoot, descriptor);
      return { found: true, entryRoot, manifest, digest: descriptor.tupleToken };
    } catch (err) {
      return { found: false, reason: err.message };
    }
  }

  const digest = descriptor.tupleToken;
  const entryDir = getCachedEntryDir(home, descriptor.toolId, digest);
  if (!fs.existsSync(entryDir)) {
    return { found: false, reason: "entry-not-cached" };
  }
  const invCheck = verifyEntryInventory(entryDir);
  if (!invCheck.ok) {
    return { found: false, reason: invCheck.reason };
  }
  try {
    const manifest = loadAndVerifyEntryManifest(entryDir, descriptor);
    return { found: true, entryRoot: fs.realpathSync(entryDir), manifest, digest };
  } catch (err) {
    return { found: false, reason: err.message };
  }
}

/**
 * 完整 15 階段取得狀態機（§7.1）：
 * resolve -> validate -> check revocation/trust -> lock -> acquire staging -> verify bytes ->
 * safe extract -> validate manifest -> optional prepare -> verify inventory -> publish immutable ->
 * optional switch active -> lease -> (caller spawns) -> release lease.
 */
export async function acquireVerifiedEntry({
  descriptor,
  home,
  hubConfig,
  consentStore,
  hubPackageRoot,
  devWorkspace,
  offline = false,
  acceptSources = [],
  nonInteractive = false,
  switchActiveMode = "default", // "always" (install/upgrade) | "default" (set only if no active & not explicit) | "never" (pure delegate/uninstall with --entry-version)
  requiredOperation = null, // 若便利動詞需要特定公開操作，於 switch active 之前驗證
  io = { stdin: process.stdin, stderr: process.stderr },
  tlsOptions = {},
  injectFailureAt, // 測試失敗點注入用
}) {
  // 1. 來源撤銷檢查永遠優先於快取與同意
  assertNotRevoked(descriptor);

  // 2. 第三方先同意、再下載（同意前零 IO 寫入）
  await ensureThirdPartyConsent({
    descriptor,
    consentStore,
    acceptSources,
    nonInteractive,
    io,
  });

  // local-dev 不需快取與鎖定，直接驗證 manifest
  if (descriptor.source.type === "local-dev") {
    const entryRoot = resolveLocalDevEntryRoot({ descriptor, devWorkspace });
    const manifest = loadAndVerifyEntryManifest(entryRoot, descriptor);
    return {
      entryRoot,
      manifest,
      digest: descriptor.tupleToken,
      lease: { release() {} },
    };
  }

  ensurePrivateDir(home.root);
  ensurePrivateDir(home.cacheDir);
  ensurePrivateDir(home.entriesDir);
  ensurePrivateDir(home.stagingDir);

  const digest = descriptor.tupleToken;
  const targetDir = getCachedEntryDir(home, descriptor.toolId, digest);
  const lock = await acquireToolLock(home.locksDir, descriptor.toolId);

  try {
    let entryRoot;
    let manifest;

    // 3. 檢查是否已存在且驗證通過的不可變入口
    if (fs.existsSync(targetDir)) {
      const invCheck = verifyEntryInventory(targetDir);
      if (invCheck.ok) {
        manifest = loadAndVerifyEntryManifest(targetDir, descriptor);
        entryRoot = fs.realpathSync(targetDir);
      } else {
        throw new HubError(
          "HUB_SOURCE_INVALID",
          `快取入口 ${descriptor.toolId}@${descriptor.entryVersion} 完整性損壞（${invCheck.reason}），請先執行 sai cache clean ${descriptor.toolId}`,
        );
      }
    } else {
      // 4. 尚未快取：檢查離線限制（bundled 允許離線）
      if (offline && descriptor.source.type !== "bundled") {
        throw new HubError(
          "HUB_IO",
          `--offline 模式下無法連網取得 ${descriptor.toolId}@${descriptor.entryVersion}（來源類型：${descriptor.source.type}）`,
        );
      }

      // 5. 建立隨機 staging（同 filesystem）
      const txToken = crypto.randomBytes(12).toString("hex");
      const txStagingDir = path.join(home.stagingDir, `${descriptor.toolId}-${txToken}`);
      ensurePrivateDir(txStagingDir);

      try {
        if (injectFailureAt === "before-acquire") {
          throw new HubError("HUB_IO", "injected failure: before-acquire");
        }
        if (descriptor.source.type === "bundled") {
          await acquireBundledToStaging({
            descriptor,
            stagingDir: txStagingDir,
            hubPackageRoot,
          });
        } else if (descriptor.source.type === "release") {
          await acquireReleaseToStaging({
            descriptor,
            stagingDir: txStagingDir,
            timeoutMs: hubConfig.network?.timeoutMs ?? 30000,
            tlsOptions,
          });
        } else if (descriptor.source.type === "git") {
          await acquireGitToStaging({
            descriptor,
            stagingDir: txStagingDir,
            hubConfig,
          });
        } else {
          throw new HubError("HUB_UNSUPPORTED", `不支援的來源類型：${descriptor.source.type}`);
        }

        if (injectFailureAt === "after-extract") {
          throw new HubError("HUB_IO", "injected failure: after-extract");
        }

        // 6. 驗證 manifest
        manifest = loadAndVerifyEntryManifest(txStagingDir, descriptor);

        // 7. 可選 prepare（結構化執行描述，於隔離 entryRoot 執行）
        if (descriptor.source.type === "git" && descriptor.source.prepare) {
          if (injectFailureAt === "prepare") {
            throw new HubError("HUB_IO", "injected failure: prepare");
          }
          const prepExec = resolveEntryExecution({
            entryRoot: txStagingDir,
            entrypoint: descriptor.source.prepare,
            runtimeRequirements: manifest.runtimeRequirements,
            hubConfig,
          });
          const prepRes = await spawnToolInherited({
            executable: prepExec.executable,
            args: prepExec.baseArgs,
            cwd: txStagingDir,
            env: process.env,
            stderr: io.stderr,
          });
          if (prepRes.exitCode !== 0 || prepRes.signal) {
            throw new HubError(
              "HUB_IO",
              `入口 prepare 失敗（exit=${prepRes.exitCode}, signal=${prepRes.signal}）`,
            );
          }
          // prepare 後重新驗證 manifest
          manifest = loadAndVerifyEntryManifest(txStagingDir, descriptor);
        }

        // 8. 產生並寫入逐檔 ownership inventory
        const inventory = buildEntryInventory(txStagingDir, txToken);
        writeEntryInventory(txStagingDir, inventory);

        if (injectFailureAt === "before-publish") {
          throw new HubError("HUB_IO", "injected failure: before-publish");
        }

        // 9. 原子發佈不可變入口
        const toolEntriesDir = path.join(home.entriesDir, descriptor.toolId);
        ensurePrivateDir(toolEntriesDir);
        if (!fs.existsSync(targetDir)) {
          renameWithRetrySync(txStagingDir, targetDir);
        } else {
          fs.rmSync(txStagingDir, { recursive: true, force: true });
        }
        entryRoot = fs.realpathSync(targetDir);
      } catch (err) {
        // 清理本次失敗 staging，維持舊 active 不動
        fs.rmSync(txStagingDir, { recursive: true, force: true });
        throw err;
      }
    }

    // 10. 在切換 active 之前，驗證 operations 與入口執行期（避免 upgrade 遇不支援 update 或 runtime 不相容時先改動 active）
    if (requiredOperation && !manifest.operations.includes(requiredOperation)) {
      throw new HubError(
        "HUB_UNSUPPORTED",
        `工具 ${descriptor.toolId}@${descriptor.entryVersion} 未宣告公開操作 '${requiredOperation}'（不可由其他操作替代）`,
        { toolId: descriptor.toolId, operation: requiredOperation },
      );
    }
    const execInfo = resolveEntryExecution({
      entryRoot,
      entrypoint: manifest.entrypoint,
      runtimeRequirements: manifest.runtimeRequirements,
      hubConfig,
    });

    // 11. optional switch active（§7.1）
    if (injectFailureAt === "before-active-switch") {
      throw new HubError("HUB_IO", "injected failure: before-active-switch");
    }
    const existingActive = readActivePointer(home, descriptor.toolId);
    const shouldSwitch =
      switchActiveMode === "always" ||
      (switchActiveMode === "default" && !existingActive);
    if (shouldSwitch) {
      writeActivePointer(home, descriptor, digest);
    }

    // 12. 取得活躍執行 lease（於鎖釋放前持有，防止 cache clean 競態刪除）
    const lease = acquireEntryLease(home.leasesDir, descriptor.toolId, digest);
    return {
      entryRoot,
      manifest,
      execInfo,
      digest,
      lease,
    };
  } finally {
    lock.release();
  }
}
