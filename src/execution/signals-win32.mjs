/**
 * Windows 訊號處理（§10.4）：
 * - 採 detached: false 與 stdio: 'inherit'，沿用既有 console。
 * - Ctrl+C 由 console 傳遞，Hub handler 僅等待子程序 close，
 *   不以 child.kill('SIGINT') 冒充 console control event。
 */
export function attachWin32Signals(_child, stderr = process.stderr) {
  let waitHintTimer = null;

  const onSigInt = () => {
    if (!waitHintTimer) {
      waitHintTimer = setTimeout(() => {
        stderr.write("saintber: 正在等待前景工具程序結束...\n");
      }, 5000);
      waitHintTimer.unref();
    }
  };

  process.on("SIGINT", onSigInt);

  return function detach() {
    process.off("SIGINT", onSigInt);
    if (waitHintTimer) {
      clearTimeout(waitHintTimer);
      waitHintTimer = null;
    }
  };
}
