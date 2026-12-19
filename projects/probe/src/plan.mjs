import { PROBE_VERSION, canonicalJson, sha256Hex } from "./state.mjs";

export const DEFAULT_PLAN_TTL_MS = 10 * 60 * 1000;

export function computePreconditionsDigest({ operation, dataDir, markerStatus, currentVersion }) {
  return sha256Hex(
    canonicalJson({
      operation,
      dataDir,
      markerStatus,
      currentVersion: currentVersion ?? null,
    }),
  );
}

export function computePlanDigest(planWithoutDigest) {
  const { planDigest: _ignored, ...rest } = planWithoutDigest;
  return sha256Hex(canonicalJson(rest));
}

export function buildProbePlan({
  operation,
  dataDir,
  markerState,
  now = new Date(),
  ttlMs = DEFAULT_PLAN_TTL_MS,
}) {
  if (operation !== "install" && operation !== "update") {
    throw Object.assign(new Error(`不支援的計畫操作：${operation}`), { exitCode: 2 });
  }
  const currentVersion = markerState.status === "valid" ? markerState.marker.version : null;
  const preconditionsDigest = computePreconditionsDigest({
    operation,
    dataDir,
    markerStatus: markerState.status,
    currentVersion,
  });

  const steps = [];
  if (operation === "install") {
    if (markerState.status === "valid") {
      steps.push({
        id: "noop-already-installed",
        summary: `probe 已初始化（版本 ${currentVersion}），不重設設定`,
        scope: "tool",
        reversible: true,
        requiresSeparateApproval: false,
      });
    } else {
      steps.push({
        id: "write-marker",
        summary: `於資料目錄建立 probe ${PROBE_VERSION} 初始化 marker`,
        scope: "tool",
        reversible: true,
        requiresSeparateApproval: false,
      });
    }
  } else {
    steps.push({
      id: "update-marker",
      summary: `更新 probe marker 版本至 ${PROBE_VERSION}（保留既有設定）`,
      scope: "tool",
      reversible: true,
      requiresSeparateApproval: false,
    });
  }

  const expiresAt = new Date(now.getTime() + ttlMs).toISOString();
  const basePlan = {
    schemaVersion: 1,
    toolId: "probe",
    toolVersion: PROBE_VERSION,
    operation,
    targetSummary:
      operation === "install"
        ? `初始化 probe ${PROBE_VERSION} 資料目錄`
        : `更新 probe marker 至 ${PROBE_VERSION}`,
    steps,
    preconditionsDigest,
    expiresAt,
  };
  return {
    ...basePlan,
    planDigest: computePlanDigest(basePlan),
  };
}

export function validatePlanForApply({
  plan,
  expectedOperation,
  currentPreconditionsDigest,
  approvePlanToken,
  approveSystemPlanToken,
  now = new Date(),
}) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
    return { ok: false, exitCode: 2, error: "計畫格式無效" };
  }
  if (plan.schemaVersion !== 1 || plan.toolId !== "probe") {
    return { ok: false, exitCode: 2, error: "計畫 schemaVersion 或 toolId 不相符" };
  }
  if (plan.operation !== expectedOperation) {
    return { ok: false, exitCode: 2, error: `計畫操作不符：預期 ${expectedOperation}，收到 ${plan.operation}` };
  }
  if (plan.toolVersion !== PROBE_VERSION) {
    return { ok: false, exitCode: 2, error: `計畫版本不符：預期 ${PROBE_VERSION}，收到 ${plan.toolVersion}` };
  }
  if (!Array.isArray(plan.steps)) {
    return { ok: false, exitCode: 2, error: "計畫 steps 必須為陣列" };
  }
  const recomputedDigest = computePlanDigest(plan);
  if (plan.planDigest !== recomputedDigest) {
    return { ok: false, exitCode: 2, error: "planDigest 驗證失敗" };
  }
  const expiresMs = Date.parse(plan.expiresAt);
  if (!Number.isFinite(expiresMs) || expiresMs <= now.getTime()) {
    return { ok: false, exitCode: 2, error: "計畫已過期，請重新產生計畫" };
  }
  if (plan.preconditionsDigest !== currentPreconditionsDigest) {
    return { ok: false, exitCode: 2, error: "前提條件已變更，請重新產生計畫" };
  }
  if (approvePlanToken !== plan.planDigest) {
    return { ok: false, exitCode: 4, error: "缺少或無效的 --approve-plan 授權摘要" };
  }
  const hasSystemStep = plan.steps.some(
    (s) => s && (s.scope === "system" || s.requiresSeparateApproval === true),
  );
  if (hasSystemStep && approveSystemPlanToken !== plan.planDigest) {
    return { ok: false, exitCode: 4, error: "包含系統步驟，必須提供精確的 --approve-system-plan 授權摘要" };
  }
  return { ok: true };
}
