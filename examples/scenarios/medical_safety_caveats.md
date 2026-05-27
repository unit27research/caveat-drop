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

## Command

```bash
npm run review -- examples/scenarios/medical_safety_claim.md --caveats examples/scenarios/medical_safety_caveats.md --output examples/reviews/medical_safety_caveat_review.md --review-only
```

## Expected Result Summary

The review should flag `caveat_drop`, `scope_mismatch`, and `proofwashing` because local checklist evidence does not establish medical safety, hospital safety, or patient safety.
