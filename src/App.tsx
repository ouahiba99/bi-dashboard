
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { EChartsOption } from "echarts";
import type React from "react";
import {
  catalogCache,
  catalogCacheKey,
  clearCatalogRequest,
  fetchCatalog,
  getFallback,
  getProviderHealth,
  normalizeCatalog,
  recordProviderHealth,
  subscribeProviderHealth,
  humanize,
  sourceMetadata,
  sourceTaxonomy,
  sources,
} from "./services/catalog";
import type { FetchOptions, Product, Source } from "./services/catalog";
import { fetchWebBooksDataset, mapWebBooksRows } from "./services/webBooks";
import {
  analyticsProductKey,
  buildCategoryBenchmarks,
  detectMeasurementOutliers,
  getDataQualityFlags,
} from "./engine/advancedAnalytics";
import { HistoricalTrends } from "./components/HistoricalTrends";
import { SavedComparisonsPanel } from "./components/SavedComparisonsPanel";
import { DecisionBrief } from "./components/DecisionBrief";
import { restoreSavedComparisonProducts, type SavedComparisonScenario } from "./engine/savedComparisons";
import { ACTIVE_SOURCES, DEFAULT_QUERY_BY_SOURCE, parseDashboardView, serializeDashboardView } from "./engine/dashboardViewState";
import type { DashboardLimit, DashboardRatingFilter, DashboardSort } from "./engine/dashboardViewState";
import { getCatalogSignalLabel, getCatalogSignalValue, canSortByPrimaryMeasure, getActivitySortLabel, getRatingFilterLabel, getRatingSignalScore, getRatingSignalScale, getRatingSortLabel, hasActivitySignal, hasRatingSignal, getActivitySignalValue, getPrimaryMeasurement } from "./domain/dashboardSemantics";

const EChart = lazy(() =>
  import("./components/EChart").then(({ EChart }) => ({
    default: EChart,
  }))
);

const money = (n: number) =>
  n.toLocaleString(undefined, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });

function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    trend: (
      <>
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M15 7h6v6" />
      </>
    ),
    star: (
      <path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9L12 3z" />
    ),
    box: (
      <>
        <path d="M21 8l-9-5-9 5 9 5 9-5z" />
        <path d="M3 8v8l9 5 9-5V8" />
        <path d="M12 13v8" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-4-4" />
      </>
    ),
  };

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

const primaryMeasure = (product: Product) =>
  product.source
    ? getPrimaryMeasurement(product, product.source)
    : product.measurements?.[0] ?? null;

