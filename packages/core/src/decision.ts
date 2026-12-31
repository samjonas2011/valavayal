import type { Field } from "./field.js";
import { type Matrix, pestZoneCells, plantCells } from "./matrix.js";
import { npkPerPlantGrams } from "./ratios.js";
import { soilVolumePerCellM3 } from "./soil.js";
import {
  type CellMoisture,
  computeWaterReport,
  type WaterReport,
  DEFAULT_THRESHOLD,
} from "./water.js";
import type { ValaEvent } from "./events.js";

export type FeatureVector = {
  r: number;
  c: number;
  theta: number;
  isPlant: number;
  fieldCapacity: number;
  wiltingPoint: number;
  soilVolumeM3: number;
  npkN: number;
  npkP: number;
  npkK: number;
  needsWater: number;
};

export type DecisionOptions = {
  threshold?: number;
  targetTheta?: number;
};

export type DecisionResult = {
  events: ValaEvent[];
  water: WaterReport;
  features: FeatureVector[];
};

export function runDecision(
  field: Field,
  matrix: Matrix,
  moisture: CellMoisture[],
  opts: DecisionOptions = {},
): DecisionResult {
  const events: ValaEvent[] = [];
  const threshold = opts.threshold ?? DEFAULT_THRESHOLD;
  const targetTheta = opts.targetTheta ?? field.fieldCapacity;

  const plants = plantCells(matrix);
  const pestZones = pestZoneCells(matrix);

  events.push({
    event: "deployed",
    acres: field.acres,
    crop: field.crop.name,
    rows: matrix.rows,
    cols: matrix.cols,
    plants: plants.length,
    pest_traps: pestZones.length,
  });

  events.push({ event: "phase", phase: "PLOW" });
  for (const cell of plants) events.push({ event: "cell_plowed", r: cell.r, c: cell.c });

  events.push({ event: "phase", phase: "SEED" });
  for (const cell of plants) events.push({ event: "cell_seeded", r: cell.r, c: cell.c });

  const water = computeWaterReport({
    field,
    matrix,
    moisture,
    threshold,
    targetTheta,
  });

  events.push({ event: "phase", phase: "IRRIGATE" });
  let runningTotal = 0;
  for (const f of water.flaggedCells) {
    runningTotal += f.liters;
    events.push({
      event: "cell_irrigated",
      r: f.r,
      c: f.c,
      liters: f.liters,
      total: runningTotal,
    });
  }

  const plantsPerM2 = field.realPlantCount / field.areaM2;
  const dose =
    field.crop.npkKgPerHa[0] + field.crop.npkKgPerHa[1] + field.crop.npkKgPerHa[2];
  const perPlant = npkPerPlantGrams(dose, plantsPerM2 > 0 ? plantsPerM2 : 1);

  events.push({ event: "phase", phase: "FERTILIZE" });
  for (const cell of plants) events.push({ event: "cell_fertilized", r: cell.r, c: cell.c });

  events.push({ event: "phase", phase: "PESTICIDE" });
  for (const cell of pestZones) events.push({ event: "cell_sprayed", r: cell.r, c: cell.c });

  events.push({
    event: "complete",
    water_l: water.smartLiters,
    blanket_l: water.blanketLiters,
    saved_pct: water.savedPct * 100,
  });

  const moMap = new Map<string, number>();
  for (const m of moisture) moMap.set(`${m.r},${m.c}`, m.theta);
  const soilVol = soilVolumePerCellM3(field);
  const flaggedSet = new Set(water.flaggedCells.map((f) => `${f.r},${f.c}`));

  const features: FeatureVector[] = plants.map((cell) => {
    const theta = moMap.get(`${cell.r},${cell.c}`);
    if (theta === undefined) {
      throw new Error(`Missing moisture for plant cell [${cell.r},${cell.c}]`);
    }
    return {
      r: cell.r,
      c: cell.c,
      theta,
      isPlant: 1,
      fieldCapacity: field.fieldCapacity,
      wiltingPoint: field.wiltingPoint,
      soilVolumeM3: soilVol,
      npkN: perPlant.N,
      npkP: perPlant.P,
      npkK: perPlant.K,
      needsWater: flaggedSet.has(`${cell.r},${cell.c}`) ? 1 : 0,
    };
  });

  return { events, water, features };
}