import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { BOOKS_SOURCE } from "../src/domain/books.ts";
import { BookHistoryIndexSchema } from "../src/domain/bookHistory.ts";

const archiveScript = fileURLToPath(new URL("../scraper/archiveHistory.ts", import.meta.url));

function runArchive(dataPath: string, historyPath: string) {
  return spawnSync(
    process.execPath,
    ["--experimental-strip-types", archiveScript],
    {
      encoding: "utf8",
      timeout: 15_000,
      env: {
        ...process.env,
        BOOKS_DATA_PATH: dataPath,
        BOOKS_HISTORY_PATH: historyPath,
      },
    },
  );
}

test("archive script writes validated history and replaces a same-day rerun", async () => {
  const directory = await mkdtemp(join(tmpdir(), "books-history-"));
  const dataPath = join(directory, "books.json");
  const historyPath = join(directory, "history", "index.json");

  try {
    const dataset = {
      source: BOOKS_SOURCE,
      scrapedAt: "2026-12-17T03:23:00.000Z",
      rows: [
        { title: "A", category: "Fiction", price: 10, rating: 4, inStock: "yes" },
        { title: "B", category: "Fiction", price: 20, rating: 3, inStock: "no" },
        { title: "C", category: "History", price: 100, rating: 5, inStock: "yes" },
      ],
    };
    const emptyIndex = {
      version: 1,
      generatedAt: "2026-12-17T00:00:00.000Z",
      retentionDays: 90,
      snapshots: [],
    };

    await mkdir(join(directory, "history"), { recursive: true });
    await writeFile(dataPath, JSON.stringify(dataset), "utf8");
    await writeFile(historyPath, JSON.stringify(emptyIndex), "utf8");

    const firstRun = runArchive(dataPath, historyPath);
    assert.equal(firstRun.status, 0, firstRun.stderr);
    const first = BookHistoryIndexSchema.parse(JSON.parse(await readFile(historyPath, "utf8")));
    assert.equal(first.snapshots.length, 1);
    assert.equal(first.snapshots[0].medianPriceGbp, 20);
    assert.equal(first.snapshots[0].availabilityRate, 66.67);

    const rerunDataset = {
      ...dataset,
      scrapedAt: "2026-12-17T04:00:00.000Z",
      rows: [{ ...dataset.rows[0], price: 12 }],
    };
    await writeFile(dataPath, JSON.stringify(rerunDataset), "utf8");

    const secondRun = runArchive(dataPath, historyPath);
    assert.equal(secondRun.status, 0, secondRun.stderr);
    const second = BookHistoryIndexSchema.parse(JSON.parse(await readFile(historyPath, "utf8")));
    assert.equal(second.snapshots.length, 1);
    assert.equal(second.snapshots[0].medianPriceGbp, 12);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("invalid scrape data leaves the existing historical index unchanged", async () => {
  const directory = await mkdtemp(join(tmpdir(), "books-history-invalid-"));
  const dataPath = join(directory, "books.json");
  const historyPath = join(directory, "history", "index.json");

  try {
    const previousIndex = {
      version: 1,
      generatedAt: "2026-12-16T00:00:00.000Z",
      retentionDays: 90,
      snapshots: [],
    };
    const previousText = JSON.stringify(previousIndex, null, 2);
    await mkdir(join(directory, "history"), { recursive: true });
    await writeFile(dataPath, JSON.stringify({ source: BOOKS_SOURCE, scrapedAt: "bad", rows: [] }), "utf8");
    await writeFile(historyPath, previousText, "utf8");

    const result = runArchive(dataPath, historyPath);
    assert.notEqual(result.status, 0);
    assert.equal(await readFile(historyPath, "utf8"), previousText);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
