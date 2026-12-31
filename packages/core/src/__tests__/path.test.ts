import { describe, expect, it } from "vitest";
import { manhattan, pathLength, routeSavings, solveRoute, tspHeldKarp } from "../path.js";
import { defaultMatrix } from "../matrix.js";

describe("path", () => {
  it("manhattan distance", () => {
    expect(manhattan({ r: 0, c: 0 }, { r: 3, c: 4 })).toBe(7);
  });

  it("pathLength sums legs", () => {
    expect(pathLength([{ r: 1, c: 0 }, { r: 1, c: 2 }])).toBe(3);
  });

  it("Held-Karp exact for small set", () => {
    const targets = [
      { r: 0, c: 2 },
      { r: 0, c: 4 },
      { r: 2, c: 4 },
      { r: 2, c: 2 },
    ];
    const res = tspHeldKarp(targets);
    expect(res.order.length).toBe(4);
    expect(res.distance).toBeLessThanOrEqual(8);
  });

  it("solveRoute switches heuristic >15", () => {
    const big = Array.from({ length: 20 }, (_, i) => ({ r: i % 5, c: Math.floor(i / 5) }));
    expect(solveRoute(big).order.length).toBe(20);
  });

  it("routeSavings large target count uses snake fallback", () => {
    const m = defaultMatrix(30, 30);
    const targets = [];
    for (let r = 0; r < 30; r++) {
      for (let c = 0; c < 30; c++) {
        if (m.data[r]![c] === 1) targets.push({ r, c });
      }
    }
    const rep = routeSavings(targets, m);
    expect(rep.smartDistance).toBeLessThanOrEqual(rep.naiveDistance);
    expect(rep.savedPct).toBeGreaterThanOrEqual(0);
  });
});