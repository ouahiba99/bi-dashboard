import { z } from "zod";
import type { Product } from "../services/catalog.ts";
import { sourceCapabilities } from "../domain/sourceCapabilities.ts";
import { csvCell } from "./csv.ts";
import {
  buildCategoryBenchmarks,
  detectMeasurementOutliers,
  type CategoryBenchmark,
  type OutlierFlag,
} from "./advancedAnalytics.ts";

const isoTimestamp = z.string().refine((value) => {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}, "Expected canonical ISO 8601 UTC timestamp");

const comparisonSource = z.enum([
  "dummy",
  "fake",
  "mercadolibre",
  "platzi",
  "openlibrary",
  "openfood",
  "coingecko",
  "makeup",
]);

const measurementSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("price"), value: z.number().finite().nonnegative(), currency: z.string().min(1) }).strict(),
  z.object({ kind: z.literal("crypto_price"), value: z.number().finite().nonnegative(), currency: z.string().min(1) }).strict(),
  z.object({ kind: z.literal("market_cap"), value: z.number().finite().nonnegative(), currency: z.string().min(1) }).strict(),
  z.object({ kind: z.literal("market_volume"), value: z.number().finite().nonnegative(), currency: z.string().min(1) }).strict(),
  z.object({ kind: z.literal("publication_year"), value: z.number().int().min(0) }).strict(),
  z.object({ kind: z.literal("package_quantity"), value: z.number().finite().nonnegative(), unit: z.string().nullable() }).strict(),
  z.object({ kind: z.literal("circulating_supply"), value: z.number().finite().nonnegative(), unit: z.string().min(1) }).strict(),
]);

export const ComparisonRecordSchema = z.object({
  id: z.union([z.number().finite().nonnegative(), z.string().trim().min(1)]),
  name: z.string().trim().min(1).max(300),
  category: z.string().trim().min(1).max(160),
  source: comparisonSource,
  measurements: z.array(measurementSchema).max(12),
  rating: z.number().finite().nullable(),
  nutritionGrade: z.enum(["a", "b", "c", "d", "e"]).nullable().optional(),
  stock: z.number().finite().nonnegative().nullable(),
  sourceUrl: z.string().max(2048).nullable(),
}).strict();

export const SavedComparisonScenarioSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
  query: z.string().max(160),
  limit: z.union([z.literal(10), z.literal(30), z.literal(50), z.literal(100)]),
  savedAt: isoTimestamp,
  providers: z.array(comparisonSource).max(8),
  records: z.array(ComparisonRecordSchema).max(800),
}).strict().superRefine((scenario, context) => {
  const uniqueProviders = new Set(scenario.providers);
  if (uniqueProviders.size !== scenario.providers.length) {
    context.addIssue({ code: "custom", path: ["providers"], message: "providers must be unique" });
  }
  const recordProviders = new Set(scenario.records.map((record) => record.source));
  for (const source of recordProviders) {
    if (!uniqueProviders.has(source)) {
      context.addIssue({ code: "custom", path: ["providers"], message: "all record providers must be listed" });
      break;
    }
  }
});

const categoryBenchmarkSchema = z.object({
  category: z.string(),
  measurementKind: z.string(),
  dimension: z.string(),
  sampleCount: z.number().int().positive(),
  median: z.number().finite().nonnegative(),
  ratingCount: z.number().int().nonnegative(),
  ratingEligibleCount: z.number().int().nonnegative().optional(),
  availabilityCount: z.number().int().nonnegative(),
  availabilityEligibleCount: z.number().int().nonnegative().optional(),
}).strict();

const outlierSchema = z.object({
  id: z.union([z.number(), z.string()]),
  key: z.string(),
  value: z.number().finite().nonnegative(),
  median: z.number().finite().nonnegative(),
  direction: z.enum(["high", "low"]),
  group: z.string(),
}).strict();

export const BenchmarkReportSchema = z.object({
  id: z.string().uuid(),
  generatedAt: isoTimestamp,
  scenario: SavedComparisonScenarioSchema,
  providerCount: z.number().int().nonnegative(),
  recordCount: z.number().int().nonnegative(),
  providers: z.array(comparisonSource).max(8),
  ratingCoverageCount: z.number().int().nonnegative(),
  ratingCoverageEligibleCount: z.number().int().nonnegative().optional(),
  availabilityCoverageCount: z.number().int().nonnegative(),
  availabilityCoverageEligibleCount: z.number().int().nonnegative().optional(),
  methodology: z.string().min(1),
  benchmarks: z.array(categoryBenchmarkSchema),
  outliers: z.array(outlierSchema),
}).strict().superRefine((report, context) => {
  if (report.recordCount !== report.scenario.records.length) {
    context.addIssue({ code: "custom", path: ["recordCount"], message: "recordCount must match the saved snapshot" });
  }
  if (report.providerCount !== report.providers.length) {
    context.addIssue({ code: "custom", path: ["providerCount"], message: "providerCount must match providers" });
  }
  if (report.ratingCoverageCount > (report.ratingCoverageEligibleCount ?? report.recordCount) || report.availabilityCoverageCount > (report.availabilityCoverageEligibleCount ?? report.recordCount)) {
    context.addIssue({ code: "custom", path: ["ratingCoverageCount"], message: "coverage cannot exceed record count" });
  }
});

