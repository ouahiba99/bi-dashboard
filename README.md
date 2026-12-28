# BI Dashboard

A responsive React and TypeScript dashboard for exploring and comparing live marketplace, book, food, beauty, and cryptocurrency catalog data across seven public APIs plus a scheduled web-scraped book catalog.

## Architecture and contributor context

Read these before changing data adapters, metrics, or system behavior:

- [System design](docs/system-design.md) — component boundaries, request lifecycle, state ownership, scraping, deployment, and failure handling.
- [Data contracts](docs/data-contracts.md) — record grain, identifiers, provider capabilities, field semantics, measurement types, and quality flags.
- [Analytics model](docs/analytics-model.md) — metric definitions, denominators, and interpretation guardrails.
- [Agent instructions](AGENTS.md) — mandatory context and engineering rules for coding agents and LLMs.
- [Maintainer skill](skills/bi-dashboard-maintainer/SKILL.md) — repeatable workflow for provider, analytics, and data-contract changes.
- [llms.txt](public/llms.txt) and the AI Catalog / ARD manifest in public/.well-known expose the project context to compatible agents.
- [Engineering roadmap](docs/engineering-roadmap.md) — known technical debt and prioritized improvements.

The dashboard is a multi-domain catalog intelligence workspace. It preserves provider provenance and typed measurements, then produces source-aware summaries for retail listings, books, food products and crypto assets without pretending their metrics are interchangeable.

## Features

### Data Discovery
- Seven live API sources plus one scheduled web-scraped source.
- Search across supported catalogs.
- Source-specific category and tag filtering.
- Minimum-rating and result-count controls.
- Relevance, price, rating, and review-volume sorting.
- Paginated catalog results.

### Business Intelligence
- Source-aware KPI cards for matching records, relevant measurements and provider-reported activity; scans, sales, reviews and inventory are not combined.
- ECharts visualizations for value comparison, category distribution, and rating-score distribution.
- Median-measure calculations and category-count analysis.
- Product details table.
- Source-aware measures, currencies, and units.
- CSV export of the visible filtered dataset.

### Decision Support & Domain-aware Insights
- A live decision brief recalculates from the current filtered sample and adapts to the selected data domain.
- Marketplace insights report median listed prices by exact currency, observed sample ranges, provider-rating coverage and low/zero unit inventory where the provider actually reports quantities; Books to Scrape is treated as a binary availability flag.
- Open Food Facts separates Nutri-Score grade coverage, grade-A share and scan activity; scans are never labeled purchases.
- Open Library reports publication-year coverage and median publication year instead of treating years as prices.
- Crypto insights separate reported market capitalization from trading volume and show concentration only within the returned asset sample.
- Every insight includes sample counts, denominators and interpretation caveats; missing values are not silently converted to zero.
- Pure domain calculations live in `src/domain/insights.ts`, separately from React presentation in `src/components/DecisionBrief.tsx`.
- The metric definitions, grain, provenance rules and interpretation guardrails are documented in [`docs/analytics-model.md`](docs/analytics-model.md).

### Advanced Analytics & Comparisons
- Opt-in comparison fetch across all seven live providers for the current search.
- Category benchmarks grouped only by exact category, measurement kind, and currency/unit.
- Median benchmarks include sample counts and coverage counts for ratings and inventory data.
- Inter-provider currency conversion and unit conversion are intentionally not inferred; USD, BRL, grams, kilograms, crypto prices, and other distinct measures remain separate.
- IQR-based outlier flags (1.5×IQR) are advisory and never remove or rewrite source records.
- Failed providers are excluded from comparison results; offline sample records are not mixed into live comparisons.
- CSV exports include data-quality flags, comparability group metadata, and outlier status/direction.
- Save up to ten named comparison snapshots locally in the browser and reload them without implying a fresh provider query.
- Save reusable benchmark reports that preserve the original records, query, providers, coverage, benchmark groups, outlier flags, and methodology; export reports as JSON, CSV, or Markdown.
- Rating averages are not combined across providers because rating scales and semantics are not guaranteed to match.
- Daily book snapshots retain median GBP prices and in-stock rates by category for up to 90 calendar days; trend charts show only observed dates and never interpolate missing observations.

