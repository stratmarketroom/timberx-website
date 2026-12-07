#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const supportedSources = ["facebook", "instagram", "linkedin"];
const sourceCodes = {
  facebook: "fb",
  instagram: "ig",
  linkedin: "li",
};
const publicSiteUrl = "https://timberx.com.ua";
const registryPath = resolve(dirname(fileURLToPath(import.meta.url)), "../config/utm-redirects.json");
const valueArguments = new Set(["url", "path", "source", "medium", "campaign", "content", "term", "code"]);

function printHelp() {
  console.log(`
Generate and register short TimberX links with consistent UTM parameters.

Usage:
  npm run utm -- --source <platform|all> --campaign <name> [options]

Options:
  --url <url>          Destination URL (default: https://timberx.com.ua/)
  --path <path>        Destination path when --url is omitted
  --source <source>    facebook, instagram, linkedin, or all
  --medium <medium>    UTM medium (default: organic_social)
  --campaign <name>    Campaign name (required)
  --content <value>    Optional placement or creative identifier
  --term <value>       Optional keyword or audience identifier
  --code <code>        Optional readable short code; platform suffixes are added for --source all
  --dry-run            Preview links without updating the redirect registry
  --help               Show this help

Example:
  npm run utm -- --path /modulni-budynky/ --source all --campaign spring_2027 --content bio --code spring27

New short links become active after the updated registry is deployed.
`);
}

function parseArgs(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === "--help" || token === "-h" || token === "--dry-run") {
      args[token === "--dry-run" ? "dryRun" : "help"] = true;
      continue;
    }

    if (!token.startsWith("--")) {
      throw new Error(`Unknown argument: ${token}`);
    }

    const key = token.slice(2);

    if (!valueArguments.has(key)) {
      throw new Error(`Unknown option: --${key}`);
    }

    const value = argv[index + 1];

    if (!value || value.startsWith("--")) {
      throw new Error(`Missing value for --${key}`);
    }

    args[key] = value;
    index += 1;
  }

  return args;
}

function destinationUrl(args) {
  if (args.url && args.path) {
    throw new Error("Use either --url or --path, not both.");
  }

  if (args.url) {
    return new URL(args.url);
  }

  return new URL(args.path ?? "/", "https://timberx.com.ua");
}

function buildUrl(baseUrl, source, args) {
  const url = new URL(baseUrl);
  const parameters = {
    utm_source: source,
    utm_medium: args.medium ?? "organic_social",
    utm_campaign: args.campaign,
    utm_content: args.content,
    utm_term: args.term,
  };

  for (const [key, value] of Object.entries(parameters)) {
    if (value) {
      url.searchParams.set(key, value);
    } else {
      url.searchParams.delete(key);
    }
  }

  return url.toString();
}

function redirectDestination(longUrl) {
  const url = new URL(longUrl);

  if (url.hostname === "timberx.com.ua" || url.hostname === "www.timberx.com.ua") {
    return `${url.pathname}${url.search}${url.hash}`;
  }

  return url.toString();
}

function validateCode(code) {
  if (!/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(code)) {
    throw new Error("--code must use 1-32 lowercase letters, numbers, or internal hyphens.");
  }
}

function automaticSource(destination, registry) {
  const existing = registry.find((redirect) => redirect.destination === destination);

  if (existing) {
    return existing.source;
  }

  const hash = createHash("sha256").update(destination).digest("hex");

  for (let length = 6; length <= 12; length += 1) {
    const source = `/s/${hash.slice(0, length)}`;
    const collision = registry.find((redirect) => redirect.source === source);

    if (!collision || collision.destination === destination) {
      return source;
    }
  }

  throw new Error("Could not generate a unique short code. Use --code to choose one.");
}

function requestedSource(args, source, sourceCount) {
  if (!args.code) {
    return null;
  }

  const code = args.code.toLowerCase();
  validateCode(code);
  const finalCode = sourceCount > 1 ? `${code}-${sourceCodes[source]}` : code;
  validateCode(finalCode);
  return `/s/${finalCode}`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  if (!args.source || !args.campaign) {
    throw new Error("--source and --campaign are required. Run with --help for an example.");
  }

  if (args.source !== "all" && !supportedSources.includes(args.source)) {
    throw new Error(`Unsupported source: ${args.source}. Use ${supportedSources.join(", ")}, or all.`);
  }

  const baseUrl = destinationUrl(args);
  const sources = args.source === "all" ? supportedSources : [args.source];
  const registry = JSON.parse(await readFile(registryPath, "utf8"));
  let changed = false;

  for (const source of sources) {
    const longUrl = buildUrl(baseUrl, source, args);
    const destination = redirectDestination(longUrl);
    const shortSource = requestedSource(args, source, sources.length) ?? automaticSource(destination, registry);
    const existing = registry.find((redirect) => redirect.source === shortSource);

    if (existing && existing.destination !== destination) {
      throw new Error(`${shortSource} already points to another destination. Choose a different --code.`);
    }

    if (!existing) {
      registry.push({ source: shortSource, destination });
      changed = true;
    }

    console.log(`${source}: ${publicSiteUrl}${shortSource}`);
    console.log(`  -> ${longUrl}`);
  }

  if (changed && !args.dryRun) {
    const temporaryRegistryPath = `${registryPath}.tmp`;
    await writeFile(temporaryRegistryPath, `${JSON.stringify(registry, null, 2)}\n`, "utf8");
    await rename(temporaryRegistryPath, registryPath);
    console.log(`Registered in ${registryPath}`);
    console.log("Deploy the registry update before sharing new short links.");
  } else if (changed) {
    console.log("Dry run: the redirect registry was not changed.");
  } else {
    console.log("All links were already registered.");
  }
}

main().catch((error) => {
  console.error(`UTM generator error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
