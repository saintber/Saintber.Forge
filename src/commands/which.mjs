import { formatHubSuccessJson } from "../contracts/output.mjs";
import { resolveDescriptor } from "../catalog/resolve.mjs";
import { lookupVerifiedCachedEntry, readActivePointer } from "../entry/acquire.mjs";
import { resolveEntryExecution } from "../execution/resolve-runtime.mjs";

export function runWhichCommand({ parsed, home, hubConfig, devWorkspace, io }) {
  const { tool, globals } = parsed;
  const active = readActivePointer(home, tool.toolId);
  const descriptor = resolveDescriptor(tool, {
    entryVersion: globals.entryVersion,
    activeVersion: active?.entryVersion,
  });

  const cached = lookupVerifiedCachedEntry({ home, descriptor, devWorkspace });
  if (!cached.found) {
    const data = {
      toolId: descriptor.toolId,
      entryVersion: descriptor.entryVersion,
      state: "missing",
      reason: cached.reason,
      tupleToken: descriptor.tupleToken,
    };
    if (globals.json) {
      io.stdout.write(`${formatHubSuccessJson("which", data)}\n`);
    } else {
      io.stdout.write(`${descriptor.toolId}@${descriptor.entryVersion}: missing (${cached.reason})\n`);
    }
    return 0;
  }

  let execInfo = null;
  let execError = null;
  try {
    execInfo = resolveEntryExecution({
      entryRoot: cached.entryRoot,
      entrypoint: cached.manifest.entrypoint,
      runtimeRequirements: cached.manifest.runtimeRequirements,
      hubConfig,
    });
  } catch (err) {
    execError = err.message;
  }

  const data = {
    toolId: descriptor.toolId,
    entryVersion: descriptor.entryVersion,
    state: "verified",
    entryRoot: cached.entryRoot,
    digest: cached.digest,
    runtime: cached.manifest.entrypoint.runtime,
    executable: execInfo?.executable || null,
    entryFile: execInfo?.entryFile || null,
    ...(execError ? { runtimeError: execError } : {}),
  };

  if (globals.json) {
    io.stdout.write(`${formatHubSuccessJson("which", data)}\n`);
  } else {
    io.stdout.write(
      [
        `toolId: ${data.toolId}`,
        `entryVersion: ${data.entryVersion}`,
        `digest: ${data.digest}`,
        `entryRoot: ${data.entryRoot}`,
        `runtime: ${data.runtime}`,
        `executable: ${data.executable || "(unavailable)"}`,
        `entryFile: ${data.entryFile || "(unavailable)"}`,
      ].join("\n") + "\n",
    );
  }
  return 0;
}
