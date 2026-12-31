import type { Field } from "./field.js";
import { type Matrix, bufferCells, pestZoneCells, plantCells } from "./matrix.js";

export type ArrangementReport = {
  rows: number;
  cols: number;
  totalCells: number;
  plantCells: number;
  bufferCells: number;
  pestZoneCells: number;
  plantRatio: number;
  bufferRatio: number;
  pestZoneRatio: number;
  rowSpacingCm: number;
  plantSpacingCm: number;
  plantsPerM2: number;
};

export function arrangementReport(matrix: Matrix, field: Field): ArrangementReport {
  const total = matrix.rows * matrix.cols;
  const plants = plantCells(matrix).length;
  const buffers = bufferCells(matrix).length;
  const pest = pestZoneCells(matrix).length;

  return {
    rows: matrix.rows,
    cols: matrix.cols,
    totalCells: total,
    plantCells: plants,
    bufferCells: buffers,
    pestZoneCells: pest,
    plantRatio: total > 0 ? plants / total : 0,
    bufferRatio: total > 0 ? buffers / total : 0,
    pestZoneRatio: total > 0 ? pest / total : 0,
    rowSpacingCm: field.crop.rowSpacingCm,
    plantSpacingCm: field.crop.plantSpacingCm,
    plantsPerM2: field.realPlantCount / field.areaM2,
  };
}