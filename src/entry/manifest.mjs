import fs from "node:fs";
import { HubError } from "../contracts/output.mjs";
import {
  ID_TOKEN_RE,
  MAX_JSON_FILE_BYTES,
  SEMVER_RE,
  SUPPORTED_PLATFORMS,
  assertAllowedKeys,
  isPlainObject,
  isValidRelativePosixPath,
  parseStrictJson,
} from "../contracts/schema.mjs";
import { assertExistingFileInsideRoot } from "../security/path-policy.mjs";

const MANIFEST_KEYS = new Set([
  "schemaVersion",
  "$schema",
  "invocationVersion",
  "toolId",
  "version",
  "commandPrefix",
  "kind",
  "origin",
  "description",
  "entrypoint",
  "operations",
  "runtimeRequirements",
  "platforms",
  "requires",
  "secrets",
  "capabilities",
  "toolMetadata",
]);

const REQUIRED_OPERATIONS = ["install", "configure", "run"];
const SECRET_TRANSPORTS = new Set(["env", "stdin", "file"]);

export function validateManifestObject(manifest) {
  if (!isPlainObject(manifest)) {
    throw new HubError("HUB_SOURCE_INVALID", "saintber.project.json 必須為物件");
  }
  assertAllowedKeys(manifest, MANIFEST_KEYS, "manifest");
  if (manifest.schemaVersion !== 1) {
    throw new HubError("HUB_SOURCE_INVALID", `不支援的 manifest schemaVersion：${String(manifest.schemaVersion)}`);
  }
  if (manifest.invocationVersion !== 1) {
    throw new HubError("HUB_SOURCE_INVALID", `不支援的 invocationVersion：${String(manifest.invocationVersion)}`);
  }
  if (typeof manifest.toolId !== "string" || !ID_TOKEN_RE.test(manifest.toolId)) {
    throw new HubError("HUB_SOURCE_INVALID", `manifest.toolId 無效：${String(manifest.toolId)}`);
  }
  if (typeof manifest.version !== "string" || !SEMVER_RE.test(manifest.version)) {
    throw new HubError("HUB_SOURCE_INVALID", `manifest.version 無效：${String(manifest.version)}`);
  }
  if (
    !Array.isArray(manifest.commandPrefix) ||
    manifest.commandPrefix.length === 0 ||
    !manifest.commandPrefix.every((t) => typeof t === "string" && ID_TOKEN_RE.test(t))
  ) {
    throw new HubError("HUB_SOURCE_INVALID", "manifest.commandPrefix 無效");
  }
  if (manifest.kind !== "product" && manifest.kind !== "sample") {
    throw new HubError("HUB_SOURCE_INVALID", `manifest.kind 無效：${String(manifest.kind)}`);
  }
  if (manifest.origin !== "first-party" && manifest.origin !== "third-party") {
    throw new HubError("HUB_SOURCE_INVALID", `manifest.origin 無效：${String(manifest.origin)}`);
  }
  if (typeof manifest.description !== "string" || manifest.description.length === 0) {
    throw new HubError("HUB_SOURCE_INVALID", "manifest.description 無效");
  }

  // entrypoint
  if (!isPlainObject(manifest.entrypoint)) {
    throw new HubError("HUB_SOURCE_INVALID", "manifest.entrypoint 必須為物件");
  }
  assertAllowedKeys(manifest.entrypoint, new Set(["runtime", "file", "args"]), "manifest.entrypoint");
  if (manifest.entrypoint.runtime !== "node" && manifest.entrypoint.runtime !== "native") {
    throw new HubError("HUB_UNSUPPORTED", `不支援的 entrypoint.runtime：${String(manifest.entrypoint.runtime)}`);
  }
  if (!isValidRelativePosixPath(manifest.entrypoint.file)) {
    throw new HubError("HUB_SOURCE_INVALID", `manifest.entrypoint.file 無效：${String(manifest.entrypoint.file)}`);
  }
  if (!Array.isArray(manifest.entrypoint.args) || !manifest.entrypoint.args.every((a) => typeof a === "string")) {
    throw new HubError("HUB_SOURCE_INVALID", "manifest.entrypoint.args 必須為字串陣列");
  }

  // operations
  if (!Array.isArray(manifest.operations) || manifest.operations.length < 3) {
    throw new HubError("HUB_SOURCE_INVALID", "manifest.operations 至少須包含 install、configure、run");
  }
  const opSet = new Set();
  for (const op of manifest.operations) {
    if (typeof op !== "string" || op.length === 0 || opSet.has(op)) {
      throw new HubError("HUB_SOURCE_INVALID", `manifest.operations 包含無效或重複項目：${String(op)}`);
    }
    opSet.add(op);
  }
  for (const reqOp of REQUIRED_OPERATIONS) {
    if (!opSet.has(reqOp)) {
      throw new HubError("HUB_SOURCE_INVALID", `manifest.operations 缺少必要操作：${reqOp}`);
    }
  }

  // runtimeRequirements
  if (!isPlainObject(manifest.runtimeRequirements)) {
    throw new HubError("HUB_SOURCE_INVALID", "manifest.runtimeRequirements 必須為物件");
  }
  assertAllowedKeys(manifest.runtimeRequirements, new Set(["node"]), "manifest.runtimeRequirements");
  if (manifest.runtimeRequirements.node !== undefined) {
    if (
      !Array.isArray(manifest.runtimeRequirements.node) ||
      manifest.runtimeRequirements.node.length === 0 ||
      !manifest.runtimeRequirements.node.every((m) => typeof m === "string" && /^[1-9]\d*$/.test(m))
    ) {
      throw new HubError("HUB_SOURCE_INVALID", "manifest.runtimeRequirements.node 無效");
    }
  }

  // platforms
  if (
    !Array.isArray(manifest.platforms) ||
    manifest.platforms.length === 0 ||
    !manifest.platforms.every((p) => SUPPORTED_PLATFORMS.has(p))
  ) {
    throw new HubError("HUB_SOURCE_INVALID", "manifest.platforms 無效");
  }

  // requires
  if (manifest.requires !== undefined) {
    if (!isPlainObject(manifest.requires) || !Array.isArray(manifest.requires.tools)) {
      throw new HubError("HUB_SOURCE_INVALID", "manifest.requires.tools 必須為陣列");
    }
    assertAllowedKeys(manifest.requires, new Set(["tools"]), "manifest.requires");
  }

  // secrets
  if (manifest.secrets !== undefined) {
    if (
      !isPlainObject(manifest.secrets) ||
      !Array.isArray(manifest.secrets.transport) ||
      !manifest.secrets.transport.every((t) => SECRET_TRANSPORTS.has(t))
    ) {
      throw new HubError("HUB_SOURCE_INVALID", "manifest.secrets.transport 無效");
    }
    assertAllowedKeys(manifest.secrets, new Set(["transport"]), "manifest.secrets");
  }

  // capabilities
  if (manifest.capabilities !== undefined) {
    if (!isPlainObject(manifest.capabilities)) {
      throw new HubError("HUB_SOURCE_INVALID", "manifest.capabilities 必須為物件");
    }
    assertAllowedKeys(
      manifest.capabilities,
      new Set(["statusJson", "dependencyPlan", "nonInteractive"]),
      "manifest.capabilities",
    );
    if (manifest.capabilities.statusJson !== undefined && manifest.capabilities.statusJson !== 1) {
      throw new HubError("HUB_SOURCE_INVALID", "manifest.capabilities.statusJson 僅支援 1");
    }
    if (manifest.capabilities.dependencyPlan !== undefined && manifest.capabilities.dependencyPlan !== 1) {
      throw new HubError("HUB_SOURCE_INVALID", "manifest.capabilities.dependencyPlan 僅支援 1");
    }
    if (
      manifest.capabilities.nonInteractive !== undefined &&
      typeof manifest.capabilities.nonInteractive !== "boolean"
    ) {
      throw new HubError("HUB_SOURCE_INVALID", "manifest.capabilities.nonInteractive 必須為布林");
    }
  }

  if (manifest.toolMetadata !== undefined && !isPlainObject(manifest.toolMetadata)) {
    throw new HubError("HUB_SOURCE_INVALID", "manifest.toolMetadata 必須為物件");
  }

  return manifest;
}

