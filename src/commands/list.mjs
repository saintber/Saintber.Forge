import { formatHubSuccessJson } from "../contracts/output.mjs";
import { queryStructuredToolStatus } from "./status.mjs";

export async function runListCommand({
  parsed,
  catalog,
  home,
  hubConfig,
  consentStore,
  devWorkspace,
  io,
}) {
  const { globals, options } = parsed;
  let tools = catalog.tools.filter((t) => options.includeSamples || t.kind !== "sample");

  const rows = [];
  for (const tool of tools) {
    if (options.installed) {
      if (globals.dryRun) {
        rows.push({
          toolId: tool.toolId,
          prefix: tool.commandPrefix,
          kind: tool.kind,
          origin: tool.origin,
          defaultVersion: tool.defaultVersion,
          description: tool.description,
          installState: "unknown",
          reason: "dry-run",
        });
        continue;
      }
      const obs = await queryStructuredToolStatus({
        tool,
        home,
        hubConfig,
        consentStore,
        devWorkspace,
        entryVersion: globals.entryVersion,
      });
      if (obs.state === "not-installed") {
        continue;
      }
      rows.push({
        toolId: tool.toolId,
        prefix: tool.commandPrefix,
        kind: tool.kind,
        origin: tool.origin,
        defaultVersion: tool.defaultVersion,
        description: tool.description,
        installState: obs.state,
        ...(obs.reason ? { reason: obs.reason } : {}),
      });
    } else {
      rows.push({
        toolId: tool.toolId,
        prefix: tool.commandPrefix,
        kind: tool.kind,
        origin: tool.origin,
        defaultVersion: tool.defaultVersion,
        description: tool.description,
      });
    }
  }

  if (globals.json) {
    io.stdout.write(`${formatHubSuccessJson("list", { tools: rows })}\n`);
    return 0;
  }

  if (rows.length === 0) {
    io.stdout.write(
      options.includeSamples
        ? "目前 catalog 中沒有符合條件的工具。\n"
        : "目前 catalog 中沒有 product 工具（可加 --include-samples 檢視範例工具）。\n",
    );
    return 0;
  }

  for (const r of rows) {
    const statePart = r.installState
      ? ` [${r.installState}${r.reason ? `: ${r.reason}` : ""}]`
      : "";
    io.stdout.write(
      `${r.toolId}  prefix=${r.prefix.join(" ")}  kind=${r.kind}  origin=${r.origin}  default=${r.defaultVersion}${statePart}\n`,
    );
  }
  return 0;
}
