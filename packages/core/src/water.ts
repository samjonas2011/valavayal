/**
 * Water accounting: deficit-based liters per plant, blanket vs smart,
 * correct savings %.
 *
 * Blanket: every plant gets the full deficit to field capacity.
 * Smart: only cells whose θ < threshold get the deficit.
 */

import type { Field } from "./field.js";
import { type Matrix, bufferCells, plantCells } from "./matrix.js";
import { deficitWaterM3 } from "./ratios.js";
import { soilVolumePerCellM3 } from "./soil.js";

export const DEFAULT_THRESHOLD = 0.3;

export type CellMoisture = {
  r: number;
  c: number;
  /** Volumetric θ at this cell. */
  theta: number;
};

export type WaterInput = {
  field: Field;
  matrix: Matrix;
  moisture: CellMoisture[];
  /** Cells whose θ < threshold get irrigated. Default 0.30. */
  threshold?: number;
  /** Target θ after irrigation. Default = field.fieldCapacity. */
  targetTheta?: number;
};

export type WaterReport = {
  plantCount: number;
  bufferCount: number;
  threshold: number;
  soilVolumePerCellM3: number;
  blanketLiters: number;
  smartLiters: number;
  savedLiters: number;
  /** savedLiters / blanketLiters, fraction 0..1. */
  savedPct: number;
  flaggedCells: { r: number; c: number; theta: number; liters: number }[];
  skippedCells: { r: number; c: number; theta: number }[];
};

export function computeWaterReport(input: WaterInput): WaterReport {
  const { field, matrix, moisture } = input;
  const threshold = input.threshold ?? DEFAULT_THRESHOLD;
  const targetTheta = input.targetTheta ?? field.fieldCapacity;
  const soilVol = soilVolumePerCellM3(field);

  const moMap = new Map<string, number>();
  for (const m of moisture) moMap.set(`${m.r},${m.c}`, m.theta);

  const plants = plantCells(matrix);
  const buffers = bufferCells(matrix);

  let blanketM3 = 0;
  let smartM3 = 0;
  const flagged: WaterReport["flaggedCells"] = [];
  const skipped: WaterReport["skippedCells"] = [];

  for (const cell of plants) {
    const theta = moMap.get(`${cell.r},${cell.c}`);
    if (theta === undefined) {
      throw new Error(`Missing moisture for plant cell [${cell.r},${cell.c}]`);
    }
    // Blanket: bring even the wettest plant from wilting point to field capacity
    const blanketDeficit = deficitWaterM3(
      Math.min(theta, field.wiltingPoint),
      targetTheta,
      soilVol,
    );
    blanketM3 += blanketDeficit;

    if (theta < threshold) {
      const smartDeficit = deficitWaterM3(theta, targetTheta, soilVol);
      smartM3 += smartDeficit;
      flagged.push({ r: cell.r, c: cell.c, theta, liters: smartDeficit * 1000 });
    } else {
      skipped.push({ r: cell.r, c: cell.c, theta });
    }
  }

  const blanketLiters = blanketM3 * 1000;
  const smartLiters = smartM3 * 1000;
  const savedLiters = blanketLiters - smartLiters;
  const savedPct = blanketLiters > 0 ? savedLiters / blanketLiters : 0;

  return {
    plantCount: plants.length,
    bufferCount: buffers.length,
    threshold,
    soilVolumePerCellM3: soilVol,
    blanketLiters,
    smartLiters,
    savedLiters,
    savedPct,
    flaggedCells: flagged,
    skippedCells: skipped,
  };
}