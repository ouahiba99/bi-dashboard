# BI Dashboard

<<<<<<< HEAD
A responsive React and TypeScript dashboard for exploring marketplace, book, food, beauty, and crypto catalog data across public APIs.

## Features

- Eight live data sources
- Search, category, tag, rating, sort, and result controls
- Zod runtime validation and normalized product records
- Duplicate removal and source provenance
- Completeness and quality metrics
- Median measure and category analysis
- Relevance ranking and quality sorting
- Paginated catalog results
- CSV export
- Caching, request deduplication, timeouts, refresh, and offline fallbacks
- Responsive desktop and mobile layout

## Data sources

- DummyJSON
- Fake Store API
- Mercado Libre
- EscolaJS / Platzi
- Open Library
- Open Food Facts
- CoinGecko
- Makeup API

## Run locally

```bash
npm install
npm run dev
```

Build:
=======
A responsive React and TypeScript dashboard for comparing live marketplace, book, and food catalog data. The app provides source switching, search, category and tag filtering, sorting, rating controls, and data-quality feedback in a compact BI interface.

## Features

- Live data from eight sources: DummyJSON, Fake Store, Mercado Libre, EscuelaJS/Platzi, Open Library, Open Food Facts, CoinGecko, and Makeup API
- Marketplace search and source-specific category filtering
- Category and tag controls normalized into readable labels
- Sorting by relevance, price, rating, or review volume
- Minimum-rating and result-count controls
- KPI cards for matching products, average price, rating, and review activity
- ECharts price, category, and rating visualizations
- Product details table
- 8-second API request timeout
- In-memory response caching
- Response latency and cache-status indicators
- Offline fallback data when an API is unavailable
- Runtime Zod validation and provider-record normalization
- Duplicate-record removal and governed cross-source IDs
- Data completeness and quality-score metrics
- Median-measure and category-count analysis
- CSV export of the visible filtered dataset
- Relevance ranking and quality-score sorting
- Paginated catalog results with configurable rows
- Source-aware measure labels and currency/units
- Responsive desktop and mobile layout

## Technology

- React 18
- TypeScript
- Vite
- Apache ECharts
- Zod-based project utilities

## Getting started

Requirements:

- Node.js 18 or newer
- npm

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173/`.

Create a production build:
>>>>>>> 93853dd (Add BI dashboard marketplace analytics app)

```bash
npm run build
```

<<<<<<< HEAD
## Architecture

The UI submits source, search, category, and limit state to a catalog service. Provider adapters translate external payloads into a common product model. The normalization layer validates records with Zod, removes duplicates, calculates completeness and quality scores, adds source metadata, and returns a governed result set.

Successful responses are cached for five minutes. Identical in-flight requests are deduplicated. API requests timeout after eight seconds. Provider failures render source-specific offline snapshots and a retry control.

## Main files

- `src/App.tsx` — dashboard state, controls, metrics, charts, and table
- `src/services/catalog.ts` — API adapters, normalization, cache, validation, taxonomy, and fallback
- `src/components/EChart.tsx` — ECharts wrapper
- `src/styles.css` — responsive dashboard styles
=======
Preview the production build:

```bash
npm run preview
```

## Data sources

| Source | Catalog | Live filtering |
|---|---|---|
| DummyJSON | Marketplace products | Search, category, limit, and rating sort |
| Fake Store | Retail products | Category and client-side search |
| Mercado Libre | Latin American marketplace | Search and result limit |
| EscuelaJS / Platzi | Marketplace products | Search, category, and result limit |
| Open Library | Books | Search, subject, and result limit |
| Open Food Facts | Food products | Search, category tags, and result limit |
| CoinGecko | Crypto assets | Search, crypto category, and result limit |
| Makeup API | Beauty products | Search, product type, and result limit |

The Mercado Libre, Open Library, and Open Food Facts integrations normalize source-specific identifiers into categories and tags for consistent dashboard controls.

## Project structure

- `src/App.tsx` — dashboard state, filtering, derived metrics, and UI composition
- `src/services/catalog.ts` — API adapters, provider normalization, cache, request deduplication, taxonomy, and offline fallback
- `src/components/EChart.tsx` — reusable ECharts React wrapper
- `src/components/registry.tsx` — chart component definitions
- `src/engine/` — data processing, schema, and generated property-form utilities
- `src/styles.css` — dashboard and responsive styles
- `src/sales.json` — example BI data

## Controls

Use **Search** to query the selected source. Use the category and tag dropdowns to narrow the returned catalog, sort the visible records, set a minimum rating, or change the number of live results.

**Reset** restores the dashboard filters. **Refresh** retries the current live request. **Export CSV** downloads the currently visible, filtered records. If an API times out or fails, the app displays an offline snapshot and an explanatory status notice.

## Architecture design

### High-level data flow

```mermaid
flowchart LR
    U[User] --> UI[React dashboard UI]
    UI --> C[Control state]
    C --> S[Source and search coordinator]
    S --> A{Selected API adapter}

    A -->|Live request| D[DummyJSON]
    A -->|Live request| F[Fake Store]
    A -->|Live request| M[Mercado Libre]
    A -->|Live request| O[Open Library]
    A -->|Live request| N[Open Food Facts]

    D --> NORM[Normalize to Product model]
    F --> NORM
    M --> NORM
    O --> NORM
    N --> NORM

    NORM --> CACHE[In-memory response cache]
    CACHE --> FILTER[Category, tag, rating, and sort filters]
    FILTER --> KPI[KPI calculations]
    FILTER --> CHARTS[ECharts visualizations]
    FILTER --> TABLE[Product catalog table]

    S -->|Timeout or failure| FALLBACK[Offline fallback products]
    FALLBACK --> FILTER
```

### Component responsibilities

- **App shell** — owns source, search, category, tag, sorting, rating, result-limit, loading, latency, cache, and error state.
- **API adapters** — translate provider-specific endpoints and payloads into the common `Product` model.
- **Request layer** — applies an 8-second `AbortController` timeout and rejects unsuccessful HTTP responses.
- **Normalization and quality layer** — converts slugs and provider-specific fields into human-readable categories and tags, validates records with Zod, removes duplicates, adds source provenance, and calculates completeness and quality scores.
- **Cache** — stores successful responses by source, submitted search, category, and result limit for the lifetime of the page.
- **Filter layer** — derives visible products from category, tag, and minimum-rating selections and applies UI sorting.
- **View layer** — computes KPIs and feeds ECharts and the catalog table from the same filtered dataset.
- **Fallback layer** — preserves dashboard usability when a provider is unavailable or does not respond in time.

### Common product model

```text
Product
- id
- name
- brand
- category
- tags
- price
- rating
- stock
- reviews
- discount
- image
- source
- measureLabel
- currency
- completeness
- qualityScore
```

### Resilience and performance

1. The UI submits a search and updates the requested source and filters.
2. The app generates a cache key from the request parameters.
3. A cached response is rendered immediately when available.
4. Otherwise, the selected API adapter uses a timeout-protected request.
5. Successful provider data is normalized and cached before rendering.
6. Client-side filters operate on normalized records without additional network calls.
7. Request failures return a source-specific offline snapshot and a retryable error notice.

## API considerations

Live data depends on third-party API availability and browser CORS support. The dashboard uses an 8-second timeout and aborts slow requests. Successful responses are cached for the current browser session and reused for identical source, search, category, and result-limit combinations.

## Scripts

- `npm run dev` — start Vite development mode
- `npm run build` — type-check and produce a production build
- `npm run preview` — preview the production build locally
>>>>>>> 93853dd (Add BI dashboard marketplace analytics app)
