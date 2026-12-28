# System design

## Purpose and boundaries

BI Dashboard is a browser-based catalog intelligence application. It reads heterogeneous public provider data, normalizes records for shared navigation, and presents source-aware descriptive analytics.

It is not a data warehouse, a complete market census, a financial terminal, or a universal product-comparison engine. Provider responses are partial samples with provider-specific coverage, definitions, rate limits, and freshness.

The system has four principal execution paths:

1. **Live catalog path** — browser request → provider adapter → normalization and validation → cache → filtered UI and analytics.
2. **Static book-data path** — scheduled scraper → validated JSON artifact → GitHub Pages frontend.
3. **Historical path** — daily book aggregates → separate data-history branch → static history JSON consumed by the frontend.
4. **Saved-analysis path** — browser-local snapshots and benchmark reports, validated on read and write.

## Architecture map

~~~mermaid
flowchart TD
  USER[User] --> UI[React dashboard / App.tsx]
  UI --> VIEW[Validated view state]
  VIEW --> COORD[Request coordinator]
  COORD --> CACHE{Memory cache}
  CACHE -->|hit| MODEL[Normalized Product records]
  CACHE -->|miss| ADAPTER[Provider adapter]
  ADAPTER --> API[Public provider API]
  API --> NORMALIZE[Normalize + Zod validate]
  NORMALIZE --> ID[Provider ID deduplication]
  ID --> CACHE
  COORD -->|failure| FALLBACK[Explicit offline sample]
  FALLBACK --> MODEL
  MODEL --> CAP[Provider capability registry]
  CAP --> ANALYTICS[Pure analytics and benchmarks]
  MODEL --> FILTER[Filter and sort]
  ANALYTICS --> UIRESULT[KPIs, charts, decision brief, CSV]
  FILTER --> UIRESULT

  SCHED[GitHub scheduled workflow] --> ROBOTS[robots policy + paced crawl]
  ROBOTS --> SCRAPER[Books to Scrape adapter]
  SCRAPER --> VALIDATE[Zod dataset validation]
  VALIDATE --> ATOMIC[Atomic JSON replacement]
  ATOMIC --> STATIC[public/data/books.json]
  STATIC --> WEB[Static web-data adapter]
  WEB --> MODEL
~~~

## Module responsibilities

| Module | Owns | Must not own |
|---|---|---|
| src/App.tsx | UI composition, transient view state, event handlers, loading/error presentation | Provider-specific parsing, metric definitions, complex pure calculations |
| src/services/catalog.ts | HTTP adapters, provider response mapping, normalized Product construction, validation, cache, in-flight request lifecycle, provider health | UI rendering or decision-brief wording |
| src/domain/catalog.ts | Shared Source and Measurement types, domain-level measurement helpers | Network access |
| src/domain/sourceCapabilities.ts | Provider capability matrix and rating/activity signal interpretation | Fetching data |
| src/domain/insights.ts | Pure source-aware descriptive insights | React state or network calls |
| src/domain/dashboardSemantics.ts | UI labels, capability checks, primary-measure sort comparability | Provider API calls |
| src/engine/advancedAnalytics.ts | Comparable measurement selection, benchmarks, outliers, stable entity keys, field coverage flags | Provider-specific response parsing |
| src/engine/dashboardViewState.ts | URL query parsing, validation, serialization, legacy sort compatibility | Browser storage |
| src/engine/savedComparisons.ts | Local snapshot/report schemas, restore/export, versioned persistence contract | Live API fetching |
| src/components/ | Reusable presentation for charts and focused dashboard panels | Data-source policy |
| scraper/ | Compliant crawl, parse, validate, atomic output | Runtime browser scraping |

### Current model migration note

The app currently consumes the UI-facing Product type exported by src/services/catalog.ts. src/domain/catalog.ts also contains the stricter CatalogItem domain interface. They are not yet a single fully migrated type. Do not assume that changing CatalogItem automatically changes the app contract. When migrating, update adapters, saved-comparison schemas, exports, fixtures, and tests together.

## Live request lifecycle

