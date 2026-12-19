import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { check, SOURCE, COPIES, SHARED } from "./sync.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

test("共用 lib：正本與兩個來源樹的檔案集合與內容一致（sync.mjs --check）", () => {
  assert.deepEqual(check(), []);
  const r = spawnSync(process.execPath, [path.join(here, "sync.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});

test("共用清單不含 adopt 專用的 spec-index.mjs 與 archive 專用的 target／draft", () => {
  for (const f of ["spec-index.mjs", "target.mjs", "draft.mjs"]) assert.ok(!SHARED.includes(f), f);
  assert.ok(!fs.existsSync(path.join(SOURCE, "spec-index.mjs")));
  assert.ok(fs.existsSync(path.join(COPIES[0], "spec-index.mjs")), "spec-index 只在擴充來源樹");
  assert.ok(!fs.existsSync(path.join(COPIES[1], "spec-index.mjs")));
  assert.ok(fs.existsSync(path.join(COPIES[1], "target.mjs")), "target 只在技能來源樹");
  assert.ok(!fs.existsSync(path.join(COPIES[0], "target.mjs")));
});

function withCopies(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lifecycle-sync-"));
  try {
    const src = path.join(tmp, "src");
    const a = path.join(tmp, "a");
    const b = path.join(tmp, "b");
    for (const d of [src, a, b]) fs.mkdirSync(d);
    for (const f of SHARED) for (const d of [src, a, b]) fs.copyFileSync(path.join(SOURCE, f), path.join(d, f));
    return fn({ src, a, b });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

test("比對會抓到：內容被手改、缺檔、正本多檔（檔案集合）", () => withCopies(({ src, a, b }) => {
  assert.deepEqual(check(src, [a, b]), []);
  fs.appendFileSync(path.join(a, "git.mjs"), "// 手改\n");
  assert.match(check(src, [a, b]).join(), /內容不同/);
  fs.copyFileSync(path.join(src, "git.mjs"), path.join(a, "git.mjs"));
  fs.rmSync(path.join(b, "safety.mjs"));
  assert.match(check(src, [a, b]).join(), /缺檔/);
  fs.copyFileSync(path.join(src, "safety.mjs"), path.join(b, "safety.mjs"));
  fs.writeFileSync(path.join(src, "extra.mjs"), "export {};\n");
  assert.match(check(src, [a, b]).join(), /檔案集合/);
}));

test("CRLF 檢出不算差異", () => withCopies(({ src, a, b }) => {
  const f = path.join(a, "markdown.mjs");
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/\n/g, "\r\n"));
  assert.deepEqual(check(src, [a, b]), []);
}));
