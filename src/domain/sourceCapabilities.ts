import type { Measurement, Source } from "./catalog.ts";

export type RatingSignal = "stars" | "nutrition-grade" | "none";
export type ActivitySignal = "reviews" | "rating-count" | "units-sold" | "scans" | "market-volume" | "availability" | "none";
export type AvailabilitySignal = "quantity" | "binary" | "none";

/**
 * Single source of truth for provider field capabilities.
 * Unsupported fields are not missing data; they are outside the provider contract.
 */
export const sourceCapabilities: Record<Source, {
  primaryMeasurement: Measurement["kind"] | null;
  rating: RatingSignal;
  ratingMax: number | null;
  activity: ActivitySignal;
  availability: AvailabilitySignal;
}> = {
  dummy: { primaryMeasurement: "price", rating: "stars", ratingMax: 5, activity: "reviews", availability: "quantity" },
  fake: { primaryMeasurement: "price", rating: "stars", ratingMax: 5, activity: "rating-count", availability: "none" },
  mercadolibre: { primaryMeasurement: "price", rating: "none", ratingMax: null, activity: "units-sold", availability: "quantity" },
  platzi: { primaryMeasurement: "price", rating: "none", ratingMax: null, activity: "none", availability: "none" },
  openlibrary: { primaryMeasurement: "publication_year", rating: "stars", ratingMax: 5, activity: "rating-count", availability: "none" },
  openfood: { primaryMeasurement: "package_quantity", rating: "nutrition-grade", ratingMax: 5, activity: "scans", availability: "none" },
  coingecko: { primaryMeasurement: "crypto_price", rating: "none", ratingMax: null, activity: "market-volume", availability: "none" },
  makeup: { primaryMeasurement: "price", rating: "stars", ratingMax: 5, activity: "none", availability: "none" },
  webdata: { primaryMeasurement: "price", rating: "stars", ratingMax: 5, activity: "availability", availability: "binary" },
};

export type SourceSignalRecord = {
  rating?: number | null;
  nutritionGrade?: "a" | "b" | "c" | "d" | "e" | null;
  reviews?: number | null;
  ratingCount?: number | null;
  salesCount?: number | null;
  scanCount?: number | null;
  marketVolume?: number | null;
  stock?: number | null;
};

const gradeRank = { e: 1, d: 2, c: 3, b: 4, a: 5 } as const;

export function getRatingSignalScore(record: SourceSignalRecord, source: Source): number | null {
  const signal = sourceCapabilities[source].rating;
  if (signal === "nutrition-grade") return record.nutritionGrade ? gradeRank[record.nutritionGrade] : null;
  if (signal === "stars") {
    const maximum = sourceCapabilities[source].ratingMax;
    return typeof record.rating === "number" && Number.isFinite(record.rating) &&
      record.rating >= 0 && maximum !== null && record.rating <= maximum
      ? record.rating
      : null;
  }
  return null;
}

export function getRatingSignalScale(source: Source): number | null {
  return sourceCapabilities[source].ratingMax;
}

export function hasRatingSignal(records: SourceSignalRecord[], source: Source): boolean {
  return records.some((record) => getRatingSignalScore(record, source) !== null);
}

export function getActivitySignalValue(record: SourceSignalRecord, source: Source): number | null {
  const signal = sourceCapabilities[source].activity;
  const value = signal === "reviews" ? record.reviews
    : signal === "rating-count" ? record.ratingCount
      : signal === "units-sold" ? record.salesCount
        : signal === "scans" ? record.scanCount
          : signal === "market-volume" ? record.marketVolume
            : signal === "availability" ? record.stock
              : null;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function hasActivitySignal(records: SourceSignalRecord[], source: Source): boolean {
  return records.some((record) => getActivitySignalValue(record, source) !== null);
}

export function getRatingSortLabel(source: Source): string {
  return sourceCapabilities[source].rating === "nutrition-grade" ? "Highest Nutri-Score grade" : "Highest rating";
}

export function getRatingFilterLabel(source: Source): string {
  return sourceCapabilities[source].rating === "nutrition-grade" ? "Minimum Nutri-Score grade" : "Minimum rating";
}

export function getActivitySortLabel(source: Source): string {
  const labels: Record<ActivitySignal, string> = {
    reviews: "Most reviews",
    "rating-count": "Most ratings",
    "units-sold": "Most sold",
    scans: "Most scans",
    "market-volume": "Highest 24h volume",
    availability: "Availability",
    none: "Activity unavailable",
  };
  return labels[sourceCapabilities[source].activity];
}
