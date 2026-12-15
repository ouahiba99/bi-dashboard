import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { BooksDatasetSchema } from "../src/domain/books.ts";
import { booksToScrapeAdapter } from "./adapters/booksToScrape.ts";
import { crawlByCategory } from "./crawl.ts";

const outputPath = fileURLToPath(new URL("../public/data/books.json", import.meta.url));
const temporaryPath = `${outputPath}.${process.pid}.tmp`;

async function main(): Promise<void> {
  const rows = await crawlByCategory(booksToScrapeAdapter);

  // Validate the complete result before touching the currently published dataset.
  const dataset = BooksDatasetSchema.parse({
    source: booksToScrapeAdapter.sourceUrl,
    scrapedAt: new Date().toISOString(),
    rows,
  });

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(temporaryPath, `${JSON.stringify(dataset, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
  });
  await rename(temporaryPath, outputPath);

  console.log(`Saved ${dataset.rows.length} validated books to ${outputPath}`);
}

main().catch(async (error: unknown) => {
  await rm(temporaryPath, { force: true }).catch(() => undefined);
  console.error("Scrape failed; the existing public/data/books.json was left unchanged.");
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
