import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { HubError } from "../contracts/output.mjs";

export function resolveHubHome({ homeArg, env = process.env, platform = process.platform } = {}) {
  let raw;
  if (homeArg !== undefined) {
    if (!path.isAbsolute(homeArg)) {
      throw new HubError("HUB_USAGE", "--home 必須為絕對路徑");
    }
    raw = path.resolve(homeArg);
  } else if (env.SAINTBER_HOME && env.SAINTBER_HOME.trim() !== "") {
    if (!path.isAbsolute(env.SAINTBER_HOME)) {
      throw new HubError("HUB_USAGE", "SAINTBER_HOME 必須為絕對路徑");
    }
    raw = path.resolve(env.SAINTBER_HOME);
  } else if (platform === "win32") {
    const base = env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    raw = path.join(base, "saintber");
  } else {
    raw = path.join(os.homedir(), ".saintber");
  }

  const normalized = fs.existsSync(raw) ? fs.realpathSync(raw) : raw;
  return {
    root: normalized,
    configFile: path.join(normalized, "config.json"),
    trustDir: path.join(normalized, "trust"),
    receiptsFile: path.join(normalized, "trust", "receipts.json"),
    cacheDir: path.join(normalized, "cache"),
    entriesDir: path.join(normalized, "cache", "entries"),
    activeDir: path.join(normalized, "cache", "active"),
    stagingDir: path.join(normalized, "cache", "staging"),
    locksDir: path.join(normalized, "locks"),
    leasesDir: path.join(normalized, "locks", "leases"),
  };
}

export function ensurePrivateDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  const st = fs.lstatSync(dirPath);
  if (st.isSymbolicLink() || !st.isDirectory()) {
    throw new HubError("HUB_IO", `Hub 目錄不可為符號連結或非目錄：${dirPath}`);
  }
  if (process.platform !== "win32") {
    try {
      fs.chmodSync(dirPath, 0o700);
    } catch {
      // ignore if not owner, access check below will catch unwritable
    }
  }
  try {
    fs.accessSync(dirPath, fs.constants.R_OK | fs.constants.W_OK);
  } catch (err) {
    throw new HubError("HUB_IO", `Hub 目錄無法讀寫：${dirPath} (${err.message})`);
  }
  return fs.realpathSync(dirPath);
}
