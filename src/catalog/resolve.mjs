import { HubError } from "../contracts/output.mjs";
import { computeTrustTuple } from "./trust-tuple.mjs";

export function currentPlatformKey(platform = process.platform, arch = process.arch) {
  return `${platform}-${arch}`;
}

/**
 * 解析工具固定 descriptor：
 * 入口版本選擇優先序：--entry-version > 已驗證且仍存在於當前 catalog 的 active > catalog.defaultVersion
 * 例外：upgrade 明確以 --entry-version 或 catalog.defaultVersion 為目標，不沿用舊 active。
 */
export function resolveDescriptor(
  tool,
  {
    entryVersion,
    activeVersion,
    forUpgrade = false,
    platformKey = currentPlatformKey(),
  } = {},
) {
  let chosenVersion;
  let versionSource;

  if (entryVersion) {
    if (!Object.prototype.hasOwnProperty.call(tool.versions, entryVersion)) {
      throw new HubError(
        "HUB_SOURCE_INVALID",
        `工具 ${tool.toolId} 在 catalog 中找不到版本 ${entryVersion}`,
      );
    }
    chosenVersion = entryVersion;
    versionSource = "explicit";
  } else if (!forUpgrade && activeVersion && Object.prototype.hasOwnProperty.call(tool.versions, activeVersion)) {
    chosenVersion = activeVersion;
    versionSource = "active";
  } else {
    chosenVersion = tool.defaultVersion;
    versionSource = "default";
  }

  const versionSpec = tool.versions[chosenVersion];
  if (!versionSpec.platforms.includes(platformKey)) {
    throw new HubError(
      "HUB_UNSUPPORTED",
      `工具 ${tool.toolId}@${chosenVersion} 不支援目前平台 ${platformKey}（支援：${versionSpec.platforms.join(", ")}）`,
    );
  }

  let resolvedSource;
  if (versionSpec.source) {
    resolvedSource = versionSpec.source;
  } else if (versionSpec.artifacts && Object.prototype.hasOwnProperty.call(versionSpec.artifacts, platformKey)) {
    resolvedSource = versionSpec.artifacts[platformKey];
  } else {
    throw new HubError(
      "HUB_UNSUPPORTED",
      `工具 ${tool.toolId}@${chosenVersion} 缺少平台 ${platformKey} 的 artifact 來源`,
    );
  }

  const descriptor = {
    toolId: tool.toolId,
    commandPrefix: [...tool.commandPrefix],
    kind: tool.kind,
    origin: tool.origin,
    publisher: tool.publisher,
    description: tool.description,
    homepage: tool.homepage,
    entryVersion: chosenVersion,
    versionSource,
    invocationVersion: versionSpec.invocationVersion,
    platforms: [...versionSpec.platforms],
    requires: versionSpec.requires ? { tools: [...versionSpec.requires.tools] } : { tools: [] },
    revoked: versionSpec.revoked ? { ...versionSpec.revoked } : undefined,
    source: resolvedSource,
  };

  const trust = computeTrustTuple(descriptor);
  return {
    ...descriptor,
    tupleToken: trust.token,
    trustTuple: trust.tuple,
  };
}
