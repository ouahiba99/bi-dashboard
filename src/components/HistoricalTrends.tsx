import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { BookHistoryIndexSchema, type BookHistorySnapshot } from "../domain/bookHistory.ts";
import { serializeBookHistoryCsv } from "../domain/bookHistoryExport.ts";

const EChart = lazy(() =>
  import("./EChart").then(({ EChart }) => ({ default: EChart })),
);

type RangeDays = 7 | 30 | 90;

function categoryMetrics(snapshot: BookHistorySnapshot, category: string) {
  if (category === "All categories") {
    return {
      medianPriceGbp: snapshot.medianPriceGbp,
      availabilityRate: snapshot.availabilityRate,
      bookCount: snapshot.bookCount,
    };
  }
  return snapshot.categories.find((entry) => entry.category === category) ?? null;
}

const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 2,
});

export function HistoricalTrends() {
  const [history, setHistory] = useState<BookHistorySnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState("All categories");
  const [range, setRange] = useState<RangeDays>(30);

  useEffect(() => {
    const controller = new AbortController();

    async function loadHistory() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `${import.meta.env.BASE_URL}data/history/index.json`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(`Historical data request failed (HTTP ${response.status})`);
        }
        const payload: unknown = await response.json();
        const parsed = BookHistoryIndexSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error("Historical data is invalid and cannot be charted.");
        }
        setHistory(parsed.data.snapshots);
      } catch (reason) {
        if (reason instanceof Error && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "Historical data could not be loaded.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadHistory();
    return () => controller.abort();
  }, []);

  const categories = useMemo(() => [
    "All categories",
    ...new Set(history.flatMap((snapshot) => snapshot.categories.map((item) => item.category))),
  ].sort((left, right) => left === "All categories" ? -1 : right === "All categories" ? 1 : left.localeCompare(right)), [history]);

  const visible = useMemo(() => {
    if (!history.length) return [];
    const latest = new Date(`${history[history.length - 1].date}T00:00:00.000Z`);
    latest.setUTCDate(latest.getUTCDate() - (range - 1));
    const cutoff = latest.toISOString().slice(0, 10);
    return history.filter((snapshot) => snapshot.date >= cutoff);
  }, [history, range]);

  const chartRows = useMemo(
    () => visible.map((snapshot) => ({
      date: snapshot.date,
      metrics: categoryMetrics(snapshot, category),
    })),
    [visible, category],
  );

  const latest = chartRows[chartRows.length - 1];
  const latestCount = latest?.metrics?.bookCount ?? null;
  const latestMedian = latest?.metrics?.medianPriceGbp ?? null;
  const latestAvailability = latest?.metrics?.availabilityRate ?? null;
  const previousMetrics = chartRows.length > 1 ? chartRows[chartRows.length - 2].metrics : null;
  const priceChangePercent = latestMedian !== null &&
    previousMetrics?.medianPriceGbp !== undefined &&
    previousMetrics.medianPriceGbp !== null &&
    previousMetrics.medianPriceGbp > 0
    ? ((latestMedian - previousMetrics.medianPriceGbp) / previousMetrics.medianPriceGbp) * 100
    : null;
  const availabilityChangePoints = latestAvailability !== null &&
    previousMetrics?.availabilityRate !== undefined &&
    previousMetrics.availabilityRate !== null
    ? latestAvailability - previousMetrics.availabilityRate
    : null;

  const exportRows = useMemo(
    () => chartRows.flatMap((row) => row.metrics ? [{
      date: row.date,
      category,
      bookCount: row.metrics.bookCount,
      medianPriceGbp: row.metrics.medianPriceGbp,
      availabilityRate: row.metrics.availabilityRate,
    }] : []),
    [chartRows, category],
  );

  function downloadHistoryCsv() {
    const csv = serializeBookHistoryCsv(exportRows);
    const url = URL.createObjectURL(
      new Blob(["\\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    const safeCategory = category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "all-categories";
    anchor.href = url;
    anchor.download = `book-history-${safeCategory}-${range}d.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const priceOption: EChartsOption = useMemo(() => ({
    animation: false,
    tooltip: { trigger: "axis", valueFormatter: (value) => currency.format(Number(value)) },
    grid: { left: 52, right: 18, top: 22, bottom: 36 },
    xAxis: { type: "category", boundaryGap: false, data: chartRows.map((row) => row.date) },
    yAxis: { type: "value", name: "GBP", min: 0, scale: true },
    series: [{
      name: "Median listed price",
      type: "line",
      smooth: true,
      showSymbol: true,
      symbolSize: 6,
      connectNulls: false,
      data: chartRows.map((row) => row.metrics?.medianPriceGbp ?? null),
    }],
  }), [chartRows]);

  const availabilityOption: EChartsOption = useMemo(() => ({
    animation: false,
    tooltip: { trigger: "axis", valueFormatter: (value) => `${Number(value).toFixed(1)}%` },
    grid: { left: 52, right: 18, top: 22, bottom: 36 },
    xAxis: { type: "category", boundaryGap: false, data: chartRows.map((row) => row.date) },
    yAxis: { type: "value", name: "Available", min: 0, max: 100, axisLabel: { formatter: "{value}%" } },
    series: [{
      name: "Books in stock",
      type: "line",
      smooth: true,
      showSymbol: true,
      symbolSize: 6,
      connectNulls: false,
      data: chartRows.map((row) => row.metrics?.availabilityRate ?? null),
    }],
  }), [chartRows]);

  return (
    <section className="history-panel" aria-labelledby="history-title">
      <div className="history-heading">
        <div>
          <p>Time-series analytics</p>
          <h2 id="history-title">Historical price & availability</h2>
          <small>Daily Books to Scrape observations. Metrics are aggregated by category and shown in GBP.</small>
        </div>
        <div className="history-actions">
          <div className="history-controls">
            <label>
              Category
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                {categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>
              Window
              <select value={range} onChange={(event) => setRange(Number(event.target.value) as RangeDays)}>
                <option value={7}>7 days</option>
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            className="history-export"
            onClick={downloadHistoryCsv}
            disabled={loading || Boolean(error) || exportRows.length === 0}
          >
            Export CSV
          </button>
        </div>
      </div>

      {loading && <p className="history-message" role="status">Loading historical observations…</p>}
      {error && <p className="history-error" role="alert">{error}</p>}

      {!loading && !error && (
        <>
          {history.length > 0 && (
            <div className="history-summary">
              <span><b>{history.length}</b> archived days</span>
              <span><b>{latestCount?.toLocaleString() ?? "—"}</b> books in latest observation</span>
              <span><b>{latestMedian === null ? "—" : currency.format(latestMedian)}</b> latest median price</span>
              <span><b>{latestAvailability === null ? "—" : `${latestAvailability.toFixed(1)}%`}</b> latest availability</span>
              <span><b>{priceChangePercent === null ? "—" : `${priceChangePercent > 0 ? "+" : ""}${priceChangePercent.toFixed(1)}%`}</b> median price change vs previous observation</span>
              <span><b>{availabilityChangePoints === null ? "—" : `${availabilityChangePoints > 0 ? "+" : ""}${availabilityChangePoints.toFixed(1)} pp`}</b> availability change vs previous observation</span>
            </div>
          )}

          {history.length === 0 ? (
            <p className="history-message">No daily history has been archived yet. The first observation is added by the scheduled scraper.</p>
          ) : visible.length < 2 ? (
            <p className="history-message">One daily observation is available. A second daily scrape is needed to draw a trend.</p>
          ) : (
            <div className="history-chart-grid">
              <article>
                <h3>Median listed price</h3>
                <Suspense fallback={<p className="history-message">Loading chart…</p>}>
                  <EChart option={priceOption} label="Historical median book price in British pounds" />
                </Suspense>
              </article>
              <article>
                <h3>Stock availability</h3>
                <Suspense fallback={<p className="history-message">Loading chart…</p>}>
                  <EChart option={availabilityOption} label="Historical percentage of books in stock" />
                </Suspense>
              </article>
            </div>
          )}

          <p className="history-footnote">
            {history.length > 0
              ? `Showing ${visible.length} of ${history.length} archived daily observations. History is retained for up to 90 calendar days.`
              : "History is stored separately from the application source branch and restored during each Pages build."}
          </p>
        </>
      )}
    </section>
  );
}
