import {
  buildField,
  defaultMatrix,
  setPestZone,
  plantCells,
  pestZoneCells,
  runDecision,
  operationReport,
  routeSavings,
  cpmSchedule,
  type Field,
  type FieldConfig,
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

export function runSimulation(config: SimulationConfig): Simulation {
  const fcfg: FieldConfig = { acres: config.acres, crop: config.crop };
  if (config.widthM !== undefined) fcfg.widthM = config.widthM;
  if (config.heightM !== undefined) fcfg.heightM = config.heightM;
  if (config.gridRows !== undefined) fcfg.gridRows = config.gridRows;
  if (config.gridCols !== undefined) fcfg.gridCols = config.gridCols;
  if (config.lat !== undefined) fcfg.lat = config.lat;
  if (config.lon !== undefined) fcfg.lon = config.lon;

  const field = buildField(fcfg);
  const base = defaultMatrix(field.gridRows, field.gridCols);
  const r0 = Math.floor(field.gridRows * 0.4);
  const r1 = Math.floor(field.gridRows * 0.6);
  const c0 = Math.floor(field.gridCols * 0.4);
  const c1 = Math.floor(field.gridCols * 0.6);
  const matrix = setPestZone(base, r0, c0, r1, c1);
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