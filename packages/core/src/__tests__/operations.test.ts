import { describe, expect, it } from "vitest";
import { buildField } from "../field.js";
import { defaultMatrix, plantCells, setPestZone } from "../matrix.js";
import { operationReport } from "../operations.js";
import type { CellMoisture } from "../water.js";

function moistureFor(plants: { r: number; c: number }[]): CellMoisture[] {
  return plants.map((p, i) => ({ r: p.r, c: p.c, theta: i % 2 === 0 ? 0.15 : 0.32 }));
}

describe("operation report", () => {
  it("plough: 1 pass vs 2 → 50% saved with assumption", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 10, gridCols: 10 });
    const m = defaultMatrix(10, 10);
    const rep = operationReport({ field, matrix: m, moisture: moistureFor(plantCells(m)) });
    expect(rep.plough.savedPct).toBeCloseTo(0.5, 6);
    expect(rep.plough.assumption).toBeTruthy();
  });

  it("seed: broadcast oversow vs exact ≈ 13%", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 10, gridCols: 10 });
    const m = defaultMatrix(10, 10);
    const rep = operationReport({ field, matrix: m, moisture: moistureFor(plantCells(m)) });
    expect(rep.seed.savedPct).toBeGreaterThan(0.1);
    expect(rep.seed.savedPct).toBeLessThan(0.2);
  });

  it("fertilize: saved ≈ buffer ratio", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 10, gridCols: 10 });
    const m = defaultMatrix(10, 10);
    const rep = operationReport({ field, matrix: m, moisture: moistureFor(plantCells(m)) });
    expect(rep.fertilize.savedPct).toBeGreaterThan(0.25);
    expect(rep.fertilize.savedPct).toBeLessThan(0.4);
  });

  it("pesticide: no pest zones → 100% saved; 3×3 zone → ~91%", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 10, gridCols: 10 });
    const m0 = defaultMatrix(10, 10);
    const r0 = operationReport({ field, matrix: m0, moisture: moistureFor(plantCells(m0)) });
    expect(r0.pesticide.savedPct).toBeCloseTo(1, 6);

    const m1 = setPestZone(defaultMatrix(10, 10), 4, 4, 6, 6);
    const r1 = operationReport({ field, matrix: m1, moisture: moistureFor(plantCells(m1)) });
    expect(r1.pesticide.savedPct).toBeCloseTo(0.91, 2);
  });

  it("irrigate: seasonal litres = crop need × area; smart < blanket", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 10, gridCols: 10 });
    const m = defaultMatrix(10, 10);
    const rep = operationReport({ field, matrix: m, moisture: moistureFor(plantCells(m)) });
    expect(rep.irrigate.blanket).toBeCloseTo(field.crop.waterNeedMm * field.areaM2, 0);
    expect(rep.irrigate.smart).toBeLessThan(rep.irrigate.blanket);
  });
});