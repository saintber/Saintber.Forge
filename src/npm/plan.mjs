import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { HubError } from "../contracts/output.mjs";
import { isValidHttpsUrl, parseStrictJson } from "../contracts/schema.mjs";
import { verifyBufferIntegrity } from "../security/integrity.mjs";
import { downloadHttpsBuffer } from "../entry/release-source.mjs";

export const DEFAULT_NPM_REGISTRY = "https://registry.npmjs.org";

export async function planSelfUpdate({
  currentVersion,
  targetVersion,
  registryUrl = DEFAULT_NPM_REGISTRY,
  timeoutMs = 30000,
  tlsOptions = {},
}) {
  const base = registryUrl.replace(/\/+$/, "");
  const metaUrl = `${base}/saintber`;
  if (!isValidHttpsUrl(metaUrl)) {
    throw new HubError("HUB_SOURCE_INVALID", `無效的 npm registry URL：${metaUrl}`);
  }
  const metaBuf = await downloadHttpsBuffer(metaUrl, { timeoutMs, tlsOptions });
  const meta = parseStrictJson(metaBuf.toString("utf8"), { label: "npm-registry-metadata" });

  const resolvedVersion = targetVersion || meta?.["dist-tags"]?.latest;
  if (!resolvedVersion || !meta?.versions?.[resolvedVersion]) {
    throw new HubError(
      "HUB_SOURCE_INVALID",
      `在 npm registry 找不到 saintber 版本：${String(resolvedVersion)}`,
    );
  }

  const verMeta = meta.versions[resolvedVersion];
  const tarballUrl = verMeta?.dist?.tarball;
  const integrity = verMeta?.dist?.integrity;
  if (!isValidHttpsUrl(tarballUrl) || typeof integrity !== "string") {
    throw new HubError("HUB_SOURCE_INVALID", `saintber@${resolvedVersion} 缺少合法 tarball URL 或 integrity`);
  }

  return {
    operation: "self-update",
    packageName: "saintber",
    currentVersion,
    targetVersion: resolvedVersion,
    tarballUrl,
    integrity,
  };
}

export async function downloadVerifiedNpmTarball({
  plan,
  destDir,
  timeoutMs = 30000,
  tlsOptions = {},
}) {
  const buf = await downloadHttpsBuffer(plan.tarballUrl, { timeoutMs, tlsOptions });
  verifyBufferIntegrity(buf, plan.integrity);
  fs.mkdirSync(destDir, { recursive: true, mode: 0o700 });
  const filename = `saintber-${plan.targetVersion}-${crypto.randomBytes(6).toString("hex")}.tgz`;
  const tarballPath = path.join(destDir, filename);
  fs.writeFileSync(tarballPath, buf, { mode: 0o600 });
  return fs.realpathSync(tarballPath);
}

export function planSelfUninstall({ currentVersion, globalPrefix, hubHomeRoot }) {
  return {
    operation: "self-uninstall",
    packageName: "saintber",
    currentVersion,
    globalPrefix,
    preservedHubHome: hubHomeRoot,
    note: "將保留 Hub home（設定、收據、快取）與所有工具資料，不移除 Node.js。",
  };
}
