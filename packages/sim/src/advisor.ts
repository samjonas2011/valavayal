/**
 * VAZIRE advisor: crop ranking (fit-aware), arrangement, routes, irrigation, savings.
 */

import {
  CROPS,
  buildField,
  defaultMatrix,
  setMask,
  setPestZone,
  plantCells,
  pestZoneCells,
  runDecision,
  operationReport,
  routeSavings,
  simulateSeason,
  type DailyWeather,
  type RouteReport,
} from "@valavayal/core";
import { pointInPolygon, type Polygon } from "./polygon.js";

export type CropAdvice = {
  crop: string;
  seasonalWaterL: number;
  seasonSupplyL: number;
  stressRatio: number;
  verdict: "suitable" | "marginal" | "too water-heavy" | "doesn't-fit";
  reason: string;
  gridRows: number;
  gridCols: number;
};

export type Plan = {
  land: { areaAcres: number; widthM: number; heightM: number; lat: number; lon: number };
  weather: { days: number; et0SumMm: number; rainSumMm: number };
  cropRanking: CropAdvice[];
  chosenCrop: string;
  arrangement: { gridRows: number; gridCols: number; buffers: number; pestZoneCells: number };
  routes: { plough: RouteReport; irrigate: RouteReport; pesticide: RouteReport };
  irrigation: { dryCells: number; litres: number };
  savings: {
    ploughPct: number;
    seedPct: number;
    waterPct: number;
    fertPct: number;
    pesticidePct: number;
  };
  mask: boolean[][];
};

function et0Sum(weather: DailyWeather[], lat: number): number {
  let sum = 0;
  for (const w of weather) {
    const doy =
      Math.floor((Date.parse(w.date) - Date.parse(w.date.slice(0, 4) + "-01-01")) / 86400000) + 1;
    const tMean = (w.tMinC + w.tMaxC) / 2;
    const tRange = Math.max(0, w.tMaxC - w.tMinC);
    const dr = 1 + 0.033 * Math.cos((2 * Math.PI * doy) / 365);
    const decl = 0.409 * Math.sin((2 * Math.PI * doy) / 365 - 1.39);
    const phi = (lat * Math.PI) / 180;
    const x = Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(decl)));
    const ws = Math.acos(x);
    const Ra =
      ((24 * 60) / Math.PI) *
      0.082 *
      dr *
      (ws * Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.sin(ws));
    const RaMm = Ra / 2.45;
    sum += Math.max(0, 0.0023 * (tMean + 17.8) * Math.sqrt(tRange) * RaMm);
  }
  return sum;
}

function maskForPolygon(poly: Polygon, gridRows: number, gridCols: number): boolean[][] {
  const mask: boolean[][] = [];
  for (let r = 0; r < gridRows; r++) {
    const lat = poly.bounds.north - ((r + 0.5) / gridRows) * (poly.bounds.north - poly.bounds.south);
    const row: boolean[] = [];
    for (let c = 0; c < gridCols; c++) {
      const lng = poly.bounds.west + ((c + 0.5) / gridCols) * (poly.bounds.east - poly.bounds.west);
      row.push(pointInPolygon(lng, lat, poly.points));
    }
    mask.push(row);
  }
  return mask;
}

