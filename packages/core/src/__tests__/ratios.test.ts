import { describe, expect, it } from "vitest";
import {
  NPK_FRACTIONS,
  availableWaterCapacity,
  deficitWaterM3,
  npkPerPlantGrams,
  npkSplit,
  soilMoistureRatio,
} from "../ratios.js";

describe("ratios", () => {
  it("θ = Vw / Vs", () => {
    expect(soilMoistureRatio(0.3, 1.0)).toBeCloseTo(0.3, 6);
  });

  it("NPK fractions are 3:2:1", () => {
    expect(NPK_FRACTIONS.N).toBeCloseTo(0.5, 6);
    expect(NPK_FRACTIONS.P).toBeCloseTo(1 / 3, 6);
    expect(NPK_FRACTIONS.K).toBeCloseTo(1 / 6, 6);
    const s = npkSplit(600);
    expect(s.N + s.P + s.K).toBeCloseTo(600, 6);
  });

  it("available water capacity", () => {
    expect(availableWaterCapacity(0.35, 0.12)).toBeCloseTo(0.23, 6);
    expect(() => availableWaterCapacity(0.1, 0.2)).toThrow();
  });

  it("deficit water is clamped at 0", () => {
    expect(deficitWaterM3(0.4, 0.35, 1)).toBe(0);
    expect(deficitWaterM3(0.2, 0.35, 2)).toBeCloseTo(0.3, 6);
  });

  it("per-plant NPK grams is positive for a real density", () => {
    const g = npkPerPlantGrams(120, 2.5);
    expect(g.N).toBeGreaterThan(0);
    expect(g.N + g.P + g.K).toBeCloseTo((120 * 1000) / (10_000 * 2.5), 6);
  });
});