export const ComparisonLibrarySchema = z.object({
  version: z.literal(1),
  scenarios: z.array(SavedComparisonScenarioSchema).max(10),
  reports: z.array(BenchmarkReportSchema).max(10),
}).strict();

export type ComparisonRecord = z.infer<typeof ComparisonRecordSchema>;
export type SavedComparisonScenario = z.infer<typeof SavedComparisonScenarioSchema>;
export type BenchmarkReport = z.infer<typeof BenchmarkReportSchema>;
export type ComparisonLibrary = z.infer<typeof ComparisonLibrarySchema>;

export const EMPTY_COMPARISON_LIBRARY: ComparisonLibrary = {
  version: 1,
  scenarios: [],
  reports: [],
};

export const COMPARISON_LIBRARY_STORAGE_KEY = "bi-dashboard.comparison-library.v1";
export const MAX_SAVED_COMPARISONS = 10;

export function createSavedComparisonScenario(
  input: {
    id: string;
    name: string;
    query: string;
    limit: number;
    savedAt: string;
    products: Product[];
  },
): SavedComparisonScenario {
  const records = input.products.flatMap((product) => {
    if (!product.source || product.source === "webdata") return [];
    return [{
      id: product.id,
      name: product.name.slice(0, 300),
      category: product.category.slice(0, 160),
      source: product.source,
      measurements: product.measurements ?? [],
      rating: product.rating,
      nutritionGrade: product.nutritionGrade ?? null,
      stock: product.stock,
      sourceUrl: product.sourceUrl ? product.sourceUrl.slice(0, 2048) : null,
    }];
  });

  const providers = [...new Set(records.map((record) => record.source))].sort();
  return SavedComparisonScenarioSchema.parse({
    id: input.id,
    name: input.name,
    query: input.query.slice(0, 160),
    limit: input.limit,
    savedAt: input.savedAt,
    providers,
    records,
  });
}

export function restoreSavedComparisonProducts(scenario: SavedComparisonScenario): Product[] {
  return scenario.records.map((record) => ({
    id: record.id,
    name: record.name,
    brand: record.source,
    category: record.category,
    tags: [],
    price: null,
    rating: record.rating,
    nutritionGrade: record.nutritionGrade ?? null,
    stock: record.stock,
    reviews: null,
    discount: null,
    source: record.source,
    measureLabel: "",
    currency: "NONE",
    measurements: record.measurements,
    publicationYear: null,
    packageQuantity: null,
    marketCap: null,
    marketVolume: null,
    circulatingSupply: null,
    nutritionGrade: null,
    scanCount: null,
    salesCount: null,
    ratingCount: null,
    sourceUrl: record.sourceUrl,
    completeness: 0,
  }));
}

export function buildBenchmarkReport(
  scenario: SavedComparisonScenario,
  id: string,
  generatedAt: string,
): BenchmarkReport {
  const products = restoreSavedComparisonProducts(scenario);
  const providers = [...new Set(scenario.records.map((record) => record.source))].sort();
  const benchmarks: CategoryBenchmark[] = buildCategoryBenchmarks(products);
  const outliers: OutlierFlag[] = detectMeasurementOutliers(products);
  return BenchmarkReportSchema.parse({
    id,
    generatedAt,
    scenario,
    providerCount: providers.length,
    recordCount: products.length,
    providers,
    ratingCoverageCount: products.filter((product) =>
      product.source !== undefined &&
      sourceCapabilities[product.source].rating !== "none" &&
      (sourceCapabilities[product.source].rating === "nutrition-grade"
        ? product.nutritionGrade != null
        : product.rating !== null && product.rating !== undefined)
    ).length,
    ratingCoverageEligibleCount: products.filter((product) =>
      product.source !== undefined && sourceCapabilities[product.source].rating !== "none"
    ).length,
    availabilityCoverageCount: products.filter((product) =>
      product.source !== undefined &&
      sourceCapabilities[product.source].availability !== "none" &&
      product.stock !== null && product.stock !== undefined
    ).length,
    availabilityCoverageEligibleCount: products.filter((product) =>
      product.source !== undefined && sourceCapabilities[product.source].availability !== "none"
    ).length,
    methodology: "Benchmarks group by normalized category, measurement kind, and exact currency/unit. Rating/grade and availability coverage use only records from providers that support each signal; unsupported fields are not treated as missing. No foreign-exchange or unit conversion is applied. Outliers use the 1.5×IQR rule and require at least four observations in a group; flags are advisory and do not remove records.",
    benchmarks,
    outliers,
  });
}

