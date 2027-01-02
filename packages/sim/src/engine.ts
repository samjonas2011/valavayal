/**
 * Engine bridge: runs @valavayal/core in the browser.
 * Pure TS — no Node APIs — so it runs identically in the tab.
 */

import {
  buildField,
  defaultMatrix,
  setPestZone,
  setMask,
  plantCells,
  pestZoneCells,
  runDecision,
  operationReport,
  routeSavings,
  cpmSchedule,
  type Field,
  type Matrix,
  type CellMoisture,
  type WaterReport,
  type OperationReport,
  type FeatureVector,
  type RouteReport,
  type CpmResult,
  type Task,
  type ValaEvent,
  type Cell,
} from "@valavayal/core";

export type SimulationConfig = {
  acres: number;
  crop: string;
  widthM?: number;
  heightM?: number;
  gridRows?: number;
  gridCols?: number;
  lat?: number;
  lon?: number;
};

export type Simulation = {
  config: SimulationConfig;
  field: Field;
  matrix: Matrix;
  plants: Cell[];
  moisture: CellMoisture[];
  events: ValaEvent[];
  water: WaterReport;
  operations: OperationReport;
  features: FeatureVector[];
  routes: { plough: RouteReport; irrigate: RouteReport; pesticide: RouteReport };
  cpm: CpmResult;
};

function makeMoisture(plants: Cell[]): CellMoisture[] {
  return plants.map((p, i) => ({
    r: p.r,
    c: p.c,
    theta: (i * 37) % 2 === 0 ? 0.18 : 0.4,
  }));
}

export function runSimulation(config: SimulationConfig, mask?: boolean[][]): Simulation {
  const field = buildField({
    acres: config.acres,
    crop: config.crop,
    ...(config.widthM !== undefined ? { widthM: config.widthM } : {}),
    ...(config.heightM !== undefined ? { heightM: config.heightM } : {}),
    ...(config.gridRows !== undefined ? { gridRows: config.gridRows } : {}),
    ...(config.gridCols !== undefined ? { gridCols: config.gridCols } : {}),
    ...(config.lat !== undefined ? { lat: config.lat } : {}),
    ...(config.lon !== undefined ? { lon: config.lon } : {}),
  });

  const base = defaultMatrix(field.gridRows, field.gridCols);
  const masked = mask ? setMask(base, mask) : base;
  const matrix = setPestZone(
    masked,
    Math.floor(field.gridRows * 0.4),
    Math.floor(field.gridCols * 0.4),
    Math.floor(field.gridRows * 0.6),
    Math.floor(field.gridCols * 0.6),
  );

  const plants = plantCells(matrix);
  const moisture = makeMoisture(plants);

  const result = runDecision(field, matrix, moisture);
  const operations = operationReport({ field, matrix, moisture });

  const plantPoints = plants.map((p) => ({ r: p.r, c: p.c }));
  const dryPoints = result.water.flaggedCells.map((f) => ({ r: f.r, c: f.c }));
  const pestPoints = pestZoneCells(matrix).map((p) => ({ r: p.r, c: p.c }));

  const routes = {
    plough: routeSavings(plantPoints, matrix),
    irrigate: routeSavings(dryPoints, matrix),
    pesticide: routeSavings(pestPoints, matrix),
  };

  const perCellMin = 0.5;
  const travelMin = (dist: number) => dist * 0.1;
  const tasks: Task[] = [
    { name: "PLOW", duration: travelMin(routes.plough.smartDistance) + plants.length * perCellMin, dependsOn: [] },
    { name: "SEED", duration: travelMin(routes.plough.smartDistance) + plants.length * perCellMin, dependsOn: ["PLOW"] },
    { name: "IRRIGATE", duration: travelMin(routes.irrigate.smartDistance) + dryPoints.length * perCellMin, dependsOn: ["SEED"] },
    { name: "FERTILIZE", duration: travelMin(routes.plough.smartDistance) + plants.length * perCellMin, dependsOn: ["SEED"] },
    { name: "PESTICIDE", duration: travelMin(routes.pesticide.smartDistance) + pestPoints.length * perCellMin, dependsOn: ["PLOW"] },
  ];
  const cpm = cpmSchedule(tasks);

  return {
    config,
    field,
    matrix,
    plants,
    moisture,
    events: result.events,
    water: result.water,
    operations,
    features: result.features,
    routes,
    cpm,
  };
}