### Scheduled Web Scraping & Historical Trends
- Node.js and TypeScript scraper in `scraper/`, using Cheerio and one adapter module per website.
- First adapter: Books to Scrape, crawled category by category with title, category, GBP price, 1–5 star rating, and yes/no stock status.
- Checks `robots.txt` before crawling, stops when policy cannot be verified, honors applicable crawl-delay values, and sends no more than one request per second.
- Scraping runs only in GitHub Actions; the static frontend reads the generated `public/data/books.json` file and never scrapes a third-party site.
- Zod validates the complete dataset before an atomic file replacement. Empty or invalid results fail the workflow and leave the previous committed dataset available for the live Pages build.
- A separate `data-history` branch stores compact daily aggregates, keeping history independent from application source commits.
- The dashboard charts median GBP price and stock availability for the full catalog or an individual category, with 7-, 30-, and 90-day windows; the historical section is shown only when Web data is selected.
- Historical KPI cards show changes against the previous available observation, and the selected category/window can be exported as UTF-8 CSV.
- Re-running a scrape replaces that UTC day's point rather than creating duplicate dates; history is capped at 90 calendar days.
- The parser and trend-aggregation tests are offline and make no network requests.

### Data Quality & Governance
- Zod runtime validation.
- Normalization into a common product model.
- Duplicate-record removal.
- Governed cross-source identifiers.
- Source provenance and metadata.\n- Provider capabilities are defined once in src/domain/sourceCapabilities.ts and reused by UI controls and data-quality flags.
- Core-field completeness and source-link coverage are reported as separate coverage measures; completeness is not mislabeled as a validated quality score.
- Relevance ranking and sorting by core-field completeness.

### Performance & Reliability
- Five-minute in-memory response caching.
- Lazy-loaded ECharts visualizations so chart code is fetched separately from the initial application bundle.
- Separate React and ECharts vendor chunks in production builds.
- Deferred product-image loading with asynchronous image decoding.
- Request deduplication with consumer-aware cancellation when searches or filters change.
- Eight-second default per-attempt API timeout (longer for slow providers) covering both response headers and body parsing.
- Bounded exponential-backoff retries for transient network failures, timeouts, rate limits, and temporary server errors.
- Provider `Retry-After` support for HTTP 429 and other retryable responses.
- Immediate failure for permanent client errors and malformed JSON, avoiding pointless retry loops.
- Response latency and cache-status indicators.
- Provider health overview for all active sources, including Healthy / Degraded / Unavailable status, last response time, success rate, last successful request, and recent error details.
- In-session provider metrics with automatic recovery after a successful request; cancelled requests are excluded.
- Explicit live, cached, and offline-sample provenance with the last successful fetch or sample-load time.
- Refresh and retry controls.
- Offline fallback datasets when an API is unavailable.

### Performance Auditing
- Lighthouse CI runs against the built production app on pull requests and phase branches.
- Three desktop Lighthouse runs are collected per build to reduce one-run noise.
- Performance, accessibility, best-practices, and SEO scores are recorded as warning-level baselines before enforcing stricter budgets.
- CI runs `npm audit --audit-level=moderate`, the catalog test suite, the production build, and Lighthouse CI.
- Lighthouse HTML/JSON reports are uploaded as GitHub Actions artifacts for 14 days.
- Optimized DummyJSON thumbnails fall back to their original image URL if the image optimization service fails.

### User Experience
- Four focused views: Overview, Records, Compare and Sources.
- Shareable dashboard views: source, applied search, category, tag, sort order, minimum rating, and result limit are encoded in a validated URL query string and restored when a link is opened.
- Saved comparison snapshots and benchmark reports are kept in browser-local storage (up to ten of each); exported JSON reports are portable across browsers and devices.
- Copy view link action for sharing reproducible catalog explorations without account storage or server-side state.
- Responsive desktop and mobile layouts.
- Configurable filters and result limits.
- Normalized category and tag labels.
- Interactive charts and catalog exploration.

## Technology Stack

