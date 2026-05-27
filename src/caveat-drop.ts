export const EVIDENCE_STRENGTHS = [
  "unsupported",
  "self-attested",
  "artifact-backed",
  "externally corroborated",
  "live-demonstrable",
] as const;

export type EvidenceStrength = (typeof EVIDENCE_STRENGTHS)[number];
export type Severity = "low" | "medium" | "high";

const HIGH_RISK_TERMS = new Set([
  "approved",
  "certified",
  "clinical",
  "compliant",
  "compliance",
  "enterprise",
  "financial",
  "hospital",
  "hospitals",
  "legal",
  "medical",
  "patient",
  "production",
  "regulated",
  "safe",
  "safety",
  "teams",
  "validated",
  "proven",
]);

const WEAK_ARTIFACT_TERMS = [
  "local",
  "toy",
  "demo",
  "synthetic",
  "sample",
  "one run",
  "checklist",
  "screenshot",
  "self-attested",
  "uncorroborated",
];

const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "by",
  "for",
  "from",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "our",
  "the",
  "this",
  "to",
  "we",
  "with",
]);

export interface Claim {
  text: string;
  line: number;
}

export interface CaveatNote {
  label: string;
  evidenceProvided: string;
  evidenceStrength: EvidenceStrength;
  evidenceStrengthRaw: string;
  evidenceStrengthStatus: "valid" | "invalid";
  evidenceType: string;
  scopeSupported: string;
  requiredCaveats: string[];
  limitations: string[];
  unsupportedScope: string[];
  corroborationStatus: string;
  severity: Severity;
}

export interface ReviewRow {
  sourceLine: number;
  claim: string;
  matchedCaveatNote: string;
  matchBasis: string;
  evidenceStrength: string;
  scopeSupported: string;
  droppedCaveats: string;
  unsupportedScope: string;
  riskFlags: string;
  boundedWording: string;
  nextVerificationStep: string;
}

export interface AnalysisResult {
  claims: Claim[];
  caveatNotes: CaveatNote[];
  inputHealth: string[];
  reviews: ReviewRow[];
}

export function analyzeCaveatDrop(claimText: string, caveatText: string): AnalysisResult {
  const claims = extractClaims(claimText);
  const caveatNotes = parseCaveatNotes(caveatText);
  const inputHealth = validateCaveatNotes(caveatNotes);
  const reviews = claims.map((claim, index) => {
    const matched = matchCaveatWithScore(claim.text, caveatNotes);
    const note = matched?.note ?? caveatNotes[index];
    const matchBasis = matched
      ? matched.score <= 1
        ? "weak_keyword_match"
        : "keyword_match"
      : note
        ? "ordered_fallback"
        : "none";
    return reviewClaim(claim, note, matchBasis);
  });

  return { claims, caveatNotes, inputHealth, reviews };
}

export function extractClaims(text: string): Claim[] {
  const claims: Claim[] = [];
  let inFence = false;

  text.split(/\r?\n/).forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const stripped = rawLine.trim();

    if (stripped.startsWith("```") || stripped.startsWith("~~~")) {
      inFence = !inFence;
      return;
    }
    if (inFence || skipMarkdownLine(stripped)) {
      return;
    }

    const content = stripped.replace(/^[-*]\s+/, "");
    for (const sentence of splitSentences(content)) {
      if (looksLikeClaim(sentence)) {
        claims.push({ text: sentence, line: lineNumber });
      }
    }
  });

  return claims;
}

export function parseCaveatNotes(text: string): CaveatNote[] {
  const notes: CaveatNote[] = [];
  let current: Record<string, string> | null = null;

  const flush = () => {
    if (!current) {
      return;
    }
    notes.push(structuredCaveat(current));
    current = null;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const stripped = rawLine.trim();
    if (!stripped) {
      continue;
    }
    if (stripped.toLowerCase().startsWith("## caveat:")) {
      flush();
      current = { label: stripped.split(":", 2)[1].trim() };
      continue;
    }
    if (!current) {
      continue;
    }
    const fieldLine = stripped.replace(/^[-*]\s+/, "");
    if (fieldLine.includes(":")) {
      const [key, ...valueParts] = fieldLine.split(":");
      current[fieldKey(key)] = valueParts.join(":").trim();
    }
  }

  flush();
  return notes;
}

export function reviewClaim(claim: Claim, caveat: CaveatNote | undefined, matchBasis = caveat ? "keyword_match" : "none"): ReviewRow {
  const dropped = caveat ? droppedCaveats(claim.text, caveat) : [];
  const unsupported = caveat ? unsupportedScopesClaimed(claim.text, caveat) : [];
  const flags = riskFlags(claim.text, caveat, dropped, unsupported, matchBasis);

  return {
    sourceLine: claim.line,
    claim: claim.text,
    matchedCaveatNote: caveat?.label ?? "No matching caveat note found.",
    matchBasis,
    evidenceStrength: caveat?.evidenceStrength ?? "unsupported",
    scopeSupported: caveat?.scopeSupported || "not stated",
    droppedCaveats: dropped.length ? dropped.join("; ") : "none detected",
    unsupportedScope: unsupported.length ? unsupported.join("; ") : caveat?.unsupportedScope.join("; ") || "not stated",
    riskFlags: flags.length ? flags.join(", ") : "none",
    boundedWording: boundedWording(claim.text, caveat, dropped, unsupported),
    nextVerificationStep: nextVerificationStep(caveat, dropped, unsupported),
  };
}

