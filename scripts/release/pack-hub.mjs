import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runBuildCli } from "../dev/build-cli.mjs";
import { resolveTrustedNpmCli } from "../../src/npm/resolve-owner.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

export function packHubTarball({ repoRoot = REPO_ROOT, destDir } = {}) {
  runBuildCli({ repoRoot });
  const outDir = destDir || path.join(repoRoot, "dist");
  fs.mkdirSync(outDir, { recursive: true });
  const { npmCliPath } = resolveTrustedNpmCli();
  const res = spawnSync(
    process.execPath,
    [npmCliPath, "pack", "--pack-destination", outDir, "--json"],
    {
      shell: false,
      cwd: repoRoot,
      encoding: "utf8",
    },
  );
  if (res.status !== 0) {
    throw new Error(`npm pack 失敗：${res.stderr || res.stdout}`);
  }
  const info = JSON.parse(res.stdout);
  return info[0];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const info = packHubTarball();
  process.stdout.write(`${JSON.stringify(info, null, 2)}\n`);
}
