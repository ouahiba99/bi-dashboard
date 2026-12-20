import { load } from "cheerio";
import { BOOKS_SOURCE, BookRowSchema, type BookRow } from "../../src/domain/books.ts";
import type { ScraperAdapter, CategoryTarget, ParsedCategoryPage } from "../types.ts";

const ratings: Record<string, number> = {
  One: 1,
  Two: 2,
  Three: 3,
  Four: 4,
  Five: 5,
};

function parsePrice(value: string): number {
  const numeric = value.replace(/[^0-9.,-]/g, "").replace(",", ".");
  const price = numeric ? Number(numeric) : Number.NaN;
  if (!Number.isFinite(price) || price < 0) {
    throw new Error(`Invalid book price: ${value}`);
  }
  return price;
}

function parseRating(classes: string | undefined): number {
  const ratingClass = (classes ?? "").split(/\s+/).find((name) => Object.hasOwn(ratings, name));
  if (!ratingClass) throw new Error(`Missing or invalid star rating class: ${classes ?? "(none)"}`);
  return ratings[ratingClass];
}

export const booksToScrapeAdapter: ScraperAdapter<BookRow> = {
  sourceUrl: BOOKS_SOURCE,
  userAgent: "BI-Dashboard-Scraper/1.0 (+https://github.com/ouahiba99/bi-dashboard)",

  parseCategories(html: string, pageUrl: string): CategoryTarget[] {
    const $ = load(html);
    const categories = new Map<string, CategoryTarget>();

    $(".side_categories ul li ul li a[href]").each((_index, element) => {
      const link = $(element);
      const name = link.text().trim();
      const href = link.attr("href");
      if (!name || !href) return;

      const url = new URL(href, pageUrl);
      if (url.origin !== new URL(BOOKS_SOURCE).origin) {
        throw new Error(`Category link leaves the source origin: ${url.toString()}`);
      }
      if (!url.pathname.includes("/catalogue/category/books/")) return;

      categories.set(url.toString(), { name, url: url.toString() });
    });

    return [...categories.values()];
  },

  parseCategoryPage(
    html: string,
    category: string,
    pageUrl: string,
  ): ParsedCategoryPage<BookRow> {
    const $ = load(html);
    const cards = $("article.product_pod");

    if (!cards.length) {
      throw new Error(`No book cards found for category "${category}" at ${pageUrl}`);
    }

    const rows: BookRow[] = [];

    cards.each((_index, element) => {
      const card = $(element);
      const productLink = card.find("h3 a[href]").first();
      const productHref = productLink.attr("href");
      if (!productHref) throw new Error(`Missing product URL for "${productLink.attr("title") ?? "unknown book"}"`);
      const productUrl = new URL(productHref, pageUrl).toString();
      if (new URL(productUrl).origin !== new URL(BOOKS_SOURCE).origin) {
        throw new Error(`Product link leaves the source origin: ${productUrl}`);
      }
      const title = productLink.attr("title")?.trim() || productLink.text().trim();
      const priceText = card.find(".price_color").first().text().trim();
      const ratingClasses = card.find(".star-rating").attr("class");
      const availability = card.find(".availability").text().replace(/\s+/g, " ").trim().toLowerCase();
      const inStock = availability.includes("in stock")
        ? "yes"
        : availability.includes("out of stock")
          ? "no"
          : null;

      if (inStock === null) {
        throw new Error(`Missing or invalid availability status for "${title || "unknown book"}": ${availability || "(empty)"}`);
      }

      const parsed = BookRowSchema.safeParse({
        title,
        category,
        price: parsePrice(priceText),
        rating: parseRating(ratingClasses),
        inStock,
        productUrl,
      });

      if (!parsed.success) {
        throw new Error(
          `Invalid book row in category "${category}": ${parsed.error.issues.map((issue) => issue.message).join("; ")}`,
        );
      }

      rows.push(parsed.data);
    });

    const nextHref = $(".next a[href]").first().attr("href");
    const nextUrl = nextHref ? new URL(nextHref, pageUrl).toString() : null;

    if (nextUrl && new URL(nextUrl).origin !== new URL(BOOKS_SOURCE).origin) {
      throw new Error(`Pagination link leaves the source origin: ${nextUrl}`);
    }

    return { rows, nextUrl };
  },
};