function structuredCaveat(fields: Record<string, string>): CaveatNote {
  const normalizedStrength = normalizeStrengthWithStatus(fields.evidenceStrength);
  return {
    label: fields.label ?? "untitled caveat",
    evidenceProvided: fields.evidenceProvided ?? "",
    evidenceStrength: normalizedStrength.strength,
    evidenceStrengthRaw: fields.evidenceStrength ?? "",
    evidenceStrengthStatus: normalizedStrength.status,
    evidenceType: fields.evidenceType ?? "",
    scopeSupported: fields.scopeSupported ?? "",
    requiredCaveats: splitList(fields.requiredCaveats ?? ""),
    limitations: splitList(fields.limitations ?? ""),
    unsupportedScope: splitList(fields.unsupportedScope ?? ""),
    corroborationStatus: fields.corroborationStatus ?? "",
    severity: normalizeSeverity(fields.severity),
  };
}

function matchCaveatWithScore(claim: string, notes: CaveatNote[]): { note: CaveatNote; score: number } | undefined {
  const claimTokens = tokens(claim);
  let bestNote: CaveatNote | undefined;
  let bestScore = 0;

  for (const note of notes) {
    const noteTokens = tokens(
      [
        note.label,
        note.evidenceProvided,
        note.evidenceType,
        note.scopeSupported,
        note.requiredCaveats.join(" "),
        note.limitations.join(" "),
        note.unsupportedScope.join(" "),
      ].join(" "),
    );
    const score = [...claimTokens].filter((token) => noteTokens.has(token)).length;
    if (score > bestScore) {
      bestNote = note;
      bestScore = score;
    }
  }

  return bestNote && bestScore > 0 ? { note: bestNote, score: bestScore } : undefined;
}

function droppedCaveats(claim: string, caveat: CaveatNote): string[] {
  return caveat.requiredCaveats.filter((required) => !containsMeaning(claim, required));
}

function unsupportedScopesClaimed(claim: string, caveat: CaveatNote): string[] {
  const matches = caveat.unsupportedScope.filter((scope) => tokenOverlap(claim, scope) > 0);
  if (/\b(safe|safety)\b/i.test(claim) && /\b(hospital|hospitals|patient|clinical|medical)\b/i.test(claim)) {
    const clinicalScope = caveat.unsupportedScope.find((scope) => /\b(medical|clinical)\b/i.test(scope));
    if (clinicalScope && !matches.includes(clinicalScope)) {
      return [clinicalScope, ...matches];
    }
  }
  return matches;
}

function riskFlags(
  claim: string,
  caveat: CaveatNote | undefined,
  dropped: string[],
  unsupported: string[],
  matchBasis: string,
): string[] {
  const flags = new Set<string>();
  if (!caveat) {
    flags.add("missing_caveat_note");
    if (claimHasHighRiskScope(claim)) {
      flags.add("high_stakes_claim");
      flags.add("scope_mismatch");
    }
    if (claimLooksProofy(claim) || claimHasHighRiskScope(claim)) {
      flags.add("proofwashing");
    }
    return [...flags];
  }
  if (matchBasis === "ordered_fallback") {
    flags.add("low_confidence_match");
  }
  if (matchBasis === "weak_keyword_match") {
    flags.add("weak_keyword_match");
  }
  if (dropped.length > 0) {
    flags.add("caveat_drop");
    flags.add("missing_limitation");
  }
  if (unsupported.length > 0) {
    flags.add("scope_mismatch");
  }
  if (claimHasHighRiskScope(claim)) {
    flags.add("high_stakes_claim");
  }
  if (artifactIsLimited(caveat)) {
    flags.add("limited_artifact");
  }
  if (isUncorroborated(caveat)) {
    flags.add("uncorroborated_evidence");
  }
  if ((dropped.length > 0 || unsupported.length > 0) && (claimLooksProofy(claim) || claimHasHighRiskScope(claim))) {
    flags.add("proofwashing");
  }
  if (caveat.severity === "high") {
    flags.add("high_severity_caveat");
  }
  return [...flags];
}

function boundedWording(claim: string, caveat: CaveatNote | undefined, dropped: string[], unsupported: string[]): string {
  if (!caveat) {
    return "No caveat note was matched for this claim. Do not treat the broader claim as supported until the evidence boundary is declared.";
  }
  if (dropped.length === 0 && unsupported.length === 0) {
    return "No required caveat appears to be missing from this claim. Manual review is still required before publication.";
  }

  const scope = caveat.scopeSupported || caveat.evidenceProvided || "the documented evidence";
  const caveatText = dropped.length ? ` It should keep this boundary visible: ${displayCaveat(dropped)}.` : "";
  const unsupportedText = unsupported.length ? ` This does not establish ${unsupported[0]}.` : "";
  return `${sentenceStart(scope)} is the supported scope.${caveatText}${unsupportedText}`.replace(/\s+/g, " ").trim();
}

