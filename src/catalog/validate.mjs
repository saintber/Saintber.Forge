import { HubError } from "../contracts/output.mjs";
import {
  COMMIT_RE,
  ID_TOKEN_RE,
  SEMVER_RE,
  SUPPORTED_PLATFORMS,
  assertAllowedKeys,
  isPlainObject,
  isValidHttpsUrl,
  isValidRelativePosixPath,
} from "../contracts/schema.mjs";
import { parseIntegrity } from "../security/integrity.mjs";
import { buildPrefixTrie } from "../routing/prefix-trie.mjs";

const CATALOG_KEYS = new Set(["schemaVersion", "catalogVersion", "tools"]);
const TOOL_KEYS = new Set([
  "toolId",
  "commandPrefix",
  "kind",
  "origin",
  "publisher",
  "description",
  "homepage",
  "defaultVersion",
  "versions",
]);
const VERSION_KEYS = new Set([
  "invocationVersion",
  "platforms",
  "source",
  "artifacts",
  "requires",
  "revoked",
]);
const BUNDLED_KEYS = new Set(["type", "asset", "integrity", "manifestPath"]);
const RELEASE_KEYS = new Set(["type", "url", "integrity", "manifestPath"]);
const GIT_KEYS = new Set([
  "type",
  "repo",
  "commit",
  "entryRoot",
  "manifestPath",
  "treeIntegrity",
  "prepare",
]);
const LOCAL_DEV_KEYS = new Set(["type", "workspaceProjectId", "manifestPath"]);
const PREPARE_KEYS = new Set(["runtime", "file", "args"]);

function validatePrepare(prep, ctx) {
  if (!isPlainObject(prep)) {
    throw new HubError("HUB_SOURCE_INVALID", `${ctx}.prepare 必須為物件`);
  }
  assertAllowedKeys(prep, PREPARE_KEYS, `${ctx}.prepare`);
  if (prep.runtime !== "node" && prep.runtime !== "native") {
    throw new HubError("HUB_SOURCE_INVALID", `${ctx}.prepare.runtime 僅支援 node 或 native`);
  }
  if (!isValidRelativePosixPath(prep.file)) {
    throw new HubError("HUB_SOURCE_INVALID", `${ctx}.prepare.file 必須為安全相對路徑`);
  }
  if (!Array.isArray(prep.args) || !prep.args.every((a) => typeof a === "string")) {
    throw new HubError("HUB_SOURCE_INVALID", `${ctx}.prepare.args 必須為字串陣列`);
  }
}