const formatMeasure = (product: Product) => {
  const measurement = primaryMeasure(product);

  if (!measurement) return "—";

  if (
    measurement.kind === "price" ||
    measurement.kind === "crypto_price" ||
    measurement.kind === "market_cap" ||
    measurement.kind === "market_volume"
  ) {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: measurement.currency,
      maximumFractionDigits: 2,
    }).format(measurement.value);
  }

  if (measurement.kind === "package_quantity") {
    return `${measurement.value.toLocaleString()} ${measurement.unit ?? "unit unavailable"}`;
  }

  if (measurement.kind === "circulating_supply") {
    return `${measurement.value.toLocaleString()} ${measurement.unit}`;
  }

  // Only publication years remain; they are printed without digit grouping.
  return String(measurement.value);
};

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`;
};

const SERIES_COLORS = ["#3b5bdb", "#7c5cff", "#0f9d72", "#d97706", "#e0526a", "#0e8fb3", "#94a3b8"];

/** Formats a value of the source's primary measurement; years are never grouped as "2,008". */
function formatValue(value: number, source: Source, unit: string | null, compactForm = false): string {
  if (source === "openlibrary") return String(Math.round(value));
  const notation = compactForm ? "compact" : "standard";
  if (source === "openfood") {
    const text = new Intl.NumberFormat(undefined, { notation, maximumFractionDigits: 2 }).format(value);
    return unit ? `${text} ${unit}` : text;
  }
  const currency = sourceMetadata[source].currency;
  return new Intl.NumberFormat(undefined, {
    notation,
    maximumFractionDigits: compactForm ? 1 : 2,
    ...(currency === "NONE" ? {} : { style: "currency" as const, currency }),
  }).format(value);
}

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "records", label: "Records" },
  { id: "compare", label: "Compare" },
  { id: "sources", label: "Sources" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/**
 * Loads the chart only when its placeholder approaches the viewport.
 * The ECharts library remains lazy-loaded through React.lazy().
 */
function DeferredChart({
  option,
  label,
}: {
  option: EChartsOption;
  label: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = containerRef.current;

    if (!element || visible) return;

    if (!("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "250px" }
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, [visible]);

  if (!visible) {
    return (
      <div
        ref={containerRef}
        className="chart chart-loading"
        role="status"
      >
        Visualization loads when visible…
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="chart chart-loading" role="status">
          Loading visualization…
        </div>
      }
    >
      <EChart option={option} label={label} />
    </Suspense>
  );
}

export default function App() {
  const [initialView] = useState(() => parseDashboardView(window.location.search));
  const [source, setSource] = useState<Source>(initialView.source);
  const [search, setSearch] = useState(initialView.query);
  const [submitted, setSubmitted] = useState(initialView.query);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [category, setCategory] = useState(initialView.category);
  const [tag, setTag] = useState(initialView.tag);
  const [sort, setSort] = useState<DashboardSort>(initialView.sort);
  const [limit, setLimit] = useState<DashboardLimit>(initialView.limit);
  const [minRating, setMinRating] = useState<DashboardRatingFilter>(initialView.minRating);
  const [shareStatus, setShareStatus] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [latency, setLatency] = useState<number | null>(null);
  const [cacheHit, setCacheHit] = useState(false);
  const [isFallback, setIsFallback] = useState(false);
  const [dataUpdatedAt, setDataUpdatedAt] = useState<number | null>(null);
  const [webDataMeta, setWebDataMeta] = useState<{ source: string; scrapedAt: string } | null>(null);
  const [providerHealth, setProviderHealth] = useState(() => getProviderHealth());
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(8);
  const [comparisonProducts, setComparisonProducts] = useState<Product[] | null>(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonError, setComparisonError] = useState("");
  const skipComparisonReset = useRef(false);
  const [tab, setTab] = useState<TabId>("overview");
  const [webCategories, setWebCategories] = useState<string[]>([]);

  useEffect(() => subscribeProviderHealth(() => setProviderHealth(getProviderHealth())), []);

  // Keep the current applied view bookmarkable and shareable without reloading the app.
  useEffect(() => {
    const query = serializeDashboardView({
      source,
      query: submitted,
      category,
      tag,
      sort,
      minRating,
      limit,
    });
    const url = new URL(window.location.href);
    url.search = query;
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [source, submitted, category, tag, sort, minRating, limit]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setCacheHit(false);
    setIsFallback(false);
    setLatency(null);

    const started = performance.now();
    const options: FetchOptions = { category, limit };

    if (source === "webdata") {
      setWebDataMeta(null);
      fetchWebBooksDataset(controller.signal)
        .then((dataset) => {
          if (!active) return;
          const needle = submitted.trim().toLowerCase();
          const matchingRows = dataset.rows.filter((row) =>
            (!needle || `${row.title} ${row.category}`.toLowerCase().includes(needle)) &&
            (category === "All categories" || row.category === category)
          ).slice(0, limit);
          const items = normalizeCatalog("webdata", mapWebBooksRows(matchingRows));
          setWebCategories([...new Set(dataset.rows.map((row) => row.category))]);
          const scrapedAt = Date.parse(dataset.scrapedAt);
          setWebDataMeta({ source: dataset.source, scrapedAt: dataset.scrapedAt });
          setProducts(items);
          setDataUpdatedAt(scrapedAt);
          setLatency(Math.round(performance.now() - started));
          recordProviderHealth("webdata", true, performance.now() - started);
        })
        .catch((caught: unknown) => {
          if (!active || (caught instanceof Error && caught.name === "AbortError")) return;
          setProducts([]);
          setWebDataMeta(null);
          setDataUpdatedAt(null);
          setLatency(Math.round(performance.now() - started));
          setError(`Web data could not be loaded: ${caught instanceof Error ? caught.message : "Unknown data error"}`);
          recordProviderHealth("webdata", false, performance.now() - started, caught);
        })
        .finally(() => active && setLoading(false));

      return () => {
        active = false;
        controller.abort();
      };
    }
    const cacheKey = catalogCacheKey(source, submitted, category, limit);
    const cached = catalogCache.get(cacheKey);

    if (cached) {
      setProducts(cached);
      setDataUpdatedAt(catalogCache.getFetchedAt(cacheKey) ?? Date.now());
      setLatency(Math.round(performance.now() - started));
      setCacheHit(true);
      setLoading(false);

      return () => {
        active = false;
      };
    }

    fetchCatalog(source, submitted, { ...options, signal: controller.signal }).then((items) => {
      if (!active) return;
      const fetchedAt = Date.now();
      catalogCache.set(cacheKey, items, undefined, fetchedAt);
      setDataUpdatedAt(fetchedAt);
      setProducts(items);
      setLatency(Math.round(performance.now() - started));
    }).catch((caught: unknown) => {
      if (!active) return;
      setProducts(getFallback(source, submitted));
      setDataUpdatedAt(Date.now());
      setIsFallback(true);
      setLatency(Math.round(performance.now() - started));
      // Browsers report network and CORS failures as an opaque TypeError.
      const reason = caught instanceof TypeError
        ? `Couldn't reach ${sources[source].label}`
        : caught instanceof Error ? caught.message : "The live source is unavailable";
      setError(`${reason}. Showing offline sample data.`);
    }).finally(() => active && setLoading(false));

    return () => {
      active = false;
      controller.abort();
    };
  }, [source, submitted, category, limit, retryKey]);

  useEffect(() => {
    setTablePage(1);
  }, [source, submitted, category, tag, minRating, sort, tablePageSize, limit]);

  useEffect(() => {
    if (loading || minRating === 0) return;
    if (!hasRatingSignal(products, source)) setMinRating(0);
  }, [loading, minRating, products, source]);

  useEffect(() => {
    if (skipComparisonReset.current) {
      skipComparisonReset.current = false;
      return;
    }
    setComparisonProducts(null);
    setComparisonError("");
  }, [submitted, limit]);

  const categoryOptions = useMemo(() => {
    const values = [
      ...new Set([
        ...sourceTaxonomy[source].categories,
        ...(source === "webdata" ? webCategories : []),
        ...products.map((p) => p.category).filter(Boolean),
      ]),
    ];

    return [
      "All categories",
      ...values.sort((a, b) => a.localeCompare(b)),
    ];
  }, [products, source, webCategories]);

  const tagOptions = useMemo(() => {
    const values = [
      ...new Set([
        ...sourceTaxonomy[source].tags,
        ...products.flatMap((p) => p.tags ?? []),
      ]),
    ];

    return [
      "All tags",
      ...values.filter(Boolean).sort((a, b) => a.localeCompare(b)).slice(0, 40),
    ];
  }, [products, source]);

  const visibleProducts = useMemo(() => {
    const filtered = products.filter((p) => {
      const score = getRatingSignalScore(p, source);

      return (
        (category === "All categories" || p.category === category) &&
        (tag === "All tags" || (p.tags ?? []).includes(tag)) &&
        (minRating === 0 ||
          (score ?? Number.NEGATIVE_INFINITY) >= minRating)
      );
    });

    if (sort === "price-low" && canSortByPrimaryMeasure(products, source)) {
      return [...filtered].sort(
        (a, b) =>
          (primaryMeasure(a)?.value ?? Number.POSITIVE_INFINITY) -
          (primaryMeasure(b)?.value ?? Number.POSITIVE_INFINITY)
      );
    }

    if (sort === "price-high" && canSortByPrimaryMeasure(products, source)) {
      return [...filtered].sort(
        (a, b) =>
          (primaryMeasure(b)?.value ?? Number.NEGATIVE_INFINITY) -
          (primaryMeasure(a)?.value ?? Number.NEGATIVE_INFINITY)
      );
    }

    if (sort === "rating" && hasRatingSignal(products, source)) {
      return [...filtered].sort(
        (a, b) => (getRatingSignalScore(b, source) ?? -1) - (getRatingSignalScore(a, source) ?? -1)
      );
    }

    if (sort === "reviews" && hasActivitySignal(products, source)) {
      return [...filtered].sort(
        (a, b) => (getActivitySignalValue(b, source) ?? -1) - (getActivitySignalValue(a, source) ?? -1)
      );
    }

    if (sort === "completeness") {
      return [...filtered].sort(
        (a, b) => (b.completeness ?? 0) - (a.completeness ?? 0)
      );
    }

    const terms = submitted
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((term) => term.length > 1);

    const relevance = (p: Product) => {
      const name = p.name.toLowerCase();
      const haystack =
        `${name} ${p.brand} ${p.category} ${(p.tags ?? []).join(" ")}`.toLowerCase();

      let score = (p.completeness ?? 0) * 0.02;

      if (terms.length === 0) return score;

      for (const term of terms) {
        if (name === term) score += 40;
        else if (name.startsWith(term)) score += 28;
        else if (name.includes(term)) score += 18;
        else if (haystack.includes(term)) score += 6;
      }

      return score;
    };

    return [...filtered].sort(
      (a, b) =>
        relevance(b) - relevance(a) ||
        (b.completeness ?? 0) - (a.completeness ?? 0) ||
        (b.reviews ?? -1) - (a.reviews ?? -1)
    );
  }, [products, category, tag, minRating, sort, source, submitted]);

  const metrics = useMemo(() => {
    const count = visibleProducts.length;

    const average = (
      values: Array<number | null | undefined>
    ): number | null => {
      const present = values.filter(
        (value): value is number =>
          value !== null &&
          value !== undefined &&
          Number.isFinite(value)
      );

      return present.length
        ? present.reduce((sum, value) => sum + value, 0) / present.length
        : null;
    };

    const rating = average(visibleProducts.map((p) => p.rating));

    const gradeACount = visibleProducts.filter(
      (p) => p.nutritionGrade === "a"
    ).length;

    const primaryMeasurements = visibleProducts
      .map(primaryMeasure)
      .filter((measurement) => measurement !== null);

    const hasUnspecifiedUnit = primaryMeasurements.some(
      (measurement) => "unit" in measurement && !measurement.unit
    );

    const measureUnits = new Set(
      primaryMeasurements.map((measurement) => {
        if ("currency" in measurement) return measurement.currency;
        if ("unit" in measurement) return measurement.unit;
        return measurement.kind;
      })
    );

    const measureValues =
      !hasUnspecifiedUnit && measureUnits.size <= 1
        ? visibleProducts.map((p) => primaryMeasure(p)?.value ?? null)
        : [];

    const price = average(measureValues);

    const reviewCount = visibleProducts.filter((p) => (p.reviews !== null && p.reviews !== undefined) || (p.ratingCount !== null && p.ratingCount !== undefined)).length;
    const reviews = visibleProducts.reduce((sum, p) => sum + (p.reviews ?? p.ratingCount ?? 0), 0);
    const sales = visibleProducts.reduce((sum, p) => sum + (p.salesCount ?? 0), 0);
    const scans = visibleProducts.reduce((sum, p) => sum + (p.scanCount ?? 0), 0);
    const inStockCount = visibleProducts.filter((p) => (p.stock ?? 0) > 0).length;
    const sourceLinkCoverage = count
      ? visibleProducts.filter((p) => Boolean(p.sourceUrl)).length / count * 100
      : 0;

    const marketCap = average(visibleProducts.map((p) => p.marketCap));


    const sortedValues = measureValues
      .filter(
        (value): value is number =>
          value !== null && Number.isFinite(value)
      )
      .sort((a, b) => a - b);

    const middle = Math.floor(sortedValues.length / 2);

    const medianPrice = sortedValues.length
      ? sortedValues.length % 2
        ? sortedValues[middle]
        : (sortedValues[middle - 1] + sortedValues[middle]) / 2
      : null;

    const completeness = count
      ? visibleProducts.reduce(
          (sum, p) => sum + (p.completeness ?? 0),
          0
        ) / count
      : 0;


    const categoryCount = new Set(
      visibleProducts.map((p) => p.category)
    ).size;

    return {
      count,
      rating,
      gradeACount,
      price,
      medianPrice,
      reviews,
      reviewCount,
      sales,
      scans,
      inStockCount,
      sourceLinkCoverage,
      marketCap,
      completeness,
      categoryCount,
    };
  }, [visibleProducts]);

  const hasRatingData = source === "openfood"
    ? visibleProducts.some((product) => product.nutritionGrade !== null)
    : visibleProducts.some((product) => product.rating !== null);

  const aggregateMeasureUnit = primaryMeasure(visibleProducts.find((product) => primaryMeasure(product) !== null) ?? ({} as Product));
  const aggregateUnit = aggregateMeasureUnit && "unit" in aggregateMeasureUnit ? aggregateMeasureUnit.unit : null;
  const formatAggregateMeasure = (value: number | null) =>
    value === null ? "—" : formatValue(value, source, aggregateUnit);

  const comparisonBenchmarks = useMemo(
    () => buildCategoryBenchmarks(comparisonProducts ?? []),
    [comparisonProducts]
  );
  const comparisonOutliers = useMemo(
    () => detectMeasurementOutliers(comparisonProducts ?? []),
    [comparisonProducts]
  );
  const comparisonOutlierKeys = useMemo(
    () => new Set(comparisonOutliers.map((item) => item.key)),
    [comparisonOutliers]
  );

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();

    visibleProducts.forEach((p) => {
      const label = humanize(p.category);
      map.set(label, (map.get(label) ?? 0) + 1);
    });

    const sorted = [...map.entries()].sort((a, b) => b[1] - a[1]);
    // Keep every record in the donut so its percentages describe the whole sample.
    const rest = sorted.slice(6).reduce((sum, [, value]) => sum + value, 0);
    return rest ? [...sorted.slice(0, 6), ["Other categories", rest] as [string, number]] : sorted;
  }, [visibleProducts]);

  const topProducts = useMemo(() => {
    const measured = visibleProducts.filter(
      (p) => primaryMeasure(p) !== null
    );

    const firstMeasurement = measured
      .map(primaryMeasure)
      .find((measurement) => measurement?.kind === "package_quantity");

    const comparable =
      firstMeasurement?.kind === "package_quantity"
        ? firstMeasurement.unit
          ? measured.filter((p) => {
              const measurement = primaryMeasure(p);

              return (
                measurement?.kind === "package_quantity" &&
                measurement.unit === firstMeasurement.unit
              );
            })
          : []
        : measured;

    return [...comparable]
      .sort(
        (a, b) =>
          (primaryMeasure(b)?.value ?? 0) -
          (primaryMeasure(a)?.value ?? 0)
      )
      .slice(0, 8);
  }, [visibleProducts]);

  const topMeasure = topProducts[0] ? primaryMeasure(topProducts[0]) : null;
  const topMeasureUnit = topMeasure && "unit" in topMeasure ? topMeasure.unit : null;

  const barOption: EChartsOption = {
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      confine: true,
      valueFormatter: (value) => formatValue(Number(value), source, topMeasureUnit),
    },
    grid: { left: 4, right: 76, top: 8, bottom: 4, containLabel: true },
    xAxis: {
      type: "value",
      // Years do not start at zero; money and quantities do.
      scale: source === "openlibrary",
      splitNumber: 4,
      splitLine: { lineStyle: { color: "#eef1f6" } },
      axisLabel: { color: "#667085", hideOverlap: true, formatter: (v: number) => formatValue(v, source, null, true) },
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: topProducts.map((p) => p.name),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { color: "#475467", width: 120, overflow: "truncate" },
    },
    series: [
      {
        type: "bar",
        data: topProducts.map((p) => primaryMeasure(p)?.value ?? 0),
        barMaxWidth: 16,
        itemStyle: { borderRadius: [0, 5, 5, 0], color: SERIES_COLORS[0] },
        label: {
          show: true,
          position: "right",
          formatter: (p) => formatValue(Number(p.value), source, null),
          color: "#475467",
          fontSize: 11,
        },
      },
    ],
  };

  const pieOption: EChartsOption = {
    tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)", confine: true },
    legend: {
      type: "scroll",
      bottom: 0,
      left: "center",
      icon: "circle",
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: "#475467", fontSize: 11 },
    },
    series: [
      {
        name: "Categories",
        type: "pie",
        radius: ["46%", "68%"],
        center: ["50%", "43%"],
        itemStyle: { borderRadius: 4, borderColor: "#fff", borderWidth: 2 },
        label: { show: false },
        data: categoryData.map(([name, value], i) => ({ name, value, itemStyle: { color: SERIES_COLORS[i] } })),
      },
    ],
  };

  const ratingBuckets = useMemo(() => {
    if (source === "openfood") {
      const grades = ["a", "b", "c", "d", "e", "unknown"] as const;

      return grades.map((grade) => ({
        label: grade === "unknown" ? "Unknown" : grade.toUpperCase(),
        count: visibleProducts.filter((product) =>
          grade === "unknown"
            ? product.nutritionGrade == null
            : product.nutritionGrade === grade
        ).length,
      }));
    }

    const bucketCount = 5;
    const ratingScale = getRatingSignalScale(source) ?? 5;
    const counts = Array.from({ length: bucketCount }, () => 0);

    visibleProducts.forEach((product) => {
      const score = getRatingSignalScore(product, source);
      if (score === null || score <= 0) return;

      const index = Math.min(
        bucketCount - 1,
        Math.floor((score / ratingScale) * bucketCount)
      );

      counts[index] += 1;
    });

    return counts.map((count, index) => ({
      label: `${index}–${index + 1}`,
      count,
    }));
  }, [visibleProducts, source]);

  const ratingOption: EChartsOption = {
    tooltip: { trigger: "axis" },
    grid: {
      left: 8,
      right: 12,
      top: 12,
      bottom: 25,
      containLabel: true,
    },
    xAxis: {
      type: "category",
      data: ratingBuckets.map((bucket) => bucket.label),
      axisLine: { lineStyle: { color: "#e4e7ec" } },
      axisLabel: { color: "#98a2b3" },
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      splitLine: { lineStyle: { color: "#edf0f4" } },
      axisLabel: { color: "#98a2b3" },
    },
    series: [
      {
        type: "bar",
        name: "Records",
        data: ratingBuckets.map((bucket) => bucket.count),
        barMaxWidth: 32,
        itemStyle: {
          color: "#7c5cff",
          borderRadius: [5, 5, 0, 0],
        },
      },
    ],
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // Tags come from the previous result set, so they cannot carry over to a new search.
    setTag("All tags");
    setSubmitted(search.trim());
  }

  function selectSource(key: Source) {
    if (key === source) return;
    setSource(key);
    setSearch(DEFAULT_QUERY_BY_SOURCE[key]);
    setSubmitted(DEFAULT_QUERY_BY_SOURCE[key]);
    setProducts([]);
    setLoading(true);
    setError("");
    setWebDataMeta(null);
    setCategory("All categories");
    setTag("All tags");
    setMinRating(0);
    setSort("relevance");
  }

  function resetFilters() {
    setCategory("All categories");
    setTag("All tags");
    setSort("relevance");
    setMinRating(0);
    setLimit(30);
  }

  function moveTab(event: React.KeyboardEvent) {
    const index = TABS.findIndex((item) => item.id === tab);
    const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? TABS.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    const target = TABS[(next + TABS.length) % TABS.length].id;
    setTab(target);
    document.getElementById(`tab-${target}`)?.focus();
  }

  async function copyDashboardLink() {
    const query = serializeDashboardView({
      source,
      query: submitted,
      category,
      tag,
      sort,
      minRating,
      limit,
    });
    const url = new URL(window.location.href);
    url.search = query;

    try {
      await navigator.clipboard.writeText(url.toString());
      setShareStatus("Share link copied.");
    } catch {
      setShareStatus("Clipboard access is unavailable. Copy the page URL from your browser.");
    }
  }

  async function compareAllProviders(queryValue = submitted, limitValue = limit) {
    setComparisonLoading(true);
    setComparisonError("");
    const selectedSources = ACTIVE_SOURCES.filter((provider) => provider !== "webdata");
    const results = await Promise.allSettled(selectedSources.map(async (provider) => {
      const key = catalogCacheKey(provider, queryValue, "All categories", limitValue);
      const cached = catalogCache.get(key);
      if (cached) return cached;
      const records = await fetchCatalog(provider, queryValue, { category: "All categories", limit: limitValue });
      catalogCache.set(key, records, undefined, Date.now());
      return records;
    }));
    const successful = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
    const failed = results.filter((result) => result.status === "rejected").length;
    setComparisonProducts(successful);
    if (!successful.length) setComparisonError("No provider returned comparable live data. Try again later.");
    else if (failed) setComparisonError(`${failed} provider(s) failed and were excluded; no offline samples were mixed into the comparison.`);
    setComparisonLoading(false);
  }

  function refreshCatalogData() {
    const key = catalogCacheKey(source, submitted, category, limit);
    catalogCache.delete(key);
    clearCatalogRequest(key);
    setRetryKey((value) => value + 1);
  }

  function exportVisibleRecords() {
    const headers = [
      "id",
      "name",
      "brand",
      "category",
      "tags",
      "measurement_kind",
      "measurement_value",
      "measurement_unit_or_currency",
      "rating",
      "rating_count",
      "inventory_count",
      "sales_count",
      "nutrition_grade",
      "market_cap_usd",
      "market_volume_usd",
      "source_url",
      "source",
      "data_quality_flags",
      "comparable_group",
      "iqr_outlier",
      "outlier_direction",
    ];

    const rows = visibleProducts.map((p) => {
      const measurement = primaryMeasure(p);

      const unit =
        measurement && "currency" in measurement
          ? measurement.currency
          : measurement && "unit" in measurement
            ? measurement.unit
            : "";

      return [
        p.id,
        p.name,
        p.brand,
        p.category,
        (p.tags ?? []).join(" | "),
        measurement?.kind ?? "",
        measurement?.value ?? null,
        unit,
        p.rating,
        p.ratingCount,
        p.stock,
        p.salesCount,
        p.nutritionGrade,
        p.marketCap,
        p.marketVolume,
        p.sourceUrl,
        p.source ?? source,
        getDataQualityFlags(p).join("|"),
        measurement ? `${measurement.kind}:${unit || "unspecified"}:${p.category}` : "",
        comparisonOutlierKeys.has(analyticsProductKey(p)) ? "true" : "false",
        comparisonOutliers.find((flag) => flag.key === analyticsProductKey(p))?.direction ?? "",
      ];
    });

    const csv = [headers, ...rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");

    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" })
    );

    const anchor = document.createElement("a");
    anchor.href = url;
    const slug = submitted.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    anchor.download = [source, slug, "catalog"].filter(Boolean).join("-") + ".csv";

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="dashboard">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">B</div>
          <span>
            BI<span>dash</span>
          </span>
        </div>

        <div className={`live ${isFallback ? "fallback" : ""} ${error && !isFallback ? "failed" : ""}`} role="status">
          <i />
          {loading
            ? "Loading data"
            : isFallback
              ? "Offline sample data"
              : error
                ? "Data unavailable"
                : source === "webdata"
                  ? "Scraped web snapshot"
                  : cacheHit
                    ? "Cached data"
                    : "Live data"}
          {dataUpdatedAt !== null && !loading && (
            <small className="provenance-time" title={isFallback ? "Time the offline sample was loaded" : "Time the provider data was fetched"}>
              {source === "webdata" ? "Last scraped" : isFallback ? "Sample loaded" : "Updated"} {new Date(dataUpdatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              {!cacheHit && latency !== null && source !== "webdata" && !isFallback ? ` · ${latency} ms` : ""}
            </small>
          )}
        </div>
      </header>

      <main className="content">
        <section className="toolbar" aria-label="Search and data source">
        <form className="search" onSubmit={submit}>
          <Icon name="search" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={source === "webdata" || source === "openlibrary" ? "Search books, authors, or subjects" : source === "coingecko" ? "Search a coin or token" : source === "openfood" ? "Search a food product or brand" : "Search a product or category"}
            aria-label={source === "webdata" || source === "openlibrary" ? "Search books" : source === "coingecko" ? "Search crypto assets" : source === "openfood" ? "Search food products" : "Search products"}
          />
          <button type="submit">Search</button>
        </form>

          <div className="source-options" role="group" aria-label="Data source">
            {ACTIVE_SOURCES.map((key) => (
              <button
                key={key}
                type="button"
                className={source === key ? "active" : ""}
                aria-pressed={source === key}
                onClick={() => selectSource(key)}
                title={sources[key].hint}
              >
                {sources[key].label}
              </button>
            ))}
          </div>
        </section>

        <div className="heading">
          <div>
            <p>{sourceMetadata[source].healthLabel} · {sources[source].label}</p>
            <h1>
              {submitted.trim() ? `Results for “${submitted}”` : `${sourceMetadata[source].healthLabel} overview`}
            </h1>
            {source === "webdata" && (
              <small>
                Source: <a href={webDataMeta?.source ?? "https://books.toscrape.com/"} target="_blank" rel="noreferrer">Books to Scrape</a>, a public practice catalog, refreshed by a scheduled scrape.
              </small>
            )}
          </div>
          <div className="actions">
            <button type="button" className="button" onClick={copyDashboardLink} title="Copy a link that restores this source, search and filters">Copy link</button>
            <button type="button" className="button" onClick={exportVisibleRecords} disabled={loading || visibleProducts.length === 0}>Export CSV</button>
            <button type="button" className="button primary" onClick={refreshCatalogData} disabled={loading}>Refresh</button>
          </div>
        </div>
        {shareStatus && <p className="share-status" role="status">{shareStatus}</p>}

        <section className="filterbar" aria-label="Catalog controls">
          <label>
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="All categories">All categories</option>
              {categoryOptions
                .filter((value) => value !== "All categories")
                .map((value) => (
                  <option key={value} value={value}>
                    {humanize(value)}
                  </option>
                ))}
            </select>
          </label>

          <label>
            Tag
            <select value={tag} onChange={(e) => setTag(e.target.value)}>
              <option value="All tags">All tags</option>
              {tagOptions
                .filter((value) => value !== "All tags")
                .map((value) => (
                  <option key={value} value={value}>
                    {humanize(value)}
                  </option>
                ))}
            </select>
          </label>

          <label>
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as DashboardSort)}>
              <option value="relevance">Relevance</option>
              <option value="price-low" disabled={!canSortByPrimaryMeasure(products, source)}>
                {sourceMetadata[source].measureLabel}: low to high
              </option>
              <option value="price-high" disabled={!canSortByPrimaryMeasure(products, source)}>
                {sourceMetadata[source].measureLabel}: high to low
              </option>
              <option value="rating" disabled={!hasRatingSignal(products, source)}>
                {getRatingSortLabel(source)}
              </option>
              <option value="reviews" disabled={!hasActivitySignal(products, source)}>
                {getActivitySortLabel(source)}
              </option>
              <option value="completeness">Most complete records</option>
            </select>
          </label>

          <label>
            {getRatingFilterLabel(source)}
            <select
              disabled={!hasRatingSignal(products, source)}
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value) as DashboardRatingFilter)}
            >
              {source === "openfood" ? (
                <>
                  <option value={0}>Any grade</option>
                  <option value={3}>C or better</option>
                  <option value={4}>B or better</option>
                  <option value={5}>A only</option>
                </>
              ) : (
                <>
                  <option value={0}>Any rating</option>
                  <option value={3}>3+ stars</option>
                  <option value={4}>4+ stars</option>
                  <option value={5}>5 stars</option>
                </>
              )}
            </select>
          </label>

          <label>
            Results
            <select
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value) as DashboardLimit)}
            >
              <option value={10}>10</option>
              <option value={30}>30</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>

          <button type="button" className="button" onClick={resetFilters}>Reset</button>
        </section>

        {error && (
          <div className="notice" role="alert">
            <span aria-hidden="true">!</span>
            {error}
            <button type="button" onClick={refreshCatalogData}>Retry</button>
          </div>
        )}

        <div className="tabs" role="tablist" aria-label="Dashboard views" onKeyDown={moveTab}>
          {TABS.map((item) => (
            <button
              key={item.id}
              id={`tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              aria-controls={`panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => setTab(item.id)}
            >
              {item.label}
              {item.id === "records" && !loading && <span>{visibleProducts.length}</span>}
            </button>
          ))}
        </div>

        <div id="panel-overview" role="tabpanel" aria-labelledby="tab-overview" hidden={tab !== "overview"}>
        <section className="kpis">
          <article>
            <div className="kpi-icon blue">
              <Icon name="grid" />
            </div>
            <div>
              <p>{source === "webdata" || source === "openlibrary" ? "Matching books" : source === "coingecko" ? "Matching assets" : source === "openfood" ? "Matching food products" : "Matching products"}</p>
              <strong>{loading ? "—" : metrics.count}</strong>
              <small>from selected source</small>
            </div>
          </article>

          <article>
            <div className="kpi-icon violet">
              <Icon name="trend" />
            </div>
            <div>
              <p>Average {sourceMetadata[source].measureLabel.toLowerCase()}</p>
              <strong>
                {loading ? "—" : formatAggregateMeasure(metrics.price)}
              </strong>
              <small>across the records shown</small>
            </div>
          </article>

          <article>
            <div className="kpi-icon green">
              <Icon name="star" />
            </div>
            <div>
              <p>
                {source === "openfood"
                  ? "Nutri-Score A products"
                  : metrics.rating === null ? "Rating unavailable" : "Average rating"}
              </p>
              <strong>
                {loading
                  ? "—"
                  : source === "openfood"
                    ? metrics.gradeACount
                    : metrics.rating?.toFixed(1) ?? "—"}
                {source !== "openfood" && metrics.rating !== null && <em>/5</em>}
              </strong>
              <small>
                {source === "openfood"
                  ? "Products with source-reported grade A"
                  : metrics.rating === null
                    ? "No ratings are reported in the current sample"
                    : "Source-provided customer rating"}
              </small>
            </div>
          </article>

          <article>
            <div className="kpi-icon orange">
              <Icon name="box" />
            </div>
            <div>
              <p>
                {source === "openfood"
                  ? "Scan activity"
                  : source === "coingecko"
                    ? "Average market capitalization (USD)"
                    : source === "mercadolibre"
                      ? "Reported sales"
                      : source === "webdata" ? "Books in stock" : metrics.reviewCount ? getCatalogSignalLabel(source) : "Activity data unavailable"}
              </p>
              <strong>
                {loading
                  ? "—"
                  : source === "coingecko"
                    ? metrics.marketCap === null ? "—" : money(metrics.marketCap)
                    : source === "openfood"
                      ? metrics.scans.toLocaleString()
                      : source === "mercadolibre"
                        ? metrics.sales.toLocaleString()
                        : source === "webdata"
                          ? metrics.inStockCount.toLocaleString()
                          : metrics.reviewCount ? metrics.reviews.toLocaleString() : "—"}
              </strong>
              <small>{source === "webdata" ? "records marked in stock" : source === "openfood" ? "reported scans, not purchases" : source === "mercadolibre" ? "source-reported units sold" : source === "coingecko" ? "average across returned assets" : source === "fake" || source === "openlibrary" ? "source-reported rating counts" : metrics.reviewCount ? "source-reported reviews or rating counts" : "This provider does not report review counts"}</small>
            </div>
          </article>
        </section>

        <section className="analysis-strip" aria-label="Data quality summary">
          <div>
            <span>Data completeness</span>
            <strong>
              {loading ? "—" : `${Math.round(metrics.completeness)}%`}
            </strong>
          </div>
          <div>
            <span>Source-link coverage</span>
            <strong>
              {loading ? "—" : `${Math.round(metrics.sourceLinkCoverage)}%`}
            </strong>
          </div>
          <div>
            <span>Median {sourceMetadata[source].measureLabel.toLowerCase()}</span>
            <strong>
              {loading ? "—" : formatAggregateMeasure(metrics.medianPrice)}
            </strong>
          </div>
          <div>
            <span>Categories</span>
            <strong>{loading ? "—" : metrics.categoryCount}</strong>
          </div>
        </section>

        <section className="grid">
          <article className="panel price-panel">
            <div className="panel-head">
              <div>
                <p>Value comparison</p>
                <h2>
                  Highest {sourceMetadata[source].measureLabel.toLowerCase()}
                  {source === "openfood" && topMeasureUnit ? ` (${topMeasureUnit})` : ""}
                </h2>
              </div>
              <span>{topProducts.length} items</span>
            </div>

            {loading ? (
              <div className="loading">
                <i />
                Loading products…
              </div>
            ) : topProducts.length === 0 ? (
              <div className="empty-state" role="status">No comparable measurement values are available in this sample.</div>
            ) : (
              <DeferredChart
                option={barOption}
                label="Catalog measurement comparison"
              />
            )}
          </article>

          <article className="panel category-panel">
            <div className="panel-head">
              <div>
                <p>Distribution</p>
                <h2>By category</h2>
              </div>
            </div>

            {loading ? (
              <div className="loading">
                <i />
                Loading products…
              </div>
            ) : (
              <DeferredChart
                option={pieOption}
                label="Category distribution"
              />
            )}
          </article>

          <article className="panel rating-panel">
            <div className="panel-head">
              <div>
                <p>{source === "openfood" ? "Nutrition profile" : "Provider-reported feedback"}</p>
                <h2>
                  {source === "openfood"
                    ? "Nutri-Score grade distribution"
                    : "Rating distribution"}
                </h2>
              </div>
            </div>

            {loading ? (
              <div className="loading">
                <i />
                Loading products…
              </div>
            ) : !hasRatingData ? (
              <div className="empty-state" role="status">
                {source === "openfood"
                  ? "No Nutri-Score grades are reported in this filtered sample."
                  : "No provider-reported rating values are available in this filtered sample."}
              </div>
            ) : (
              <DeferredChart
                option={ratingOption}
                label={source === "openfood" ? "Nutri-Score grade distribution" : "Rating distribution"}
              />
            )}
          </article>

        </section>

        <DecisionBrief products={visibleProducts} source={source} loading={loading} />

        {source === "webdata" && <HistoricalTrends />}
        </div>

        <div id="panel-records" role="tabpanel" aria-labelledby="tab-records" hidden={tab !== "records"}>
          <article className="panel inventory-panel">
            <div className="panel-head">
              <div>
                <p>Catalog</p>
                <h2>Catalog records</h2>
              </div>
              <span>{visibleProducts.length} {visibleProducts.length === 1 ? "record" : "records"}</span>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Record</th>
                    <th>Category</th>
                    <th>{sourceMetadata[source].measureLabel}</th>
                    <th>
                      {source === "openfood"
                        ? "Nutri-Score grade"
                        : products.some((product) => product.rating !== null) ? "Rating" : "Rating (not reported)"}
                    </th>
                    <th>{getCatalogSignalLabel(source)}{visibleProducts.length > 0 && visibleProducts.every((product) => getCatalogSignalValue(product, source) === "—") ? " (not reported)" : ""}</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5}>Loading records…</td>
                    </tr>
                  ) : visibleProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="empty-state">
                          <span>No matching records. Try another search or clear the filters.</span>
                          <button type="button" className="button" onClick={resetFilters}>Clear filters</button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    visibleProducts
                      .slice(
                        (tablePage - 1) * tablePageSize,
                        tablePage * tablePageSize
                      )
                      .map((p) => (
                        <tr key={`${p.id}-${p.name}`}>
                          <td>
                            <div className="product">
                              <div className="thumb">
                                {p.image ? (
                                  <img
                                    src={p.image}
                                    alt=""
                                    loading="lazy"
                                    decoding="async"
                                    width={38}
                                    height={38}
                                    onError={(event) => {
                                      event.currentTarget.style.visibility = "hidden";
                                    }}
                                  />
                                ) : (
                                  p.name.slice(0, 1)
                                )}
                              </div>
                              <div>
                                {p.sourceUrl ? (
                                  <a href={p.sourceUrl} target="_blank" rel="noreferrer" title={p.name}>{p.name}</a>
                                ) : (
                                  <strong title={p.name}>{p.name}</strong>
                                )}
                                <small>{p.brand}</small>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="category">
                              {humanize(p.category)}
                            </span>
                          </td>
                          <td>{formatMeasure(p)}</td>
                          <td>
                            <span className="rating">
                              {source === "openfood"
                                ? (p.nutritionGrade?.toUpperCase() ?? "—")
                                : p.rating === null
                                  ? "—"
                                  : <>★ {p.rating.toFixed(1)}</>}
                            </span>
                          </td>
                          <td>
                            {getCatalogSignalValue(p, source)}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>

            {!loading && visibleProducts.length > 0 && (
              <div className="table-footer">
                <label>
                  Rows
                  <select
                    value={tablePageSize}
                    onChange={(e) =>
                      setTablePageSize(Number(e.target.value))
                    }
                  >
                    <option value={8}>8</option>
                    <option value={16}>16</option>
                    <option value={24}>24</option>
                    <option value={50}>50</option>
                  </select>
                </label>

                <span>
                  {Math.min(
                    (tablePage - 1) * tablePageSize + 1,
                    visibleProducts.length
                  )}
                  –
                  {Math.min(
                    tablePage * tablePageSize,
                    visibleProducts.length
                  )}{" "}
                  of {visibleProducts.length}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setTablePage((page) => Math.max(1, page - 1))
                  }
                  disabled={tablePage === 1}
                >
                  Previous
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setTablePage((page) =>
                      Math.min(
                        Math.ceil(visibleProducts.length / tablePageSize),
                        page + 1
                      )
                    )
                  }
                  disabled={
                    tablePage * tablePageSize >= visibleProducts.length
                  }
                >
                  Next
                </button>
              </div>
            )}
          </article>
        </div>

        <div id="panel-compare" role="tabpanel" aria-labelledby="tab-compare" hidden={tab !== "compare"}>
        <section className="advanced-analytics" aria-labelledby="advanced-analytics-title">
          <div className="advanced-analytics-heading">
            <div>
              <p>Cross-provider intelligence</p>
              <h2 id="advanced-analytics-title">Comparable benchmarks & outliers</h2>
              <small>Only matching categories, metric types, and exact currencies or units are grouped. No FX or unit conversion is applied.</small>
            </div>
            <button type="button" onClick={() => void compareAllProviders()} disabled={comparisonLoading}>
              {comparisonLoading ? "Comparing providers…" : "Compare all providers"}
            </button>
          </div>
          {comparisonError && <p className="comparison-message" role="status">{comparisonError}</p>}
          {comparisonProducts === null ? (
            <p className="comparison-empty">Run a comparison to fetch the current query across the seven live API providers. The scraped web snapshot is excluded. Failed providers are excluded, not replaced with sample data.</p>
          ) : (
            <>
              <div className="comparison-summary">
                <span><b>{new Set(comparisonProducts.map((item) => item.source)).size}</b> providers returned data</span>
                <span><b>{comparisonProducts.length}</b> records analyzed</span>
                <span><b>{comparisonBenchmarks.length}</b> comparable groups</span>
                <span><b>{comparisonOutliers.length}</b> IQR outlier flags</span>
              </div>
              {comparisonBenchmarks.length ? (
                <div className="benchmark-table-wrap">
                  <table className="benchmark-table">
                    <thead><tr><th>Category</th><th>Metric</th><th>Currency / unit</th><th>Samples</th><th>Median</th><th>Rating data</th><th>Inventory data</th></tr></thead>
                    <tbody>
                      {comparisonBenchmarks.slice(0, 12).map((benchmark) => (
                        <tr key={`${benchmark.category}-${benchmark.measurementKind}-${benchmark.dimension}`}>
                          <td>{humanize(benchmark.category)}</td>
                          <td>{benchmark.measurementKind.replace(/_/g, " ")}</td>
                          <td>{benchmark.dimension}</td>
                          <td>{benchmark.sampleCount}</td>
                          <td>{benchmark.measurementKind === "publication_year"
                            ? Math.round(benchmark.median)
                            : benchmark.median.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                          <td>{benchmark.ratingCount}/{benchmark.sampleCount}</td>
                          <td>{benchmark.availabilityCount}/{benchmark.sampleCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="comparison-empty">No records shared an exact category, metric type, and currency/unit. Incompatible records remain separate.</p>}
              {comparisonOutliers.length > 0 && (
                <p className="outlier-note">Outlier review: {comparisonOutliers.slice(0, 5).map((flag) => `${comparisonProducts.find((item) => analyticsProductKey(item) === flag.key)?.name ?? flag.id} (${flag.direction}, ${flag.value.toLocaleString()})`).join(" · ")}. Flags use the 1.5×IQR rule and never remove records.</p>
              )}
            </>
          )}
          <SavedComparisonsPanel
            products={comparisonProducts}
            query={submitted}
            limit={limit}
            loading={comparisonLoading}
            onLoad={(scenario: SavedComparisonScenario) => {
              skipComparisonReset.current = true;
              setComparisonProducts(restoreSavedComparisonProducts(scenario));
              setSearch(scenario.query);
              setSubmitted(scenario.query);
              setLimit(scenario.limit);
              setComparisonError("Loaded a saved snapshot. These records are historical and have not been refreshed.");
            }}
            onRun={(scenario: SavedComparisonScenario) => {
              setSearch(scenario.query);
              setSubmitted(scenario.query);
              setLimit(scenario.limit);
              void compareAllProviders(scenario.query, scenario.limit);
            }}
          />
        </section>

        </div>

        <div id="panel-sources" role="tabpanel" aria-labelledby="tab-sources" hidden={tab !== "sources"}>
      <section className="provider-health" aria-labelledby="provider-health-title">
        <div className="provider-health-heading">
          <div>
            <p>Connection overview</p>
            <h2 id="provider-health-title">Provider health</h2>
          </div>
          <span>In-memory session metrics</span>
        </div>
        <div className="provider-health-grid">
          {ACTIVE_SOURCES.map((key) => {
            const health = providerHealth[key];
            const successRate = health.requests ? Math.round((health.successes / health.requests) * 100) : null;
            const statusLabel = health.status === "unknown" ? "Not checked" : health.status[0].toUpperCase() + health.status.slice(1);
            return (
              <article className="provider-health-card" key={key}>
                <div className="provider-health-card-top">
                  <strong>{sources[key].label}</strong>
                  <span className={`health-status ${health.status}`}><i />{statusLabel}</span>
                </div>
                <div className="provider-health-stats">
                  <span><b>{health.lastLatencyMs === null ? "—" : `${health.lastLatencyMs} ms`}</b>Last response</span>
                  <span><b>{successRate === null ? "—" : `${successRate}%`}</b>Success rate</span>
                  <span><b>{health.lastSuccessAt === null ? "—" : new Date(health.lastSuccessAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</b>Last success</span>
                </div>
                {health.lastError && <p className="provider-health-error" title={health.lastError}>{health.lastError}</p>}
              </article>
            );
          })}
        </div>
      </section>

        </div>
      </main>

      <footer className="footer">
        Figures describe only the records each source returned, not a whole market. <a href="https://github.com/ouahiba99/bi-dashboard" target="_blank" rel="noreferrer">Source code</a>
      </footer>
    </div>
  );
}
