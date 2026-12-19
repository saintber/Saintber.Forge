import { formatHubSuccessJson } from "../contracts/output.mjs";
import { resolveDescriptor } from "../catalog/resolve.mjs";
import { lookupVerifiedCachedEntry, readActivePointer } from "../entry/acquire.mjs";

export function runInfoCommand({ parsed, home, devWorkspace, io }) {
  const { tool, globals } = parsed;
  const active = readActivePointer(home, tool.toolId);
  const descriptor = resolveDescriptor(tool, {
    entryVersion: globals.entryVersion,
    activeVersion: active?.entryVersion,
  });

  const cached = lookupVerifiedCachedEntry({ home, descriptor, devWorkspace });
  const src = descriptor.source;
  const sourceDetails = {
    type: src.type,
    manifestPath: src.manifestPath,
    ...(src.asset ? { asset: src.asset } : {}),
    ...(src.url ? { url: src.url } : {}),
    ...(src.repo ? { repo: src.repo } : {}),
    ...(src.commit ? { commit: src.commit } : {}),
    ...(src.entryRoot ? { entryRoot: src.entryRoot } : {}),
    ...(src.integrity ? { integrity: src.integrity } : {}),
    ...(src.treeIntegrity ? { treeIntegrity: src.treeIntegrity } : {}),
    ...(src.workspaceProjectId ? { workspaceProjectId: src.workspaceProjectId } : {}),
  };

  const data = {
    toolId: descriptor.toolId,
    commandPrefix: descriptor.commandPrefix,
    kind: descriptor.kind,
    origin: descriptor.origin,
    publisher: descriptor.publisher,
    description: descriptor.description,
    homepage: descriptor.homepage,
    entryVersion: descriptor.entryVersion,
    versionSource: descriptor.versionSource,
    platforms: descriptor.platforms,
    sourceType: descriptor.source.type,
    source: sourceDetails,
    tupleToken: descriptor.tupleToken,
    requires: descriptor.requires,
    revoked: descriptor.revoked || null,
    manifestVerified: cached.found,
    ...(cached.found
      ? {
          operations: cached.manifest.operations,
          capabilities: cached.manifest.capabilities || {},
        }
      : {
          note: "尚未取得驗證入口，以上僅為 catalog 資訊（未驗證 manifest）",
        }),
  };

  if (globals.json) {
    io.stdout.write(`${formatHubSuccessJson("info", data)}\n`);
    return 0;
  }

  const lines = [
    `toolId: ${data.toolId}`,
    `prefix: ${data.commandPrefix.join(" ")}`,
    `kind: ${data.kind}`,
    `origin: ${data.origin}`,
    `publisher: ${data.publisher}`,
    `description: ${data.description}`,
    `homepage: ${data.homepage}`,
    `entryVersion: ${data.entryVersion} (${data.versionSource})`,
    `sourceType: ${data.sourceType}`,
  ];
  if (src.asset) lines.push(`asset: ${src.asset}`);
  if (src.url) lines.push(`url: ${src.url}`);
  if (src.repo) lines.push(`repo: ${src.repo}`);
  if (src.commit) lines.push(`commit: ${src.commit}`);
  if (src.entryRoot) lines.push(`entryRoot: ${src.entryRoot}`);
  if (src.integrity) lines.push(`integrity: ${src.integrity}`);
  if (src.treeIntegrity) lines.push(`treeIntegrity: ${src.treeIntegrity}`);
  lines.push(
    `platforms: ${data.platforms.join(", ")}`,
    `tupleToken: ${data.tupleToken}`,
    `manifestVerified: ${data.manifestVerified ? "yes" : "no (未驗證資訊)"}`,
  );
  if (data.revoked) {
    lines.push(`REVOKED: ${data.revoked.reason} (${data.revoked.advisoryUrl})`);
  }
  if (data.requires.tools.length > 0) {
    lines.push(`requires: ${data.requires.tools.map((r) => `${r.id}@${r.range}`).join(", ")}`);
  }
  io.stdout.write(`${lines.join("\n")}\n`);
  return 0;
}
