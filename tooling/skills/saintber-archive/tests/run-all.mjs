#!/usr/bin/env node
// 執行 saintber-archive 的測試（命名規則同 hub 擴充：*.unit.test.mjs / *.integration.test.mjs，POL-TEST-001 R2、R4）。
// 用法：node tests/run-all.mjs [unit|integration|all]
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const which = process.argv[2] ?? "all";
if (!["unit", "integration", "all"].includes(which)) { console.error("用法：node tests/run-all.mjs [unit|integration|all]"); process.exit(2); }
const all = readdirSync(here).filter((f) => f.endsWith(".test.mjs"));
const unit = all.filter((f) => f.endsWith(".unit.test.mjs"));
const integration = all.filter((f) => f.endsWith(".integration.test.mjs"));
const unnamed = all.filter((f) => !unit.includes(f) && !integration.includes(f));
if (unnamed.length) { console.error(`違反 POL-TEST-001 R2：測試檔名沒有標明類型：\n  ${unnamed.join("\n  ")}`); process.exit(1); }
const FORBIDDEN = [/from\s+["']node:fs["']/, /from\s+["']node:child_process["']/, /from\s+["']\.\/helpers\.mjs["']/, /require\(["']fs["']\)/];
const violations = [];
for (const f of unit) for (const re of FORBIDDEN) if (re.test(readFileSync(path.join(here, f), "utf8"))) violations.push(`${f}：${re}`);
if (violations.length) { console.error(`違反 POL-TEST-001 R4：\n  ${violations.join("\n  ")}`); process.exit(1); }
const pick = which === "unit" ? unit : which === "integration" ? integration : [...unit, ...integration];
if (!pick.length) { console.error(`沒有 ${which} 測試`); process.exit(1); }
console.log(`執行 ${which}：單元 ${which === "integration" ? 0 : unit.length} 個檔案、整合 ${which === "unit" ? 0 : integration.length} 個檔案`);
process.exit(spawnSync(process.execPath, ["--test", ...pick.map((f) => path.join(here, f))], { stdio: "inherit" }).status ?? 1);
