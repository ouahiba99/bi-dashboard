export type CategoryTarget = {
  name: string;
  url: string;
};

export type ParsedCategoryPage<Row> = {
  rows: Row[];
  nextUrl: string | null;
};

export interface ScraperAdapter<Row> {
  sourceUrl: string;
  userAgent: string;
  parseCategories(html: string, pageUrl: string): CategoryTarget[];
  parseCategoryPage(html: string, category: string, pageUrl: string): ParsedCategoryPage<Row>;
}
