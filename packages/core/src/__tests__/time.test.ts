import { describe, expect, it } from "vitest";
import { buildField } from "../field.js";
import { defaultMatrix, plantCells } from "../matrix.js";
import { et0Hargreaves, forecastDry, simulateSeason, stepMoisture } from "../time.js";
import type { CellMoisture } from "../water.js";
import type { DailyWeather } from "../types.js";

describe("time", () => {
  it("ET₀ Hargreaves plausible", () => {
    const et0 = et0Hargreaves(24, 34, 9.9252, 150);
    expect(et0).toBeGreaterThan(3);
    expect(et0).toBeLessThan(12);
  });

  it("stepMoisture lowers θ on ET₀ and raises on rain", () => {
    const base = { theta: 0.3, et0Mm: 5, rainMm: 0, irrigationMm: 0, drainageCoeff: 0.1, rootDepthMm: 300 };
    expect(stepMoisture(base)).toBeLessThan(0.3);
    expect(stepMoisture({ ...base, rainMm: 20 })).toBeGreaterThan(0.3);
  });

  it("forecastDry edge cases", () => {
    expect(forecastDry(0.2, 5, 300, 0.3)).toBe(0);
    expect(forecastDry(0.35, 0, 300, 0.3)).toBe(Infinity);
    expect(forecastDry(0.35, 6, 300, 0.3)).toBeGreaterThan(0);
  });

  it("simulateSeason smart refill targets threshold+margin, not field capacity", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 6, gridCols: 6 });
    const matrix = defaultMatrix(6, 6);
    const plants = plantCells(matrix);
    const moisture: CellMoisture[] = plants.map((p) => ({ r: p.r, c: p.c, theta: 0.25 }));
    const days: DailyWeather[] = [
      { date: "2024-06-01", tMinC: 24, tMaxC: 34, rainMm: 0 },
    ];
    const res = simulateSeason({ field, matrix, moisture, days });
    expect(res.daily.length).toBe(1);
    expect(res.simulatedIrrigationL).toBeGreaterThan(0);
    // refill target = 0.32 → deficit 0.07 × 300 = 21 mm (less than full capacity 30 mm)
    expect(res.daily[0]!.irrigatedMm).toBeCloseTo(21, 1);
  });
});