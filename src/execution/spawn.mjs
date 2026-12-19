import { spawn } from "node:child_process";
import os from "node:os";
import { HubError } from "../contracts/output.mjs";
import { attachPosixSignals } from "./signals-posix.mjs";
import { attachWin32Signals } from "./signals-win32.mjs";

export const STATUS_STDOUT_MAX_BYTES = 1 * 1024 * 1024; // 1 MiB

/**
 * 原樣啟動工具子程序（§7.4）：
 * shell: false, windowsVerbatimArguments: false, detached: false, stdio: 'inherit', 原 cwd 與原 env。
 */
export function spawnToolInherited({
  executable,
  args,
  cwd = process.cwd(),
  env = process.env,
  stderr = process.stderr,
}) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(executable, args, {
        shell: false,
        windowsVerbatimArguments: false,
        detached: false,
        cwd,
        env,
        stdio: "inherit",
      });
    } catch (err) {
      reject(new HubError("HUB_IO", `啟動工具程序失敗：${err.message}`));
      return;
    }

    const detachSignals =
      process.platform === "win32"
        ? attachWin32Signals(child, stderr)
        : attachPosixSignals(child, stderr);

    let settled = false;
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      detachSignals();
      reject(new HubError("HUB_IO", `執行工具程序發生錯誤：${err.message}`));
    });

    child.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      detachSignals();
      resolve({
        exitCode: code,
        signal: signal || null,
      });
    });
  });
}

export function signalToExitCode(signal) {
  if (!signal) return 1;
  const sigNum = os.constants.signals?.[signal];
  if (typeof sigNum === "number") {
    return 128 + sigNum;
  }
  return 1;
}

/**
 * 結構化 status --json 查詢專用（§3.4 例外模式）：
 * 僅擷取 stdout（上限 1 MiB、預設逾時 5 秒），不影響一般純委派。
 */
export function spawnCaptureStatusJson({
  executable,
  args,
  cwd = process.cwd(),
  env = process.env,
  timeoutMs = 5000,
}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(executable, args, {
        shell: false,
        windowsVerbatimArguments: false,
        detached: false,
        cwd,
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (err) {
      resolve({ ok: false, reason: `spawn-failed: ${err.message}`, toolExitCode: null, signal: null });
      return;
    }

    const chunks = [];
    let totalBytes = 0;
    let overflowed = false;
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGTERM");
      } catch {
        // ignore
      }
    }, timeoutMs);
    timer.unref();

    child.stdout.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > STATUS_STDOUT_MAX_BYTES) {
        overflowed = true;
        try {
          child.kill("SIGTERM");
        } catch {
          // ignore
        }
        return;
      }
      chunks.push(chunk);
    });

    // 消費 stderr 避免管線堵塞
    child.stderr.on("data", () => {});

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: false, reason: `spawn-error: ${err.message}`, toolExitCode: null, signal: null });
    });

    child.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (timedOut) {
        resolve({ ok: false, reason: "timeout", toolExitCode: code, signal: signal || null });
        return;
      }
      if (overflowed) {
        resolve({ ok: false, reason: "stdout-limit-exceeded", toolExitCode: code, signal: signal || null });
        return;
      }
      const stdout = Buffer.concat(chunks, totalBytes).toString("utf8");
      resolve({
        ok: code === 0 && !signal,
        stdout,
        toolExitCode: code,
        signal: signal || null,
        reason: code !== 0 ? `non-zero-exit:${code}` : signal ? `signal:${signal}` : undefined,
      });
    });
  });
}
