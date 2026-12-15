import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCategoryBenchmarks,
  detectMeasurementOutliers,
  getComparableMeasurement,
  getDataQualityFlags,
} from "../src/engine/advancedAnalytics.ts";

const item = (id: number, value: number, currency = "USD", category = "Phones") => ({
  id, name: `item ${id}`, category, source: id % 2 ? "dummy" : "fake",
  measurements: [{ kind: "price" as const, value, currency }],
  rating: 4, stock: 3, sourceUrl: "https://example.test/item",
});

test("benchmarks combine only matching categories, metric kinds, and currencies", () => {
  const products = [
    item(1, 10), item(2, 20), item(3, 30),
    item(4, 100, "BRL"), item(5, 40, "USD", "Accessories"),
    { ...item(6, 200), measurements: [{ kind: "crypto_price" as const, value: 200, currency: "USD" }] },
  ];
  const groups = buildCategoryBenchmarks(products);
  assert.equal(groups.length, 4);
  const phonesUsd = groups.find((group) => group.category === "Phones" && group.dimension === "USD" && group.measurementKind === "price");
  assert.equal(phonesUsd?.sampleCount, 3);
  assert.equal(phonesUsd?.median, 20);
  assert.equal(phonesUsd?.ratingCount, 3);
});

test("package quantities with different or missing units are not combined", () => {
  const products = [
    { ...item(1, 500), measurements: [{ kind: "package_quantity" as const, value: 500, unit: "g" }] },
    { ...item(2, 1), measurements: [{ kind: "package_quantity" as const, value: 1, unit: "kg" }] },
    { ...item(3, 250), measurements: [{ kind: "package_quantity" as const, value: 250, unit: null }] },
  ];
  assert.equal(buildCategoryBenchmarks(products).length, 2);
  assert.equal(getComparableMeasurement(products[2]), null);
});

test("IQR outlier detection flags unusual values without removing records", () => {
  const products = [10, 11, 12, 13, 14, 15, 16, 100].map((value, index) => item(index + 1, value));
  const flags = detectMeasurementOutliers(products);
  assert.deepEqual(flags.map((flag) => flag.id), [8]);
  assert.equal(flags[0].direction, "high");
  assert.equal(products.length, 5);
});

test("outlier detection leaves small groups unclassified", () => {
  assert.deepEqual(detectMeasurementOutliers([item(1, 1), item(2, 2), item(3, 100)]), []);
});

test("missing values are represented as quality flags rather than zeroes", () => {
  const product = { ...item(1, 0), measurements: [], rating: null, stock: null, sourceUrl: null };
  assert.deepEqual(getDataQualityFlags(product), [
    "measurement_unavailable", "rating_unavailable", "source_link_unavailable", "availability_unavailable",
  ]);
});
