export type Source =
  | "dummy"
  | "fake"
  | "mercadolibre"
  | "platzi"
  | "openlibrary"
  | "openfood"
  | "coingecko"
  | "makeup"
  | "webdata";

export type CurrencyCode = "USD" | "BRL" | "EUR" | string;

export type Measurement =
  | { kind: "price"; value: number; currency: CurrencyCode }
  | { kind: "publication_year"; value: number }
  | { kind: "package_quantity"; value: number; unit: string | null }
  | { kind: "crypto_price"; value: number; currency: CurrencyCode }
  | { kind: "market_cap"; value: number; currency: CurrencyCode }
  | { kind: "market_volume"; value: number; currency: CurrencyCode }
  | { kind: "circulating_supply"; value: number; unit: string };

export interface CatalogItem {
  id: string;
  source: Source;
  name: string;
  brand: string | null;
  category: string;
  tags: string[];
  image: string | null;
  sourceUrl: string | null;
  measurements: Measurement[];
  rating: number | null;
  ratingCount: number | null;
  inventoryCount: number | null;
  salesCount: number | null;
  nutritionGrade: "a" | "b" | "c" | "d" | "e" | null;
  scanCount: number | null;
  discountPercent: number | null;
  fetchedAt: string;
}

export const isValidMeasurement = (measurement: Measurement): boolean => {
  if (!Number.isFinite(measurement.value) || measurement.value < 0) return false;
  if (measurement.kind === "price" || measurement.kind === "crypto_price" ||
      measurement.kind === "market_cap" || measurement.kind === "market_volume") {
    return Boolean(measurement.currency);
  }
  if (measurement.kind === "package_quantity" || measurement.kind === "circulating_supply") {
    return Boolean(measurement.unit);
  }
  return true;
};

export const getMeasurement = (
  item: CatalogItem,
  kind: Measurement["kind"],
): Measurement | undefined => item.measurements.find((measurement) => measurement.kind === kind);