export function advise(polygon: Polygon, weather: DailyWeather[], cropOverride?: string): Plan {
  const areaM2 = polygon.areaAcres * 4046.86;
  const lat = polygon.center.lat;
  const lon = polygon.center.lng;

  const et0 = et0Sum(weather, lat);
  const rain = weather.reduce((s, w) => s + w.rainMm, 0);
  const seasonSupplyL = Math.max(1, (et0 - rain) * areaM2);

  // ── crop ranking (fit-aware) ──
  const ranking: CropAdvice[] = [];
  for (const [name, spec] of Object.entries(CROPS)) {
    const seasonalWaterL = spec.waterNeedMm * areaM2;
    const stressRatio = seasonalWaterL / seasonSupplyL;
    const f = buildField({
      acres: polygon.areaAcres,
      crop: name,
      widthM: polygon.widthM,
      heightM: polygon.heightM,
      lat,
      lon,
    });
    const cells = f.gridRows * f.gridCols;
    const fits = cells >= 50;
    const verdict: CropAdvice["verdict"] = !fits
      ? "doesn't-fit"
      : stressRatio <= 1.0
        ? "suitable"
        : stressRatio <= 2.0
          ? "marginal"
          : "too water-heavy";
    ranking.push({
      crop: name,
      seasonalWaterL,
      seasonSupplyL,
      stressRatio,
      verdict,
      reason: !fits
        ? `spacing too wide — only ${cells} cells fit`
        : verdict === "suitable"
          ? `fits the season's water (${(stressRatio * 100).toFixed(0)}% of supply)`
          : verdict === "marginal"
            ? `needs ${(stressRatio * 100).toFixed(0)}% of season supply`
            : `needs ${(stressRatio * 100).toFixed(0)}% of season supply — too water-heavy`,
      gridRows: f.gridRows,
      gridCols: f.gridCols,
    });
  }

  // fitting crops first (by stress), then the rest
  ranking.sort((a, b) => {
    const fa = a.verdict === "doesn't-fit" ? 1 : 0;
    const fb = b.verdict === "doesn't-fit" ? 1 : 0;
    if (fa !== fb) return fa - fb;
    return a.stressRatio - b.stressRatio;
  });

  const fitting = ranking.filter((r) => r.verdict !== "doesn't-fit");
  const chosen =
    cropOverride && CROPS[cropOverride] && fitting.some((r) => r.crop === cropOverride)
      ? cropOverride
      : (fitting[0]?.crop ?? ranking[0]!.crop);

  // ── field + masked matrix ──
  const field = buildField({
    acres: polygon.areaAcres,
    crop: chosen,
    widthM: polygon.widthM,
    heightM: polygon.heightM,
    lat,
    lon,
  });
  const mask = maskForPolygon(polygon, field.gridRows, field.gridCols);
  let matrix = setMask(defaultMatrix(field.gridRows, field.gridCols), mask);
  matrix = setPestZone(
    matrix,
    Math.floor(field.gridRows * 0.4),
    Math.floor(field.gridCols * 0.4),
    Math.floor(field.gridRows * 0.6),
    Math.floor(field.gridCols * 0.6),
  );
  const plants = plantCells(matrix);
  const pestZones = pestZoneCells(matrix).length;
  const buffers = matrix.rows * matrix.cols - plants.length - pestZones;

  const moisture = plants.map((p, i) => ({
    r: p.r,
    c: p.c,
    theta: (i * 37) % 2 === 0 ? 0.18 : 0.4,
  }));

  const result = runDecision(field, matrix, moisture);
  const ops = operationReport({ field, matrix, moisture });

  const plantPoints = plants.map((p) => ({ r: p.r, c: p.c }));
  const dryPoints = result.water.flaggedCells.map((f) => ({ r: f.r, c: f.c }));
  const pestPoints = pestZoneCells(matrix).map((p) => ({ r: p.r, c: p.c }));

  const routes = {
    plough: routeSavings(plantPoints, matrix),
    irrigate: routeSavings(dryPoints, matrix),
    pesticide: routeSavings(pestPoints, matrix),
  };

  let irrigation = { dryCells: result.water.flaggedCells.length, litres: ops.irrigate.smart };
  if (weather.length > 0) {
    try {
      const sim = simulateSeason({ field, matrix, moisture, days: weather.slice(-7) });
      irrigation = { dryCells: result.water.flaggedCells.length, litres: sim.simulatedIrrigationL };
    } catch {
      /* keep fallback */
    }
  }

  return {
    land: { areaAcres: polygon.areaAcres, widthM: polygon.widthM, heightM: polygon.heightM, lat, lon },
    weather: { days: weather.length, et0SumMm: et0, rainSumMm: rain },
    cropRanking: ranking,
    chosenCrop: chosen,
    arrangement: {
      gridRows: field.gridRows,
      gridCols: field.gridCols,
      buffers,
      pestZoneCells: pestZones,
    },
    routes,
    irrigation,
    savings: {
      ploughPct: ops.plough.savedPct * 100,
      seedPct: ops.seed.savedPct * 100,
      waterPct: ops.irrigate.savedPct * 100,
      fertPct: ops.fertilize.savedPct * 100,
      pesticidePct: ops.pesticide.savedPct * 100,
    },
    mask,
  };
}