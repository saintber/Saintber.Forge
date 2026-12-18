import fs from "node:fs";
import path from "node:path";
import { formatHubSuccessJson } from "../contracts/output.mjs";
import { verifyEntryInventory } from "../storage/inventory.mjs";
import { verifySelfFilesInventory, resolveTrustedNpmCli } from "../npm/resolve-owner.mjs";

export function runDoctorCommand({ parsed, catalog, home, hubConfig, hubPackageRoot, hubVersion, io }) {
  const { globals } = parsed;
  const nodeMajor = Number(process.versions.node.split(".")[0]);

  const checks = [];

  // 1. Node 24 檢查
  checks.push({
    name: "node-version",
    ok: nodeMajor === 24,
    details: { node: process.versions.node, requiredMajor: 24 },
  });

  // 2. Hub Home 檢查
  const homeExists = fs.existsSync(home.root);
  checks.push({
    name: "hub-home",
    ok: true,
    details: { root: home.root, exists: homeExists },
  });

  // 3. Catalog 檢查
  checks.push({
    name: "catalog",
    ok: true,
    details: {
      catalogVersion: catalog.catalogVersion,
      toolCount: catalog.tools.length,
    },
  });

  // 4. manifest/self-files.json 檢查
  const selfCheck = verifySelfFilesInventory(hubPackageRoot);
  checks.push({
    name: "self-files",
    ok: selfCheck.ok,
    details: selfCheck.ok
      ? { status: "verified" }
      : {
          reason: selfCheck.reason,
          mismatchCount: selfCheck.mismatches.length,
          unownedCount: selfCheck.unowned.length,
        },
  });

  // 5. npm-cli.js 檢查
  let npmInfo;
  try {
    npmInfo = resolveTrustedNpmCli(hubConfig);
    checks.push({
      name: "npm-cli",
      ok: true,
      details: npmInfo,
    });
  } catch (err) {
    checks.push({
      name: "npm-cli",
      ok: false,
      details: { reason: err.message },
    });
  }

  // 6. 快取入口完整性檢查
  const cacheIssues = [];
  if (fs.existsSync(home.entriesDir)) {
    for (const toolName of fs.readdirSync(home.entriesDir)) {
      const toolDir = path.join(home.entriesDir, toolName);
      if (!fs.statSync(toolDir).isDirectory()) continue;
      for (const digest of fs.readdirSync(toolDir)) {
        const entryDir = path.join(toolDir, digest);
        if (!fs.statSync(entryDir).isDirectory()) continue;
        const inv = verifyEntryInventory(entryDir);
        if (!inv.ok) {
          cacheIssues.push({ toolId: toolName, digest, reason: inv.reason });
        }
      }
    }
  }
  checks.push({
    name: "cache-integrity",
    ok: cacheIssues.length === 0,
    details: { issues: cacheIssues },
  });

  const overallOk = checks.every((c) => c.ok);
  const report = {
    hubVersion,
    platform: `${process.platform}-${process.arch}`,
    ok: overallOk,
    checks,
    ...(process.platform === "win32"
      ? {
          platformNotes: [
            "Windows 非 console 外部程式化取消尚未支援原生 console control event（R5 已知限制）。",
          ],
        }
      : {
          platformNotes: [
            "POSIX 採 detached: false；若外部對單一 Hub PID 發送 SIGINT/SIGHUP（非前景群組廣播），Hub 不主動轉送。",
          ],
        }),
  };

  if (globals.json) {
    io.stdout.write(`${formatHubSuccessJson("doctor", report)}\n`);
    return overallOk ? 0 : 1;
  }

  io.stdout.write(`saintber doctor (${hubVersion}) - ${overallOk ? "OK" : "ISSUES FOUND"}\n`);
  for (const c of checks) {
    io.stdout.write(`  [${c.ok ? "OK" : "FAIL"}] ${c.name}: ${JSON.stringify(c.details)}\n`);
  }
  return overallOk ? 0 : 1;
}
