import { describe, expect, it } from "vitest";
import { buildField } from "../field.js";
import { defaultMatrix, plantCells } from "../matrix.js";
import { computeWaterReport, type CellMoisture } from "../water.js";

describe("water report", () => {
  it("smart < blanket and savings are consistent", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 10, gridCols: 10 });
    const matrix = defaultMatrix(10, 10);
    const plants = plantCells(matrix);
    const moisture: CellMoisture[] = plants.map((p, i) => ({
      r: p.r,
      c: p.c,
      theta: i % 2 === 0 ? 0.15 : 0.32,
    }));
    const rep = computeWaterReport({ field, matrix, moisture });
    expect(rep.plantCount).toBe(plants.length);
    expect(rep.bufferCount).toBe(30);
    expect(rep.smartLiters).toBeLessThan(rep.blanketLiters);
    expect(rep.savedLiters).toBeCloseTo(rep.blanketLiters - rep.smartLiters, 6);
    expect(rep.savedPct).toBeGreaterThan(0);
    expect(rep.savedPct).toBeLessThan(1);
    expect(rep.flaggedCells.length + rep.skippedCells.length).toBe(plants.length);
  });

  it("all wet → zero smart water, 100% saved", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 6, gridCols: 6 });
    const matrix = defaultMatrix(6, 6);
    const plants = plantCells(matrix);
    const moisture: CellMoisture[] = plants.map((p) => ({ r: p.r, c: p.c, theta: 0.34 }));
    const rep = computeWaterReport({ field, matrix, moisture });
    expect(rep.smartLiters).toBe(0);
    expect(rep.blanketLiters).toBeGreaterThan(0);
    expect(rep.savedPct).toBeCloseTo(1, 6);
  });

  it("throws on missing moisture", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 4, gridCols: 4 });
    const matrix = defaultMatrix(4, 4);
    expect(() => computeWaterReport({ field, matrix, moisture: [] })).toThrow(/Missing moisture/);
  });
});