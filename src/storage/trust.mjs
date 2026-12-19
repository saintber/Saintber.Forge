import fs from "node:fs";
import { HubError } from "../contracts/output.mjs";
import { isPlainObject, parseStrictJson } from "../contracts/schema.mjs";
import { CONSENT_PROMPT_VERSION } from "../catalog/trust-tuple.mjs";
import { atomicWriteJsonFile } from "./atomic.mjs";

export function createConsentStore(receiptsFile) {
  function readAll() {
    if (!fs.existsSync(receiptsFile)) {
      return { schemaVersion: 1, receipts: {} };
    }
    const raw = fs.readFileSync(receiptsFile, "utf8");
    const parsed = parseStrictJson(raw, { label: "trust/receipts.json" });
    if (!isPlainObject(parsed) || parsed.schemaVersion !== 1 || !isPlainObject(parsed.receipts)) {
      throw new HubError("HUB_SOURCE_INVALID", "trust/receipts.json 格式無效");
    }
    return parsed;
  }

  function hasConsent(tupleToken) {
    const data = readAll();
    const rec = data.receipts[tupleToken];
    return Boolean(rec && rec.promptVersion === CONSENT_PROMPT_VERSION);
  }

  function recordConsent({ tupleToken, tuple, method }) {
    const data = readAll();
    data.receipts[tupleToken] = {
      tupleToken,
      tuple,
      acceptedAt: new Date().toISOString(),
      method,
      promptVersion: CONSENT_PROMPT_VERSION,
    };
    atomicWriteJsonFile(receiptsFile, data);
    return data.receipts[tupleToken];
  }

  function list() {
    return readAll().receipts;
  }

  return {
    path: receiptsFile,
    hasConsent,
    recordConsent,
    list,
  };
}
