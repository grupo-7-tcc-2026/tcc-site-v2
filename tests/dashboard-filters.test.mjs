import assert from "node:assert/strict";
import test from "node:test";
import { normalizeRegion } from "../src/components/DistrictSelector.tsx";
import { getProbabilityColor } from "../src/components/RiskWidget.tsx";

test("normalizes district region labels from API variants", () => {
  assert.equal(normalizeRegion("Zona Norte"), "Norte");
  assert.equal(normalizeRegion("Z. Leste"), "Leste");
  assert.equal(normalizeRegion("Centro"), "Centro");
  assert.equal(normalizeRegion("região desconhecida"), undefined);
});

test("uses the requested probability color thresholds", () => {
  assert.equal(getProbabilityColor(0), "green");
  assert.equal(getProbabilityColor(30), "green");
  assert.equal(getProbabilityColor(31), "yellow");
  assert.equal(getProbabilityColor(59), "yellow");
  assert.equal(getProbabilityColor(60), "red");
  assert.equal(getProbabilityColor(100), "red");
});
