import { describe, expect, it } from "vitest";
import { runDecision } from "../decision.js";
import { parseEvent } from "../events.js";
import { buildField } from "../field.js";
import { defaultMatrix, plantCells } from "../matrix.js";
import type { CellMoisture } from "../water.js";

function moistureFor(plants: { r: number; c: number }[]): CellMoisture[] {
  return plants.map((p, i) => ({ r: p.r, c: p.c, theta: i % 2 === 0 ? 0.15 : 0.32 }));
}

describe("decision engine", () => {
  it("emits full event stream in order", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 6, gridCols: 6 });
    const matrix = defaultMatrix(6, 6);
    const plants = plantCells(matrix);
    const { events, water } = runDecision(field, matrix, moistureFor(plants));

    expect(events[0]!.event).toBe("deployed");
    expect(events[events.length - 1]!.event).toBe("complete");
    const phases = events
      .filter((e) => e.event === "phase")
      .map((e) => (e as { phase: string }).phase);
    expect(phases).toEqual(["PLOW", "SEED", "IRRIGATE", "FERTILIZE", "PESTICIDE"]);
    expect(events.filter((e) => e.event === "cell_irrigated").length).toBe(
      water.flaggedCells.length,
    );
  });

  it("emits feature vector per plant", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 6, gridCols: 6 });
    const matrix = defaultMatrix(6, 6);
    const plants = plantCells(matrix);
    const { features } = runDecision(field, matrix, moistureFor(plants));
    expect(features.length).toBe(plants.length);
    expect(features.filter((f) => f.needsWater === 1).length).toBeGreaterThan(0);
  });

  it("complete event carries derived savings", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 6, gridCols: 6 });
    const matrix = defaultMatrix(6, 6);
    const plants = plantCells(matrix);
    const { events, water } = runDecision(field, matrix, moistureFor(plants));
    const complete = events[events.length - 1] as {
      event: "complete";
      water_l: number;
      blanket_l: number;
      saved_pct: number;
    };
    expect(complete.water_l).toBeCloseTo(water.smartLiters, 6);
    expect(complete.blanket_l).toBeCloseTo(water.blanketLiters, 6);
  });

  it("every event passes Zod schema", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 5, gridCols: 5 });
    const matrix = defaultMatrix(5, 5);
    const plants = plantCells(matrix);
    const { events } = runDecision(field, matrix, moistureFor(plants));
    for (const e of events) expect(() => parseEvent(e)).not.toThrow();
  });
});