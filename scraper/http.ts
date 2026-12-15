import type { RobotsPolicy } from "./robots.ts";
import { isAllowedByRobots, parseRobotsTxt } from "./robots.ts";

const REQUEST_TIMEOUT_MS = 20_000;

export class RequestPacer {
  private lastRequestStartedAt = 0;
  private minimumIntervalMs: number;

  constructor(minimumIntervalMs = 1_000) {
    this.minimumIntervalMs = Math.max(1_000, minimumIntervalMs);
  }

  setMinimumInterval(milliseconds: number): void {
    this.minimumIntervalMs = Math.max(1_000, milliseconds);
  }

  async request(url: string, init: RequestInit): Promise<Response> {
    const waitMs = Math.max(
      0,
      this.lastRequestStartedAt + this.minimumIntervalMs - Date.now(),
    );

    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }

    this.lastRequestStartedAt = Date.now();
    return fetch(url, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }
}

export async function loadRobotsPolicy(
  origin: string,
  userAgent: string,
  pacer: RequestPacer,
): Promise<RobotsPolicy> {
  const robotsUrl = new URL("/robots.txt", origin).toString();
  let response: Response;

  try {
    response = await pacer.request(robotsUrl, {
      headers: { "User-Agent": userAgent, Accept: "text/plain" },
      redirect: "manual",
    });
  } catch (error) {
    throw new Error(`Unable to verify robots.txt at ${robotsUrl}: ${String(error)}`);
  }

  if (response.status === 404) {
    return { rules: [], crawlDelayMs: null };
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error(`Access to robots.txt was denied (HTTP ${response.status}); refusing to crawl.`);
  }

  if (!response.ok) {
    throw new Error(`Could not verify robots.txt (HTTP ${response.status}); refusing to crawl.`);
  }

  if (response.status >= 300 && response.status < 400) {
    throw new Error("robots.txt redirected; refusing to crawl without verifying the destination policy.");
  }

  const content = await response.text();
  return parseRobotsTxt(content, userAgent);
}

export async function fetchAllowedHtml(
  rawUrl: string,
  sourceOrigin: string,
  userAgent: string,
  policy: RobotsPolicy,
  pacer: RequestPacer,
): Promise<string> {
  let currentUrl = new URL(rawUrl);

  if (currentUrl.origin !== sourceOrigin) {
    throw new Error(`Refusing to leave the configured source origin: ${currentUrl.origin}`);
  }

  for (let redirects = 0; redirects <= 5; redirects += 1) {
    if (!isAllowedByRobots(currentUrl, policy)) {
      throw new Error(`robots.txt disallows ${currentUrl.pathname}`);
    }

    const response = await pacer.request(currentUrl.toString(), {
      headers: {
        "User-Agent": userAgent,
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "manual",
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error(`Redirect from ${currentUrl} did not include a Location header.`);
      const redirectedUrl = new URL(location, currentUrl);
      if (redirectedUrl.origin !== sourceOrigin) {
        throw new Error(`Refusing cross-origin redirect to ${redirectedUrl.origin}`);
      }
      currentUrl = redirectedUrl;
      continue;
    }

    if (!response.ok) {
      throw new Error(`Request failed for ${currentUrl} (HTTP ${response.status})`);
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType && !contentType.toLowerCase().includes("text/html")) {
      throw new Error(`Expected HTML from ${currentUrl}, received ${contentType}`);
    }

    return response.text();
  }

  throw new Error(`Too many redirects while requesting ${rawUrl}`);
}
