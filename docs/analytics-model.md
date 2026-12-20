# Analytics model and interpretation rules

The dashboard is a **multi-domain catalog intelligence workspace**, not a universal product-ranking engine. Marketplace listings, books, food products and crypto assets do not share one business meaning for price, rating, inventory or activity. The UI must preserve those distinctions.

## Grain and provenance
- The primary analytical grain is one normalized provider record (`source` + provider record ID).
- Every record retains its provider identity, provider URL, source-specific attributes and typed measurements.
- Provider responses are descriptive samples. They are not assumed to represent a complete market, population or time period.
- A cached response and an offline fallback must never be presented as a fresh live observation.
- Historical book metrics are daily category aggregates and must remain separate from current record-level observations.

## Typed measurement rules
`Measurement` is a discriminated union. The `kind` defines semantic meaning; `currency` or `unit` defines the comparison dimension.

| Domain | Primary analytical measure | Separate signals | Do not imply |
|---|---|---|---|
| Retail / marketplace | `price` grouped by exact currency | provider rating, review count, inventory, reported sales | Currency equivalence, total addressable market or true market share |
| Books | `publication_year` for Open Library; GBP `price` for Books to Scrape | ratings, stock status, category and daily history | A publication year is a price; catalog coverage is market coverage |
| Food | source-reported Nutri-Score and scan activity | package quantity with exact unit | Scan count is purchases; different package units are comparable |
| Crypto | `crypto_price`, market cap and market volume | circulating supply | Price, market cap and trading volume are interchangeable |

Never average values across different currencies, units or measurement kinds. Do not convert units or currencies unless an explicit, versioned conversion source and timestamp are available.

## Decision brief definitions
- **Median listed price:** median of returned `price` measurements within one exact currency group.
- **Observed price range:** minimum and maximum in the returned sample, not a market-wide range.
- **Rating / grade coverage:** records with a provider-supported rating or Nutri-Score divided by records from providers that support that signal. Unsupported capabilities are excluded from the denominator. Provider scales are provider-defined; cross-provider averages are prohibited.
- **Low-stock records:** retail records with reported inventory from 1 through 5, divided only by records with a reported inventory value. Zero-stock records are shown separately. This is descriptive, not a reorder recommendation.
- **Book availability:** Books to Scrape provides a binary in-stock flag, not a unit quantity. Report the share of known records marked available; never apply the 1–5 unit low-stock threshold to this source.
- **Nutri-Score A share:** grade-A records divided by records with a reported grade; grade coverage is reported separately.
- **Scan activity:** sum of source-reported scans; never labeled sales or purchases.
- **Largest asset share:** largest reported market cap divided by the sum of reported market caps in the returned asset sample. It is not global crypto market share.
- **Publication year:** median of valid positive publication years. Missing years are excluded, not coerced to zero.
- **Core-field completeness:** average completeness for name, brand, category and image. It is metadata coverage, not a validated quality score.

## UI contract
Every insight must show its denominator or sample size, preserve missingness, and include a caveat when the sample could be misread. Benchmark coverage denominators include only records whose provider contract supports the signal; unsupported fields are not missing values. Empty or low-coverage samples should say there is insufficient evidence instead of manufacturing a recommendation.

The dashboard may describe what the sample shows. It must not claim causality, market leadership, demand, profitability, purchase intent or business opportunity without suitable external evidence and a clearly defined population.