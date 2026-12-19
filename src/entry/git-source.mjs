import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { HubError } from "../contracts/output.mjs";
import { resolveTrustedGitExecutable } from "../execution/resolve-runtime.mjs";
import { computeTreeEntriesIntegrity, parseIntegrity } from "../security/integrity.mjs";
import {
  assertSafeContainedPath,
  canonicalCollisionKey,
  validateArchiveEntryPath,
} from "../security/path-policy.mjs";
import { EXTRACT_LIMITS } from "../security/extract.mjs";

const SAFE_GIT_ARGS = [
  "-c",
  "core.hooksPath=/dev/null",
  "-c",
  "protocol.file.allow=never",
  "-c",
  "submodule.recurse=false",
  "-c",
  "filter.lfs.smudge=",
  "-c",
  "filter.lfs.process=",
  "-c",
  "core.symlinks=false",
];

function runGit(gitExe, args, { cwd, allowFileProtocol = false } = {}) {
  const prefix = allowFileProtocol
    ? [
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "submodule.recurse=false",
        "-c",
        "filter.lfs.smudge=",
        "-c",
        "filter.lfs.process=",
        "-c",
        "core.symlinks=false",
      ]
    : SAFE_GIT_ARGS;
  const res = spawnSync(gitExe, [...prefix, ...args], {
    shell: false,
    cwd,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.error) {
    throw new HubError("HUB_IO", `執行 git 失敗：${res.error.message}`);
  }
  if (res.status !== 0) {
    const errText = res.stderr ? res.stderr.toString("utf8").trim() : "";
    throw new HubError("HUB_IO", `git 命令失敗（${res.status}）：${errText}`);
  }
  return res.stdout;
}

/**
 * Git 來源取得（§7.1）：
 * 停用 hooks/submodule/LFS/filter，取得指定 commit 後以受控 tree reader 讀取普通 blob，
 * 先驗證 treeIntegrity 再寫出至 stagingDir，絕不直接 checkout 未驗證樹。
 */
export async function acquireGitToStaging({
  descriptor,
  stagingDir,
  hubConfig = {},
  limits = EXTRACT_LIMITS,
}) {
  const gitExe = resolveTrustedGitExecutable(hubConfig);
  const bareDir = `${stagingDir}.gitbare`;
  fs.mkdirSync(bareDir, { recursive: true, mode: 0o700 });

  try {
    runGit(gitExe, ["init", "--bare", bareDir]);
    runGit(gitExe, ["--git-dir", bareDir, "fetch", "--depth=1", descriptor.source.repo, descriptor.source.commit]);

    const treeSpec = `${descriptor.source.commit}:${descriptor.source.entryRoot}`;
    const lsOut = runGit(gitExe, ["--git-dir", bareDir, "ls-tree", "-r", "-z", treeSpec]);

    const rawRecords = lsOut.toString("utf8").split("\0").filter(Boolean);
    const seenExact = new Set();
    const seenCanonical = new Set();
    const entries = [];
    let totalBytes = 0;

    for (const rec of rawRecords) {
      const tabIdx = rec.indexOf("\t");
      if (tabIdx === -1) {
        throw new HubError("HUB_SOURCE_INVALID", "git ls-tree 輸出格式無效");
      }
      const meta = rec.slice(0, tabIdx).split(" ");
      const [mode, type, oid] = meta;
      const relRaw = rec.slice(tabIdx + 1);

      if (type !== "blob" || (mode !== "100644" && mode !== "100755")) {
        throw new HubError(
          "HUB_SOURCE_INVALID",
          `git entryRoot 內僅允許普通檔案（拒絕 mode=${mode} type=${type}）：${relRaw}`,
        );
      }

      const cleanRel = validateArchiveEntryPath(relRaw, { allowTrailingSlash: false });
      if (seenExact.has(cleanRel)) {
        throw new HubError("HUB_SOURCE_INVALID", `git entryRoot 包含重複路徑：${cleanRel}`);
      }
      const col = canonicalCollisionKey(cleanRel);
      if (seenCanonical.has(col)) {
        throw new HubError("HUB_SOURCE_INVALID", `git entryRoot 包含大小寫／Unicode 碰撞：${cleanRel}`);
      }
      seenExact.add(cleanRel);
      seenCanonical.add(col);

      if (entries.length + 1 > limits.MAX_FILES) {
        throw new HubError("HUB_SOURCE_INVALID", "git entryRoot 檔案數超過上限");
      }

      const bytes = runGit(gitExe, ["--git-dir", bareDir, "cat-file", "blob", oid]);
      if (bytes.length > limits.MAX_SINGLE_FILE_BYTES) {
        throw new HubError("HUB_SOURCE_INVALID", `git 單檔超過上限：${cleanRel}`);
      }
      totalBytes += bytes.length;
      if (totalBytes > limits.MAX_TOTAL_UNCOMPRESSED_BYTES) {
        throw new HubError("HUB_SOURCE_INVALID", "git entryRoot 總大小超過上限");
      }

      entries.push({
        relPosix: cleanRel,
        executable: mode === "100755",
        bytes,
      });
    }

    // 先驗 treeIntegrity
    const expected = parseIntegrity(descriptor.source.treeIntegrity);
    const actual = computeTreeEntriesIntegrity(entries, expected.algorithm);
    if (actual !== expected.sri) {
      throw new HubError("HUB_SOURCE_INVALID", `git treeIntegrity 驗證失敗（預期 ${expected.sri}，實際 ${actual}）`);
    }

    // 寫出至 stagingDir
    fs.mkdirSync(stagingDir, { recursive: true, mode: 0o700 });
    const rootReal = fs.realpathSync(stagingDir);
    for (const item of entries) {
      const dest = assertSafeContainedPath(rootReal, item.relPosix);
      fs.mkdirSync(path.dirname(dest), { recursive: true, mode: 0o755 });
      const fd = fs.openSync(dest, "wx", item.executable ? 0o755 : 0o644);
      try {
        if (item.bytes.length > 0) fs.writeFileSync(fd, item.bytes);
      } finally {
        fs.closeSync(fd);
      }
    }
  } finally {
    fs.rmSync(bareDir, { recursive: true, force: true });
  }
}
