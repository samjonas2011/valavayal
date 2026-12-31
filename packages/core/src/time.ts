import type { Field } from "./field.js";
import { type Matrix, plantCells } from "./matrix.js";
import type { CellMoisture } from "./water.js";
import type { DailyWeather } from "./types.js";

export function et0Hargreaves(
  tMinC: number,
  tMaxC: number,
  latDeg: number,
  dayOfYear: number,
): number {
  const tMean = (tMinC + tMaxC) / 2;
  const tRange = Math.max(0, tMaxC - tMinC);
  const dr = 1 + 0.033 * Math.cos((2 * Math.PI * dayOfYear) / 365);
  const decl = 0.409 * Math.sin((2 * Math.PI * dayOfYear) / 365 - 1.39);
  const phi = (latDeg * Math.PI) / 180;
  const x = Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(decl)));
  const ws = Math.acos(x);
  const Ra =
    ((24 * 60) / Math.PI) *
    0.082 *
    dr *
    (ws * Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.sin(ws));
  const RaMm = Ra / 2.45;
  return Math.max(0, 0.0023 * (tMean + 17.8) * Math.sqrt(tRange) * RaMm);
}

export type StepInput = {
  theta: number;
  et0Mm: number;
  rainMm: number;
  irrigationMm: number;
  drainageCoeff: number;
  rootDepthMm: number;
};

export function stepMoisture(s: StepInput): number {
  const netMm = s.irrigationMm + s.rainMm - s.et0Mm;
  const dTheta = netMm / s.rootDepthMm;
  const drained = s.theta * s.drainageCoeff;
  const next = s.theta + dTheta - drained;
  return Math.max(0, Math.min(0.6, next));
}

export function forecastDry(
  theta: number,
  et0Mm: number,
  rootDepthMm: number,
  threshold = 0.3,
): number {
  if (theta <= threshold) return 0;
  if (et0Mm <= 0) return Infinity;
  const perDay = et0Mm / rootDepthMm;
  const days = (theta - threshold) / perDay;
  return days * 24;
}

export type SeasonInput = {
  field: Field;
  matrix: Matrix;
  moisture: CellMoisture[];
  days: DailyWeather[];
  threshold?: number;
  drainageCoeff?: number;
  /** θ target after irrigating a dry cell. Defaults to threshold + 0.02. */
  refillTarget?: number;
};

export type SeasonDay = {
  date: string;
  et0Mm: number;
  rainMm: number;
  avgTheta: number;
  dryCells: number;
  irrigatedMm: number;
};

export type SeasonResult = {
  daily: SeasonDay[];
  simulatedIrrigationL: number;
  dryEvents: { date: string; r: number; c: number }[];
};

const MAX_DRY_EVENTS = 5000;

export function simulateSeason(input: SeasonInput): SeasonResult {
  const { field, matrix, moisture, days } = input;
  const threshold = input.threshold ?? 0.3;
  const drainageCoeff = input.drainageCoeff ?? 0.1;
  const refillTarget = Math.min(
    field.fieldCapacity,
    input.refillTarget ?? threshold + 0.02,
  );
  const rootDepthMm = field.rootDepthCm * 10;
  const plants = plantCells(matrix);
  const lat = field.lat;

  const thetaMap = new Map<string, number>();
  for (const m of moisture) thetaMap.set(`${m.r},${m.c}`, m.theta);

  const perPlantAreaM2 = field.areaM2 / Math.max(1, field.realPlantCount);
  const litersPerMmPerPlant = perPlantAreaM2;
  const realPlantsPerCell = field.realPlantCount / Math.max(1, plants.length);

  const daily: SeasonDay[] = [];
  const dryEvents: SeasonResult["dryEvents"] = [];
  let totalLitres = 0;

  for (let i = 0; i < days.length; i++) {
    const w = days[i]!;
    const dayOfYear =
      Math.floor(
        (Date.parse(w.date) - Date.parse(w.date.slice(0, 4) + "-01-01")) / 86400000,
      ) + 1;
    const et0 = et0Hargreaves(w.tMinC, w.tMaxC, lat, dayOfYear);

    let sumTheta = 0;
    let dryCount = 0;
    let irrigatedSumMm = 0;

    for (const p of plants) {
      const key = `${p.r},${p.c}`;
      let theta = thetaMap.get(key) ?? field.fieldCapacity;

      if (theta < threshold) {
        dryCount++;
        if (dryEvents.length < MAX_DRY_EVENTS) {
          dryEvents.push({ date: w.date, r: p.r, c: p.c });
        }
        const deficitTheta = Math.max(0, refillTarget - theta);
        const deficitMm = deficitTheta * rootDepthMm;
        irrigatedSumMm += deficitMm;
        totalLitres += deficitMm * litersPerMmPerPlant * realPlantsPerCell;
        theta = refillTarget;
      }

      const next = stepMoisture({
        theta,
        et0Mm: et0,
        rainMm: w.rainMm,
        irrigationMm: 0,
        drainageCoeff,
        rootDepthMm,
      });
      thetaMap.set(key, next);
      sumTheta += next;
    }

    daily.push({
      date: w.date,
      et0Mm: et0,
      rainMm: w.rainMm,
      avgTheta: plants.length > 0 ? sumTheta / plants.length : 0,
      dryCells: dryCount,
      irrigatedMm: dryCount > 0 ? irrigatedSumMm / dryCount : 0,
    });
  }

  return { daily, simulatedIrrigationL: totalLitres, dryEvents };
}