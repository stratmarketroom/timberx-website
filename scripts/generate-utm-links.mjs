#!/usr/bin/env node

const supportedSources = ["facebook", "instagram", "linkedin"];

function printHelp() {
  console.log(`
Generate TimberX links with consistent UTM parameters.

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
  --help               Show this help

Example:
  npm run utm -- --path /modulni-budynky/ --source all --campaign spring_2027 --content bio
`);
}

function parseArgs(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === "--help" || token === "-h") {
      args.help = true;
      continue;
    }

    if (!token.startsWith("--")) {
      throw new Error(`Unknown argument: ${token}`);
    }

    const key = token.slice(2);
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

try {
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

  for (const source of sources) {
    console.log(`${source}: ${buildUrl(baseUrl, source, args)}`);
  }
} catch (error) {
  console.error(`UTM generator error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
