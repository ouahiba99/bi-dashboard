import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { BooksDatasetSchema } from "../src/domain/books.ts";
import {
  BookHistoryIndexSchema,
  createBookHistoryIndex,
  summarizeBooksDataset,
} from "../src/domain/bookHistory.ts";

const dataPath = fileURLToPath(new URL("../public/data/books.json", import.meta.url));
const historyPath = fileURLToPath(new URL("../public/data/history/index.json", import.meta.url));
const temporaryPath = `${historyPath}.${process.pid}.tmp`;

async function writeAtomically(path: string, content: string): Promise<void> {
  const temporary = `${path}.${process.pid}.tmp`;
  try {
    await writeFile(temporary, content, { encoding: "utf8", flag: "wx" });
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function main(): Promise<void> {
  const dataset = BooksDatasetSchema.parse(JSON.parse(await readFile(dataPath, "utf8")));
  const current = summarizeBooksDataset(dataset);

  let previous = [];
  try {
    const stored = JSON.parse(await readFile(historyPath, "utf8")) as unknown;
    previous = BookHistoryIndexSchema.parse(stored).snapshots;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  const index = createBookHistoryIndex(previous, current);
  await mkdir(dirname(historyPath), { recursive: true });
  await writeAtomically(historyPath, `${JSON.stringify(index, null, 2)}\n`);

  console.log(
    `Archived ${current.date}: ${current.bookCount} books, median £${current.medianPriceGbp.toFixed(2)}, ${current.availabilityRate.toFixed(2)}% in stock. Retained ${index.snapshots.length} daily snapshots.`,
  );
}

main().catch(async (error: unknown) => {
  await rm(temporaryPath, { force: true }).catch(() => undefined);
  console.error("History archive failed; the existing history index was left unchanged.");
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
