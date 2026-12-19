#!/usr/bin/env node
import { dispatchProbe } from "./commands.mjs";

const nodeMajor = Number(process.versions.node.split(".")[0]);
if (nodeMajor !== 24) {
  process.stderr.write(
    `probe: 需要 Node.js 24.x，目前版本為 ${process.versions.node}\n`,
  );
  process.exitCode = 3;
} else {
  const code = await dispatchProbe(process.argv.slice(2));
  process.exitCode = code;
}
