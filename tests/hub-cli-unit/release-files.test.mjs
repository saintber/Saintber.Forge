import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { collectReleaseFiles, isReleaseFile } from "../../scripts/release/release-files.mjs";

test("release rejects unmanaged directories, .NET artifacts and unreferenced assets", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "release-files-"));
  const assets = new Set(["assets/probe-entry-0.2.0.tgz"]);
  try {
    fs.mkdirSync(path.join(root, "src"));
    fs.writeFileSync(path.join(root, "src/cli.mjs"), "");
    assert.deepEqual(collectReleaseFiles(root, ["src/"], assets), ["package.json", "src/cli.mjs"]);
    for (const file of ["src/Frontend/obj/project.assets.json", "src/storage/bin/test.dll", "src/test.csproj", "src/test.nupkg", "src/temp.tmp", "assets/old.tgz"]) {
      assert.equal(isReleaseFile(file, assets), false);
      const target = path.join(root, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, "");
      assert.throws(() => collectReleaseFiles(root, ["src/", "assets/"], assets), /Unexpected release path/);
      fs.rmSync(target);
      for (let dir = path.dirname(target); dir !== path.join(root, "src") && dir !== root; dir = path.dirname(dir)) {
        fs.rmdirSync(dir);
      }
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