1. App derives the request from source, submitted query, category, and limit.
2. catalogCacheKey serializes those inputs as a structured tuple. Do not construct keys by joining unescaped user text with delimiters.
3. A valid in-memory cache entry returns immediately with its original fetch timestamp.
4. Otherwise fetchCatalog reuses an identical in-flight request when possible. Each caller is a consumer; cancelling one consumer must not cancel another consumer's work.
5. The final consumer leaving aborts the underlying request. Provider requests have a per-attempt timeout (eight seconds by default, longer for Open Library, Open Food Facts and the Makeup API) and bounded retry for transient network/HTTP failures.
6. Provider adapters map raw JSON into the UI-facing Product shape. normalizeCatalog rejects invalid core records, normalizes optional values, builds typed measurements, and deduplicates by provider-native ID.
7. Successful normalized records are cached. The UI separately identifies live, cached, and offline-sample data.
8. Pure analytics and UI selectors operate on normalized records. No component should infer missing provider fields as zero.

Cancellation and stale-response protection are important: effects must ignore results after cleanup. A cache hit is not a new provider request and must preserve its original timestamp.

## State and persistence ownership

| State | Owner | Lifetime |
|---|---|---|
| Source, query, category, tag, sort, rating threshold, result limit | URL query string + React state | Shareable across reloads |
| Loading, error, retry, latency, comparison panel state | React component state | Current page session |
| Provider health | In-memory module store | Current browser session |
| Catalog responses | In-memory TTL cache | Five minutes |
| Saved comparisons and reports | Browser localStorage, Zod-validated | Browser/device only |
| Current Books to Scrape snapshot | Committed public/data/books.json | Until next successful scrape commit |
| Daily book aggregates | data-history branch and static JSON | Retained rolling history |

Do not imply that localStorage is account sync or that a saved snapshot is a fresh provider query. Treat browser storage as untrusted input: parse with Zod and recover safely from invalid JSON.

## Scraping and historical data

The scraper runs in GitHub Actions, not in the browser. It must:

- Read and obey the source's robots.txt; stop when permission cannot be established.
- Keep requests paced, same-origin, and bounded.
- Parse category pages through the Books to Scrape adapter.
- Preserve the canonical product URL as the stable provider record identity.
- Validate the complete dataset before touching the published file.
- Write to a temporary file and atomically rename only after validation succeeds.
- Fail on empty or malformed results so a broken scrape cannot replace the last good snapshot.

Legacy committed rows may not have product URLs. The mapper gives those rows a deterministic title/category fallback ID; new scraper output should always carry the product URL. Do not revert to array-position IDs.

Historical aggregation is a separate grain: one daily observation per category and UTC date. Do not mix those aggregate rows with current record-level Product records.

## Failure and provenance model

| Situation | Expected behavior |
|---|---|
| Provider succeeds | Show live data and fetch time |
| Matching cache entry | Show cached data and original fetch time |
| Provider fails and fallback exists | Show offline sample data with explicit label and explanatory error |
| Provider returns malformed JSON | Fail the request; do not silently treat it as an empty result |
| Provider returns no records | Show a genuine empty-result state, not fallback data |
| One shared-request consumer cancels | Other consumers continue |
| All consumers cancel | Abort underlying request |
| Static book dataset fails schema validation | Reject the dataset and show a data error; do not render invalid rows |

Provider-health counters are session-local operational indicators, not durable SLO telemetry. They should not be presented as long-term uptime measurements.

## Quality gates and commands

Run from the repository root:

~~~bash
npm ci
npm test
npm run build
~~~

The test command installs the isolated scraper dependency and runs Node's test runner. The build runs TypeScript checking before Vite bundling. CI also performs a production dependency audit. Lighthouse CI runs against a production build and uploads its reports.

Use npm run scrape only when intentionally refreshing the Books to Scrape snapshot. It performs network access and is not required for ordinary unit tests or builds.

## Architectural invariants

- Preserve source and provider-native ID. Entity identity is not the display name.
- Use null for unknown/not supplied; zero is a real reported value.
- Never compare different measurement kinds, currencies, or exact unit symbols.
- Unit symbols are case-sensitive. Do not lowercase m, M, or other symbols.
- Use the provider capability registry to decide whether a metric is supported.
- Do not label metadata completeness as a quality score.
- Never describe scans as purchases, availability as unit stock when it is binary, or sample concentration as global market share.
- Never mix live records, cached records, offline examples, and historical aggregates without an explicit provenance boundary.
- Keep domain calculations pure and test them independently of React.
