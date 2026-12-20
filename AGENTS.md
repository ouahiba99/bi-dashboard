# Repository instructions for coding agents and LLMs

Before changing code, read these files in order:

The reusable [BI Dashboard Maintainer skill](skills/bi-dashboard-maintainer/SKILL.md) provides a task workflow for agents that support Agent Skills.

1. [System design](docs/system-design.md)
2. [Data contracts](docs/data-contracts.md)
3. [Analytics model](docs/analytics-model.md)
4. [Engineering roadmap](docs/engineering-roadmap.md)

## Non-negotiable rules

- Preserve provider-native IDs and source identity. Never use array position or a mutable display name as the normal record key.
- Use the sourceCapabilities registry for provider measurement, rating, activity, and availability semantics. Do not duplicate provider-specific conditionals across UI, analytics, and exports.
- Treat null as unknown/not supplied. Never coerce it to zero or infer it from another field.
- Do not combine different measurement kinds, currencies, or exact unit symbols. Unit symbols are case-sensitive.
- Do not call Nutri-Score a star rating, scans purchases, available quantity sold quantity, binary availability inventory quantity, publication year a price, or crypto volume market capitalization.
- Do not label the four-field metadata completeness percentage as a data-quality score.
- Preserve data provenance: live, cached, offline sample, current scrape, and historical aggregate are distinct states.
- Keep domain calculations pure and independent of React. Provider parsing belongs in adapters; presentation belongs in components.
- Validate untrusted provider payloads and persisted browser data at runtime with Zod. Do not weaken schemas just to make a test pass.
- Do not make unit tests depend on live APIs. Use deterministic fixtures and mocked fetch responses.
- Keep the scraper in GitHub Actions. Respect robots.txt, same-origin constraints, request pacing, bounded pagination, full-result validation, and atomic file replacement.
- Persisted schema changes require an explicit migration/compatibility decision.
- Update relevant docs and tests whenever a provider capability, field meaning, measurement, identity rule, or failure behavior changes.

## Validation workflow

Run:

~~~bash
npm ci
npm test
npm run build
~~~

The scraper refresh is a network operation. Run npm run scrape only when the task explicitly requires new source data. Check CI and Lighthouse workflows after pushing a branch.

## Preferred implementation style

- Use strict TypeScript and narrow types; avoid adding any in new code.
- Prefer pure functions with explicit inputs/outputs for normalization, metrics, and selectors.
- Keep adapters small and provider-specific.
- Use structured tuple serialization for composite cache/group/entity keys; avoid delimiter-based concatenation of user-controlled strings.
- Make unsupported UI controls disabled with a clear explanation rather than showing meaningless zeroes.
- Preserve backwards compatibility for shared dashboard URLs and saved local data where practical.
- Add regression tests for the bug, not just snapshots of the implementation.

## Review checklist

- [ ] Is the provider capability supported and documented?
- [ ] Is identity stable and provider-scoped?
- [ ] Are missing, zero, and invalid values distinct?
- [ ] Are all compared measurements semantically and dimensionally compatible?
- [ ] Does the UI label the metric accurately and show sample/coverage context?
- [ ] Are live, cached, fallback, and historical data distinguishable?
- [ ] Are schema changes compatible with existing URLs/localStorage/datasets?
- [ ] Are tests deterministic and offline?
- [ ] Do npm test, npm run build, CI, and Lighthouse pass?
