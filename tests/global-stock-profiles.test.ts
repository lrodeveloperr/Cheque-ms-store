import assert from "node:assert/strict";
import test from "node:test";
import {
  GLOBAL_STOCK_PROFILES,
  hasMeasuredStockPreset,
  millimetresToPoints,
  stockProfileById,
  stockProfileRequiresGuidedCalibration,
  stockProfilesForCountry,
  stockProfilesReadyForLiveOverprint,
  supportedChequeCountries,
  validateGlobalStockCatalog,
} from "../src/global-stock-profiles.ts";

test("the global stock catalog is internally consistent and source-backed", () => {
  assert.deepEqual(validateGlobalStockCatalog(), []);
  assert.equal(new Set(GLOBAL_STOCK_PROFILES.map((profile) => profile.id)).size, GLOBAL_STOCK_PROFILES.length);
  assert.ok(GLOBAL_STOCK_PROFILES.every((profile) => profile.source.authority.length > 0));
});

test("country lookup is case-insensitive and separates range endpoints", () => {
  assert.deepEqual(stockProfilesForCountry(" au ").map((profile) => profile.measurementKind), ["MINIMUM", "MAXIMUM"]);
  assert.equal(hasMeasuredStockPreset("GH"), true);
  assert.equal(hasMeasuredStockPreset("ZZ"), false);
  assert.equal(stockProfileById("KE_CTS_CORPORATE_7X4")?.widthMm, 177.8);
  assert.deepEqual(stockProfilesReadyForLiveOverprint().map((profile) => profile.countryCode), ["US", "CA"]);
  assert.equal(stockProfileRequiresGuidedCalibration("GH_CORPORATE_210X102"), true);
  assert.equal(stockProfileRequiresGuidedCalibration("US_BUSINESS_8.5X3.5"), false);
  assert.deepEqual(supportedChequeCountries(), ["US", "CA", "AU", "IN", "GH", "KE", "GM", "BD", "LK", "JM", "TT", "BH", "OM"]);
  assert.equal(GLOBAL_STOCK_PROFILES.length, 21);
});

test("every shippable profile carries print geometry above its clearing band", () => {
  for (const profile of GLOBAL_STOCK_PROFILES) {
    const safeBottom = profile.heightMm - profile.clearBandBottomMm;
    for (const box of Object.values(profile.fields)) {
      assert.ok(box.x >= 0 && box.y >= 0);
      assert.ok(box.x + box.width <= profile.widthMm + 0.001);
      assert.ok(box.y + box.height <= safeBottom + 0.001);
    }
  }
});

test("published metric and inch dimensions convert to deterministic PDF points", () => {
  assert.equal(millimetresToPoints(25.4), 72);
  assert.equal(Number(millimetresToPoints(177.8).toFixed(6)), 504);
  assert.throws(() => millimetresToPoints(0), RangeError);
});