export function upsertSavedComparison(
  library: ComparisonLibrary,
  scenario: SavedComparisonScenario,
): ComparisonLibrary {
  const scenarios = [
    scenario,
    ...library.scenarios.filter((item) => item.id !== scenario.id),
  ].slice(0, MAX_SAVED_COMPARISONS);
  return ComparisonLibrarySchema.parse({ ...library, scenarios });
}

export function upsertBenchmarkReport(
  library: ComparisonLibrary,
  report: BenchmarkReport,
): ComparisonLibrary {
  const reports = [
    report,
    ...library.reports.filter((item) => item.id !== report.id),
  ].slice(0, MAX_SAVED_COMPARISONS);
  return ComparisonLibrarySchema.parse({ ...library, reports });
}

export function removeSavedScenario(
  library: ComparisonLibrary,
  id: string,
): ComparisonLibrary {
  return ComparisonLibrarySchema.parse({
    ...library,
    scenarios: library.scenarios.filter((item) => item.id !== id),
  });
}

export function removeBenchmarkReport(
  library: ComparisonLibrary,
  id: string,
): ComparisonLibrary {
  return ComparisonLibrarySchema.parse({
    ...library,
    reports: library.reports.filter((item) => item.id !== id),
  });
}

export function parseComparisonLibrary(serialized: string | null): ComparisonLibrary {
  if (!serialized) return EMPTY_COMPARISON_LIBRARY;
  try {
    const parsed = ComparisonLibrarySchema.safeParse(JSON.parse(serialized));
    return parsed.success ? parsed.data : EMPTY_COMPARISON_LIBRARY;
  } catch {
    return EMPTY_COMPARISON_LIBRARY;
  }
}

export function benchmarkReportToCsv(report: BenchmarkReport): string {
  const headers = [
    "row_type",
    "category",
    "measurement_kind",
    "currency_or_unit",
    "sample_count",
    "median",
    "rating_grade_coverage",
    "availability_coverage",
    "outlier_id",
    "outlier_value",
    "outlier_direction",
    "outlier_group",
  ];
  const benchmarkRows = report.benchmarks.map((benchmark) => [
    "benchmark",
    benchmark.category,
    benchmark.measurementKind,
    benchmark.dimension,
    benchmark.sampleCount,
    benchmark.median,
    `${benchmark.ratingCount}/${benchmark.ratingEligibleCount ?? benchmark.sampleCount}`,
    `${benchmark.availabilityCount}/${benchmark.availabilityEligibleCount ?? benchmark.sampleCount}`,
    "",
    "",
    "",
    "",
  ]);
  const outlierRows = report.outliers.map((outlier) => [
    "outlier",
    "",
    "",
    "",
    "",
    outlier.median,
    "",
    "",
    outlier.id,
    outlier.value,
    outlier.direction,
    outlier.group,
  ]);
  return [headers, ...benchmarkRows, ...outlierRows]
    .map((row) => row.map((value) => csvCell(value ?? "")).join(","))
    .join("\r\n");
}

export function benchmarkReportToMarkdown(report: BenchmarkReport): string {
  const benchmarkLines = report.benchmarks.length
    ? [
        "| Category | Metric | Currency / unit | Samples | Median | Rating coverage | Availability coverage |",
        "|---|---|---:|---:|---:|---:|---:|",
        ...report.benchmarks.map((item) =>
          `| ${item.category.replace(/\|/g, "\\|")} | ${item.measurementKind} | ${item.dimension} | ${item.sampleCount} | ${item.median} | ${item.ratingCount}/${item.ratingEligibleCount ?? item.sampleCount} | ${item.availabilityCount}/${item.availabilityEligibleCount ?? item.sampleCount} |`
        ),
      ]
    : ["No compatible measurement groups were found."];

  const outlierLines = report.outliers.length
    ? report.outliers.map((item) =>
        `- ${item.id}: ${item.direction} outlier, ${item.value} (group: ${item.group}; group median: ${item.median}).`
      )
    : ["- No IQR outliers were flagged."];

  return [
    `# Benchmark report: ${report.scenario.name}`,
    "",
    `- Generated: ${report.generatedAt}`,
    `- Query: ${report.scenario.query || "(empty query)"}`,
    `- Saved snapshot: ${report.scenario.savedAt}`,
    `- Providers: ${report.providers.join(", ") || "none"}`,
    `- Records: ${report.recordCount}`,
    `- Rating / grade coverage: ${report.ratingCoverageCount}/${report.ratingCoverageEligibleCount ?? report.recordCount} eligible records`,
    `- Availability coverage: ${report.availabilityCoverageCount}/${report.availabilityCoverageEligibleCount ?? report.recordCount} eligible records`,
    "",
    "## Benchmarks",
    "",
    ...benchmarkLines,
    "",
    "## Outlier review",
    "",
    ...outlierLines,
    "",
    "## Methodology",
    "",
    report.methodology,
    "",
    "This report describes a saved source snapshot. It does not imply that providers were queried again at report-generation time.",
    "",
  ].join("\n");
}
