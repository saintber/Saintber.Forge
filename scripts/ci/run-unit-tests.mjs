import { spawnSync } from "node:child_process";

const suites = [
  { name: "common-config", args: ["--test", "packages/common-config/test/*.test.mjs"] },
  { name: "hub-cli-unit", args: ["--test", "tests/hub-cli-unit/*.test.mjs"] },
  { name: "probe-unit", args: ["--test", "projects/probe/tests/probe-unit/*.test.mjs"] },
];

for (const suite of suites) {
  process.stdout.write(`\n=== Running ${suite.name} ===\n`);
  const res = spawnSync(process.execPath, suite.args, {
    shell: false,
    stdio: "inherit",
  });
  if (res.status !== 0) {
    process.exitCode = res.status ?? 1;
    break;
  }
}
