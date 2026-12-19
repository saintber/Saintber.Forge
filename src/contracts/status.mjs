import { isPlainObject } from "./schema.mjs";

export const VALID_STATUS_STATES = new Set(["installed", "not-installed", "unknown"]);

export function validateToolStatusJson(obj) {
  if (!isPlainObject(obj)) {
    return { ok: false, reason: "status JSON 不是物件" };
  }
  if (obj.schemaVersion !== 1) {
    return { ok: false, reason: "status JSON schemaVersion 必須為 1" };
  }
  if (!VALID_STATUS_STATES.has(obj.state)) {
    return { ok: false, reason: `status JSON state 無效：${String(obj.state)}` };
  }
  if (obj.version !== undefined && typeof obj.version !== "string") {
    return { ok: false, reason: "status JSON version 必須為字串" };
  }
  if (obj.reason !== undefined && typeof obj.reason !== "string") {
    return { ok: false, reason: "status JSON reason 必須為字串" };
  }
  return {
    ok: true,
    value: {
      schemaVersion: 1,
      state: obj.state,
      ...(obj.version !== undefined ? { version: obj.version } : {}),
      ...(obj.reason !== undefined ? { reason: obj.reason } : {}),
    },
  };
}
