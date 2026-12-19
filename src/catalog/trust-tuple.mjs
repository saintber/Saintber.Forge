import crypto from "node:crypto";
import { canonicalJson } from "../contracts/plan.mjs";
import { normalizeIntegrity } from "../security/integrity.mjs";

export const CONSENT_PROMPT_VERSION = 1;

function canonicalizeUrl(raw) {
  const u = new URL(raw);
  return u.toString();
}

/**
 * 計算精確來源 Tuple 與其 SHA-256 token（§6.4）。
 */
export function buildTrustTupleObject(descriptor) {
  const base = {
    toolId: descriptor.toolId,
    origin: descriptor.origin,
    publisher: descriptor.publisher,
    commandPrefix: [...descriptor.commandPrefix],
    entryVersion: descriptor.entryVersion,
    sourceType: descriptor.source.type,
    manifestPath: descriptor.source.manifestPath,
    invocationVersion: descriptor.invocationVersion,
  };

  if (descriptor.source.type === "bundled") {
    return {
      ...base,
      asset: descriptor.source.asset,
      integrity: normalizeIntegrity(descriptor.source.integrity),
    };
  }
  if (descriptor.source.type === "release") {
    return {
      ...base,
      canonicalUrl: canonicalizeUrl(descriptor.source.url),
      integrity: normalizeIntegrity(descriptor.source.integrity),
    };
  }
  if (descriptor.source.type === "git") {
    const out = {
      ...base,
      repo: canonicalizeUrl(descriptor.source.repo),
      commit: descriptor.source.commit,
      entryRoot: descriptor.source.entryRoot,
      treeIntegrity: normalizeIntegrity(descriptor.source.treeIntegrity),
    };
    if (descriptor.source.prepare) {
      out.prepare = {
        runtime: descriptor.source.prepare.runtime,
        file: descriptor.source.prepare.file,
        args: [...descriptor.source.prepare.args],
      };
    }
    return out;
  }
  if (descriptor.source.type === "local-dev") {
    return {
      ...base,
      workspaceProjectId: descriptor.source.workspaceProjectId,
    };
  }
  return base;
}

export function computeTrustTuple(descriptor) {
  const tuple = buildTrustTupleObject(descriptor);
  const serialized = canonicalJson(tuple);
  const token = crypto.createHash("sha256").update(serialized, "utf8").digest("hex");
  return { tuple, serialized, token };
}
