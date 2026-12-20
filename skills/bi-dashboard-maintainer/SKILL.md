---
name: bi-dashboard-maintainer
description: Use when adding or changing catalog providers, normalized data contracts, analytics, scraping, dashboard behavior, or repository validation in the BI Dashboard project.
license: MIT
compatibility: Works with coding agents that can read repository files and run Node.js, npm, and TypeScript commands.
metadata:
  repository: https://github.com/ouahiba99/bi-dashboard
  version: "1.0.0"
---

# BI Dashboard Maintainer

## Purpose

Make safe, source-aware changes to the BI Dashboard. Preserve the meaning and provenance of provider data while keeping the application understandable, testable, and deployable.

## Required context

Read these before editing:

1. AGENTS.md
2. docs/system-design.md
3. docs/data-contracts.md
4. docs/analytics-model.md
5. docs/engineering-roadmap.md

## Change workflow

1. **Trace the data path.** Identify the raw provider field, adapter mapping, normalized Product field, Zod schema, provider capability, analytics consumer, UI label, and CSV/export behavior.
2. **Define the semantics.** Record the field's unit, currency, scale, null behavior, grain, freshness, and whether it is supported by every provider or only some.
3. **Preserve identity.** Use the source plus native provider ID. Do not use array position, mutable display names, or delimiter-concatenated user input as keys.
4. **Update the capability registry.** Change src/domain/sourceCapabilities.ts when primary measurements, rating scale, activity signals, or availability semantics change. Avoid duplicating provider-specific rules in components.
5. **Validate at the boundary.** Update Zod schemas and adapter mapping. Keep unknown values null; do not coerce missing values to zero.
6. **Protect comparability.** Group only compatible measurement kinds, currencies, and exact units. Unit symbols are case-sensitive. Do not introduce implicit FX or unit conversion.
7. **Update consumers.** Review filters, sort controls, KPI labels, charts, tables, saved comparisons, exports, and data-quality flags.
8. **Add regression tests.** Use fixtures and mocked fetch responses. Tests must not depend on provider uptime or mutable external data.
9. **Update documentation.** Keep README, data contracts, system design, and the roadmap aligned with the code.
10. **Run validation.** Execute npm ci, npm test, and npm run build. Review CI and Lighthouse results before proposing merge.

## Review invariants

- Null means unknown or not supplied. Zero is a reported value.
- A provider that does not support a field must not be penalized for not returning it.
- Nutri-Score is not a star rating; scans are not purchases; units sold are not available stock; binary availability is not inventory quantity.
- A metadata completeness percentage is not a universal data-quality score.
- Live, cached, offline sample, current scraped, and historical aggregate data are different provenance states.
- Do not remove source records merely because an analytics rule flags them as outliers.
- Persisted schema changes need a migration or backwards-compatibility decision.
- A refactor is complete only when behavior, tests, docs, and source contracts agree.

## Useful commands

~~~bash
npm ci
npm test
npm run build
~~~

Run npm run scrape only when intentionally refreshing the Books to Scrape dataset. It performs network access and must follow the scraper's robots, pacing, same-origin, validation, and atomic-write rules.
