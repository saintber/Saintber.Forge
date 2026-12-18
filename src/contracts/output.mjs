export const EXIT_CODES = Object.freeze({
  OK: 0,
  HUB_INTERNAL: 1,
  HUB_USAGE: 2,
  HUB_UNSUPPORTED: 3,
  HUB_CONSENT_REQUIRED: 4,
  HUB_SOURCE_INVALID: 5,
  HUB_IO: 6,
  HUB_BUSY: 7,
  HUB_CANCELLED: 130,
});

export const ERROR_CODE_MAP = Object.freeze({
  HUB_INTERNAL: EXIT_CODES.HUB_INTERNAL,
  HUB_USAGE: EXIT_CODES.HUB_USAGE,
  HUB_UNSUPPORTED: EXIT_CODES.HUB_UNSUPPORTED,
  HUB_CONSENT_REQUIRED: EXIT_CODES.HUB_CONSENT_REQUIRED,
  HUB_SOURCE_INVALID: EXIT_CODES.HUB_SOURCE_INVALID,
  HUB_IO: EXIT_CODES.HUB_IO,
  HUB_BUSY: EXIT_CODES.HUB_BUSY,
});

export class HubError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "HubError";
    this.code = code;
    this.exitCode = ERROR_CODE_MAP[code] ?? EXIT_CODES.HUB_INTERNAL;
    this.details = details;
  }
}

export function shouldUseColor({ env = process.env, configColor = "auto", json = false, isTTY = false } = {}) {
  if (json) return false;
  if (Object.prototype.hasOwnProperty.call(env, "NO_COLOR")) return false;
  if (configColor === "never") return false;
  return Boolean(isTTY);
}

export function formatHubSuccessJson(command, data) {
  return JSON.stringify({
    schemaVersion: 1,
    source: "hub",
    command,
    ok: true,
    data,
  });
}

export function formatHubErrorJson(command, err) {
  const code = err instanceof HubError ? err.code : "HUB_INTERNAL";
  const message = err instanceof Error ? err.message : String(err);
  const details = err instanceof HubError && err.details ? err.details : {};
  return JSON.stringify({
    schemaVersion: 1,
    source: "hub",
    command: command || "hub",
    ok: false,
    error: {
      code,
      message,
      details,
    },
  });
}

export function writeHubError(io, command, err, { json = false } = {}) {
  if (json) {
    io.stdout.write(`${formatHubErrorJson(command, err)}\n`);
    return;
  }
  const message = err instanceof Error ? err.message : String(err);
  io.stderr.write(`saintber: ${message}\n`);
}
