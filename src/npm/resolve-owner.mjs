import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { HubError } from "../contracts/output.mjs";
import { computeSha256Hex } from "../security/integrity.mjs";
import { isPathInsideRoot } from "../security/path-policy.mjs";

export const SELF_FILES_REL_PATH = "manifest/self-files.json";

export function resolveTrustedNpmCli(hubConfig = {}, nodeExecPath = process.execPath) {
  let candidate;
  if (hubConfig.runtimePaths?.npmCli) {
    candidate = hubConfig.runtimePaths.npmCli;
    if (!path.isAbsolute(candidate) || !fs.existsSync(candidate)) {
      throw new HubError("HUB_UNSUPPORTED", `runtimePaths.npmCli 無效或不存在：${candidate}`);
    }
  } else {
    const nodeDir = path.dirname(fs.realpathSync.native(nodeExecPath));
    const pathsToTry =
      process.platform === "win32"
        ? [path.join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js")]
        : [
            path.join(nodeDir, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
            path.join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js"),
          ];
    candidate = pathsToTry.find((p) => fs.existsSync(p));
    if (!candidate) {
      throw new HubError(
        "HUB_UNSUPPORTED",
        "無法由目前 Node 發行版推導可信的 npm-cli.js 路徑；請設定 runtimePaths.npmCli 或手動使用 npm 管理 saintber",
      );
    }
  }

  const npmCliReal = fs.realpathSync.native(candidate);
  const npmPkgPath = path.resolve(path.dirname(npmCliReal), "..", "package.json");
  if (!fs.existsSync(npmPkgPath)) {
    throw new HubError("HUB_UNSUPPORTED", `npm-cli.js 缺少對應 package.json：${npmPkgPath}`);
  }
  let npmPkg;
  try {
    npmPkg = JSON.parse(fs.readFileSync(npmPkgPath, "utf8"));
  } catch {
    throw new HubError("HUB_UNSUPPORTED", "無法解析 npm package.json");
  }
  if (!npmPkg || npmPkg.name !== "npm" || typeof npmPkg.version !== "string") {
    throw new HubError("HUB_UNSUPPORTED", "驗證 npm-cli.js 失敗（非官方 npm 套件）");
  }

  return {
    npmCliPath: npmCliReal,
    npmVersion: npmPkg.version,
  };
}

/**
 * 驗證 Hub 套件根目錄下的檔案是否與 manifest/self-files.json 完全一致（§8.2）。
 * 唯一明確排除項：node_modules/（R11 npm 邊界例外）與 manifest/self-files.json 本身。
 */
export function verifySelfFilesInventory(packageRoot) {
  const rootReal = fs.realpathSync.native(packageRoot);
  const manifestAbs = path.join(rootReal, "manifest", "self-files.json");
  if (!fs.existsSync(manifestAbs)) {
    return {
      ok: false,
      reason: "缺少 manifest/self-files.json，無法驗證 Hub 自身檔案完整性",
      mismatches: [],
      unowned: [],
    };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestAbs, "utf8"));
  } catch (err) {
    return {
      ok: false,
      reason: `manifest/self-files.json 無法解析：${err.message}`,
      mismatches: [],
      unowned: [],
    };
  }

  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.files)) {
    return {
      ok: false,
      reason: "manifest/self-files.json 格式無效",
      mismatches: [],
      unowned: [],
    };
  }

  const expectedMap = new Map();
  for (const f of manifest.files) {
    if (!f || typeof f.path !== "string" || typeof f.sha256 !== "string") {
      return {
        ok: false,
        reason: "manifest/self-files.json 包含無效檔案條目",
        mismatches: [],
        unowned: [],
      };
    }
    expectedMap.set(f.path, f.sha256);
  }

  const mismatches = [];
  const unowned = [];
  const seen = new Set();

  function walk(absDir, relPrefix) {
    const items = fs.readdirSync(absDir, { withFileTypes: true });
    for (const item of items) {
      const relPosix = `${relPrefix}${item.name}`;
      if (relPosix === "node_modules" || relPosix === SELF_FILES_REL_PATH) {
        continue;
      }
      const absPath = path.join(absDir, item.name);
      const st = fs.lstatSync(absPath);
      if (st.isSymbolicLink()) {
        unowned.push({ path: relPosix, reason: "unexpected-symlink" });
        continue;
      }
      if (st.isDirectory()) {
        walk(absPath, `${relPosix}/`);
        continue;
      }
      if (!st.isFile()) {
        unowned.push({ path: relPosix, reason: "non-regular-file" });
        continue;
      }
      if (!expectedMap.has(relPosix)) {
        unowned.push({ path: relPosix, reason: "unowned-file" });
        continue;
      }
      seen.add(relPosix);
      const actualHash = computeSha256Hex(fs.readFileSync(absPath));
      if (actualHash !== expectedMap.get(relPosix)) {
        mismatches.push({ path: relPosix, reason: "hash-mismatch" });
      }
    }
  }

  walk(rootReal, "");

  for (const expectedPath of expectedMap.keys()) {
    if (!seen.has(expectedPath)) {
      mismatches.push({ path: expectedPath, reason: "missing-file" });
    }
  }

  const ok = mismatches.length === 0 && unowned.length === 0;
  return {
    ok,
    reason: ok ? undefined : "Hub 套件檔案與 manifest/self-files.json 不一致或存在陌生後代檔案",
    mismatches,
    unowned,
  };
}

