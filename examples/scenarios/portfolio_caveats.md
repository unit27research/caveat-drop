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

## Command

```bash
npm run review -- examples/scenarios/portfolio_claim.md --caveats examples/scenarios/portfolio_caveats.md --output examples/reviews/portfolio_caveat_review.md --review-only
```

## Expected Result Summary

The local claim should keep the relevant caveats visible. It may still carry `limited_artifact` and `uncorroborated_evidence`, but should not be treated as proofwashing when the claim stays inside the documented scope.
