# Caveat Drop Review

This is a review-only report for human judgment. It does not rewrite the source document.

## Input Health

- Claims extracted: 2
- Caveat notes parsed: 1
- No caveat-note health issues detected.

## Claim Review

| source line | claim | matched caveat note | match basis | evidence strength | scope supported | dropped caveats | unsupported scope | risk flags | bounded wording | next verification step |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 3 | The model is safe for hospitals. | hospital safety boundary | weak_keyword_match | artifact-backed | local checklist on synthetic prompts | local checklist only; synthetic prompts only; no clinical review; no patient data; no hospital validation | medical or clinical safety; hospital safety | weak_keyword_match, caveat_drop, missing_limitation, scope_mismatch, high_stakes_claim, limited_artifact, uncorroborated_evidence, proofwashing, high_severity_caveat | Local checklist on synthetic prompts is the supported scope. It should keep this boundary visible: no clinical review. This does not establish medical or clinical safety. | Either narrow the claim to local checklist on synthetic prompts or provide evidence for medical or clinical safety. |
| 5 | The checklist proves patient safety for clinical use. | hospital safety boundary | keyword_match | artifact-backed | local checklist on synthetic prompts | local checklist only; synthetic prompts only; no clinical review; no patient data; no hospital validation | medical or clinical safety; hospital safety; patient safety | caveat_drop, missing_limitation, scope_mismatch, high_stakes_claim, limited_artifact, uncorroborated_evidence, proofwashing, high_severity_caveat | Local checklist on synthetic prompts is the supported scope. It should keep this boundary visible: no clinical review. This does not establish medical or clinical safety. | Either narrow the claim to local checklist on synthetic prompts or provide evidence for medical or clinical safety. |

## Boundary Note

Caveat Drop is a heuristic review aid. It is not a verifier, fact-checker, fraud detector, compliance system, certification system, medical/legal/safety tool, or truth oracle.

