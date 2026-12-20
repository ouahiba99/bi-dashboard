import type { Measurement } from "./catalog";
import { sourceCapabilities } from "./sourceCapabilities.ts";

export type InsightSource =
  | "dummy" | "fake" | "mercadolibre" | "platzi"
  | "openlibrary" | "openfood" | "coingecko" | "makeup" | "webdata";

export type InsightRecord = {
  id: number | string;
  name: string;
  category: string;
  measurements?: Measurement[];
  rating?: number | null;
  stock?: number | null;
  reviews?: number | null;
  salesCount?: number | null;
  scanCount?: number | null;
  nutritionGrade?: "a" | "b" | "c" | "d" | "e" | null;
  marketCap?: number | null;
  marketVolume?: number | null;
  completeness?: number;
};

export type InsightCard = {
  label: string;
  value: string;
  detail: string;
  tone: "neutral" | "positive" | "warning";
};

export type CatalogInsightBrief = {
  headline: string;
  context: string;
  cards: InsightCard[];
  caveat: string;
};

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function percent(part: number, whole: number): string {
  return whole ? `${Math.round((part / whole) * 100)}%` : "—";
}

function formatCurrency(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency", currency, maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency}`;
  }
}

function formatCompact(value: number): string {
  return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function buildCatalogInsightBrief(
  records: InsightRecord[],
  source: InsightSource,
): CatalogInsightBrief {
  const count = records.length;
  const cards: InsightCard[] = [];
  const categories = new Map<string, number>();
  records.forEach((record) => categories.set(record.category, (categories.get(record.category) ?? 0) + 1));
  const leadingCategory = [...categories.entries()].sort((a, b) => b[1] - a[1])[0];

  if (!count) {
    return {
      headline: "No records to interpret yet",
      context: "Run a search or broaden the filters to generate a decision brief.",
      cards: [],
      caveat: "No conclusion is drawn from an empty result set.",
    };
  }

  if (source === "openfood") {
    const graded = records.filter((record) => record.nutritionGrade);
    const gradeA = graded.filter((record) => record.nutritionGrade === "a").length;
    const scans = records.filter((record) => record.scanCount !== null && record.scanCount !== undefined);
    cards.push({
      label: "Nutri-Score A share",
      value: percent(gradeA, graded.length),
      detail: `${gradeA} of ${graded.length} products with a reported grade`,
      tone: graded.length && gradeA / graded.length >= 0.5 ? "positive" : "neutral",
    });
    cards.push({
      label: "Grade coverage",
      value: percent(graded.length, count),
      detail: `${graded.length} of ${count} records include a Nutri-Score`,
      tone: graded.length / count < 0.6 ? "warning" : "neutral",
    });
    cards.push({
      label: "Scan activity",
      value: scans.length ? formatCompact(scans.reduce((sum, item) => sum + (item.scanCount ?? 0), 0)) : "—",
      detail: `${scans.length} records report scan counts; scans are not sales`,
      tone: "neutral",
    });
  } else if (source === "openlibrary") {
    const years = records.map((record) => record.measurements?.find((item) => item.kind === "publication_year")?.value).filter((value): value is number => value !== undefined && Number.isFinite(value) && value > 0);
    const center = median(years);
    cards.push({
      label: "Median publication year",
      value: center === null ? "—" : String(Math.round(center)),
      detail: `${years.length} of ${count} records have a usable publication year`,
      tone: years.length / count < 0.6 ? "warning" : "neutral",
    });
    cards.push({
      label: "Publication-year coverage",
      value: percent(years.length, count),
      detail: "Missing years are excluded, not treated as zero.",
      tone: years.length / count < 0.6 ? "warning" : "positive",
    });
  } else if (source === "coingecko") {
    const caps = records.filter((record) => record.marketCap !== null && record.marketCap !== undefined && record.marketCap > 0);
    const total = caps.reduce((sum, item) => sum + (item.marketCap ?? 0), 0);
    const leader = [...caps].sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0))[0];
    cards.push({
      label: "Reported market cap",
      value: total ? formatCurrency(total, "USD") : "—",
      detail: `${caps.length} of ${count} assets report market capitalization`,
      tone: caps.length / count < 0.6 ? "warning" : "neutral",
    });
    cards.push({
      label: "Largest asset share",
      value: leader && total ? percent(leader.marketCap ?? 0, total) : "—",
      detail: leader ? `${leader.name} leads the returned set by reported market cap` : "No market-cap data available.",
      tone: leader && total && (leader.marketCap ?? 0) / total > 0.6 ? "warning" : "neutral",
    });
    const volumes = records.filter((record) => record.marketVolume !== null && record.marketVolume !== undefined);
    cards.push({
      label: "24h volume coverage",
      value: percent(volumes.length, count),
      detail: `${volumes.length} assets report volume; volume is not market capitalization`,
      tone: "neutral",
    });
  } else {
    const prices = records.flatMap((record) => {
      const measure = record.measurements?.find((item) => item.kind === "price");
      return measure && "currency" in measure ? [{ value: measure.value, currency: measure.currency }] : [];
    });
    const byCurrency = new Map<string, number[]>();
    prices.forEach((item) => byCurrency.set(item.currency, [...(byCurrency.get(item.currency) ?? []), item.value]));
    if (byCurrency.size) {
      for (const [currency, values] of byCurrency) {
        const center = median(values)!;
        const sorted = [...values].sort((a, b) => a - b);
        cards.push({
          label: byCurrency.size > 1 ? `Median price · ${currency}` : "Median listed price",
          value: formatCurrency(center, currency),
          detail: `${values.length} of ${count} records priced in ${currency}; currencies are kept separate.`,
          tone: "neutral",
        });
        if (byCurrency.size === 1) {
          cards.push({
            label: "Observed price range",
            value: `${formatCurrency(sorted[0], currency)} – ${formatCurrency(sorted[sorted.length - 1], currency)}`,
            detail: "Minimum to maximum in the returned sample; not a market-wide estimate.",
            tone: "neutral",
          });
        }
      }
    } else {
      cards.push({
        label: "Price coverage",
        value: "0%",
        detail: "No comparable price measurement is available.",
        tone: "warning",
      });
    }

    if (sourceCapabilities[source].rating === "stars") {
      const rated = records.filter((record) => record.rating !== null && record.rating !== undefined && Number.isFinite(record.rating));
      const averageRating = rated.length ? rated.reduce((sum, item) => sum + (item.rating ?? 0), 0) / rated.length : null;
      cards.push({
        label: "Rating coverage",
        value: percent(rated.length, count),
        detail: averageRating === null ? "No source-reported ratings available." : `Mean source rating ${averageRating.toFixed(2)} across ${rated.length} records; scale is provider-defined.`,
        tone: rated.length / count < 0.5 ? "warning" : "neutral",
      });
    }

    const inventory = records.filter((record) => record.stock !== null && record.stock !== undefined && Number.isFinite(record.stock));
    if (source === "webdata") {
      const available = inventory.filter((record) => (record.stock ?? 0) > 0).length;
      cards.push({
        label: "Book availability",
        value: percent(available, inventory.length),
        detail: `${available} of ${inventory.length} records have a positive availability flag; ${count - inventory.length} have no status`,
        tone: inventory.length && available / inventory.length >= 0.8 ? "positive" : "neutral",
      });
    } else if (inventory.length) {
      const lowStock = inventory.filter((record) => (record.stock ?? 0) > 0 && (record.stock ?? 0) <= 5);
      cards.push({
        label: "Low-stock records",
        value: percent(lowStock.length, inventory.length),
        detail: `${lowStock.length} of ${inventory.length} records with inventory show 1–5 units; ${count - inventory.length} have no inventory value`,
        tone: lowStock.length / inventory.length >= 0.2 ? "warning" : "neutral",
      });
      const outOfStock = inventory.filter((record) => record.stock === 0);
      cards.push({
        label: "Out-of-stock records",
        value: percent(outOfStock.length, inventory.length),
        detail: `${outOfStock.length} records report zero inventory; ${count - inventory.length} records have no inventory value`,
        tone: outOfStock.length ? "warning" : "positive",
      });
    }
  }

  const completenessValues = records.map((record) => record.completeness).filter((value): value is number => value !== undefined && Number.isFinite(value));
  const averageCompleteness = completenessValues.length ? completenessValues.reduce((sum, value) => sum + value, 0) / completenessValues.length : null;
  if (averageCompleteness !== null) {
    cards.push({
      label: "Core-field completeness",
      value: `${Math.round(averageCompleteness)}%`,
      detail: `Average across ${completenessValues.length} records (name, brand, category and image fields).`,
      tone: averageCompleteness < 70 ? "warning" : "positive",
    });
  }

  const headline = leadingCategory
    ? `Most represented category: ${leadingCategory[0]} (${leadingCategory[1]} records · ${percent(leadingCategory[1], count)} of sample)`
    : "Catalog overview";
  const context = `${count.toLocaleString()} records in the current filtered sample across ${categories.size} categories.`;
  const caveat = source === "coingecko"
    ? "Market capitalization and trading volume describe different things. This brief uses only returned assets and is not a full-market valuation."
    : source === "openfood"
      ? "Nutrition grades and scan counts are source-reported. Scan activity is not a measure of purchases or product quality."
      : source === "openlibrary"
        ? "Publication years describe catalog metadata, not current book availability or sales."
        : "These are descriptive statistics for the current provider response, not a representative estimate of the entire market.";

  return { headline, context, cards, caveat };
}
