# BI Dashboard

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

```bash
npm run build
```

## Architecture

The UI submits source, search, category, and limit state to a catalog service. Provider adapters translate external payloads into a common product model. The normalization layer validates records with Zod, removes duplicates, calculates completeness and quality scores, adds source metadata, and returns a governed result set.

Successful responses are cached for five minutes. Identical in-flight requests are deduplicated. API requests timeout after eight seconds. Provider failures render source-specific offline snapshots and a retry control.

## Main files

- `src/App.tsx` — dashboard state, controls, metrics, charts, and table
- `src/services/catalog.ts` — API adapters, normalization, cache, validation, taxonomy, and fallback
- `src/components/EChart.tsx` — ECharts wrapper
- `src/styles.css` — responsive dashboard styles
