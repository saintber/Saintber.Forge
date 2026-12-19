import { packHubTarball } from "./pack-hub.mjs";

const FORBIDDEN_PREFIXES = [
  ".agents/",
  ".claude/",
  ".gemini/",
  ".specify/",
  "AGENTS.md",
  "projects/",
  "tests/",
  "docs/",
  "tooling/",
];

const info = packHubTarball();
const leaked = (info.files || [])
  .map((f) => f.path)
  .filter((p) => FORBIDDEN_PREFIXES.some((bad) => p === bad || p.startsWith(bad)));

if (leaked.length > 0) {
  throw new Error(`npm pack 白名單外洩禁止檔案：${leaked.join(", ")}`);
}

process.stdout.write(
  `verify-release: OK (${info.filename}, ${info.files.length} files, 0 leaked)\n`,
);
