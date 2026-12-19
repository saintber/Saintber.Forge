/**
 * POSIX 訊號處理（§10.4）：
 * - 子程序採 detached: false，留在同一個前景程序群組。
 * - Hub 攔截 SIGINT 後僅等待子程序 close，不重複轉送 SIGINT。
 * - Hub 收到 SIGTERM 時向子 CLI 的 pid 轉送 SIGTERM。
 * - 若等待超過 5 秒提示仍在等待，絕不擅自強殺。
 */
export function attachPosixSignals(child, stderr = process.stderr) {
  let waitHintTimer = null;

  const scheduleHint = () => {
    if (waitHintTimer) return;
    waitHintTimer = setTimeout(() => {
      stderr.write("saintber: 正在等待前景工具程序結束...\n");
    }, 5000);
    waitHintTimer.unref();
  };

  const onSigInt = () => {
    scheduleHint();
  };

  const onSigTerm = () => {
    scheduleHint();
    try {
      if (child.pid && !child.killed) {
        process.kill(child.pid, "SIGTERM");
      }
    } catch {
      // ignore
    }
  };

  process.on("SIGINT", onSigInt);
  process.on("SIGTERM", onSigTerm);

  return function detach() {
    process.off("SIGINT", onSigInt);
    process.off("SIGTERM", onSigTerm);
    if (waitHintTimer) {
      clearTimeout(waitHintTimer);
      waitHintTimer = null;
    }
  };
}
