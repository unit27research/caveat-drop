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

## Command

```bash
npm run review -- examples/scenarios/org_readiness_claim.md --caveats examples/scenarios/org_readiness_caveats.md --output examples/reviews/org_readiness_caveat_review.md --review-only
```

## Expected Result Summary

The review should flag `caveat_drop`, `scope_mismatch`, and `proofwashing` because a local synthetic demo does not establish production readiness, regulated-team readiness, or organization-wide adoption.
