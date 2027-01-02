import { describe, expect, it } from "vitest";
import {
  bufferCells,
  defaultMatrix,
  matrixFromArray,
  plantCells,
  rowMajorOrder,
  setPestZone,
  setRegion,
  snakeOrder,
} from "../matrix.js";

describe("matrix", () => {
  it("default 10×10 has every 3rd column as buffer", () => {
    const m = defaultMatrix(10, 10);
    expect(m.rows).toBe(10);
    expect(m.cols).toBe(10);
    expect(bufferCells(m).length).toBe(30);
    expect(plantCells(m).length).toBe(70);
  });

  it("supports rectangular matrices", () => {
    const m = defaultMatrix(4, 7);
    expect(m.rows).toBe(4);
    expect(m.cols).toBe(7);
    expect(plantCells(m).length + bufferCells(m).length).toBe(28);
  });

  it("setRegion forces a pest zone to buffers", () => {
    const m = defaultMatrix(10, 10);
    const m2 = setRegion(m, 4, 4, 6, 6, 0);
    expect(m2.data[5]![5]).toBe(0);
  });

  it("setPestZone marks buffers with pest=true", () => {
    const m = setPestZone(defaultMatrix(10, 10), 4, 4, 6, 6);
    expect(m.pest[5]![5]).toBe(true);
    expect(m.data[5]![5]).toBe(0);
  });

  it("validates rectangular 0/1 matrix", () => {
    expect(() => matrixFromArray([[1, 0], [0]])).toThrow();
    expect(() => matrixFromArray([[1, 2], [0, 1]])).toThrow();
    const m = matrixFromArray([[1, 0, 1], [0, 1, 0]]);
    expect(m.rows).toBe(2);
    expect(m.cols).toBe(3);
  });

  it("rowMajor and snake cover every cell once", () => {
    const m = defaultMatrix(6, 8);
    const a = rowMajorOrder(m);
    const b = snakeOrder(m);
    expect(a.length).toBe(48);
    expect(b.length).toBe(48);
    expect(new Set(a.map((c) => `${c.r},${c.c}`)).size).toBe(48);
    expect(new Set(b.map((c) => `${c.r},${c.c}`)).size).toBe(48);
  });
  describe("mask", () => {
  it("setMask excludes outside cells from plant/buffer/traversal", () => {
    const m = defaultMatrix(4, 4);
    const inside = [
      [true, true, false, false],
      [true, true, false, false],
      [true, true, false, false],
      [true, true, false, false],
    ];
    const m2 = setMask(m, inside);
    expect(plantCells(m2).every((c) => c.c < 2)).toBe(true);
    expect(bufferCells(m2).every((c) => c.c < 2)).toBe(true);
    expect(rowMajorOrder(m2).length).toBe(8);
    expect(snakeOrder(m2).length).toBe(8);
  });

  it("isInside reflects the mask", () => {
    const m = defaultMatrix(3, 3);
    const m2 = setMask(m, [
      [true, true, true],
      [true, false, true],
      [true, true, true],
    ]);
    expect(isInside(m2, 1, 1)).toBe(false);
    expect(isInside(m2, 0, 0)).toBe(true);
  });
});