export function validateSourceSpec(src, { origin, allowLocalDev = false, ctx = "source" }) {
  if (!isPlainObject(src)) {
    throw new HubError("HUB_SOURCE_INVALID", `${ctx} 必須為物件`);
  }
  if (src.type === "bundled") {
    assertAllowedKeys(src, BUNDLED_KEYS, ctx);
    if (origin !== "first-party") {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}: bundled 來源僅限 first-party 工具`);
    }
    if (!isValidRelativePosixPath(src.asset) || !src.asset.startsWith("assets/")) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}.asset 必須位於 assets/ 相對路徑下`);
    }
    parseIntegrity(src.integrity);
    if (!isValidRelativePosixPath(src.manifestPath)) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}.manifestPath 無效`);
    }
    return;
  }
  if (src.type === "release") {
    assertAllowedKeys(src, RELEASE_KEYS, ctx);
    if (!isValidHttpsUrl(src.url)) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}.url 必須為合法 HTTPS URL（禁 userinfo/fragment）`);
    }
    parseIntegrity(src.integrity);
    if (!isValidRelativePosixPath(src.manifestPath)) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}.manifestPath 無效`);
    }
    return;
  }
  if (src.type === "git") {
    assertAllowedKeys(src, GIT_KEYS, ctx);
    if (!isValidHttpsUrl(src.repo)) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}.repo 必須為合法 HTTPS URL`);
    }
    if (typeof src.commit !== "string" || !COMMIT_RE.test(src.commit)) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}.commit 必須為完整 40 或 64 位小寫 hex`);
    }
    if (!isValidRelativePosixPath(src.entryRoot)) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}.entryRoot 無效`);
    }
    if (!isValidRelativePosixPath(src.manifestPath)) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}.manifestPath 無效`);
    }
    parseIntegrity(src.treeIntegrity);
    if (src.prepare !== undefined) {
      validatePrepare(src.prepare, ctx);
    }
    return;
  }
  if (src.type === "local-dev") {
    if (!allowLocalDev) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}: local-dev 禁止進入發行 catalog`);
    }
    assertAllowedKeys(src, LOCAL_DEV_KEYS, ctx);
    if (typeof src.workspaceProjectId !== "string" || !ID_TOKEN_RE.test(src.workspaceProjectId)) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}.workspaceProjectId 無效`);
    }
    if (!isValidRelativePosixPath(src.manifestPath)) {
      throw new HubError("HUB_SOURCE_INVALID", `${ctx}.manifestPath 無效`);
    }
    return;
  }
  throw new HubError("HUB_SOURCE_INVALID", `${ctx}.type 不支援：${String(src.type)}`);
}

export function validateCatalog(catalog, { allowLocalDev = false } = {}) {
  if (!isPlainObject(catalog)) {
    throw new HubError("HUB_SOURCE_INVALID", "catalog 根物件無效");
  }
  assertAllowedKeys(catalog, CATALOG_KEYS, "catalog");
  if (catalog.schemaVersion !== 1) {
    throw new HubError("HUB_SOURCE_INVALID", `不支援的 catalog schemaVersion：${String(catalog.schemaVersion)}`);
  }
  if (typeof catalog.catalogVersion !== "string" || !SEMVER_RE.test(catalog.catalogVersion)) {
    throw new HubError("HUB_SOURCE_INVALID", `無效的 catalogVersion：${String(catalog.catalogVersion)}`);
  }
  if (!Array.isArray(catalog.tools)) {
    throw new HubError("HUB_SOURCE_INVALID", "catalog.tools 必須為陣列");
  }

  for (const tool of catalog.tools) {
    if (!isPlainObject(tool)) {
      throw new HubError("HUB_SOURCE_INVALID", "catalog.tools 項目必須為物件");
    }
    assertAllowedKeys(tool, TOOL_KEYS, `catalog.tool(${String(tool.toolId)})`);
    if (typeof tool.toolId !== "string" || !ID_TOKEN_RE.test(tool.toolId)) {
      throw new HubError("HUB_SOURCE_INVALID", `無效的 toolId：${String(tool.toolId)}`);
    }
    if (tool.kind !== "product" && tool.kind !== "sample") {
      throw new HubError("HUB_SOURCE_INVALID", `工具 ${tool.toolId} 的 kind 無效：${String(tool.kind)}`);
    }
    if (tool.origin !== "first-party" && tool.origin !== "third-party") {
      throw new HubError("HUB_SOURCE_INVALID", `工具 ${tool.toolId} 的 origin 無效：${String(tool.origin)}`);
    }
    if (typeof tool.publisher !== "string" || tool.publisher.length === 0) {
      throw new HubError("HUB_SOURCE_INVALID", `工具 ${tool.toolId} 缺少 publisher`);
    }
    if (typeof tool.description !== "string" || tool.description.length === 0) {
      throw new HubError("HUB_SOURCE_INVALID", `工具 ${tool.toolId} 缺少 description`);
    }
    if (!isValidHttpsUrl(tool.homepage)) {
      throw new HubError("HUB_SOURCE_INVALID", `工具 ${tool.toolId} 的 homepage 必須為合法 HTTPS URL`);
    }
    if (typeof tool.defaultVersion !== "string" || !SEMVER_RE.test(tool.defaultVersion)) {
      throw new HubError("HUB_SOURCE_INVALID", `工具 ${tool.toolId} 的 defaultVersion 必須為確切 semver`);
    }
    if (!isPlainObject(tool.versions) || Object.keys(tool.versions).length === 0) {
      throw new HubError("HUB_SOURCE_INVALID", `工具 ${tool.toolId} 缺少 versions`);
    }
    if (!Object.prototype.hasOwnProperty.call(tool.versions, tool.defaultVersion)) {
      throw new HubError("HUB_SOURCE_INVALID", `工具 ${tool.toolId} 的 defaultVersion '${tool.defaultVersion}' 不在 versions 內`);
    }

    for (const [ver, entry] of Object.entries(tool.versions)) {
      const vCtx = `catalog.${tool.toolId}.versions[${ver}]`;
      if (!SEMVER_RE.test(ver)) {
        throw new HubError("HUB_SOURCE_INVALID", `${vCtx} 版本鍵必須為確切 semver`);
      }
      if (!isPlainObject(entry)) {
        throw new HubError("HUB_SOURCE_INVALID", `${vCtx} 必須為物件`);
      }
      assertAllowedKeys(entry, VERSION_KEYS, vCtx);
      if (entry.invocationVersion !== 1) {
        throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.invocationVersion 必須為 1`);
      }
      if (!Array.isArray(entry.platforms) || entry.platforms.length === 0) {
        throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.platforms 必須為非空陣列`);
      }
      const platSeen = new Set();
      for (const p of entry.platforms) {
        if (!SUPPORTED_PLATFORMS.has(p) || platSeen.has(p)) {
          throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.platforms 包含無效或重複平台：${String(p)}`);
        }
        platSeen.add(p);
      }

      const hasSource = entry.source !== undefined;
      const hasArtifacts = entry.artifacts !== undefined;
      if (hasSource === hasArtifacts) {
        throw new HubError("HUB_SOURCE_INVALID", `${vCtx} 必須在 source 與 artifacts 之間二擇一`);
      }
      if (hasSource) {
        validateSourceSpec(entry.source, { origin: tool.origin, allowLocalDev, ctx: `${vCtx}.source` });
      } else {
        if (!isPlainObject(entry.artifacts) || Object.keys(entry.artifacts).length === 0) {
          throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.artifacts 必須為非空物件`);
        }
        for (const [plat, artSource] of Object.entries(entry.artifacts)) {
          if (!SUPPORTED_PLATFORMS.has(plat)) {
            throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.artifacts 包含不支援平台：${plat}`);
          }
          validateSourceSpec(artSource, {
            origin: tool.origin,
            allowLocalDev,
            ctx: `${vCtx}.artifacts[${plat}]`,
          });
        }
      }

      if (entry.requires !== undefined) {
        if (!isPlainObject(entry.requires) || !Array.isArray(entry.requires.tools)) {
          throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.requires.tools 必須為陣列`);
        }
        assertAllowedKeys(entry.requires, new Set(["tools"]), `${vCtx}.requires`);
        for (const req of entry.requires.tools) {
          if (!isPlainObject(req)) {
            throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.requires.tools 項目必須為物件`);
          }
          assertAllowedKeys(req, new Set(["id", "range"]), `${vCtx}.requires.tools[]`);
          if (typeof req.id !== "string" || !ID_TOKEN_RE.test(req.id) || typeof req.range !== "string" || !req.range) {
            throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.requires.tools[] 欄位無效`);
          }
        }
      }

      if (entry.revoked !== undefined) {
        if (!isPlainObject(entry.revoked)) {
          throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.revoked 必須為物件`);
        }
        assertAllowedKeys(entry.revoked, new Set(["reason", "advisoryUrl"]), `${vCtx}.revoked`);
        if (typeof entry.revoked.reason !== "string" || !entry.revoked.reason) {
          throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.revoked.reason 無效`);
        }
        if (!isValidHttpsUrl(entry.revoked.advisoryUrl)) {
          throw new HubError("HUB_SOURCE_INVALID", `${vCtx}.revoked.advisoryUrl 必須為合法 HTTPS URL`);
        }
      }
    }
  }

  // 驗證前綴唯一與 trie 無祖先／後代衝突
  const trie = buildPrefixTrie(catalog.tools);
  return { catalog, trie };
}
