import fs from "node:fs";
import path from "node:path";
import { HubError } from "../contracts/output.mjs";
import { MAX_JSON_FILE_BYTES, parseStrictJson } from "../contracts/schema.mjs";
import { isPathInsideRoot } from "../security/path-policy.mjs";

export function resolveLocalDevEntryRoot({ descriptor, devWorkspace }) {
  if (!devWorkspace) {
    throw new HubError("HUB_USAGE", "local-dev 來源必須顯式指定 --dev-workspace <absolute-path>");
  }
  const wsReal = fs.realpathSync(devWorkspace);
  const wsFile = path.join(wsReal, "workspace.json");
  const ws = parseStrictJson(fs.readFileSync(wsFile, "utf8"), {
    maxBytes: MAX_JSON_FILE_BYTES,
    label: "workspace.json",
  });
  const proj = ws.projects.find((p) => p && p.id === descriptor.source.workspaceProjectId);
  if (!proj) {
    throw new HubError(
      "HUB_SOURCE_INVALID",
      `workspace.json 中找不到專案：${descriptor.source.workspaceProjectId}`,
    );
  }
  const projAbs = path.resolve(wsReal, proj.path);
  const projReal = fs.realpathSync(projAbs);
  if (!isPathInsideRoot(wsReal, projReal)) {
    throw new HubError("HUB_SOURCE_INVALID", `local-dev 專案路徑超出 workspace 邊界：${proj.id}`);
  }
  return projReal;
}
