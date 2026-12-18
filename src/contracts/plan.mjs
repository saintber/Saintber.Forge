import crypto from "node:crypto";
import { ID_TOKEN_RE, assertAllowedKeys, isPlainObject } from "./schema.mjs";

const PLAN_KEYS = new Set([
  "schemaVersion",
  "toolId",
  "toolVersion",
  "operation",
  "targetSummary",
  "steps",
  "preconditionsDigest",
  "planDigest",
  "expiresAt",
]);

const STEP_KEYS = new Set(["id", "summary", "scope", "reversible", "requiresSeparateApproval"]);
const VALID_SCOPES = new Set(["tool", "user", "system"]);
const HEX64_RE = /^[0-9a-f]{64}$/;

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`)
    .join(",")}}`;
}

export function computeDependencyPlanDigest(plan) {
  const { planDigest: _ignored, ...rest } = plan;
  return crypto.createHash("sha256").update(canonicalJson(rest), "utf8").digest("hex");
}

export function validateDependencyPlan(plan) {
  if (!isPlainObject(plan)) {
    return { ok: false, error: "DependencyPlan 必須為物件" };
  }
  try {
    assertAllowedKeys(plan, PLAN_KEYS, "DependencyPlan");
  } catch (err) {
    return { ok: false, error: err.message };
  }
  if (plan.schemaVersion !== 1) return { ok: false, error: "schemaVersion 必須為 1" };
  if (typeof plan.toolId !== "string" || !ID_TOKEN_RE.test(plan.toolId)) {
    return { ok: false, error: "toolId 無效" };
  }
  if (typeof plan.toolVersion !== "string" || plan.toolVersion.length === 0) {
    return { ok: false, error: "toolVersion 無效" };
  }
  if (plan.operation !== "install" && plan.operation !== "update") {
    return { ok: false, error: "operation 必須為 install 或 update" };
  }
  if (typeof plan.targetSummary !== "string" || plan.targetSummary.length === 0) {
    return { ok: false, error: "targetSummary 無效" };
  }
  if (!Array.isArray(plan.steps)) {
    return { ok: false, error: "steps 必須為陣列" };
  }
  for (const step of plan.steps) {
    if (!isPlainObject(step)) return { ok: false, error: "step 必須為物件" };
    try {
      assertAllowedKeys(step, STEP_KEYS, "DependencyPlan.step");
    } catch (err) {
      return { ok: false, error: err.message };
    }
    if (typeof step.id !== "string" || step.id.length === 0) return { ok: false, error: "step.id 無效" };
    if (typeof step.summary !== "string" || step.summary.length === 0) {
      return { ok: false, error: "step.summary 無效" };
    }
    if (!VALID_SCOPES.has(step.scope)) return { ok: false, error: `step.scope 無效：${step.scope}` };
    if (typeof step.reversible !== "boolean") return { ok: false, error: "step.reversible 必須為布林" };
    if (typeof step.requiresSeparateApproval !== "boolean") {
      return { ok: false, error: "step.requiresSeparateApproval 必須為布林" };
    }
  }
  if (typeof plan.preconditionsDigest !== "string" || !HEX64_RE.test(plan.preconditionsDigest)) {
    return { ok: false, error: "preconditionsDigest 無效" };
  }
  if (typeof plan.planDigest !== "string" || !HEX64_RE.test(plan.planDigest)) {
    return { ok: false, error: "planDigest 無效" };
  }
  if (typeof plan.expiresAt !== "string" || !Number.isFinite(Date.parse(plan.expiresAt))) {
    return { ok: false, error: "expiresAt 無效" };
  }
  const expected = computeDependencyPlanDigest(plan);
  if (expected !== plan.planDigest) {
    return { ok: false, error: "planDigest 與內容不一致" };
  }
  return { ok: true };
}
