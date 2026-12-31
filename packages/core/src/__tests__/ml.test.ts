import { describe, expect, it } from "vitest";
import { buildField } from "../field.js";
import { defaultMatrix, plantCells } from "../matrix.js";
import { runDecision } from "../decision.js";
import { modelExists, predictBatchWillBeDryIn6h, predictWillBeDryIn6h } from "../ml.js";
import type { CellMoisture } from "../water.js";

describe("ml", () => {
  it("modelExists returns boolean", () => {
    expect(typeof modelExists()).toBe("boolean");
  });

  it.skipIf(!modelExists())("predict returns label and probability", async () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 6, gridCols: 6 });
    const matrix = defaultMatrix(6, 6);
    const plants = plantCells(matrix);
    const moisture: CellMoisture[] = plants.map((p) => ({ r: p.r, c: p.c, theta: 0.2 }));
    const { features } = runDecision(field, matrix, moisture);
    const pred = await predictWillBeDryIn6h({
      feature: features[0]!,
      neighborTheta: 0.22,
      thetaTrend: -0.01,
      daysSinceRain: 3,
      et0Mm: 4.0,
      rootDepthMm: 300,
    });
    expect(pred.willBeDryIn6h === 0 || pred.willBeDryIn6h === 1).toBe(true);
    expect(pred.probability).toBeGreaterThanOrEqual(0);
    expect(pred.probability).toBeLessThanOrEqual(1);

    const batch = await predictBatchWillBeDryIn6h([
      {
        feature: features[0]!,
        neighborTheta: 0.22,
        thetaTrend: -0.01,
        daysSinceRain: 3,
        et0Mm: 4.0,
        rootDepthMm: 300,
      },
      {
        feature: features[1] ?? features[0]!,
        neighborTheta: 0.30,
        thetaTrend: -0.02,
        daysSinceRain: 5,
        et0Mm: 4.0,
        rootDepthMm: 300,
      },
    ]);
    expect(batch.length).toBe(2);
  });
});