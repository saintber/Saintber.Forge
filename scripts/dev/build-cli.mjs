import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { packAndSyncProbeEntry } from "../release/pack-entry.mjs";
import { loadEmbeddedCatalog } from "../../src/catalog/load.mjs";
import { computeSha256Hex, verifyBufferIntegrity } from "../../src/security/integrity.mjs";
import { SELF_FILES_REL_PATH } from "../../src/npm/resolve-owner.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

function listMjsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, item.name);
    if (item.isDirectory()) {
      listMjsFiles(abs, out);
    } else if (item.isFile() && item.name.endsWith(".mjs")) {
      out.push(abs);
    }
  }
  return out;
}

function collectPublishFiles(repoRoot, filesPatterns) {
  const collected = new Set();

  function addRecursive(absPath, relPosix) {
    if (!fs.existsSync(absPath)) return;
    const st = fs.lstatSync(absPath);
    if (st.isSymbolicLink()) return;
    if (st.isDirectory()) {
      for (const child of fs.readdirSync(absPath)) {
        addRecursive(path.join(absPath, child), `${relPosix}/${child}`);
      }
      return;
    }
    if (st.isFile() && relPosix !== SELF_FILES_REL_PATH) {
      collected.add(relPosix);
    }
  }

  // package.json 總是會被 npm 打包
  collected.add("package.json");

  for (const rawPattern of filesPatterns) {
    const clean = rawPattern.replace(/\/+$/, "");
    const abs = path.join(repoRoot, ...clean.split("/"));
    if (fs.existsSync(abs)) {
      addRecursive(abs, clean);
    }
  }

  return Array.from(collected).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function runBuildCli({ repoRoot = REPO_ROOT } = {}) {
  const vendor = spawnSync(process.execPath, [path.join(repoRoot, "scripts/dev/sync-common-config.mjs"), "--check"], { encoding: "utf8" });
  if (vendor.status !== 0) throw new Error(`Shared vendor 驗證失敗：${vendor.stderr}`);
  // 1. 先打包 probe tgz 放入 assets/ 並同步更新 catalog/index.json 的真實 SHA-256
  const packInfo = packAndSyncProbeEntry({ repoRoot });

  // 2. 語法檢查（Hub src + probe src）
  const mjsFiles = [
    ...listMjsFiles(path.join(repoRoot, "src")),
    ...listMjsFiles(path.join(repoRoot, "projects", "probe", "src")),
  ];
  for (const file of mjsFiles) {
    const res = spawnSync(process.execPath, ["--check", file], {
      shell: false,
      encoding: "utf8",
    });
    if (res.status !== 0) {
      throw new Error(`語法檢查失敗 (${file}): ${res.stderr}`);
    }
  }

  // 3. 驗證 schemas/*.json
  const schemasDir = path.join(repoRoot, "schemas");
  for (const name of fs.readdirSync(schemasDir)) {
    if (!name.endsWith(".json")) continue;
    JSON.parse(fs.readFileSync(path.join(schemasDir, name), "utf8"));
  }

  // 4. 驗證 catalog 與 bundled 資產雜湊一致
  const { catalog } = loadEmbeddedCatalog({
    catalogPath: path.join(repoRoot, "catalog", "index.json"),
  });
  for (const tool of catalog.tools) {
    for (const [ver, spec] of Object.entries(tool.versions)) {
      if (spec.source?.type === "bundled") {
        const assetAbs = path.join(repoRoot, ...spec.source.asset.split("/"));
        if (!fs.existsSync(assetAbs)) {
          throw new Error(`缺少 bundled 資產：${spec.source.asset} (${tool.toolId}@${ver})`);
        }
        verifyBufferIntegrity(fs.readFileSync(assetAbs), spec.source.integrity);
      }
    }
  }

  // 5. 產生 manifest/self-files.json（涵蓋 package.json + files 白名單內所有檔案，含 assets/probe-entry-*.tgz，排除自身）
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
  const relFiles = collectPublishFiles(repoRoot, pkg.files || []);
  const fileEntries = relFiles.map((relPath) => {
    const abs = path.join(repoRoot, ...relPath.split("/"));
    const buf = fs.readFileSync(abs);
    return {
      path: relPath,
      sha256: computeSha256Hex(buf),
      size: buf.length,
    };
  });

  const selfFilesObj = {
    schemaVersion: 1,
    packageName: pkg.name,
    packageVersion: pkg.version,
    files: fileEntries,
  };
  const selfFilesAbs = path.join(repoRoot, "manifest", "self-files.json");
  fs.mkdirSync(path.dirname(selfFilesAbs), { recursive: true });
  fs.writeFileSync(selfFilesAbs, `${JSON.stringify(selfFilesObj, null, 2)}\n`, "utf8");

  return {
    packInfo,
    checkedMjsCount: mjsFiles.length,
    selfFilesCount: fileEntries.length,
    selfFilesPath: selfFilesAbs,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = runBuildCli();
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}
