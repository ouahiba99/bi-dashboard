import type { Source } from "./catalog.ts";
import type { Product } from "../services/catalog";
import { getActivitySignalValue, sourceCapabilities } from "./sourceCapabilities.ts";

const compact = (value: number) =>
  new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value);

export function getCatalogSignalLabel(source: Source): string {
  const labels = {
    availability: "Availability",
    scans: "Scans",
    "units-sold": "Units sold",
    "market-volume": "24h volume (USD)",
    "rating-count": "Rating count",
    reviews: "Reviews",
    none: "Activity",
  } as const;
  return labels[sourceCapabilities[source].activity];
}

export function getCatalogSignalValue(product: Product, source: Source): string {
  if (sourceCapabilities[source].activity === "availability") {
    return product.stock === null || product.stock === undefined
      ? "Not reported"
      : product.stock > 0 ? "In stock" : "Out of stock";
  }
  const value = getActivitySignalValue(product, source);
  return value === null ? "—" : compact(value);
}

export function getPrimaryMeasurement(product: Product, source: Source) {
  const expectedKind = sourceCapabilities[source].primaryMeasurement;
  return expectedKind
    ? product.measurements?.find((measurement) => measurement.kind === expectedKind) ?? null
    : null;
}

function measurementDimension(measurement: NonNullable<Product["measurements"]>[number]): string {
  if ("currency" in measurement) return measurement.currency.trim().toUpperCase();
  if ("unit" in measurement) return measurement.unit?.trim() ?? "unspecified";
  return "year";
}

export function canSortByPrimaryMeasure(products: Product[], source: Source): boolean {
  if (!sourceCapabilities[source].primaryMeasurement || !products.length) return false;
  const measurements = products.map((product) => getPrimaryMeasurement(product, source));
  if (measurements.some((measurement) => {
    if (!measurement || !Number.isFinite(measurement.value) || measurement.value < 0) return true;
    if ("currency" in measurement && !measurement.currency.trim()) return true;
    if ("unit" in measurement && !measurement.unit?.trim()) return true;
    return false;
  })) return false;
  return new Set(measurements.map((measurement) => measurementDimension(measurement!))).size === 1;
}

export {
  getActivitySignalValue,
  getActivitySortLabel,
  getRatingFilterLabel,
  getRatingSignalScore,
  getRatingSignalScale,
  getRatingSortLabel,
  hasActivitySignal,
  hasRatingSignal,
} from "./sourceCapabilities.ts";