export function loadAndVerifyEntryManifest(entryRoot, descriptor) {
  const manifestRel = descriptor.source.manifestPath;
  const manifestAbs = assertExistingFileInsideRoot(entryRoot, manifestRel);
  const raw = fs.readFileSync(manifestAbs, "utf8");
  const parsed = parseStrictJson(raw, {
    maxBytes: MAX_JSON_FILE_BYTES,
    label: manifestRel,
  });
  const manifest = validateManifestObject(parsed);

  // 與 catalog descriptor 一致性檢查
  if (manifest.toolId !== descriptor.toolId) {
    throw new HubError(
      "HUB_SOURCE_INVALID",
      `manifest toolId (${manifest.toolId}) 與 catalog (${descriptor.toolId}) 不一致`,
    );
  }
  if (manifest.version !== descriptor.entryVersion) {
    throw new HubError(
      "HUB_SOURCE_INVALID",
      `manifest version (${manifest.version}) 與 catalog (${descriptor.entryVersion}) 不一致`,
    );
  }
  if (manifest.invocationVersion !== descriptor.invocationVersion) {
    throw new HubError("HUB_SOURCE_INVALID", "manifest invocationVersion 與 catalog 不一致");
  }
  if (manifest.kind !== descriptor.kind) {
    throw new HubError(
      "HUB_SOURCE_INVALID",
      `manifest kind (${manifest.kind}) 與 catalog (${descriptor.kind}) 不一致`,
    );
  }
  if (manifest.origin !== descriptor.origin) {
    throw new HubError(
      "HUB_SOURCE_INVALID",
      `manifest origin (${manifest.origin}) 與 catalog (${descriptor.origin}) 不一致（manifest 不得自行變更信任分類）`,
    );
  }
  if (
    manifest.commandPrefix.length !== descriptor.commandPrefix.length ||
    manifest.commandPrefix.some((t, i) => t !== descriptor.commandPrefix[i])
  ) {
    throw new HubError("HUB_SOURCE_INVALID", "manifest commandPrefix 與 catalog 不一致");
  }

  // 驗證 entrypoint 檔案存在且 realpath 在 entryRoot 內
  assertExistingFileInsideRoot(entryRoot, manifest.entrypoint.file);

  return manifest;
}
