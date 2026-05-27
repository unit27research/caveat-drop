import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeCaveatDrop, type AnalysisResult, type ReviewRow } from "./caveat-drop.js";

interface CliArgs {
  claimsPath: string;
  caveatsPath: string;
  outputPath: string;
}

export function main(argv = process.argv.slice(2)): void {
  const args = parseArgs(argv);
  const claims = readFileSync(args.claimsPath, "utf8");
  const caveats = readFileSync(args.caveatsPath, "utf8");
  const result = analyzeCaveatDrop(claims, caveats);
  writeFileSync(args.outputPath, renderReport(result), "utf8");
}

export function parseArgs(argv: string[]): CliArgs {
  const [claimsPath, ...rest] = argv;
  if (!claimsPath || rest.includes("--help") || rest.includes("-h")) {
    throw usageError();
  }

  const args: CliArgs = {
    claimsPath,
    caveatsPath: "",
    outputPath: "",
  };

  for (let index = 0; index < rest.length; index += 1) {
    const key = rest[index];
    if (key === "--review-only") {
      continue;
    }
    const value = rest[index + 1];
    if (!value) {
      throw usageError();
    }
    if (key === "--caveats") {
      args.caveatsPath = value;
      index += 1;
    } else if (key === "--output") {
      args.outputPath = value;
      index += 1;
    } else {
      throw usageError();
    }
  }

  if (!args.caveatsPath || !args.outputPath) {
    throw usageError();
  }

  return args;
}

export function runCli(argv = process.argv.slice(2)): void {
  try {
    main(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(error.message);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

export function renderReport(result: AnalysisResult): string {
  const lines = [
    "# Caveat Drop Review",
    "",
    "This is a review-only report for human judgment. It does not rewrite the source document.",
    "",
    "## Input Health",
    "",
    `- Claims extracted: ${result.claims.length}`,
    `- Caveat notes parsed: ${result.caveatNotes.length}`,
    ...(result.claims.length ? [] : ["- No claims were extracted from the input document."]),
    ...(result.caveatNotes.length ? [] : ["- No structured caveat notes were provided."]),
    ...(result.inputHealth.length ? result.inputHealth.map((issue) => `- ${issue}`) : ["- No caveat-note health issues detected."]),
    "",
    "## Claim Review",
    "",
    "| source line | claim | matched caveat note | match basis | evidence strength | scope supported | dropped caveats | unsupported scope | risk flags | bounded wording | next verification step |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...result.reviews.map(renderRow),
    "",
    "## Boundary Note",
    "",
    "Caveat Drop is a heuristic review aid. It is not a verifier, fact-checker, fraud detector, compliance system, certification system, medical/legal/safety tool, or truth oracle.",
    "",
  ];
  return `${lines.join("\n")}\n`;
}

function renderRow(row: ReviewRow): string {
  return [
    row.sourceLine.toString(),
    row.claim,
    row.matchedCaveatNote,
    row.matchBasis,
    row.evidenceStrength,
    row.scopeSupported,
    row.droppedCaveats,
    row.unsupportedScope,
    row.riskFlags,
    row.boundedWording,
    row.nextVerificationStep,
  ]
    .map(markdownCell)
    .join(" | ")
    .replace(/^/, "| ")
    .replace(/$/, " |");
}

function markdownCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ").trim();
}

class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

function usageError(): UsageError {
  return new UsageError(
    ["Usage:", "  node dist/src/cli.js claims.md --caveats caveats.md --output review.md --review-only"].join("\n"),
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  runCli();
}
