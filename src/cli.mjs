#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EXIT_CODES } from "./contracts/output.mjs";
import { runHubApp } from "./app.mjs";

export function checkNodeMajorGate(versionString = process.versions.node) {
  const major = Number(String(versionString).split(".")[0]);
  if (major !== 24) {
    return {
      ok: false,
      message: `saintber 需要 Node.js 24.x，目前版本為 ${versionString}（Hub 不會自動安裝 Node.js）`,
    };
  }
  return { ok: true };
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return (
      fs.realpathSync(path.resolve(process.argv[1])) ===
      fs.realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
  }
}

if (isMainModule()) {
  const gate = checkNodeMajorGate(process.env.SAINTBER_TEST_NODE_VERSION || process.versions.node);
  if (!gate.ok) {
    process.stderr.write(`saintber: ${gate.message}\n`);
    process.exitCode = EXIT_CODES.HUB_UNSUPPORTED;
  } else {
    const onTopSigInt = () => {
      process.exitCode = EXIT_CODES.HUB_CANCELLED;
    };
    process.once("SIGINT", onTopSigInt);
    try {
      const code = await runHubApp(process.argv.slice(2));
      process.off("SIGINT", onTopSigInt);
      process.exitCode = code;
    } catch (err) {
      process.off("SIGINT", onTopSigInt);
      process.stderr.write(`saintber: ${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = EXIT_CODES.HUB_INTERNAL;
    }
  }
}
