import fs from "node:fs";
import { packHubTarball } from "./pack-hub.mjs";
import { isReleaseFile } from "./release-files.mjs";

const info = packHubTarball();
const catalog = JSON.parse(fs.readFileSync(new URL("../../catalog/index.json", import.meta.url), "utf8"));
const manifest = JSON.parse(fs.readFileSync(new URL("../../manifest/self-files.json", import.meta.url), "utf8"));
const bundledAssets = new Set(catalog.tools.flatMap(tool => Object.values(tool.versions)
  .filter(spec => spec.source?.type === "bundled").map(spec => spec.source.asset)));
const expected = new Set([...manifest.files.map(file => file.path), "manifest/self-files.json"]);
const leaked = info.files.map(file => file.path)
  .filter(file => !isReleaseFile(file, bundledAssets) || !expected.delete(file));

if (leaked.length || expected.size) {
  throw new Error(`Unexpected packed files: ${leaked.join(", ")}; missing: ${[...expected].join(", ")}`);
}
process.stdout.write(`verify-release: OK (${info.filename}, ${info.files.length} files, 0 leaked)\n`);
