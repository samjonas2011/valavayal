import { describe, expect, it } from "vitest";
import { buildField, cellAreaM2, xOf, zOf } from "../field.js";

describe("field", () => {
  it("derives rectangular grid from tomato spacing on 1 acre", () => {
    const f = buildField({ acres: 1, crop: "Tomato" });
    const side = Math.sqrt(4046.86);
    expect(f.realRows).toBe(Math.floor(side / 0.75));
    expect(f.realCols).toBe(Math.floor(side / 0.45));
    expect(f.gridRows).toBe(f.realRows);
    expect(f.gridCols).toBe(f.realCols);
    expect(f.realPlantCount).toBe(f.realRows * f.realCols);
    expect(cellAreaM2(f)).toBeCloseTo(f.cellWidthM * f.cellHeightM, 6);
  });

  it("supports explicit width/height and grid override", () => {
    const f = buildField({ acres: 1, crop: "Tomato", widthM: 80, heightM: 50, gridRows: 6, gridCols: 8 });
    expect(f.gridRows).toBe(6);
    expect(f.gridCols).toBe(8);
    expect(f.cellWidthM).toBeCloseTo(10, 6);
    expect(f.cellHeightM).toBeCloseTo(50 / 6, 6);
  });

  it("maps cell (r,c) to world x/z within field bounds", () => {
    const f = buildField({ acres: 1, crop: "Tomato", gridRows: 10, gridCols: 12 });
    expect(xOf(f, 0)).toBeGreaterThan(-f.widthM / 2);
    expect(xOf(f, f.gridCols - 1)).toBeLessThan(f.widthM / 2);
    expect(zOf(f, 0)).toBeGreaterThan(0);
    expect(zOf(f, f.gridRows - 1)).toBeLessThan(0);
  });

  it("throws on unknown crop", () => {
    expect(() => buildField({ acres: 1, crop: "Nope" })).toThrow(/Unknown crop/);
  });
});