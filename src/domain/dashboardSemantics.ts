import type { Source } from "./catalog.ts";
import type { Product } from "../services/catalog";

const compact = (value: number) =>
  new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value);

export function getCatalogSignalLabel(source: Source): string {
  if (source === "webdata") return "Availability";
  if (source === "openfood") return "Scans";
  if (source === "mercadolibre") return "Units sold";
  if (source === "coingecko") return "24h volume (USD)";
  if (source === "openlibrary" || source === "fake") return "Rating count";
  if (source === "dummy") return "Reviews";
  return "Reviews";
}

export function getCatalogSignalValue(product: Product, source: Source): string {
  if (source === "webdata") {
    return product.stock === null || product.stock === undefined
      ? "Not reported"
      : product.stock > 0 ? "In stock" : "Out of stock";
  }
  const value = source === "openfood"
    ? product.scanCount
    : source === "mercadolibre"
      ? product.salesCount
      : source === "coingecko"
        ? product.marketVolume
        : product.reviews ?? product.ratingCount;
  return value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : compact(value);
}

export function canSortByPrimaryMeasure(products: Product[], source: Source): boolean {
  const measurements = products.map((product) => product.measurements?.[0] ?? null).filter(Boolean);
  if (!measurements.length) return false;
  if (source !== "openfood") return true;
  const units = measurements.map((measurement) =>
    measurement && "unit" in measurement ? measurement.unit : null
  );
  return units.every((unit) => typeof unit === "string" && unit.length > 0) &&
    new Set(units).size === 1;
}
