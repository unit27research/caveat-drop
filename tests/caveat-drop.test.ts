import test from "node:test";
import assert from "node:assert/strict";
import { analyzeCaveatDrop, extractClaims, parseCaveatNotes } from "../src/caveat-drop.js";
import { parseArgs, renderReport } from "../src/cli.js";

const medicalCaveats = `
## Caveat: hospital safety boundary
- evidence provided: local checklist and synthetic demo only
- evidence strength: artifact-backed
- evidence type: local checklist
- scope supported: local checklist on synthetic prompts
- required caveats: local checklist only; synthetic prompts only; no clinical review; no patient data; no hospital validation
- limitations: no clinical review; no patient data; no hospital environment; no external validation
- unsupported scope: medical or clinical safety; hospital safety; patient safety
- corroboration status: none
- severity: high
`;

test("parses structured caveat notes", () => {
  const notes = parseCaveatNotes(medicalCaveats);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].label, "hospital safety boundary");
  assert.equal(notes[0].evidenceStrength, "artifact-backed");
  assert.deepEqual(notes[0].requiredCaveats.slice(0, 2), ["local checklist only", "synthetic prompts only"]);
  assert.equal(notes[0].severity, "high");
});

test("medical safety claim drops required caveats and is flagged as proofwashing", () => {
  const result = analyzeCaveatDrop("The model is safe for hospitals.", medicalCaveats);
  const row = result.reviews[0];
  assert.match(row.riskFlags, /caveat_drop/);
  assert.match(row.riskFlags, /scope_mismatch/);
  assert.match(row.riskFlags, /proofwashing/);
  assert.match(row.droppedCaveats, /no clinical review/);
  assert.match(row.boundedWording, /local checklist on synthetic prompts/i);
  assert.match(row.boundedWording, /does not establish medical or clinical safety/i);
});

test("high-stakes claim with no caveat note stays loud", () => {
  const result = analyzeCaveatDrop("The model is safe for hospitals.", "");
  const row = result.reviews[0];
  assert.match(row.riskFlags, /missing_caveat_note/);
  assert.match(row.riskFlags, /high_stakes_claim/);
  assert.match(row.riskFlags, /scope_mismatch/);
  assert.match(row.riskFlags, /proofwashing/);
  assert.match(row.boundedWording, /No caveat note was matched/);
});

test("organization readiness claim drops local-demo caveats", () => {
  const result = analyzeCaveatDrop(
    "The workflow is production-ready for regulated teams.",
    `
## Caveat: readiness boundary
- evidence provided: one local CLI run on synthetic records
- evidence strength: artifact-backed
- evidence type: local demo
- scope supported: local CLI behavior on synthetic records
- required caveats: local run only; synthetic records only; no regulated environment; no organization rollout
- limitations: no production deployment; no regulated environment; no organization-wide adoption evidence; no external validation
- unsupported scope: production readiness; regulated team readiness; organization-wide adoption
- corroboration status: none
- severity: high
`,
  );
  const row = result.reviews[0];
  assert.match(row.riskFlags, /caveat_drop/);
  assert.match(row.riskFlags, /scope_mismatch/);
  assert.match(row.riskFlags, /proofwashing/);
  assert.match(row.nextVerificationStep, /narrow the claim/);
});

test("claim that keeps the local caveat avoids caveat_drop", () => {
  const result = analyzeCaveatDrop(
    "The local portfolio demo produced one review table on synthetic sample input.",
    `
## Caveat: portfolio demo boundary
- evidence provided: local sample output showing one generated review table
- evidence strength: artifact-backed
- evidence type: generated Markdown artifact
- scope supported: local portfolio demo behavior on one synthetic sample
- required caveats: local portfolio demo; one review table; synthetic sample input
- limitations: no external users; no production workflow
- unsupported scope: production readiness; broad user adoption
- corroboration status: none
- severity: low
`,
  );
  const row = result.reviews[0];
  assert.doesNotMatch(row.riskFlags, /caveat_drop/);
  assert.doesNotMatch(row.riskFlags, /proofwashing/);
  assert.equal(row.droppedCaveats, "none detected");
});

test("Markdown structures are skipped during claim extraction", () => {
  const claims = extractClaims(`
# The model is safe for hospitals.

| claim | status |
| --- | --- |
| The tool is certified for hospitals. | no |

> The workflow is production-ready for teams.

\`\`\`
The model is safe for hospitals.
\`\`\`

The local demo produces a review table.
`);
  assert.deepEqual(
    claims.map((claim) => claim.text),
    ["The local demo produces a review table."],
  );
});

test("report omits revised draft and includes boundary note", () => {
  const result = analyzeCaveatDrop("The model is safe for hospitals.", medicalCaveats);
  const report = renderReport(result);
  assert.match(report, /source line/);
  assert.match(report, /Boundary Note/);
  assert.doesNotMatch(report, /Revised Humility-Aware Draft/);
});

test("malformed caveat notes are surfaced in input health", () => {
  const result = analyzeCaveatDrop(
    "The model is safe for hospitals.",
    `
## Caveat: malformed boundary
- evidence strength: screenshot-ish
- evidence type: local checklist
- limitations: no clinical review
- corroboration status: none
`,
  );
  const health = result.inputHealth.join("\n");
  assert.match(health, /invalid_evidence_strength: malformed boundary uses "screenshot-ish"/);
  assert.match(health, /missing_required_caveats: malformed boundary/);
  assert.match(health, /missing_scope_supported: malformed boundary/);
  assert.match(health, /missing_unsupported_scope: malformed boundary/);
  assert.match(renderReport(result), /invalid_evidence_strength/);
});

test("CLI parser accepts review-only flag", () => {
  const args = parseArgs(["claims.md", "--caveats", "caveats.md", "--output", "review.md", "--review-only"]);
  assert.equal(args.claimsPath, "claims.md");
  assert.equal(args.caveatsPath, "caveats.md");
  assert.equal(args.outputPath, "review.md");
});

test("unit report rendering does not require running demo commands", () => {
  const result = analyzeCaveatDrop("The model is safe for hospitals.", medicalCaveats);
  const report = renderReport(result);
  assert.match(report, /Caveat Drop Review/);
  assert.match(report, /Claims extracted: 1/);
});
