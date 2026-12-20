# Business-readiness review

**Assessment: suitable as a public-data portfolio and exploratory analytics demo; not yet suitable as a production multi-customer BI service.**

This assessment is based on the current browser application, its provider adapters, persistence model, tests, and GitHub Pages deployment. It separates defects that can be fixed safely in this codebase from platform capabilities that require product decisions and infrastructure.

## What the application can responsibly do today

- Explore public catalog samples from retail, books, food, beauty, and cryptocurrency providers.
- Compare records only when measurement kind and currency/unit dimensions match.
- Show provider-aware rating, Nutri-Score, activity, and availability signals.
- Produce descriptive summaries for the returned sample, with sample counts and caveats.
- Export filtered records and save comparison snapshots/reports in the current browser.
- Demonstrate documented architecture, typed measurements, provider contracts, automated tests, and accessibility/performance checks.

The application should describe these results as **provider-returned samples**, not market-wide research, verified inventory, actual demand, market share, or purchasing recommendations.

## Readiness gaps

| Area | Current state | Business impact | Priority |
|---|---|---|---|
| Identity and access | No user authentication or tenant model in the frontend | No private workspace or customer separation | P0 before multi-customer use |
| Persistence | Saved comparisons use browser localStorage | Data is device/browser-specific; no server backup, collaboration, or recovery | P0 before business-critical use |
| Provider access | Browser calls public third-party APIs directly | Availability, CORS, quotas, rate limits, and provider schema changes are outside this app's control | P0 before reliability commitments |
| Data governance | Provider-specific attribution exists, but a complete source terms/licensing register is not part of the release process | Redistribution and commercial-use rights need verification | P0 before commercial redistribution |
| Freshness | Live responses, cached responses, offline samples, and scheduled book snapshots are distinct paths; browser health is session-local | Users need a consistent freshness contract before acting on results | P1 |
| Analytics scope | Metrics are descriptive and source-aware; provider samples and taxonomies are not population-representative | Business users could overinterpret small or biased samples | P1 |
| Observability | Provider health is held in browser memory | No central alerting, service-level monitoring, or incident history | P1 |
| Quality assurance | Unit/adapter/scraper tests and CI exist; no browser-level end-to-end suite is present | Cross-browser workflows and real user journeys are not yet release-gated | P1 |
| Support and compliance | No customer support, privacy, retention, or service terms are established in the app | Not ready for customer data or contractual service commitments | P1 before launch |

## Fixes made in this review

- Preserved full Open Food Facts barcodes as provider-native string IDs. The previous adapter truncated barcodes to their last eight digits and could merge distinct products; records without a barcode are now excluded rather than assigned an array-position ID.
- Preserved Nutri-Score in saved comparison snapshots so food-grade analytics survive save/restore.
- Changed rating/grade and availability coverage to use only providers that support each signal. Unsupported fields no longer inflate the denominator or appear as missing data.
- Removed the false “Rating coverage” card for providers that do not report ratings.
- Centralized CSV serialization and neutralized formula-like untrusted text before spreadsheet exports.
- Added regression tests for barcode collisions, provider-aware coverage, saved grades, old browser snapshots, unsupported rating metrics, and CSV formula injection.

## Recommended release gates

### Gate 1 — dependable public demo

- Keep all provider calls bounded by timeouts and retry budgets.
- Show source, retrieval time, cache age, and fallback state consistently.
- Validate external links and image URLs before rendering.
- Add browser-level smoke tests for search, source switching, filters, share URLs, exports, saved snapshots, and mobile layouts.
- Maintain an explicit provider inventory with attribution, terms, rate limits, known limitations, and contact/escalation paths.

### Gate 2 — private business pilot

Only begin this gate after choosing the intended users and data sensitivity.

- Introduce a backend API boundary for provider ingestion, caching, rate limiting, and normalized response contracts.
- Add authentication and tenant-aware authorization before storing customer-specific data.
- Move saved workspaces and reports to durable storage with migrations, backups, retention rules, and export/delete paths.
- Add centralized logs, metrics, error tracking, provider freshness monitoring, and alerting.
- Define service objectives and a support/incident process.
- Document privacy, data retention, acceptable use, and source licensing.

### Gate 3 — commercial BI product

- Define the target buyer, paid workflow, and business outcome before adding more sources or charts.
- Validate metric definitions with domain experts and publish a data dictionary visible to customers.
- Add reproducible, timestamped snapshots and lineage for every report.
- Establish tenant isolation tests, authorization tests, audit trails, security review, dependency scanning, and release rollback.
- Add product analytics and customer feedback only with a documented privacy and consent model.

## Engineering decision

Do not add a backend, authentication system, or warehouse just to make the architecture look enterprise-grade. Those components introduce operational cost and security obligations. Add them when the product needs private data, cross-device persistence, collaboration, contractual freshness, or multi-customer isolation.

Until those requirements are chosen and implemented, position the application as a **public-data catalog intelligence demo**. Do not promise production BI, guaranteed freshness, market coverage, or operational inventory decisions.
