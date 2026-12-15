import type { ScraperAdapter } from "./types.ts";
import { fetchAllowedHtml, loadRobotsPolicy, RequestPacer } from "./http.ts";

export async function crawlByCategory<Row>(
  adapter: ScraperAdapter<Row>,
): Promise<Row[]> {
  const sourceOrigin = new URL(adapter.sourceUrl).origin;
  const pacer = new RequestPacer(1_000);

  const robots = await loadRobotsPolicy(sourceOrigin, adapter.userAgent, pacer);
  pacer.setMinimumInterval(Math.max(1_000, robots.crawlDelayMs ?? 0));

  const homeHtml = await fetchAllowedHtml(
    adapter.sourceUrl,
    sourceOrigin,
    adapter.userAgent,
    robots,
    pacer,
  );

  const categories = adapter.parseCategories(homeHtml, adapter.sourceUrl);
  if (!categories.length) {
    throw new Error("The adapter found no category links on the source home page.");
  }

  const rows: Row[] = [];
  const globalVisitedPages = new Set<string>();
  let pageCount = 0;

  for (const category of categories) {
    let pageUrl: string | null = category.url;
    const categoryVisitedPages = new Set<string>();

    while (pageUrl) {
      if (categoryVisitedPages.has(pageUrl) || globalVisitedPages.has(pageUrl)) {
        throw new Error(`Pagination loop or duplicate category page detected: ${pageUrl}`);
      }

      categoryVisitedPages.add(pageUrl);
      globalVisitedPages.add(pageUrl);
      pageCount += 1;
      if (pageCount > 2_000) {
        throw new Error("Safety limit reached: more than 2,000 category pages.");
      }

      const html = await fetchAllowedHtml(
        pageUrl,
        sourceOrigin,
        adapter.userAgent,
        robots,
        pacer,
      );
      const page = adapter.parseCategoryPage(html, category.name, pageUrl);

      if (!page.rows.length) {
        throw new Error(`No valid rows were parsed from category page ${pageUrl}`);
      }

      rows.push(...page.rows);
      pageUrl = page.nextUrl;
    }
  }

  return rows;
}
