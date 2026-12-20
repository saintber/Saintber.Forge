import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROBE_ROOT = path.resolve(__dirname, "..");

const WHITELIST_PATHS = [
  "saintber.project.json",
  "package.json",
  "README.md",
  "CHANGELOG.md",
  "src/cli.mjs",
  "src/commands.mjs",
  "src/config.mjs",
  "src/plan.mjs",
  "src/state.mjs",
  "src/vendor/common-config/index.mjs",
  "src/vendor/common-config/cli.mjs",
  "src/vendor/common-config/package.json",
  "src/vendor/common-config/README.md",
  "src/vendor/common-config/CHANGELOG.md",
  "src/vendor/common-config/LICENSE",
  "src/vendor/common-config/manifest.json",
];

function writeOctal(buf, offset, length, value) {
  const str = value.toString(8).padStart(length - 1, "0");
  buf.write(str.slice(-(length - 1)), offset, length - 1, "ascii");
  buf[offset + length - 1] = 0;
}

export function createTarHeader(entryPath, size, mode = 0o644) {
  const header = Buffer.alloc(512, 0);
  const nameBytes = Buffer.from(entryPath, "utf8");
  if (nameBytes.length > 100) {
    throw new Error(`Tar entry name too long for ustar: ${entryPath}`);
  }
  nameBytes.copy(header, 0);
  writeOctal(header, 100, 8, mode);
  writeOctal(header, 108, 8, 0);
  writeOctal(header, 116, 8, 0);
  writeOctal(header, 124, 12, size);
  writeOctal(header, 136, 12, 0); // deterministic mtime=0
  header.fill(0x20, 148, 156); // checksum placeholder
  header[156] = 0x30; // '0' regular file
  header.write("ustar\0", 257, 6, "ascii");
  header.write("00", 263, 2, "ascii");

  let sum = 0;
  for (let i = 0; i < 512; i += 1) {
    sum += header[i];
  }
  const chk = sum.toString(8).padStart(6, "0");
  header.write(chk, 148, 6, "ascii");
  header[154] = 0;
  header[155] = 0x20;
  return header;
}

export function packProbeEntry({
  probeRoot = PROBE_ROOT,
  outFile,
} = {}) {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(probeRoot, "saintber.project.json"), "utf8"),
  );
  const version = manifest.version;
  const targetFile =
    outFile || path.join(probeRoot, "dist", `probe-entry-${version}.tgz`);

  const chunks = [];
  const sorted = [...WHITELIST_PATHS].sort((a, b) =>
    Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8")),
  );

  for (const relPath of sorted) {
    const absPath = path.join(probeRoot, ...relPath.split("/"));
    const data = fs.readFileSync(absPath);
    const mode = relPath === "src/cli.mjs" ? 0o755 : 0o644;
    chunks.push(createTarHeader(relPath, data.length, mode));
    chunks.push(data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad > 0) {
      chunks.push(Buffer.alloc(pad, 0));
    }
  }
  chunks.push(Buffer.alloc(1024, 0)); // end-of-archive two 512-byte zero blocks

  const tarBuffer = Buffer.concat(chunks);
  const gzipped = zlib.gzipSync(tarBuffer, { level: 9, mtime: 0 });
  fs.mkdirSync(path.dirname(targetFile), { recursive: true });
  fs.writeFileSync(targetFile, gzipped);

  const sha256Base64 = crypto.createHash("sha256").update(gzipped).digest("base64");
  const integrity = `sha256-${sha256Base64}`;
  return { outFile: targetFile, version, integrity, bytes: gzipped.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outIdx = process.argv.indexOf("--out");
  const outFile = outIdx !== -1 ? process.argv[outIdx + 1] : undefined;
  const res = packProbeEntry({ outFile });
  process.stdout.write(`${JSON.stringify(res)}\n`);
}
