import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { HubError } from "../contracts/output.mjs";
import { assertExistingFileInsideRoot } from "../security/path-policy.mjs";

const FORBIDDEN_SCRIPT_EXTS = new Set([".cmd", ".bat", ".ps1", ".psm1", ".psd1", ".vbs", ".wsf", ".sh", ".bash", ".zsh"]);
const ALLOWED_NODE_EXTS = new Set([".mjs", ".cjs", ".js"]);

function detectNodeMajor(nodeExecPath) {
  if (nodeExecPath === process.execPath) {
    return Number(process.versions.node.split(".")[0]);
  }
  const res = spawnSync(nodeExecPath, ["-p", "process.versions.node"], {
    shell: false,
    encoding: "utf8",
    timeout: 5000,
  });
  if (res.status !== 0 || !res.stdout) {
    throw new HubError("HUB_UNSUPPORTED", `無法驗證 Node 執行檔版本：${nodeExecPath}`);
  }
  const major = Number(res.stdout.trim().split(".")[0]);
  if (!Number.isInteger(major)) {
    throw new HubError("HUB_UNSUPPORTED", `無法解析 Node 版本輸出：${res.stdout.trim()}`);
  }
  return major;
}

function assertValidNativeBinary(fileAbs) {
  const ext = path.extname(fileAbs).toLowerCase();
  if (FORBIDDEN_SCRIPT_EXTS.has(ext) || ALLOWED_NODE_EXTS.has(ext)) {
    throw new HubError(
      "HUB_SOURCE_INVALID",
      `native 入口禁止使用腳本或批次檔（${ext}）；請改提供 Node 入口或原生二進位執行檔`,
    );
  }
  const fd = fs.openSync(fileAbs, "r");
  const header = Buffer.alloc(4);
  try {
    const bytesRead = fs.readSync(fd, header, 0, 4, 0);
    if (bytesRead < 2) {
      throw new HubError("HUB_SOURCE_INVALID", "native 入口檔案過小，非合法可執行檔");
    }
    // 拒絕 shebang 腳本
    if (header[0] === 0x23 && header[1] === 0x21) {
      throw new HubError("HUB_SOURCE_INVALID", "native 入口禁止使用 shebang 腳本");
    }
    if (process.platform === "win32") {
      if (header[0] !== 0x4d || header[1] !== 0x5a) {
        throw new HubError("HUB_SOURCE_INVALID", "Windows native 入口必須為合法 PE 執行檔（MZ 檔頭）");
      }
    } else if (process.platform === "linux") {
      if (
        bytesRead < 4 ||
        header[0] !== 0x7f ||
        header[1] !== 0x45 ||
        header[2] !== 0x4c ||
        header[3] !== 0x46
      ) {
        throw new HubError("HUB_SOURCE_INVALID", "Linux native 入口必須為合法 ELF 執行檔");
      }
      try {
        fs.accessSync(fileAbs, fs.constants.X_OK);
      } catch {
        throw new HubError("HUB_SOURCE_INVALID", "Linux native 入口缺少執行權限");
      }
    }
  } finally {
    fs.closeSync(fd);
  }
}

export function resolveEntryExecution({ entryRoot, entrypoint, runtimeRequirements = {}, hubConfig = {} }) {
  if (!entrypoint || (entrypoint.runtime !== "node" && entrypoint.runtime !== "native")) {
    throw new HubError("HUB_UNSUPPORTED", `不支援的入口 runtime：${String(entrypoint?.runtime)}`);
  }

  const fileAbs = assertExistingFileInsideRoot(entryRoot, entrypoint.file);
  const ext = path.extname(fileAbs).toLowerCase();

  if (FORBIDDEN_SCRIPT_EXTS.has(ext)) {
    throw new HubError(
      "HUB_SOURCE_INVALID",
      `入口禁止使用 .cmd / .bat / PowerShell / shell wrapper：${entrypoint.file}`,
    );
  }

  const fixedArgs = Array.isArray(entrypoint.args) ? [...entrypoint.args] : [];

  if (entrypoint.runtime === "node") {
    if (!ALLOWED_NODE_EXTS.has(ext)) {
      throw new HubError("HUB_SOURCE_INVALID", `node 入口必須為 .mjs / .cjs / .js 模組：${entrypoint.file}`);
    }
    const nodeExec = hubConfig.runtimePaths?.node || process.execPath;
    if (!path.isAbsolute(nodeExec) || !fs.existsSync(nodeExec)) {
      throw new HubError("HUB_UNSUPPORTED", `找不到有效的 Node 執行檔：${nodeExec}`);
    }
    const allowedMajors = runtimeRequirements.node;
    if (Array.isArray(allowedMajors) && allowedMajors.length > 0) {
      const actualMajor = String(detectNodeMajor(nodeExec));
      if (!allowedMajors.includes(actualMajor)) {
        throw new HubError(
          "HUB_UNSUPPORTED",
          `工具入口需要 Node major [${allowedMajors.join(", ")}]，目前為 Node ${actualMajor}；請設定 runtimePaths.node 或切換 Node 版本`,
        );
      }
    }
    return {
      runtime: "node",
      executable: fs.realpathSync(nodeExec),
      entryFile: fileAbs,
      baseArgs: [fileAbs, ...fixedArgs],
    };
  }

  // native
  assertValidNativeBinary(fileAbs);
  return {
    runtime: "native",
    executable: fileAbs,
    entryFile: fileAbs,
    baseArgs: fixedArgs,
  };
}

export function resolveTrustedGitExecutable(hubConfig = {}, env = process.env) {
  if (hubConfig.runtimePaths?.git) {
    const p = hubConfig.runtimePaths.git;
    if (!path.isAbsolute(p) || !fs.existsSync(p)) {
      throw new HubError("HUB_UNSUPPORTED", `設定的 runtimePaths.git 不存在：${p}`);
    }
    return fs.realpathSync(p);
  }

  const candidates = [];
  if (process.platform === "win32") {
    candidates.push(
      "C:\\Program Files\\Git\\cmd\\git.exe",
      "C:\\Program Files\\Git\\bin\\git.exe",
      "C:\\Program Files (x86)\\Git\\cmd\\git.exe",
    );
  } else {
    candidates.push("/usr/bin/git", "/usr/local/bin/git", "/bin/git");
  }

  for (const c of candidates) {
    if (fs.existsSync(c)) {
      const st = fs.statSync(c);
      if (st.isFile()) return fs.realpathSync(c);
    }
  }

  // 淨化系統 PATH：排除空項目、"." 與任何相對路徑，且絕不載入 cwd
  const cwdReal = fs.realpathSync(process.cwd()).toLowerCase();
  const rawPath = env.PATH || env.Path || "";
  const exeName = process.platform === "win32" ? "git.exe" : "git";
  for (const dir of rawPath.split(path.delimiter)) {
    if (!dir || dir === "." || !path.isAbsolute(dir)) continue;
    try {
      const dirReal = fs.realpathSync(dir);
      if (dirReal.toLowerCase() === cwdReal) continue;
      const candidate = path.join(dirReal, exeName);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return fs.realpathSync(candidate);
      }
    } catch {
      // ignore invalid PATH entries
    }
  }

  throw new HubError(
    "HUB_UNSUPPORTED",
    "找不到可信的 git 執行檔；請安裝 git 或於 Hub 設定 runtimePaths.git",
  );
}
