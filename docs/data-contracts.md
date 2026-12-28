# Data contracts and data dictionary

## Scope and analytical grain

The live catalog grain is one provider record. Its identity is the pair: **(source, provider-native ID)**.

A title, brand, category, image, or price is not an identity key. Display names can be corrected and prices can change without creating a new entity. Numeric and string IDs are retained as supplied and remain type-distinct during normalization.

Books to Scrape supplies a canonical product URL and uses it as its record ID. The committed legacy snapshot predates that field; legacy rows receive a deterministic title/category fallback key, never a row-position key.

The daily history grain is different: one daily category aggregate per UTC date. It is not a record-level catalog.

## Current normalized application record

The app currently uses Product from src/services/catalog.ts. Its fields are:

| Field | Type / meaning |
|---|---|
| id | Provider-native number or string ID; stable within its provider |
| source | Provider key; always assigned by normalization |
| name, brand, category | Display and taxonomy fields; unknown brand/category use explicit fallback labels |
| tags | Normalized lowercase tags used for filtering |
| price, rating, stock, reviews, discount | Legacy compatibility fields; nullable where not reported |
| measurements | Typed semantic measurements; preferred for analytics |
| publicationYear, packageQuantity, marketCap, marketVolume, circulatingSupply | Source-specific compatibility projections |
| nutritionGrade | Source-reported Nutri-Score grade A–E |
| scanCount, salesCount, ratingCount | Provider-reported activity/coverage fields |
| image, sourceUrl | Optional image and record-level source link |
| completeness | Percentage of four core metadata fields present: name, known brand, known category, image |

qualityScore is intentionally not part of the contract. The current completeness percentage measures only metadata presence; it is not a validated measure of accuracy, trustworthiness, usefulness, or overall data quality.

CatalogItem in src/domain/catalog.ts is a stricter domain interface from an ongoing model migration. The app's Product type is still the active compatibility contract. Keep both in sync until the migration is complete, and do not assume they are interchangeable.

## Typed measurement contract

Measurement is a discriminated union. The kind determines semantic meaning; currency or unit determines the comparison dimension.

| Kind | Meaning | Required dimension |
|---|---|---|
| price | Retail listing price | Currency code |
| crypto_price | Crypto asset price | Currency code |
| market_cap | Reported crypto market capitalization | Currency code |
| market_volume | Reported crypto trading volume | Currency code |
| publication_year | Book publication year | Calendar year |
| package_quantity | Food package quantity | Exact unit; null means unknown and is not comparable |
| circulating_supply | Circulating token supply | Unit, currently tokens |

A valid numeric value must be finite and non-negative. Zero is valid. Unknown values are null. A package quantity with a null unit may be retained as a raw source observation but must be excluded from cross-record comparisons.

Currency codes are compared case-insensitively after uppercase normalization. Unit symbols are case-sensitive and must retain their exact source representation. No automatic FX or unit conversion is performed.

## Provider capability matrix

The registry in src/domain/sourceCapabilities.ts is the code-level source of truth. Update it when adding a provider or changing provider semantics.

| Provider | Primary measure | Rating/filter meaning | Activity signal | Availability |
|---|---|---|---|---|
| DummyJSON | Retail price, USD | Customer stars | Reviews | Numeric quantity |
| Fake Store | Retail price, USD | Customer stars | Rating count | Not supplied |
| Mercado Libre (Brazil) | Listing price, BRL | Not supplied | Units sold | Numeric available quantity when reported |
| Platzi Store | Retail price, USD | Not supplied | Not supplied | Not supplied |
| Open Library | Publication year | Source-reported stars | Rating count | Not supplied |
| Open Food Facts | Package quantity, exact unit | Nutri-Score grade A–E, not stars | Scan count | Not supplied |
| CoinGecko | Crypto price, USD | Not supplied | 24-hour volume, USD | Not supplied |
| Makeup API | Retail price, USD when present | Source-reported stars | Not supplied | Not supplied |
| Books to Scrape | Retail price, GBP | 1–5 source stars | Availability status | Binary in-stock flag |

The registry declares a five-point maximum for all current star-rating providers and for the Nutri-Score ordinal filter rank. The normalized Product rating schema rejects values above 5; do not silently rescale an undocumented provider rating.\n\nA missing field from an unsupported capability is not a quality defect. A missing field from a supported capability may be emitted as a coverage flag. The UI must disable controls when the current sample has no values for the relevant supported signal.

## Metric and missingness rules

- Never replace missing values with zero. Zero stock, zero price, and zero volume are valid observations when the provider actually reports them.
- A provider's absent rating is not a zero-star rating.
- Nutri-Score is categorical. The app maps A–E to an ordinal rank only for grade filtering/sorting; it is not a customer-star score and must not enter average-star calculations.
- Books to Scrape availability is binary. It is not a unit inventory count.
- Open Food Facts scans are not purchases or sales.
- Mercado Libre sold quantity is not the same as available quantity.
- CoinGecko market cap and 24-hour volume are separate metrics.
- Publication year is not a price.
- Completeness is metadata coverage for four declared fields, not an accuracy or quality score.

## Comparability and aggregation

A benchmark group must match all of:

1. Normalized category.
2. Measurement kind.
3. Exact currency or unit dimension.

For source-specific primary measurements, use sourceCapabilities[source].primaryMeasurement; do not blindly take the first numeric field. Missing or dimensionless measurements are excluded. Benchmark medians include a sample count. IQR outlier flags require at least four observations and are advisory; they never delete or rewrite source records.

The current analytics can combine same-kind, same-currency records across providers for descriptive comparison. This is not a claim that the providers' samples represent the same population or that their category taxonomies are perfectly equivalent. Rating averages are not combined across providers.

## Data-quality flags

CSV data-quality flags are source-aware missingness indicators, not a universal score. Current flag meanings include:

- measurement_unavailable: no usable primary measurement for a source that declares one.
- rating_unavailable: no source rating where star ratings are supported.
- nutrition_grade_unavailable: no Nutri-Score where that signal is supported.
- activity_unavailable: no provider-specific activity value for a source that declares one.
- availability_unavailable: no availability value where the source declares availability.
- source_link_unavailable: no record-level source link is available.

Do not flag unsupported rating or inventory fields simply because they are null.

## Validation boundaries

- Provider adapters own raw response mapping.
- normalizeCatalog owns canonical field cleanup, typed measurement construction, identity deduplication, and normalized Product Zod validation.
- The static books dataset has a strict Zod schema in src/domain/books.ts; product URLs are optional only to preserve the committed legacy snapshot and are required in new scraper output.
- Saved comparison snapshots and reports have their own strict, versioned Zod schemas in src/engine/savedComparisons.ts.
- Any persisted schema change needs a compatibility or migration decision. Do not silently bump/remove localStorage fields.

## Retired providers

Mercado Libre is not offered in the UI or in cross-provider comparisons because its search API requires an OAuth token. Its field contract above still applies to saved snapshots.