/**
 * 驗證目前執行的 saintber 套件確實由 npm 全域安裝管理（非 npx、npm link、本機 repo 或其他管理器）。
 */
export function verifyNpmGlobalOwnership({
  packageRoot,
  hubConfig = {},
  hubHomeRoot,
  nodeExecPath = process.execPath,
  env = process.env,
}) {
  const pkgReal = fs.realpathSync.native(packageRoot);
  if (hubHomeRoot && isPathInsideRoot(pkgReal, path.resolve(hubHomeRoot))) {
    throw new HubError("HUB_SOURCE_INVALID", "Hub home 不可指向 npm 套件根目錄");
  }

  const { npmCliPath, npmVersion } = resolveTrustedNpmCli(hubConfig, nodeExecPath);

  const prefixRes = spawnSync(nodeExecPath, [npmCliPath, "prefix", "-g"], {
    shell: false,
    encoding: "utf8",
    env,
    timeout: 10000,
  });
  if (prefixRes.status !== 0 || !prefixRes.stdout) {
    throw new HubError("HUB_UNSUPPORTED", "無法查詢 npm 全域 prefix，請手動透過原套件管理器維護 saintber");
  }
  const globalPrefix = prefixRes.stdout.trim();

  const rootRes = spawnSync(nodeExecPath, [npmCliPath, "root", "-g", "--prefix", globalPrefix], {
    shell: false,
    encoding: "utf8",
    env,
    timeout: 10000,
  });
  if (rootRes.status !== 0 || !rootRes.stdout) {
    throw new HubError("HUB_UNSUPPORTED", "無法查詢 npm 全域 root");
  }
  const globalRoot = rootRes.stdout.trim();
  const expectedPkgPath = path.join(globalRoot, "saintber");

  if (!fs.existsSync(expectedPkgPath)) {
    throw new HubError(
      "HUB_UNSUPPORTED",
      "目前執行的 saintber 不是由 npm 全域安裝管理（可能為 npx、本機開發目錄或其他套件管理器）；請使用原管理器更新或移除",
    );
  }
  const st = fs.lstatSync(expectedPkgPath);
  if (st.isSymbolicLink()) {
    throw new HubError(
      "HUB_UNSUPPORTED",
      "偵測到 npm link 符號連結安裝；為避免誤刪開發工作目錄，self-update/self-uninstall 不處理連結安裝",
    );
  }
  const expectedReal = fs.realpathSync.native(expectedPkgPath);
  if (expectedReal !== pkgReal) {
    throw new HubError(
      "HUB_UNSUPPORTED",
      "目前執行的 saintber 路徑與 npm 全域安裝路徑不符（可能為 npx 暫存或本機副本）；請使用原管理器處理",
    );
  }

  // 驗證雙 bin shim，Windows 另核對 npm cmd-shim 的 Node 入口。
  const binDir = process.platform === "win32" ? globalPrefix : path.join(globalPrefix, "bin");
  const expectedBins =
    process.platform === "win32"
      ? ["saintber.cmd", "sai.cmd"]
      : ["saintber", "sai"];
  for (const binName of expectedBins) {
    const shimPath = path.join(binDir, binName);
    if (!fs.existsSync(shimPath)) {
      throw new HubError(
        "HUB_UNSUPPORTED",
        `npm 全域 bin 缺少必要 shim：${shimPath}`,
      );
    }
    if (process.platform === "win32" && !isExpectedWindowsShim(shimPath, pkgReal)) {
      throw new HubError("HUB_UNSUPPORTED", `npm 全域 shim 指向非預期 saintber 入口：${shimPath}`);
    }
  }

  // 驗證自身檔案清單（R11）
  const selfCheck = verifySelfFilesInventory(pkgReal);
  if (!selfCheck.ok) {
    throw new HubError(
      "HUB_SOURCE_INVALID",
      `${selfCheck.reason}；已停止自動 npm 操作，請檢查並手動處理`,
      { mismatches: selfCheck.mismatches, unowned: selfCheck.unowned },
    );
  }

  return {
    npmCliPath,
    npmVersion,
    globalPrefix: fs.realpathSync.native(globalPrefix),
    packageRoot: pkgReal,
    nodeExecPath: fs.realpathSync.native(nodeExecPath),
  };
}

function isExpectedWindowsShim(shimPath, packageRoot) {
  try {
    if (!fs.lstatSync(shimPath).isFile()) return false;
    const contents = fs.readFileSync(shimPath, "utf8");
    // npm cmd-shim 最後一行執行 Node，%dp0%（或舊式 %~dp0）代表 shim 所在目錄。
    // 比對實際呼叫行，避免單純在註解或其他字串中放置正確路徑即可通過。
    const invocation = contents.trimEnd().split(/\r?\n/).at(-1);
    const target = invocation.match(/^[ \t]*@?(?:endlocal\s*&\s*goto #_undefined_# 2>nul\s*\|\|\s*title %comspec%\s*&\s*)?(?:"%_prog%"|"?node(?:\.exe)?"?|"%(?:dp0%|~dp0)\\?node\.exe")[ \t]+"%(?:dp0%|~dp0)\\?([^"%]+)"[ \t]+%\*$/i)?.[1];
    if (!target || !/^node_modules\\saintber\\src\\cli\.mjs$/i.test(target)) return false;
    return fs.realpathSync.native(path.join(path.dirname(shimPath), target)) ===
      fs.realpathSync.native(path.join(packageRoot, "src", "cli.mjs"));
  } catch {
    return false;
  }
}
