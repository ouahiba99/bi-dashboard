# Engineering roadmap

This file records engineering work that should be prioritized after the current provider-aware correctness pass. It is a roadmap, not a claim that these items are already implemented.

## Completed foundations

- Provider adapters normalize into one UI-facing Product compatibility model.
- Typed measurements prevent price/year/crypto/quantity concepts from being conflated.
- Provider-native IDs are preserved; record deduplication is ID-based.
- Provider capabilities are centralized and drive rating/activity UI semantics and field-coverage flags.
- Live, cached, offline-sample, and scraped data have explicit provenance paths.
- Saved comparisons and static datasets are runtime-validated.
- Unit, adapter, analytics, scraper, and persistence tests run in CI.

## Priority 1 — reduce change risk

1. **Split the dashboard coordinator.** src/App.tsx is still a large component that owns request orchestration, filtering, analytics derivation, export, and rendering. Extract a useCatalogQuery hook for request lifecycle, pure selectors for filtering/sorting, and focused components for filters, KPI strip, charts, and table. Preserve behavior with characterization tests before moving code.
2. **Complete the domain model migration.** The active Product type lives in the service layer while CatalogItem is defined in the domain layer. Migrate adapters, saved snapshots, exports, and UI to one domain contract in small steps. Keep a compatibility mapper and add tests for old persisted data.
3. **Type raw provider payloads.** Several adapters currently accept loosely typed JSON/arrays. Add small provider-specific Zod schemas for fields used by each adapter, tolerate unknown extra fields, and report rejected-record counts/reasons without logging personal data.
4. **Make data-quality coverage explicit.** Add a small per-source coverage summary for all declared capabilities (present/expected counts), and distinguish unsupported, not returned, invalid, and not requested values. Do not create a synthetic weighted score until there is a validated methodology.
5. **Improve test isolation.** Tests that replace global fetch should restore it in finally, avoid shared mutable caches across cases, and cover concurrent identical queries, abort races, malformed provider shapes, and timeout/body-read cancellation.

## Priority 2 — production reliability

- Add browser-level smoke/E2E tests for source switching, empty search, shareable URLs, unsupported controls, fallback provenance, and mobile filter layouts.
- Add an explicit stale-data policy and visible cache age; consider stale-while-revalidate only if the UI distinguishes old data from fresh data.
- Add provider contract snapshots with recorded fixtures and a documented refresh process. Never make normal tests depend on live provider uptime.
- Add schema migration tests for saved comparison localStorage version changes.
- Track build artifact sizes over time and consider more granular ECharts imports or chart-specific chunks if the current deferred vendor bundle remains too large.

## Priority 3 — future scale

- If provider rate limits, secrets, or cross-user history become requirements, introduce a backend/proxy with server-side rate limiting, observability, and explicit data retention. Do not add a backend solely to proxy public APIs without a concrete need.
- Consider a durable warehouse only when multi-user history, reproducible scheduled datasets, or larger-scale analytics justify it. The current browser app and static dataset are intentionally lightweight.
- Add currency/unit conversion only with a named authoritative source, conversion timestamp, versioned rates, and audit trail.

## Engineering decision rule

Prefer a small, testable change that preserves provider semantics over a broad rewrite. A refactor is complete only when tests, docs, data contracts, and UI behavior agree.