function nextVerificationStep(caveat: CaveatNote | undefined, dropped: string[], unsupported: string[]): string {
  if (!caveat) {
    return "Add structured caveat notes before relying on this claim.";
  }
  if (dropped.length === 0 && unsupported.length === 0) {
    return "Confirm the caveat note is current and still represented accurately.";
  }
  if (unsupported.length > 0) {
    return `Either narrow the claim to ${caveat.scopeSupported || "the documented scope"} or provide evidence for ${unsupported[0]}.`;
  }
  return `Restore the missing caveat before publication: ${displayCaveat(dropped)}.`;
}

function skipMarkdownLine(stripped: string): boolean {
  return (
    stripped.length === 0 ||
    stripped.startsWith("#") ||
    stripped.startsWith(">") ||
    stripped.startsWith("|") ||
    /^[-:| ]{3,}$/.test(stripped) ||
    /^[-*]\s*\*\*/.test(stripped)
  );
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function looksLikeClaim(sentence: string): boolean {
  if (sentence.length < 18) {
    return false;
  }
  return /\b(is|are|will|can|does|produce|produces|produced|supports|meets|ready|safe|validated|proven|proves|compliant|certified|approved)\b/i.test(
    sentence,
  );
}

function normalizeStrengthWithStatus(value = ""): { strength: EvidenceStrength; status: "valid" | "invalid" } {
  const normalized = value.trim().toLowerCase();
  if (EVIDENCE_STRENGTHS.includes(normalized as EvidenceStrength)) {
    return { strength: normalized as EvidenceStrength, status: "valid" };
  }
  return { strength: "unsupported", status: value.trim() ? "invalid" : "invalid" };
}

function normalizeSeverity(value = ""): Severity {
  const normalized = value.trim().toLowerCase();
  return normalized === "high" || normalized === "medium" || normalized === "low" ? normalized : "medium";
}

function splitList(value: string): string[] {
  return value
    .split(/[;,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function fieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+([a-z0-9])/g, (_, char: string) => char.toUpperCase());
}

function containsMeaning(text: string, phrase: string): boolean {
  const normalizedText = normalizeForContainment(text);
  const normalizedPhrase = normalizeForContainment(phrase);
  return normalizedPhrase.length > 0 && normalizedText.includes(normalizedPhrase);
}

function normalizeForContainment(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function tokenOverlap(left: string, right: string): number {
  const leftTokens = tokens(left);
  const rightTokens = tokens(right);
  return [...rightTokens].filter((token) => leftTokens.has(token)).length;
}

function tokens(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .map((token) => token.trim())
      .map(normalizeToken)
      .filter((token) => token.length > 2 && !STOPWORDS.has(token)),
  );
}

function normalizeToken(token: string): string {
  if (token.length > 3 && token.endsWith("s")) {
    return token.slice(0, -1);
  }
  return token;
}

function claimHasHighRiskScope(claim: string): boolean {
  return [...tokens(claim)].some((token) => HIGH_RISK_TERMS.has(token));
}

function artifactIsLimited(caveat: CaveatNote): boolean {
  const haystack = `${caveat.evidenceProvided} ${caveat.evidenceType} ${caveat.scopeSupported} ${caveat.limitations.join(" ")}`.toLowerCase();
  return WEAK_ARTIFACT_TERMS.some((term) => haystack.includes(term));
}

function isUncorroborated(caveat: CaveatNote): boolean {
  return /\b(no|none|uncorroborated|not externally validated|no external)\b/i.test(caveat.corroborationStatus);
}

function claimLooksProofy(claim: string): boolean {
  return /\b(proven|proves|validated|verified|certified|approved|compliant|ready|safe)\b/i.test(claim);
}

function sentenceStart(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "The documented evidence";
  }
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function displayCaveat(dropped: string[]): string {
  return dropped.find((item) => /^(no|not|without)\b/i.test(item)) ?? dropped[0];
}

function validateCaveatNotes(notes: CaveatNote[]): string[] {
  const issues: string[] = [];
  for (const note of notes) {
    if (note.evidenceStrengthStatus === "invalid") {
      issues.push(`invalid_evidence_strength: ${note.label} uses "${note.evidenceStrengthRaw || "blank"}"`);
    }
    if (note.requiredCaveats.length === 0) {
      issues.push(`missing_required_caveats: ${note.label}`);
    }
    if (!note.scopeSupported.trim()) {
      issues.push(`missing_scope_supported: ${note.label}`);
    }
    if (note.unsupportedScope.length === 0) {
      issues.push(`missing_unsupported_scope: ${note.label}`);
    }
  }
  return issues;
}
