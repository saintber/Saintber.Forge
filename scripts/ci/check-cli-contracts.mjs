import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEmbeddedCatalog } from "../../src/catalog/load.mjs";
import { validateManifestObject } from "../../src/entry/manifest.mjs";
import { verifyBufferIntegrity, computeSha256Hex } from "../../src/security/integrity.mjs";
import { parseStrictJson } from "../../src/contracts/schema.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

function main() {
  // 1. 檢查必要 schema 均存在且為嚴格合法 JSON
  const requiredSchemas = [
    "catalog.schema.json",
    "saintber.project.schema.json",
    "dependency-plan.schema.json",
    "tool-status.schema.json",
    "hub-output.schema.json",
    "hub-config.schema.json",
    "common-config.schema.json",
  ];
  for (const name of requiredSchemas) {
    const file = path.join(REPO_ROOT, "schemas", name);
    if (!fs.existsSync(file)) {
      throw new Error(`缺少必要 schema：schemas/${name}`);
    }
    parseStrictJson(fs.readFileSync(file, "utf8"), { label: `schemas/${name}` });
  }

  // 2. 驗證 catalog/index.json 與 bundled 資產雜湊
  const { catalog } = loadEmbeddedCatalog({
    catalogPath: path.join(REPO_ROOT, "catalog", "index.json"),
  });
  for (const tool of catalog.tools) {
    for (const [ver, spec] of Object.entries(tool.versions)) {
      if (spec.source?.type === "bundled") {
        const assetAbs = path.join(REPO_ROOT, ...spec.source.asset.split("/"));
        verifyBufferIntegrity(fs.readFileSync(assetAbs), spec.source.integrity);
      }
    }
  }

  // 3. 驗證 probe manifest
  const probeManifestRaw = fs.readFileSync(
    path.join(REPO_ROOT, "projects", "probe", "saintber.project.json"),
    "utf8",
  );
  const probeManifest = parseStrictJson(probeManifestRaw, {
    label: "projects/probe/saintber.project.json",
  });
  validateManifestObject(probeManifest);

  // 4. 驗證 manifest/self-files.json 存在且每一筆紀錄與磁碟內容相符
  const selfFilesPath = path.join(REPO_ROOT, "manifest", "self-files.json");
  if (!fs.existsSync(selfFilesPath)) {
    throw new Error("缺少 manifest/self-files.json，請先執行 npm run build");
  }
  const selfFiles = parseStrictJson(fs.readFileSync(selfFilesPath, "utf8"), {
    label: "manifest/self-files.json",
  });
  if (selfFiles.schemaVersion !== 1 || !Array.isArray(selfFiles.files) || selfFiles.files.length === 0) {
    throw new Error("manifest/self-files.json 格式無效");
  }
  for (const entry of selfFiles.files) {
    const abs = path.join(REPO_ROOT, ...entry.path.split("/"));
    if (!fs.existsSync(abs)) {
      throw new Error(`manifest/self-files.json 所列檔案不存在：${entry.path}`);
    }
    const actual = computeSha256Hex(fs.readFileSync(abs));
    if (actual !== entry.sha256) {
      throw new Error(`manifest/self-files.json 雜湊不符：${entry.path}（請重跑 npm run build）`);
    }
  }

  // 5. 檢查 package.json 零第三方 runtime dependencies 且無 preinstall/postinstall
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
    throw new Error("Hub CLI 首版禁止引入第三方 runtime dependencies");
  }
  if (pkg.scripts?.preinstall || pkg.scripts?.postinstall) {
    throw new Error("Hub CLI 禁止設定 preinstall / postinstall 腳本");
  }

  process.stdout.write(
    `check-cli-contracts: OK (${requiredSchemas.length} schemas, ${catalog.tools.length} catalog tools, ${selfFiles.files.length} self-files verified)\n`,
  );
}

main();