| Technology | Purpose |
|---|---|
| React 18 | UI development |
| TypeScript | Type safety |
| Vite | Development and build tooling |
| Apache ECharts | Data visualization |
| Cheerio | Server-side HTML parsing in the scraper only |
| Node.js | Scheduled scraping runtime |
| Zod | Runtime data validation |
| REST APIs | External data integration |

## Data Sources

The dashboard integrates seven public APIs and one scheduled static web dataset:

| Source | Data Domain | Supported Operations |
|---|---|---|
| DummyJSON | Marketplace products | Search, category, rating, and result limits |
| Fake Store API | Retail products | Category and client-side search |
| EscuelaJS / Platzi | Marketplace products | Search, category, and result limits |
| Open Library | Books | Search, subject, and result limits |
| Open Food Facts | Food products | Search, category tags, and result limits |
| CoinGecko | Cryptocurrency | Search and crypto category filtering |
| Makeup API | Beauty products | Search and product-type filtering |
| Web data | Books to Scrape (daily snapshot) | Category, title, price, rating, and stock filtering |

Provider-native identifiers, categories, and attributes are normalized for shared navigation, while typed measurements and the provider capability registry preserve the meaning of each data source. See [data contracts](docs/data-contracts.md) and the [analytics model](docs/analytics-model.md) for identity, grain, metric definitions, and non-comparability rules.

> **Mercado Libre is retired from the UI.** Its search API expects an OAuth access token, which a static site cannot keep secret. The adapter remains for saved snapshots; re-enabling it needs a server-side proxy (remove it from `RETIRED_SOURCES` once one exists).

## Getting Started

### Requirements

- Node.js 24 or newer (the scraper and test runner use Node.js type stripping).
- npm 10 or newer.

The repository includes an `.nvmrc` file. Run `nvm use` after cloning to select the supported Node.js version.

### Installation

Clone the repository:

```bash
git clone https://github.com/ouahiba99/bi-dashboard.git
cd bi-dashboard
```

Install dependencies:

```bash
npm install
```

### Development

Start the development server:

```bash
npm run dev
```

Open the local URL provided by Vite, usually:

```text
http://localhost:5173/
```

### Production Build

Create a production build:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

Install the scraper dependency and refresh the dataset manually:

```bash
npm run scraper:install
npm run scrape
```

The first `npm run scrape` also installs the pinned Cheerio dependency. The script writes `public/data/books.json` only after the full scrape and Zod validation succeed.

## Project Structure

~~~text
bi-dashboard/
├── AGENTS.md
├── docs/
│   ├── system-design.md
│   ├── data-contracts.md
│   ├── analytics-model.md
│   └── engineering-roadmap.md
├── src/
│   ├── App.tsx
│   ├── components/
│   ├── domain/
│   │   ├── catalog.ts
│   │   ├── books.ts
│   │   ├── insights.ts
│   │   └── sourceCapabilities.ts
│   ├── engine/
│   ├── services/
│   │   ├── catalog.ts
│   │   └── webBooks.ts
│   └── styles.css
├── scraper/
│   ├── adapters/booksToScrape.ts
│   ├── crawl.ts
│   ├── http.ts
│   ├── robots.ts
│   └── scrape.ts
├── public/data/
│   ├── books.json
│   └── history/
├── tests/
└── .github/workflows/
~~~

### Main Components

