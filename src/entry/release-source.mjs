import https from "node:https";
import { HubError } from "../contracts/output.mjs";
import { isValidHttpsUrl } from "../contracts/schema.mjs";
import { verifyBufferIntegrity } from "../security/integrity.mjs";
import { EXTRACT_LIMITS, safeExtractTgzToDir } from "../security/extract.mjs";

const MAX_REDIRECTS = 5;

export function downloadHttpsBuffer(
  urlStr,
  { timeoutMs = 30000, maxBytes = EXTRACT_LIMITS.MAX_ARCHIVE_BYTES, tlsOptions = {} } = {},
  redirectCount = 0,
) {
  return new Promise((resolve, reject) => {
    if (!isValidHttpsUrl(urlStr)) {
      reject(new HubError("HUB_SOURCE_INVALID", `僅允許安全 HTTPS URL（禁降級 HTTP、userinfo 與 fragment）：${urlStr}`));
      return;
    }

    const req = https.get(
      urlStr,
      {
        timeout: timeoutMs,
        ...tlsOptions,
        headers: {
          "User-Agent": "saintber-hub-cli/0.2.0",
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectCount >= MAX_REDIRECTS) {
            reject(new HubError("HUB_IO", `HTTPS 重導向超過上限（${MAX_REDIRECTS} 次）`));
            return;
          }
          let nextUrl;
          try {
            nextUrl = new URL(res.headers.location, urlStr).toString();
          } catch {
            reject(new HubError("HUB_SOURCE_INVALID", "無效的重導向 URL"));
            return;
          }
          if (!isValidHttpsUrl(nextUrl)) {
            reject(new HubError("HUB_SOURCE_INVALID", `禁止重導向至非 HTTPS URL：${nextUrl}`));
            return;
          }
          downloadHttpsBuffer(nextUrl, { timeoutMs, maxBytes, tlsOptions }, redirectCount + 1)
            .then(resolve)
            .catch(reject);
          return;
        }

        if (status !== 200) {
          res.resume();
          reject(new HubError("HUB_IO", `下載入口包失敗（HTTP ${status}）：${urlStr}`));
          return;
        }

        const chunks = [];
        let total = 0;
        let failed = false;

        res.on("data", (chunk) => {
          if (failed) return;
          total += chunk.length;
          if (total > maxBytes) {
            failed = true;
            res.destroy();
            reject(new HubError("HUB_SOURCE_INVALID", `下載壓縮檔超過大小上限（>${maxBytes} bytes）`));
            return;
          }
          chunks.push(chunk);
        });

        res.on("error", (err) => {
          if (failed) return;
          failed = true;
          reject(new HubError("HUB_IO", `下載中斷：${err.message}`));
        });

        res.on("end", () => {
          if (failed) return;
          resolve(Buffer.concat(chunks, total));
        });
      },
    );

    req.on("timeout", () => {
      req.destroy();
      reject(new HubError("HUB_IO", `下載逾時（${timeoutMs}ms）：${urlStr}`));
    });

    req.on("error", (err) => {
      reject(new HubError("HUB_IO", `HTTPS 連線失敗：${err.message}`));
    });
  });
}

export async function acquireReleaseToStaging({
  descriptor,
  stagingDir,
  timeoutMs = 30000,
  tlsOptions = {},
  limits = EXTRACT_LIMITS,
}) {
  const archiveBuffer = await downloadHttpsBuffer(descriptor.source.url, {
    timeoutMs,
    maxBytes: limits.MAX_ARCHIVE_BYTES,
    tlsOptions,
  });
  // 嚴禁先解包再驗 hash
  verifyBufferIntegrity(archiveBuffer, descriptor.source.integrity);
  await safeExtractTgzToDir(archiveBuffer, stagingDir, limits);
}
