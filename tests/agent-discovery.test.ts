import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("AI Catalog and ARD manifests expose the repository maintainer skill", () => {
  const ard = JSON.parse(read("../public/.well-known/ard.json"));
  const catalog = JSON.parse(read("../public/.well-known/ai-catalog.json"));
  assert.equal(ard.specVersion, "1.0");
  assert.deepEqual(catalog, ard);
  assert.equal(ard.entries.length, 1);
  assert.match(ard.entries[0].identifier, /^urn:air:[a-zA-Z0-9.-]+(:[a-zA-Z0-9._-]+)+$/);
  assert.equal(ard.entries[0].type, "application/agent-skills+md");
  assert.equal(ard.entries[0].representativeQueries.length, 3);
  assert.match(ard.entries[0].url, /bi-dashboard-maintainer\/SKILL\.md$/);
});

test("llms.txt points agents to the architecture, data contracts, and maintainer skill", () => {
  const llms = read("../public/llms.txt");
  assert.match(llms, /docs\/system-design\.md/);
  assert.match(llms, /docs\/data-contracts\.md/);
  assert.match(llms, /skills\/bi-dashboard-maintainer\/SKILL\.md/);
});

test("HTML advertises the favicon and agent discovery manifests", () => {
  const html = read("../index.html");
  assert.match(html, /rel="icon"/);
  assert.match(html, /rel="ai-catalog"/);
  assert.match(html, /rel="ard"/);
});
