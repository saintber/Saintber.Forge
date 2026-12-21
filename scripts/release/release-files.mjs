import fs from "node:fs";
import path from "node:path";

const SOURCE_DIRS = new Set([
  "src", "src/catalog", "src/commands", "src/contracts", "src/entry",
  "src/execution", "src/npm", "src/routing", "src/security", "src/storage",
  "src/vendor", "src/vendor/common-config", "schemas", "assets",
]);

export function isReleaseFile(relPath, bundledAssets) {
  if (["package.json", "README.md", "LICENSE", "catalog/index.json", "catalog/README.md", "manifest/self-files.json",
       "src/README.md", "schemas/README.md"].includes(relPath)) return true;
  if (bundledAssets.has(relPath)) return /^assets\/[a-zA-Z0-9._-]+\.tgz$/.test(relPath);
  const dir = path.posix.dirname(relPath);
  const name = path.posix.basename(relPath);
  if (dir === "src/vendor/common-config") {
    return ["README.md", "CHANGELOG.md", "LICENSE", "cli.mjs", "index.mjs", "manifest.json", "package.json"].includes(name);
  }
  if (dir === "schemas") return /^[a-zA-Z0-9.-]+\.schema\.json$/.test(name);
  return SOURCE_DIRS.has(dir) && dir.startsWith("src") && dir !== "src/vendor"
    && /^[a-zA-Z0-9-]+\.mjs$/.test(name);
}

export function collectReleaseFiles(repoRoot, patterns, bundledAssets) {
  const collected = new Set(["package.json"]);
  function visit(relPath) {
    const abs = path.join(repoRoot, ...relPath.split("/"));
    if (!fs.existsSync(abs)) return;
    const stat = fs.lstatSync(abs);
    if (stat.isDirectory() && SOURCE_DIRS.has(relPath)) {
      for (const name of fs.readdirSync(abs)) visit(`${relPath}/${name}`);
    } else if (stat.isFile() && isReleaseFile(relPath, bundledAssets)) {
      if (relPath !== "manifest/self-files.json") collected.add(relPath);
    } else {
      throw new Error(`Unexpected release path: ${relPath}`);
    }
  }
  for (const pattern of patterns) visit(pattern.replace(/\/+$/, ""));
  return [...collected].sort();
}
