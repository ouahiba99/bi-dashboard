import { useEffect, useMemo, useState } from "react";
import type { Product } from "../services/catalog.ts";
import {
  COMPARISON_LIBRARY_STORAGE_KEY,
  BenchmarkReportSchema,
  buildBenchmarkReport,
  createSavedComparisonScenario,
  parseComparisonLibrary,
  removeBenchmarkReport,
  removeSavedScenario,
  upsertBenchmarkReport,
  upsertSavedComparison,
  benchmarkReportToCsv,
  benchmarkReportToMarkdown,
  type BenchmarkReport,
  type ComparisonLibrary,
  type SavedComparisonScenario,
} from "../engine/savedComparisons.ts";

type Props = {
  products: Product[] | null;
  query: string;
  limit: number;
  loading: boolean;
  onLoad: (scenario: SavedComparisonScenario) => void;
  onRun: (scenario: SavedComparisonScenario) => void;
};

function createId(): string {
  return globalThis.crypto.randomUUID();
}

function downloadFile(filename: string, content: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFilename(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "benchmark";
}

function readStoredLibrary(): ComparisonLibrary {
  try {
    return parseComparisonLibrary(window.localStorage.getItem(COMPARISON_LIBRARY_STORAGE_KEY));
  } catch {
    return parseComparisonLibrary(null);
  }
}

export function SavedComparisonsPanel({
  products,
  query,
  limit,
  loading,
  onLoad,
  onRun,
}: Props) {
  const [library, setLibrary] = useState<ComparisonLibrary>(readStoredLibrary);
  const [scenarioName, setScenarioName] = useState("");
  const [selectedScenarioId, setSelectedScenarioId] = useState("");
  const [selectedReportId, setSelectedReportId] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    try {
      window.localStorage.setItem(COMPARISON_LIBRARY_STORAGE_KEY, JSON.stringify(library));
    } catch {
      setStatus("Browser storage is full or unavailable. Export reports to keep a portable copy.");
    }
  }, [library]);

  const selectedScenario = useMemo(
    () => library.scenarios.find((scenario) => scenario.id === selectedScenarioId) ?? null,
    [library.scenarios, selectedScenarioId],
  );
  const selectedReport = useMemo(
    () => library.reports.find((report) => report.id === selectedReportId) ?? null,
    [library.reports, selectedReportId],
  );

  function buildCurrentScenario(): SavedComparisonScenario | null {
    if (!products?.length) return null;
    const timestamp = new Date().toISOString();
    return createSavedComparisonScenario({
      id: createId(),
      name: scenarioName.trim() || `${query.trim() || "All products"} · ${new Date(timestamp).toLocaleDateString()}`,
      query,
      limit,
      savedAt: timestamp,
      products,
    });
  }

  function saveScenario(): void {
    try {
      const scenario = buildCurrentScenario();
      if (!scenario) {
        setStatus("Run a comparison first; empty snapshots cannot be saved.");
        return;
      }
      setLibrary((current) => upsertSavedComparison(current, scenario));
      setSelectedScenarioId(scenario.id);
      setScenarioName("");
      setStatus(`Saved “${scenario.name}” with ${scenario.records.length} source records.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The comparison could not be saved.");
    }
  }

  function saveReport(): void {
    try {
      const scenario = buildCurrentScenario();
      if (!scenario) {
        setStatus("Run a comparison first; there is no snapshot to report.");
        return;
      }
      const report: BenchmarkReport = buildBenchmarkReport(scenario, createId(), new Date().toISOString());
      const validated = BenchmarkReportSchema.parse(report);
      setLibrary((current) => upsertBenchmarkReport(current, validated));
      setSelectedReportId(validated.id);
      setStatus(`Saved benchmark report “${scenario.name}”.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The benchmark report could not be generated.");
    }
  }

  function restoreScenario(): void {
    if (!selectedScenario) return;
    onLoad(selectedScenario);
    setStatus(`Loaded saved snapshot “${selectedScenario.name}”. It is not a live refresh.`);
  }

  function rerunScenario(): void {
    if (!selectedScenario) return;
    onRun(selectedScenario);
    setStatus(`Refreshing all providers for “${selectedScenario.name}”…`);
  }

  function exportReport(report: BenchmarkReport, format: "json" | "csv" | "md"): void {
    const filename = `benchmark-${safeFilename(report.scenario.name)}-${report.generatedAt.slice(0, 10)}`;
    if (format === "json") {
      downloadFile(`${filename}.json`, JSON.stringify(report, null, 2), "application/json;charset=utf-8");
    } else if (format === "csv") {
      downloadFile(`${filename}.csv`, benchmarkReportToCsv(report), "text/csv;charset=utf-8");
    } else {
      downloadFile(`${filename}.md`, benchmarkReportToMarkdown(report), "text/markdown;charset=utf-8");
    }
    setStatus(`Exported ${format.toUpperCase()} report “${report.scenario.name}”.`);
  }

  function deleteSelectedScenario(): void {
    if (!selectedScenario) return;
    setLibrary((current) => removeSavedScenario(current, selectedScenario.id));
    setSelectedScenarioId("");
    setStatus("Saved comparison removed. Any exported reports remain available.");
  }

  function deleteSelectedReport(): void {
    if (!selectedReport) return;
    setLibrary((current) => removeBenchmarkReport(current, selectedReport.id));
    setSelectedReportId("");
    setStatus("Saved benchmark report removed.");
  }

  return (
    <section className="comparison-library" aria-labelledby="comparison-library-title">
      <div className="comparison-library-heading">
        <div>
          <p>Reusable analysis</p>
          <h3 id="comparison-library-title">Saved comparisons & benchmark reports</h3>
          <small>Snapshots and reports are stored in this browser only. Keep an exported JSON report to move it to another device.</small>
        </div>
        <span>{library.scenarios.length}/10 scenarios · {library.reports.length}/10 reports</span>
      </div>

      <div className="comparison-library-save">
        <label>
          Scenario / report name
          <input
            value={scenarioName}
            onChange={(event) => setScenarioName(event.target.value.slice(0, 80))}
            placeholder={query ? `${query} comparison` : "e.g. Smartphone price benchmark"}
            maxLength={80}
          />
        </label>
        <button type="button" onClick={saveScenario} disabled={loading || !products?.length}>
          Save comparison
        </button>
        <button type="button" onClick={saveReport} disabled={loading || !products?.length}>
          Save benchmark report
        </button>
      </div>

      <div className="comparison-library-grid">
        <div className="comparison-library-block">
          <h4>Saved comparisons</h4>
          <label>
            Choose snapshot
            <select value={selectedScenarioId} onChange={(event) => setSelectedScenarioId(event.target.value)}>
              <option value="">Select a saved comparison</option>
              {library.scenarios.map((scenario) => (
                <option key={scenario.id} value={scenario.id}>
                  {scenario.name} · {scenario.records.length} records · {new Date(scenario.savedAt).toLocaleDateString()}
                </option>
              ))}
            </select>
          </label>
          <div className="comparison-library-actions">
            <button type="button" onClick={restoreScenario} disabled={!selectedScenario}>Load snapshot</button>
            <button type="button" onClick={rerunScenario} disabled={!selectedScenario || loading}>Run again</button>
            <button type="button" className="subtle-danger" onClick={deleteSelectedScenario} disabled={!selectedScenario}>Delete</button>
          </div>
          {selectedScenario && (
            <p className="comparison-library-detail">
              Query: {selectedScenario.query || "(empty)"} · Limit: {selectedScenario.limit} · Providers: {selectedScenario.providers.join(", ") || "none"}
            </p>
          )}
          {library.scenarios.length === 0 && <p className="comparison-library-empty">No saved comparisons yet.</p>}
        </div>

        <div className="comparison-library-block">
          <h4>Saved benchmark reports</h4>
          <label>
            Choose report
            <select value={selectedReportId} onChange={(event) => setSelectedReportId(event.target.value)}>
              <option value="">Select a saved report</option>
              {library.reports.map((report) => (
                <option key={report.id} value={report.id}>
                  {report.scenario.name} · {new Date(report.generatedAt).toLocaleDateString()}
                </option>
              ))}
            </select>
          </label>
          <div className="comparison-library-actions">
            <button type="button" onClick={() => selectedReport && exportReport(selectedReport, "json")} disabled={!selectedReport}>Export JSON</button>
            <button type="button" onClick={() => selectedReport && exportReport(selectedReport, "csv")} disabled={!selectedReport}>Export CSV</button>
            <button type="button" onClick={() => selectedReport && exportReport(selectedReport, "md")} disabled={!selectedReport}>Export Markdown</button>
            <button type="button" className="subtle-danger" onClick={deleteSelectedReport} disabled={!selectedReport}>Delete</button>
          </div>
          {selectedReport && (
            <p className="comparison-library-detail">
              {selectedReport.providerCount} providers · {selectedReport.recordCount} records · {selectedReport.benchmarks.length} benchmark groups · {selectedReport.outliers.length} outlier flags
            </p>
          )}
          {library.reports.length === 0 && <p className="comparison-library-empty">No saved reports yet.</p>}
        </div>
      </div>

      {status && <p className="comparison-library-status" role="status">{status}</p>}
      <p className="comparison-library-footnote">Up to 10 snapshots and 10 reports are kept locally. Reports preserve the original records and methodology, so later exports remain reproducible even when live providers change.</p>
    </section>
  );
}
