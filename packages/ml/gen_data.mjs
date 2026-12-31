import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  buildField,
  defaultMatrix,
  plantCells,
  runDecision,
  setPestZone,
  stepMoisture,
} from "@valavayal/core";

const here = dirname(fileURLToPath(import.meta.url));

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rows = [];
const rootDepthMm = 300;
const threshold = 0.3;
const crops = ["Tomato", "Chilli", "Maize", "Small onion", "Groundnut", "Cotton"];

for (let s = 0; s < 40; s++) {
  const rand = rng(1000 + s);
  const acres = 0.5 + rand() * 2.5;
  const crop = crops[Math.floor(rand() * crops.length)];
  const gridRows = 6 + Math.floor(rand() * 5);
  const gridCols = 6 + Math.floor(rand() * 5);
  const field = buildField({ acres, crop, gridRows, gridCols });
  let matrix = defaultMatrix(gridRows, gridCols);
  if (rand() > 0.5) {
    const r0 = Math.floor(gridRows * 0.35);
    const c0 = Math.floor(gridCols * 0.35);
    const r1 = Math.min(gridRows - 1, r0 + 2);
    const c1 = Math.min(gridCols - 1, c0 + 2);
    matrix = setPestZone(matrix, r0, c0, r1, c1);
  }
  const plants = plantCells(matrix);

  const trueMoisture = plants.map((p) => ({
    r: p.r,
    c: p.c,
    theta: 0.1 + rand() * 0.35,
  }));
  const noisyMoisture = trueMoisture.map((m) => ({
    r: m.r,
    c: m.c,
    theta: Math.max(0.02, Math.min(0.55, m.theta + (rand() - 0.5) * 0.04)),
  }));

  const result = runDecision(field, matrix, trueMoisture);
  const moMap = new Map(trueMoisture.map((m) => [`${m.r},${m.c}`, m.theta]));
  const noisyMap = new Map(noisyMoisture.map((m) => [`${m.r},${m.c}`, m.theta]));

  const et0 = 3.5 + rand() * 1.5;
  const daysSinceRain = Math.floor(rand() * 10);
  const rainToday = rand() > 0.7 ? rand() * 20 : 0;

  for (const f of result.features) {
    const thetaTrue = moMap.get(`${f.r},${f.c}`) ?? f.theta;
    const thetaNext = stepMoisture({
      theta: thetaTrue,
      et0Mm: et0 / 4,
      rainMm: rainToday / 4,
      irrigationMm: 0,
      drainageCoeff: 0.1,
      rootDepthMm,
    });
    let label = thetaNext < threshold ? 1 : 0;
    if (rand() < 0.05) label = label === 1 ? 0 : 1;

    const thetaNextDay = stepMoisture({
      theta: thetaTrue,
      et0Mm: et0,
      rainMm: rainToday,
      irrigationMm: 0,
      drainageCoeff: 0.1,
      rootDepthMm,
    });
    const thetaTrend = thetaNextDay - thetaTrue;

    let nSum = 0;
    let nCount = 0;
    for (const [dr, dc] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const key = `${f.r + dr},${f.c + dc}`;
      if (noisyMap.has(key)) {
        nSum += noisyMap.get(key);
        nCount++;
      }
    }
    const neighborTheta =
      nCount > 0 ? nSum / nCount : (noisyMap.get(`${f.r},${f.c}`) ?? f.theta);

    rows.push({
      neighbor_theta: neighborTheta,
      theta_trend: thetaTrend,
      days_since_rain: daysSinceRain,
      field_capacity: f.fieldCapacity,
      wilting_point: f.wiltingPoint,
      soil_volume_m3: f.soilVolumeM3,
      npk_n: f.npkN,
      npk_p: f.npkP,
      npk_k: f.npkK,
      et0_mm: et0,
      root_depth_mm: rootDepthMm,
      is_plant: f.isPlant,
      will_be_dry_in_6h: label,
    });
  }
}

writeFileSync(join(here, "training_data.json"), JSON.stringify(rows, null, 0));
console.log("wrote " + rows.length + " rows");