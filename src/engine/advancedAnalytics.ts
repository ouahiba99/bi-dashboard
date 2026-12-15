export type AnalyticsMeasurement =
  | { kind: "price" | "crypto_price" | "market_cap" | "market_volume"; value: number; currency: string }
  | { kind: "package_quantity"; value: number; unit: string | null }
  | { kind: "publication_year"; value: number }
  | { kind: "circulating_supply"; value: number; unit: string };

export type AnalyticsProduct = {
  id: number | string;
  name: string;
  category: string;
  source?: string;
  measurements?: AnalyticsMeasurement[];
  rating?: number | null;
  stock?: number | null;
  sourceUrl?: string | null;
};

export type CategoryBenchmark = {
  category: string;
  measurementKind: AnalyticsMeasurement["kind"];
  dimension: string;
  sampleCount: number;
  median: number;
  ratingCount: number;
  availabilityCount: number;
};

export type OutlierFlag = {
  id: number | string;
  key: string;
  value: number;
  median: number;
  direction: "high" | "low";
  group: string;
};

export function analyticsProductKey(product: AnalyticsProduct): string {
  return `${product.source ?? "unknown"}:${product.id}:${product.name}`;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function quartiles(values: number[]): { q1: number; q3: number } | null {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length < 4) return null;
  const middle = Math.floor(sorted.length / 2);
  const lower = sorted.slice(0, middle);
  const upper = sorted.slice(sorted.length % 2 ? middle + 1 : middle);
  const q1 = median(lower);
  const q3 = median(upper);
  return q1 === null || q3 === null ? null : { q1, q3 };
}

export function getComparableMeasurement(product: AnalyticsProduct): AnalyticsMeasurement | null {
  const measurement = product.measurements?.find((item) =>
    Number.isFinite(item.value) && item.value >= 0
  );
  if (!measurement) return null;
  if ("currency" in measurement && !measurement.currency.trim()) return null;
  if ("unit" in measurement && !measurement.unit?.trim()) return null;
  return measurement;
}

export function measurementDimension(measurement: AnalyticsMeasurement): string {
  if ("currency" in measurement) return measurement.currency.toUpperCase();
  if ("unit" in measurement) return measurement.unit?.trim().toLowerCase() ?? "unspecified";
  return "year";
}

/** Groups by category, metric kind, and exact currency/unit; no FX or unit conversion is implied. */
export function buildCategoryBenchmarks(products: AnalyticsProduct[]): CategoryBenchmark[] {
  const groups = new Map<string, AnalyticsProduct[]>();
  for (const product of products) {
    const measurement = getComparableMeasurement(product);
    if (!measurement) continue;
    const dimension = measurementDimension(measurement);
    const key = [product.category.trim().toLowerCase(), measurement.kind, dimension].join("|");
    groups.set(key, [...(groups.get(key) ?? []), product]);
  }

  return [...groups.values()].map((items) => {
    const first = getComparableMeasurement(items[0])!;
    const values = items.map((item) => getComparableMeasurement(item)!.value);
    return {
      category: items[0].category,
      measurementKind: first.kind,
      dimension: measurementDimension(first),
      sampleCount: items.length,
      median: median(values)!,
      ratingCount: items.filter((item) => item.rating !== null && item.rating !== undefined && Number.isFinite(item.rating)).length,
      availabilityCount: items.filter((item) => item.stock !== null && item.stock !== undefined).length,
    };
  }).sort((a, b) => a.category.localeCompare(b.category) ||
    a.measurementKind.localeCompare(b.measurementKind) || a.dimension.localeCompare(b.dimension));
}

/** IQR flags are advisory only. Small groups are deliberately left unclassified. */
export function detectMeasurementOutliers(products: AnalyticsProduct[], minimumSampleSize = 4): OutlierFlag[] {
  const groups = new Map<string, Array<{ product: AnalyticsProduct; value: number }>>();
  for (const product of products) {
    const measurement = getComparableMeasurement(product);
    if (!measurement) continue;
    const group = [product.category.trim().toLowerCase(), measurement.kind, measurementDimension(measurement)].join("|");
    groups.set(group, [...(groups.get(group) ?? []), { product, value: measurement.value }]);
  }

  const flags: OutlierFlag[] = [];
  for (const [group, entries] of groups) {
    if (entries.length < minimumSampleSize) continue;
    const values = entries.map((entry) => entry.value);
    const bounds = quartiles(values);
    const center = median(values);
    if (!bounds || center === null) continue;
    const spread = bounds.q3 - bounds.q1;
    const lower = bounds.q1 - 1.5 * spread;
    const upper = bounds.q3 + 1.5 * spread;
    for (const entry of entries) {
      if (entry.value < lower || entry.value > upper) {
        flags.push({
          id: entry.product.id,
          key: analyticsProductKey(entry.product),
          value: entry.value,
          median: center,
          direction: entry.value > upper ? "high" : "low",
          group,
        });
      }
    }
  }
  return flags;
}

export function getDataQualityFlags(product: AnalyticsProduct): string[] {
  const flags: string[] = [];
  if (!getComparableMeasurement(product)) flags.push("measurement_unavailable");
  if (product.rating === null || product.rating === undefined) flags.push("rating_unavailable");
  if (!product.sourceUrl) flags.push("source_link_unavailable");
  if (product.stock === null || product.stock === undefined) flags.push("availability_unavailable");
  return flags;
}