- **App.tsx** — Current dashboard composition and UI state coordinator. Keep new business logic out of this file; move reusable domain rules into src/domain and pure calculations into src/engine.
- **services/catalog.ts** — Provider adapters, normalization, Zod validation, in-memory cache, in-flight request deduplication, retry behavior, provider health, and offline sample data.
- **domain/sourceCapabilities.ts** — Single source of truth for each provider's primary measurement, rating semantics, activity signal, and availability semantics.
- **domain/catalog.ts** — Shared Source and typed-measurement definitions. Product in the catalog service is the current UI-facing compatibility model; see data contracts for the migration note.
- **engine/advancedAnalytics.ts** — Pure comparison, benchmark, outlier, entity-key, and field-coverage logic.
- **engine/dashboardViewState.ts** — Validated, shareable URL state.
- **engine/savedComparisons.ts** — Versioned Zod schemas and browser-local comparison/report persistence.
- **components/** — Presentation components for charts, decision briefs, historical trends, and saved comparisons.
- **scraper/** — Separate Node.js scraper; the browser application never crawls third-party sites.
- **tests/** — Offline unit, adapter-contract, analytics, scraper, and persistence tests.

See system-design.md for module interactions and data-contracts.md for provider semantics.

## Architecture

### High-Level Data Flow

The application follows a modular data-processing architecture. External API responses are collected through provider-specific adapters, normalized into a common product model, validated, and transformed into analytics-ready records.

```mermaid
flowchart TD
    U[User] --> UI[React Dashboard]
    UI --> C[Control State]
    C --> S[Source and Search Coordinator]
    S --> A{Selected API Adapter}

    A --> D[DummyJSON]
    A --> F[Fake Store API]
    A --> P[EscuelaJS / Platzi]
    A --> O[Open Library]
    A --> N[Open Food Facts]
    A --> G[CoinGecko]
    A --> B[Makeup API]

    D --> NORM[Normalization Layer]
    F --> NORM
    P --> NORM
    O --> NORM
    N --> NORM
    G --> NORM
    B --> NORM

    NORM --> VALID[Zod Validation]
    VALID --> DEDUP[Provider-ID Deduplication and Completeness]
    DEDUP --> CACHE[Response Cache]

    CACHE --> FILTER[Filtering and Sorting]

    FILTER --> KPI[KPI Calculations]
    FILTER --> CHARTS[ECharts Visualizations]
    FILTER --> TABLE[Catalog Table]
    FILTER --> CSV[CSV Export]

    S -->|Timeout or API Failure| FALLBACK[Offline Fallback Data]
    FALLBACK --> FILTER
```

### Component Responsibilities

**1. Dashboard Layer**

Manages user interactions and application state, including:
- Selected data source.
- Search queries.
- Category and tag filters.
- Sorting preferences.
- Minimum rating.
- Result limits.
- Loading and error states.

**2. API Integration Layer**

Provider-specific adapters handle external API requests and translate heterogeneous response structures into a common data representation.

**3. Request Management Layer**

Handles:
- Eight-second `AbortController` request timeouts.
- HTTP error handling.
- Request deduplication.
- Response caching.
- API failure handling.

**4. Data Normalization and Quality Layer**

Transforms provider-specific records into a unified product model.

Responsibilities include:
- Schema validation with Zod.
- Category and tag normalization.
- Duplicate removal.
- Source metadata and provenance.
- Completeness calculations.
- Source-aware field coverage flags, not a synthetic quality score.

**5. Analytics Layer**

Processes normalized records to calculate:
- Average and median measures.
- Category distributions.
- Rating statistics.
- Review activity.
- Relevance and core-field completeness rankings.

**6. Presentation Layer**

Displays the processed dataset through:
- KPI cards.
- Interactive ECharts visualizations.
- Product catalog tables.
- Pagination and filtering controls.
- CSV exports.

**7. Fallback Layer**

Provides clearly labelled offline sample data when external APIs are unavailable or requests time out, allowing the dashboard to remain usable.

### Source-Aware Catalog Model

The catalog no longer treats every numeric value as a product price. Normalized records retain source identity and use discriminated measurements so analytics can distinguish incompatible concepts.

Supported measurement kinds include:

| Measurement | Meaning | Example unit |
|---|---|---|
| `price` | Retail listing price | USD, BRL, GBP |
| `crypto_price` | Crypto asset market price | USD |
| `market_cap` | Crypto market capitalization | USD |
| `market_volume` | Crypto trading volume | USD |
| `publication_year` | Book publication year | Year |
| `package_quantity` | Food package quantity | g, ml, kg |
| `circulating_supply` | Circulating crypto supply | Tokens |

Provider-specific fields remain nullable when a source does not supply them. Missing ratings, stock, review counts, discounts, or quantities are not converted into zero or estimated values. Open Food Facts Nutri-Score is retained as its categorical source grade (A–E), never converted into an invented numeric score. Mercado Libre product brands are populated only from an explicit BRAND attribute; seller nicknames are not treated as brands.

#### Provider measurement rules

| Provider | Primary measurement | Additional source metrics |
|---|---|---|
| DummyJSON | Retail price (USD) | Rating, inventory, review signals |
| Fake Store | Retail price (USD) | Rating and rating count; inventory unavailable |
| Mercado Libre (Brazil) | Listing price (BRL) | Available quantity and sold quantity where supplied |
| EscuelaJS / Platzi Store | Retail price (USD) | No assumed rating or inventory |
| Open Library | Publication year | Rating and rating count when supplied |
| Open Food Facts | Package quantity with unit | Categorical Nutri-Score grade (A–E) and scan count when supplied |
| CoinGecko | Crypto price (USD) | Market cap, market volume, circulating supply |
| Makeup API | Retail price when supplied | Rating when supplied; no assumed inventory |
| Books to Scrape | Retail price (GBP) | 1–5 star rating and yes/no stock status |

The dashboard only aggregates measurements with compatible units. For package quantities, the comparison chart groups records by unit; summary statistics are withheld when the selected records contain incompatible units.

Source URLs are retained where the provider supplies a record-level link or a stable record URL can be constructed.


## Resilience and Performance

The dashboard uses a lightweight request-management strategy to improve performance and reliability.

1. The user selects a source and submits a search.
2. The application generates a cache key based on the source and request parameters.
3. If a valid cached response exists, it is reused.
4. Otherwise, the selected API adapter performs a timeout-protected request.
5. Successful responses are normalized, validated, and cached with their fetch timestamp.
6. The interface identifies whether displayed records are live, cached, or offline sample data and shows when they were fetched or loaded.
7. Client-side filtering and sorting operate on normalized records.
8. KPI calculations and visualizations update using the filtered dataset.
9. If an API request fails, source-specific offline sample data is displayed with an explicit sample-data label, load time, explanatory status notice, and retry option.

## Dashboard Controls

| Control | Function |
|---|---|
| Search | Query the selected data source |
| Source | Switch between integrated APIs and the static Web data snapshot |
| Category | Filter records by category |
| Tags | Narrow results using normalized tags |
| Sort | Order records by relevance, the selected measurement, ratings, or available source signals |
| Minimum Rating / Nutri-Score Grade | Filter by customer-rating threshold or source-reported Nutri-Score grade when available |
| Result Limit | Configure the number of returned records |
| Reset | Restore default dashboard filters |
| Refresh | Retry the current live request |
| Export CSV | Download the currently visible filtered dataset |
| Copy view link | Copy a URL that restores the current source, applied query, and filters |

## API Considerations

Live data availability depends on third-party API uptime, rate limits, and browser CORS policies.

The application uses:
- An eight-second request timeout.
- In-memory caching for five minutes.
- Request deduplication for identical in-flight requests.
- Lazy-loaded chart components and separately bundled visualization dependencies.
- Browser-native lazy loading and asynchronous decoding for product thumbnails.
- Offline fallback datasets for unavailable providers.

API-specific filtering capabilities vary depending on the source. Some operations are performed client-side after data retrieval.

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and generate the production build |
| `npm run preview` | Preview the production build |
| `npm run scraper:install` | Install the isolated scraper dependencies |
| `npm run scrape` | Crawl permitted Books to Scrape categories and atomically refresh `public/data/books.json` |
| `npm run archive:history` | Aggregate the current scrape into the validated daily history index |

---

**BI Dashboard** — Exploring heterogeneous data through unified analytics and interactive visualization.

## Deployment

The project is configured for GitHub Pages deployment from the `main` branch through GitHub Actions.

- Public URL: https://ouahiba99.github.io/bi-dashboard/
- The deployment workflow runs tests, scrapes the permitted source, restores and updates the separate 90-day history archive on scheduled/manual runs, builds with the project-site base path, uploads the `dist/` artifact, and deploys it to Pages.
- Every push to `main` triggers a deployment; a daily schedule refreshes the scraped data and historical archive, and deployments can also be started manually from the Actions tab.
- Pull requests do not deploy to the public site.

To enable or verify Pages, open **Settings → Pages** in the repository and ensure **Source** is set to **GitHub Actions**. The workflow also requests Pages enablement through the official configure-pages action. The first deployment may take a few minutes to become available.

The Vite base path is selected only when `GITHUB_PAGES=true`, so local development and the existing root-path preview remain unchanged.
