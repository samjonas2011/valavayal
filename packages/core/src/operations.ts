import type { Field } from "./field.js";
import { type Matrix, bufferCells, pestZoneCells, plantCells } from "./matrix.js";
import { npkPerPlantGrams } from "./ratios.js";
import {
  computeWaterReport,
  type CellMoisture,
  type WaterInput,
  type WaterReport,
} from "./water.js";

export type LayerReport = {
  layer: string;
  smart: number;
  blanket: number;
  savedPct: number;
  unit: string;
  /** Explicit assumption behind the baseline, where one exists. */
  assumption?: string;
};

export type OperationReport = {
  plough: LayerReport;
  seed: LayerReport;
  irrigate: LayerReport;
  fertilize: LayerReport;
  pesticide: LayerReport;
  npkPerPlantGrams: { N: number; P: number; K: number };
  waterDetail: WaterReport;
};

export type OperationInput = {
  field: Field;
  matrix: Matrix;
  moisture: CellMoisture[];
  threshold?: number;
  targetTheta?: number;
};

function pct(blanket: number, smart: number): number {
  if (blanket <= 0) return 0;
  return Math.max(0, (blanket - smart) / blanket);
}

export function operationReport(input: OperationInput): OperationReport {
  const { field, matrix, moisture } = input;
  const plants = plantCells(matrix).length;
  const buffers = bufferCells(matrix).length;
  const pestZones = pestZoneCells(matrix).length;
  const totalCells = plants + buffers;

  // PLOUGH — 1 pass (smart) vs 2 passes (conventional)
  const areaHa = field.areaM2 / 10_000;
  const plough: LayerReport = {
    layer: "Plough",
    smart: areaHa * 1,
    blanket: areaHa * 2,
    savedPct: 0.5,
    unit: "ha·pass",
    assumption: "1 pass vs 2 conventional passes",
  };

  // SEED — exact placement vs broadcast oversow
  const oversow = 1.15;
  const exactSeeds = field.realPlantCount;
  const blanketSeeds = Math.round(exactSeeds * oversow);
  const seed: LayerReport = {
    layer: "Seed",
    smart: exactSeeds,
    blanket: blanketSeeds,
    savedPct: pct(blanketSeeds, exactSeeds),
    unit: "seeds",
    assumption: "broadcast oversow assumed +15%",
  };

  // IRRIGATE — seasonal estimate scaled from current deficit report
  const waterInput: WaterInput = { field, matrix, moisture };
  if (input.threshold !== undefined) waterInput.threshold = input.threshold;
  if (input.targetTheta !== undefined) waterInput.targetTheta = input.targetTheta;
  const water = computeWaterReport(waterInput);

  const blanketL = field.crop.waterNeedMm * field.areaM2;
  const irrigateSmartL = blanketL * (1 - water.savedPct);
  const irrigate: LayerReport = {
    layer: "Irrigate",
    smart: irrigateSmartL,
    blanket: blanketL,
    savedPct: water.savedPct,
    unit: "L/season",
    assumption: "smart seasonal litres scaled from moisture deficit report",
  };

  // FERTILIZE — plant cells only vs broadcast whole field
  const plantsPerM2 = field.realPlantCount / field.areaM2;
  const dose =
    field.crop.npkKgPerHa[0] + field.crop.npkKgPerHa[1] + field.crop.npkKgPerHa[2];
  const perPlant = npkPerPlantGrams(dose, plantsPerM2 > 0 ? plantsPerM2 : 1);
  const perPlantTotalG = perPlant.N + perPlant.P + perPlant.K;

  const fertSmartG = field.realPlantCount * perPlantTotalG;
  const blanketAreaRatio = 1 + buffers / Math.max(1, plants);
  const fertBlanketG = fertSmartG * blanketAreaRatio;
  const fertilize: LayerReport = {
    layer: "Fertilize",
    smart: fertSmartG,
    blanket: fertBlanketG,
    savedPct: pct(fertBlanketG, fertSmartG),
    unit: "g NPK",
    assumption: "blanket broadcast over full field including buffers",
  };

  // PESTICIDE — pest-zone area only vs whole field
  const pestRatio = totalCells > 0 ? pestZones / totalCells : 0;
  const pesticide: LayerReport = {
    layer: "Pesticide",
    smart: areaHa * pestRatio,
    blanket: areaHa,
    savedPct: pct(areaHa, areaHa * pestRatio),
    unit: "ha sprayed",
    assumption: "blanket sprays entire field; smart sprays only pest-zone cells",
  };

  return {
    plough,
    seed,
    irrigate,
    fertilize,
    pesticide,
    npkPerPlantGrams: perPlant,
    waterDetail: water,
  };
}