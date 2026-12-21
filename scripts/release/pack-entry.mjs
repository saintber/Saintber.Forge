import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { packProbeEntry } from "../../projects/probe/scripts/pack-entry.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

export function packAndSyncProbeEntry({ repoRoot = REPO_ROOT } = {}) {
  const probeRoot = path.join(repoRoot, "projects", "probe");
  const probeManifest = JSON.parse(
    fs.readFileSync(path.join(probeRoot, "saintber.project.json"), "utf8"),
  );
  const version = probeManifest.version;
  const probePackage = JSON.parse(fs.readFileSync(path.join(probeRoot, "package.json"), "utf8"));
  if (probePackage.version !== version) throw new Error("Probe package and manifest versions differ");
  const assetRel = `assets/probe-entry-${version}.tgz`;
  const assetAbs = path.join(repoRoot, ...assetRel.split("/"));

  const packed = packProbeEntry({ probeRoot, outFile: assetAbs });

  const catalogPath = path.join(repoRoot, "catalog", "index.json");
  let catalog = null;
  if (fs.existsSync(catalogPath)) {
    let existing;
    try {
      existing = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
    } catch (err) {
      throw new Error(`無法解析既有 catalog/index.json（已中止，避免覆寫遺失資料）：${err.message}`);
    }
    if (!existing || typeof existing !== "object" || Array.isArray(existing) || !Array.isArray(existing.tools)) {
      throw new Error("既有 catalog/index.json 結構無效（缺少 tools 陣列），已中止避免靜默覆寫");
    }
    catalog = existing;
  }

  if (!catalog) {
    catalog = {
      schemaVersion: 1,
      catalogVersion: version,
      tools: [],
    };
  } else {
    if (catalog.schemaVersion !== 1) catalog.schemaVersion = 1;
    if (typeof catalog.catalogVersion !== "string" || !catalog.catalogVersion) {
      catalog.catalogVersion = version;
    }
  }

  const nextSource = {
    type: "bundled",
    asset: assetRel,
    integrity: packed.integrity,
    manifestPath: "saintber.project.json",
  };

  const existingTool = catalog.tools.find((t) => t && t.toolId === probeManifest.toolId);
  if (existingTool) {
    existingTool.commandPrefix = probeManifest.commandPrefix;
    existingTool.kind = probeManifest.kind;
    existingTool.origin = probeManifest.origin;
    existingTool.description = probeManifest.description;
    if (!existingTool.versions || typeof existingTool.versions !== "object") {
      existingTool.versions = {};
    }
    const existingVer = existingTool.versions[version];
    if (existingVer && typeof existingVer === "object") {
      // 保留既有版本上的 revoked 等欄位，僅更新 source 與必要中繼資料
      existingVer.invocationVersion = probeManifest.invocationVersion;
      existingVer.platforms = probeManifest.platforms;
      existingVer.requires = probeManifest.requires || { tools: [] };
      existingVer.source = nextSource;
    } else {
      existingTool.versions[version] = {
        invocationVersion: probeManifest.invocationVersion,
        platforms: probeManifest.platforms,
        requires: probeManifest.requires || { tools: [] },
        source: nextSource,
      };
    }
    if (!existingTool.defaultVersion) {
      existingTool.defaultVersion = version;
    }
  } else {
    catalog.tools.push({
      toolId: probeManifest.toolId,
      commandPrefix: probeManifest.commandPrefix,
      kind: probeManifest.kind,
      origin: probeManifest.origin,
      publisher: "saintber",
      description: probeManifest.description,
      homepage: "https://github.com/saintber/Saintber.Forge",
      defaultVersion: version,
      versions: {
        [version]: {
          invocationVersion: probeManifest.invocationVersion,
          platforms: probeManifest.platforms,
          requires: probeManifest.requires || { tools: [] },
          source: nextSource,
        },
      },
    });
  }

  fs.writeFileSync(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
  return {
    assetRel,
    assetAbs,
    version,
    integrity: packed.integrity,
    bytes: packed.bytes,
    catalogPath,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = packAndSyncProbeEntry();
  process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
}
