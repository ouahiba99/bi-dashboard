export type RobotsRule = {
  allow: boolean;
  path: string;
};

export type RobotsPolicy = {
  rules: RobotsRule[];
  crawlDelayMs: number | null;
};

type RobotsGroup = {
  agents: string[];
  rules: RobotsRule[];
  crawlDelays: number[];
};

export function parseRobotsTxt(content: string, userAgent: string): RobotsPolicy {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;

  for (const sourceLine of content.split(/\r?\n/)) {
    const line = sourceLine.replace(/#.*$/, "").trim();
    if (!line) continue;

    const separator = line.indexOf(":");
    if (separator < 0) continue;

    const directive = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (directive === "user-agent") {
      if (!current || current.rules.length > 0 || current.crawlDelays.length > 0) {
        if (current) groups.push(current);
        current = { agents: [], rules: [], crawlDelays: [] };
      }
      if (value) current.agents.push(value.toLowerCase());
      continue;
    }

    if (!current) continue;
    if (directive === "allow" && value) {
      current.rules.push({ allow: true, path: value });
    } else if (directive === "disallow" && value) {
      current.rules.push({ allow: false, path: value });
    } else if (directive === "crawl-delay") {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0) {
        current.crawlDelays.push(seconds * 1000);
      }
    }
  }

  if (current) groups.push(current);

  const token = userAgent.toLowerCase();
  const matching = groups.flatMap((group) =>
    group.agents
      .map((agent) => ({ group, specificity: agent === "*" ? 0 : token.includes(agent) ? agent.length : -1 }))
      .filter((match) => match.specificity >= 0)
  );

  if (!matching.length) return { rules: [], crawlDelayMs: null };

  const bestSpecificity = Math.max(...matching.map((match) => match.specificity));
  const selectedGroups = matching
    .filter((match) => match.specificity === bestSpecificity)
    .map((match) => match.group);

  return {
    rules: selectedGroups.flatMap((group) => group.rules),
    crawlDelayMs: selectedGroups.flatMap((group) => group.crawlDelays).reduce<number | null>(
      (maximum, delay) => maximum === null ? delay : Math.max(maximum, delay),
      null,
    ),
  };
}

function ruleMatches(path: string, pattern: string): boolean {
  const anchored = pattern.endsWith("$");
  const source = anchored ? pattern.slice(0, -1) : pattern;
  const expression = source
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  return new RegExp(`^${expression}${anchored ? "$" : ""}`).test(path);
}

export function isAllowedByRobots(url: string | URL, policy: RobotsPolicy): boolean {
  const parsed = url instanceof URL ? url : new URL(url);
  const requestPath = `${parsed.pathname}${parsed.search}`;
  let winningRule: RobotsRule | null = null;
  let winningSpecificity = -1;

  for (const rule of policy.rules) {
    if (!ruleMatches(requestPath, rule.path)) continue;
    const specificity = rule.path.replace(/[\*$]/g, "").length;
    if (
      specificity > winningSpecificity ||
      (specificity === winningSpecificity && rule.allow)
    ) {
      winningRule = rule;
      winningSpecificity = specificity;
    }
  }

  return winningRule?.allow ?? true;
}
