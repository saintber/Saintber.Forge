import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HubError } from "../contracts/output.mjs";
import { MAX_CATALOG_BYTES, MAX_JSON_FILE_BYTES, parseStrictJson } from "../contracts/schema.mjs";
import { isPathInsideRoot } from "../security/path-policy.mjs";
import { validateCatalog } from "./validate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const HUB_PACKAGE_ROOT = path.resolve(__dirname, "../..");
export const DEFAULT_CATALOG_PATH = path.join(HUB_PACKAGE_ROOT, "catalog", "index.json");

export function loadEmbeddedCatalog({ catalogPath = DEFAULT_CATALOG_PATH, devWorkspace } = {}) {
  let raw;
  try {
    raw = fs.readFileSync(catalogPath, "utf8");
  } catch (err) {
    throw new HubError("HUB_IO", `無法讀取 catalog：${err.message}`);
  }
  const parsed = parseStrictJson(raw, { maxBytes: MAX_CATALOG_BYTES, label: "catalog/index.json" });
  const validated = validateCatalog(parsed, { allowLocalDev: false });

  if (!devWorkspace) {
    return validated;
  }

  // 顯式 --dev-workspace overlay：讀取該 workspace.json 並合併含 saintber.project.json 的專案
  const wsReal = fs.realpathSync(devWorkspace);
  const wsFile = path.join(wsReal, "workspace.json");
  if (!fs.existsSync(wsFile)) {
    throw new HubError("HUB_SOURCE_INVALID", `--dev-workspace 目錄缺少 workspace.json：${wsReal}`);
  }
  const wsParsed = parseStrictJson(fs.readFileSync(wsFile, "utf8"), {
    maxBytes: MAX_JSON_FILE_BYTES,
    label: "workspace.json",
  });
  if (!wsParsed || !Array.isArray(wsParsed.projects)) {
    throw new HubError("HUB_SOURCE_INVALID", "workspace.json 格式無效");
  }

  const toolsById = new Map(validated.catalog.tools.map((t) => [t.toolId, t]));
  for (const proj of wsParsed.projects) {
    if (!proj || typeof proj.id !== "string" || typeof proj.path !== "string" || proj.id === "hub") {
      continue;
    }
    const projAbs = path.resolve(wsReal, proj.path);
    if (!fs.existsSync(projAbs)) continue;
    const projReal = fs.realpathSync(projAbs);
    if (!isPathInsideRoot(wsReal, projReal)) {
      throw new HubError("HUB_SOURCE_INVALID", `workspace 專案路徑逃逸：${proj.id}`);
    }
    const manifestFile = path.join(projReal, "saintber.project.json");
    if (!fs.existsSync(manifestFile)) continue;
    const manifest = parseStrictJson(fs.readFileSync(manifestFile, "utf8"), {
      maxBytes: MAX_JSON_FILE_BYTES,
      label: `${proj.id}/saintber.project.json`,
    });
    if (manifest.toolId !== proj.id) {
      throw new HubError(
        "HUB_SOURCE_INVALID",
        `local-dev 專案 ${proj.id} 的 manifest toolId (${manifest.toolId}) 不一致`,
      );
    }
    const overlayTool = {
      toolId: manifest.toolId,
      commandPrefix: manifest.commandPrefix,
      kind: manifest.kind,
      origin: manifest.origin,
      publisher: proj.owner || "local-dev",
      description: manifest.description,
      homepage: "https://localhost.invalid/local-dev",
      defaultVersion: manifest.version,
      versions: {
        [manifest.version]: {
          invocationVersion: manifest.invocationVersion,
          platforms: manifest.platforms,
          requires: manifest.requires || { tools: [] },
          source: {
            type: "local-dev",
            workspaceProjectId: proj.id,
            manifestPath: "saintber.project.json",
          },
        },
      },
    };
    toolsById.set(overlayTool.toolId, overlayTool);
  }

  const merged = {
    ...validated.catalog,
    tools: Array.from(toolsById.values()),
  };
  return validateCatalog(merged, { allowLocalDev: true });
}
