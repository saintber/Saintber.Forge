import fs from "node:fs";
import path from "node:path";
import { HubError } from "../contracts/output.mjs";
import { assertExistingFileInsideRoot, isPathInsideRoot } from "../security/path-policy.mjs";
import { verifyBufferIntegrity } from "../security/integrity.mjs";
import { EXTRACT_LIMITS, safeExtractTgzToDir } from "../security/extract.mjs";

/**
 * 方案 A：bundled 來源取得（限 first-party，離線可用，無網路連線）：
 * 從正在執行的 Hub 套件根驗證 assets/ 邊界與 SHA-256 integrity，再安全解包至 stagingDir。
 */
export async function acquireBundledToStaging({
  descriptor,
  stagingDir,
  hubPackageRoot,
  limits = EXTRACT_LIMITS,
}) {
  if (descriptor.origin !== "first-party") {
    throw new HubError("HUB_SOURCE_INVALID", "bundled 來源僅限 first-party 工具");
  }
  const assetRel = descriptor.source.asset;
  if (typeof assetRel !== "string" || !assetRel.startsWith("assets/")) {
    throw new HubError("HUB_SOURCE_INVALID", `bundled asset 必須位於 assets/ 目錄下：${String(assetRel)}`);
  }

  const assetsRoot = path.join(fs.realpathSync(hubPackageRoot), "assets");
  if (!fs.existsSync(assetsRoot) || fs.lstatSync(assetsRoot).isSymbolicLink()) {
    throw new HubError("HUB_SOURCE_INVALID", "Hub 套件根缺少有效的 assets/ 目錄");
  }

  const assetAbs = assertExistingFileInsideRoot(hubPackageRoot, assetRel);
  const assetsReal = fs.realpathSync(assetsRoot);
  if (!isPathInsideRoot(assetsReal, assetAbs)) {
    throw new HubError("HUB_SOURCE_INVALID", `bundled asset 超出 assets/ 邊界：${assetRel}`);
  }

  const stat = fs.lstatSync(assetAbs);
  if (stat.size > limits.MAX_ARCHIVE_BYTES) {
    throw new HubError("HUB_SOURCE_INVALID", `bundled 資產超過大小上限（${stat.size} bytes）`);
  }

  const archiveBuffer = fs.readFileSync(assetAbs);
  verifyBufferIntegrity(archiveBuffer, descriptor.source.integrity);
  await safeExtractTgzToDir(archiveBuffer, stagingDir, limits);
}
