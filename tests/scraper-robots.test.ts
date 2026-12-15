import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedByRobots, parseRobotsTxt } from "../scraper/robots.ts";

test("robots policy applies the most-specific rule and allow wins a tie", () => {
  const policy = parseRobotsTxt(
    `User-agent: *
Disallow: /catalogue/
Allow: /catalogue/category/
Disallow: /*?sort=
`,
    "BI-Dashboard-Scraper",
  );

  assert.equal(isAllowedByRobots("https://books.toscrape.com/catalogue/page-1.html", policy), false);
  assert.equal(isAllowedByRobots("https://books.toscrape.com/catalogue/category/books/fiction_10/index.html", policy), true);
  assert.equal(isAllowedByRobots("https://books.toscrape.com/catalogue/page-1.html?sort=price", policy), false);
});

test("robots policy selects the named crawler group ahead of the wildcard group", () => {
  const policy = parseRobotsTxt(
    `User-agent: *
Disallow: /

User-agent: BI-Dashboard-Scraper
Allow: /catalogue/
Crawl-delay: 2
`,
    "BI-Dashboard-Scraper/1.0",
  );

  assert.equal(isAllowedByRobots("https://books.toscrape.com/catalogue/page-1.html", policy), true);
  assert.equal(isAllowedByRobots("https://books.toscrape.com/private/", policy), true);
  assert.equal(policy.crawlDelayMs, 2_000);
});

test("robots policy allows all paths when no matching rules exist", () => {
  const policy = parseRobotsTxt("User-agent: OtherBot\nDisallow: /", "BI-Dashboard-Scraper");
  assert.equal(isAllowedByRobots("https://books.toscrape.com/", policy), true);
});
