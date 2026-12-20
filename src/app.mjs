import fs from "node:fs";
import path from "node:path";
import { EXIT_CODES, HubError, formatHubSuccessJson, writeHubError } from "./contracts/output.mjs";
import { DEFAULT_CATALOG_PATH, HUB_PACKAGE_ROOT, loadEmbeddedCatalog } from "./catalog/load.mjs";
import { parseArgv } from "./routing/parse.mjs";
import { resolveHubHome } from "./storage/home.mjs";
import { createConfigStore } from "./storage/config.mjs";
import { createConsentStore } from "./storage/trust.mjs";
import { runGroupHelpCommand, runHelpCommand } from "./commands/help.mjs";
import { runListCommand } from "./commands/list.mjs";
import { runInfoCommand } from "./commands/info.mjs";
import { runWhichCommand } from "./commands/which.mjs";
import { runConfigCommand } from "./commands/config.mjs";
import { runStatusCommand } from "./commands/status.mjs";
import { runDoctorCommand } from "./commands/doctor.mjs";
import { runCacheCleanCommand } from "./commands/cache.mjs";
import { runToolInvocationCommand } from "./commands/lifecycle.mjs";
import { runSelfUninstallCommand, runSelfUpdateCommand } from "./commands/self.mjs";

export function readHubPackageVersion(packageRoot = HUB_PACKAGE_ROOT) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, "package.json"), "utf8"));
    return pkg.version || "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function extractEarlyFlags(argv) {
  let devWorkspace;
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok === "--") break;
    if (tok === "--json") {
      json = true;
      continue;
    }
    if (tok === "--dev-workspace") {
      if (i + 1 < argv.length) {
        devWorkspace = argv[i + 1];
        i += 1;
      }
      continue;
    }
    if (tok === "--accept-source" || tok === "--entry-version" || tok === "--home") {
      i += 1;
      continue;
    }
    if (!tok.startsWith("-")) break;
  }
  return { devWorkspace, json };
}

export async function runHubApp(
  argv,
  {
    io = { stdin: process.stdin, stdout: process.stdout, stderr: process.stderr, env: process.env },
    catalogPath = DEFAULT_CATALOG_PATH,
    hubPackageRoot = HUB_PACKAGE_ROOT,
    registryUrl,
    tlsOptions,
  } = {},
) {
  const hubVersion = readHubPackageVersion(hubPackageRoot);
  const early = extractEarlyFlags(argv);
  let parsedCommandName = "hub";
  let isJson = early.json;

  try {
    const { catalog, trie } = loadEmbeddedCatalog({
      catalogPath,
      devWorkspace: early.devWorkspace,
    });

    const parsed = parseArgv(argv, trie);
    isJson = Boolean(parsed.globals?.json);
    parsedCommandName = parsed.kind === "delegate" ? "delegate" : parsed.command;

    if (parsed.kind === "hub" && parsed.command === "version") {
      if (isJson) {
        io.stdout.write(`${formatHubSuccessJson("version", { version: hubVersion })}\n`);
      } else {
        io.stdout.write(`${hubVersion}\n`);
      }
      return EXIT_CODES.OK;
    }

    if (parsed.kind === "hub" && parsed.command === "help") {
      return runHelpCommand({ parsed, catalog, trie, hubVersion, io });
    }

    if (parsed.kind === "hub" && parsed.command === "group-help") {
      return runGroupHelpCommand({ parsed, io });
    }

    const home = resolveHubHome({
      homeArg: parsed.globals.home,
      env: io.env || process.env,
    });
    const configStore = createConfigStore({ env: io.env || process.env });
    if (parsed.kind === "hub" && parsed.command === "config") {
      return runConfigCommand({ parsed, configStore, io });
    }
    const hubConfig = configStore.read();
    const consentStore = createConsentStore(home.receiptsFile);
    const devWorkspace = parsed.globals.devWorkspace;

    if (parsed.kind === "delegate") {
      return await runToolInvocationCommand({
        parsed,
        home,
        hubConfig,
        consentStore,
        hubPackageRoot,
        devWorkspace,
        io,
        tlsOptions,
      });
    }

    switch (parsed.command) {
      case "list":
        return await runListCommand({
          parsed,
          catalog,
          home,
          hubConfig,
          consentStore,
          devWorkspace,
          io,
        });
      case "info":
        return runInfoCommand({ parsed, home, devWorkspace, io });
      case "which":
        return runWhichCommand({ parsed, home, hubConfig, devWorkspace, io });
      case "status":
        return await runStatusCommand({
          parsed,
          catalog,
          home,
          hubConfig,
          consentStore,
          devWorkspace,
          io,
        });
      case "doctor":
        return runDoctorCommand({
          parsed,
          catalog,
          home,
          hubConfig,
          hubPackageRoot,
          hubVersion,
          io,
        });
      case "cache-clean":
        return await runCacheCleanCommand({ parsed, home, io });
      case "install":
      case "upgrade":
      case "uninstall":
        return await runToolInvocationCommand({
          parsed,
          home,
          hubConfig,
          consentStore,
          hubPackageRoot,
          devWorkspace,
          io,
          tlsOptions,
        });
      case "self-update":
        return await runSelfUpdateCommand({
          parsed,
          home,
          hubConfig,
          hubPackageRoot,
          hubVersion,
          io,
          registryUrl,
          tlsOptions,
        });
      case "self-uninstall":
        return await runSelfUninstallCommand({
          parsed,
          home,
          hubConfig,
          hubPackageRoot,
          hubVersion,
          io,
        });
      default:
        throw new HubError("HUB_UNSUPPORTED", `尚未支援的指令：${parsed.command}`);
    }
  } catch (err) {
    const exitCode = err instanceof HubError ? err.exitCode : EXIT_CODES.HUB_INTERNAL;
    writeHubError(io, parsedCommandName, err, { json: isJson });
    return exitCode;
  }
}
