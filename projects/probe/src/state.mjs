import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

export const PROBE_VERSION = "0.1.0";

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`)
    .join(",")}}`;
}

export function sha256Hex(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function resolveDataDir({ dataDirArg, env = process.env, platform = process.platform } = {}) {
  if (dataDirArg !== undefined) {
    if (!path.isAbsolute(dataDirArg)) {
      throw Object.assign(new Error("--data-dir 必須為絕對路徑"), { exitCode: 2 });
    }
    return path.resolve(dataDirArg);
  }
  if (env.PROBE_HOME && env.PROBE_HOME.trim() !== "") {
    if (!path.isAbsolute(env.PROBE_HOME)) {
      throw Object.assign(new Error("PROBE_HOME 必須為絕對路徑"), { exitCode: 2 });
    }
    return path.resolve(env.PROBE_HOME);
  }
  if (platform === "win32") {
    const base = env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return path.join(base, "saintber-probe");
  }
  return path.join(os.homedir(), ".saintber-probe");
}

export function markerPath(dataDir) {
  return path.join(dataDir, "marker.json");
}

export function configPath(dataDir) {
  return path.join(dataDir, "config.json");
}

export function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpName = `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  const tmpPath = path.join(dir, tmpName);
  const content = `${JSON.stringify(data, null, 2)}\n`;
  let fd;
  try {
    fd = fs.openSync(tmpPath, "wx", 0o600);
    fs.writeFileSync(fd, content, "utf8");
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    renameWithRetry(tmpPath, filePath);
  } catch (err) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    throw err;
  }
}

function renameWithRetry(src, dest, maxAttempts = 5) {
  let lastErr;
  for (let i = 0; i < maxAttempts; i += 1) {
    try {
      fs.renameSync(src, dest);
      return;
    } catch (err) {
      lastErr = err;
      if (process.platform === "win32" && (err.code === "EPERM" || err.code === "EBUSY" || err.code === "EACCES")) {
        const start = Date.now();
        while (Date.now() - start < 25 * (i + 1)) {
          // brief sync backoff for transient Windows sharing lock
        }
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export function computeMarkerChecksum(payload) {
  const { checksum: _ignored, ...rest } = payload;
  return sha256Hex(canonicalJson(rest));
}

export function createMarkerData(version = PROBE_VERSION, existing = null) {
  const now = new Date().toISOString();
  const payload = {
    schemaVersion: 1,
    toolId: "probe",
    version,
    installedAt: existing?.installedAt || now,
    updatedAt: now,
  };
  return {
    ...payload,
    checksum: computeMarkerChecksum(payload),
  };
}

export function readMarkerState(dataDir) {
  const file = markerPath(dataDir);
  if (!fs.existsSync(file)) {
    return { status: "missing", path: file };
  }
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      return { status: "corrupt", path: file, reason: "marker 不是普通檔案" };
    }
    const raw = fs.readFileSync(file, "utf8");
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.schemaVersion !== 1 ||
      parsed.toolId !== "probe" ||
      typeof parsed.version !== "string" ||
      typeof parsed.installedAt !== "string" ||
      typeof parsed.checksum !== "string"
    ) {
      return { status: "corrupt", path: file, reason: "marker 格式無效" };
    }
    const expected = computeMarkerChecksum(parsed);
    if (parsed.checksum !== expected) {
      return { status: "modified", path: file, marker: parsed, reason: "marker 已被外部修改" };
    }
    return { status: "valid", path: file, marker: parsed };
  } catch (err) {
    return { status: "corrupt", path: file, reason: `marker 無法解析: ${err.message}` };
  }
}
