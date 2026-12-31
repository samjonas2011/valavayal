import { describe, expect, it } from "vitest";
import { arrangementReport } from "../arrangement.js";
import { buildField } from "../field.js";
import { defaultMatrix, setPestZone } from "../matrix.js";

describe("arrangement", () => {
  it("default 10×10 has 70 plants, 30 buffers, 0 pest zones", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 10, gridCols: 10 });
    const m = defaultMatrix(10, 10);
    const rep = arrangementReport(m, field);
    expect(rep.totalCells).toBe(100);
    expect(rep.plantCells).toBe(70);
    expect(rep.bufferCells).toBe(30);
    expect(rep.pestZoneCells).toBe(0);
    expect(rep.plantRatio).toBeCloseTo(0.7, 6);
  });

  it("pest zone reduces plant count and sets pest ratio", () => {
    const field = buildField({ acres: 1, crop: "Tomato", gridRows: 10, gridCols: 10 });
    const m = setPestZone(defaultMatrix(10, 10), 4, 4, 6, 6);
    const rep = arrangementReport(m, field);
    expect(rep.pestZoneCells).toBe(9);
    expect(rep.pestZoneRatio).toBeCloseTo(0.09, 6);
    expect(rep.plantCells).toBeLessThan(70);
  });
});