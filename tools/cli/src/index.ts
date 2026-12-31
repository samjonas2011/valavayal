import {
  buildField,
  cpmSchedule,
  defaultMatrix,
  fetchWeather,
  MADURAI,
  modelExists,
  operationReport,
  pestZoneCells,
  plantCells,
  predictBatchWillBeDryIn6h,
  routeSavings,
  runDecision,
  setPestZone,
  simulateSeason,
  stepMoisture,
  type CellMoisture,
  type MlFeatureInput,
  type Task,
} from "@valavayal/core";
import {
  activeModel,
  createField,
  getField,
  listFields,
  listModels,
  listRuns,
  openDb,
  registerModel,
  saveRun,
} from "@valavayal/db";
import { spawnSync } from "node:child_process";
import { resolveDbPath } from "./db-path.js";

const args = process.argv.slice(2);
const cmd = args[0] ?? "run";
const dbPath = resolveDbPath(args);

// ── helpers ──
function arg(name: string, fallback?: string): string | undefined {
  const i = args.indexOf(name);
  if (i >= 0 && args[i + 1] !== undefined) return args[i + 1];
  return fallback;
}
function flag(name: string): boolean {
  return args.includes(name);
}
function num(name: string, fallback?: number): number | undefined {
  const v = arg(name);
  if (v === undefined) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

// ── field commands ──
if (cmd === "field") {
  const sub = args[1] ?? "";
  const db = openDb(dbPath);
  if (sub === "save") {
    const name = arg("--name") ?? "unnamed";
    const crop = arg("--crop") ?? "Tomato";
    const acres = num("--acres") ?? 1;
    const lat = num("--lat") ?? MADURAI.lat;
    const lon = num("--lon") ?? MADURAI.lon;
    const widthM = num("--width");
    const heightM = num("--height");
    const f = buildField({ acres, crop, lat, lon, ...(widthM ? { widthM } : {}), ...(heightM ? { heightM } : {}) });
    const saved = createField(db, {
      name,
      crop,
      acres,
      widthM: f.widthM,
      heightM: f.heightM,
      gridRows: f.gridRows,
      gridCols: f.gridCols,
      lat,
      lon,
      rootDepthCm: f.rootDepthCm,
      fieldCapacity: f.fieldCapacity,
      wiltingPoint: f.wiltingPoint,
    });
    console.log(`saved field #${saved.id}: ${saved.name} · ${saved.acres} ac · ${saved.crop} · grid ${saved.gridRows}×${saved.gridCols}`);
    process.exit(0);
  }
  if (sub === "list") {
    const fields = listFields(db);
    if (fields.length === 0) {
      console.log("(no fields saved)");
    } else {
      console.log("id  name              crop        acres  grid      lat       lon");
      for (const f of fields) {
        console.log(
          String(f.id).padEnd(3) +
            " " + f.name.padEnd(17) +
            " " + f.crop.padEnd(11) +
            " " + f.acres.toFixed(2).padStart(5) +
            "  " + `${f.gridRows}×${f.gridCols}`.padEnd(9) +
            " " + f.lat.toFixed(4).padEnd(9) +
            " " + f.lon.toFixed(4),
        );
      }
    }
    process.exit(0);
  }
  console.error("Unknown field subcommand. Try: field save | field list");
  process.exit(1);
}

// ── history ──
if (cmd === "history") {
  const db = openDb(dbPath);
  const fieldId = num("--field");
  const runs = listRuns(db, fieldId);
  if (runs.length === 0) {
    console.log("(no runs saved)");
  } else {
    for (const r of runs) {
      console.log(`#${r.id} field=${r.fieldId} θ=${r.threshold} at ${r.createdAt}`);
      console.log("   " + JSON.stringify(r.summary));
    }
  }
  process.exit(0);
}

// ── model commands ──
if (cmd === "model") {
  const sub = args[1] ?? "";
  const db = openDb(dbPath);
  if (sub === "register") {
    const name = arg("--name") ?? "dry6h-rf";
    const version = arg("--version") ?? "1.0.0";
    const onnxPath = arg("--onnx") ?? "packages/ml/model.onnx";
    const f1 = num("--f1") ?? 0;
    const rows = num("--rows") ?? 0;
    const features = (arg("--features") ?? "neighbor_theta,theta_trend,days_since_rain,field_capacity,wilting_point,soil_volume_m3,npk_n,npk_p,npk_k,et0_mm,root_depth_mm").split(",");
    const target = arg("--target") ?? "will_be_dry_in_6h";
    const m = registerModel(db, { name, version, onnxPath, f1, features, target, rows });
    console.log(`registered model #${m.id}: ${m.name} ${m.version} · F1 ${m.f1} · active=${m.isActive}`);
    process.exit(0);
  }
  if (sub === "list") {
    const ms = listModels(db);
    if (ms.length === 0) console.log("(no models registered)");
    else {
      for (const m of ms) {
        console.log(`#${m.id} ${m.name} ${m.version} · F1 ${m.f1} · ${m.isActive ? "ACTIVE" : ""} · ${m.onnxPath}`);
      }
    }
    process.exit(0);
  }
  console.error("Unknown model subcommand. Try: model register | model list");
  process.exit(1);
}

// ── ml train (existing) ──
if (cmd === "ml") {
  const sub = args[1] ?? "";
  if (sub === "train") {
    const root = process.cwd();
    console.log("→ generating training data ...");
    const gen = spawnSync(
      "pnpm",
      ["--filter", "@valavayal/cli", "exec", "tsx", "../../packages/ml/gen_data.mjs"],
      { cwd: root, stdio: "inherit", shell: true },
    );
    if (gen.status !== 0) process.exit(gen.status ?? 1);
    console.log("→ training model ...");
    const train = spawnSync("uv", ["run", "python", "train.py"], {
      cwd: root + "/packages/ml",
      stdio: "inherit",
      shell: true,
    });
    if (train.status !== 0) process.exit(train.status ?? 1);
    console.log("✓ model.onnx + metrics.json written");
    process.exit(0);
  }
  console.error("Unknown ml subcommand. Try: valavayal ml train");
  process.exit(1);
}

if (cmd !== "run") {
  console.error("Unknown command " + cmd + ". Try: valavayal run | field | history | model | ml train");
  process.exit(1);
}

// ── run ──
let daysArg = 0;
const di = args.indexOf("--days");
if (di >= 0) daysArg = Number(args[di + 1] ?? "0") || 0;
const useMl = flag("--ml");
const saveMode = flag("--save");
const fieldIdArg = num("--field");

// build (or load) field
let field;
let matrix;
if (fieldIdArg) {
  const db = openDb(dbPath);
  const saved = getField(db, fieldIdArg);
  if (!saved) {
    console.error(`field #${fieldIdArg} not found`);
    process.exit(1);
  }
  field = buildField({
    acres: saved.acres,
    crop: saved.crop,
    widthM: saved.widthM,
    heightM: saved.heightM,
    gridRows: saved.gridRows,
    gridCols: saved.gridCols,
    lat: saved.lat,
    lon: saved.lon,
    rootDepthCm: saved.rootDepthCm,
    fieldCapacity: saved.fieldCapacity,
    wiltingPoint: saved.wiltingPoint,
  });
  matrix = setPestZone(
    defaultMatrix(field.gridRows, field.gridCols),
    Math.floor(field.gridRows * 0.4),
    Math.floor(field.gridCols * 0.4),
    Math.floor(field.gridRows * 0.6),
    Math.floor(field.gridCols * 0.6),
  );
} else {
  field = buildField({ acres: 1, crop: "Tomato" });
  matrix = setPestZone(
    defaultMatrix(field.gridRows, field.gridCols),
    Math.floor(field.gridRows * 0.4),
    Math.floor(field.gridCols * 0.4),
    Math.floor(field.gridRows * 0.6),
    Math.floor(field.gridCols * 0.6),
  );
}

const plants = plantCells(matrix);
const moisture: CellMoisture[] = plants.map((p, i) => ({
  r: p.r,
  c: p.c,
  theta: (i * 37) % 2 === 0 ? 0.18 : 0.4,
}));

const result = runDecision(field, matrix, moisture);
const ops = operationReport({ field, matrix, moisture });

console.log("\n=== FIELD ===");
console.log("crop            " + field.crop.name);
console.log("acres           " + field.acres);
console.log("grid            " + field.gridRows + "×" + field.gridCols + " (" + field.gridRows * field.gridCols + " cells)");
console.log("real plants     " + field.realPlantCount.toLocaleString());
console.log("plant cells     " + plants.length);

const counts = new Map<string, number>();
for (const e of result.events) counts.set(e.event, (counts.get(e.event) ?? 0) + 1);
console.log("\n=== EVENT STREAM ===");
for (const [k, v] of counts) console.log(k.padEnd(16) + " " + v);

function fmt(x: number): string {
  if (x === 0) return "0";
  if (Math.abs(x) < 0.1) return x.toFixed(3);
  if (Math.abs(x) < 10) return x.toFixed(2);
  return x.toFixed(0);
}
function line(name: string, smart: number, blanket: number, savedPct: number, unit: string) {
  console.log(
    name.padEnd(12) +
      " smart " + fmt(smart).padStart(12) +
      " | blanket " + fmt(blanket).padStart(12) +
      " | saved " + (savedPct * 100).toFixed(1).padStart(5) + "%  (" + unit + ")",
  );
}
console.log("\n=== OPERATION REPORT ===");
line("Plough", ops.plough.smart, ops.plough.blanket, ops.plough.savedPct, ops.plough.unit);
line("Seed", ops.seed.smart, ops.seed.blanket, ops.seed.savedPct, ops.seed.unit);
line("Irrigate", ops.irrigate.smart, ops.irrigate.blanket, ops.irrigate.savedPct, ops.irrigate.unit);
line("Fertilize", ops.fertilize.smart, ops.fertilize.blanket, ops.fertilize.savedPct, ops.fertilize.unit);
line("Pesticide", ops.pesticide.smart, ops.pesticide.blanket, ops.pesticide.savedPct, ops.pesticide.unit);

const plantPoints = plants.map((p) => ({ r: p.r, c: p.c }));
const dryPoints = result.water.flaggedCells.map((f) => ({ r: f.r, c: f.c }));
const pestPoints = pestZoneCells(matrix).map((p) => ({ r: p.r, c: p.c }));
const routePlow = routeSavings(plantPoints, matrix);
const routeIrrigate = routeSavings(dryPoints, matrix);
const routePesticide = routeSavings(pestPoints, matrix);

const perCellMin = 0.5;
const travelMin = (dist: number) => dist * 0.1;
const tasks: Task[] = [
  { name: "PLOW", duration: travelMin(routePlow.smartDistance) + plants.length * perCellMin, dependsOn: [] },
  { name: "SEED", duration: travelMin(routePlow.smartDistance) + plants.length * perCellMin, dependsOn: ["PLOW"] },
  { name: "IRRIGATE", duration: travelMin(routeIrrigate.smartDistance) + dryPoints.length * perCellMin, dependsOn: ["SEED"] },
  { name: "FERTILIZE", duration: travelMin(routePlow.smartDistance) + plants.length * perCellMin, dependsOn: ["SEED"] },
  { name: "PESTICIDE", duration: travelMin(routePesticide.smartDistance) + pestPoints.length * perCellMin, dependsOn: ["PLOW"] },
];
const cpm = cpmSchedule(tasks);
console.log("\n=== CPM ===");
console.log("makespan: " + cpm.makespan.toFixed(1) + " min · critical path: " + cpm.criticalPath.join(" → "));

let mlSummary: Record<string, unknown> | null = null;
if (useMl) {
  console.log("\n=== ML PREDICTION (will_be_dry_in_6h) ===");
  if (!modelExists()) {
    console.log("model.onnx not found — run `pnpm ml:train` first");
  } else {
    const rootDepthMm = field.rootDepthCm * 10;
    const et0Mm = 4.0;
    const moMap = new Map(moisture.map((m) => [`${m.r},${m.c}`, m.theta]));
    const inputs: MlFeatureInput[] = [];
    for (const f of result.features) {
      let nSum = 0;
      let nCount = 0;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const k = `${f.r + dr},${f.c + dc}`;
        if (moMap.has(k)) { nSum += moMap.get(k)!; nCount++; }
      }
      const neighborTheta = nCount > 0 ? nSum / nCount : f.theta;
      const thetaNextDay = stepMoisture({ theta: f.theta, et0Mm, rainMm: 0, irrigationMm: 0, drainageCoeff: 0.1, rootDepthMm });
      const thetaTrend = thetaNextDay - f.theta;
      inputs.push({ feature: f, neighborTheta, thetaTrend, daysSinceRain: 3, et0Mm, rootDepthMm });
    }
    const preds = await predictBatchWillBeDryIn6h(inputs);
    let mlDry = 0, ruleDry = 0, agree = 0;
    for (let i = 0; i < preds.length; i++) {
      const pred = preds[i]!;
      const f = result.features[i]!;
      if (pred.willBeDryIn6h === 1) mlDry++;
      if (f.needsWater === 1) ruleDry++;
      if ((pred.willBeDryIn6h === 1) === (f.needsWater === 1)) agree++;
    }
    const agreementPct = (agree / result.features.length) * 100;
    console.log("cells: " + result.features.length);
    console.log("ML predicts dry in 6h: " + mlDry);
    console.log("rule says needs water now: " + ruleDry);
    console.log("agreement: " + agreementPct.toFixed(1) + "%");
    mlSummary = { cells: result.features.length, mlDry, ruleDry, agreementPct };
  }
}

if (saveMode) {
  const db = openDb(dbPath);
  let fid = fieldIdArg;
  if (!fid) {
    const saved = createField(db, {
      name: arg("--name") ?? "implicit",
      crop: field.crop.name,
      acres: field.acres,
      widthM: field.widthM,
      heightM: field.heightM,
      gridRows: field.gridRows,
      gridCols: field.gridCols,
      lat: field.lat,
      lon: field.lon,
      rootDepthCm: field.rootDepthCm,
      fieldCapacity: field.fieldCapacity,
      wiltingPoint: field.wiltingPoint,
    });
    fid = saved.id;
  }
  const summary = {
    waterSavedPct: ops.irrigate.savedPct * 100,
    ploughSavedPct: ops.plough.savedPct * 100,
    seedSavedPct: ops.seed.savedPct * 100,
    fertilizerSavedPct: ops.fertilize.savedPct * 100,
    pesticideSavedPct: ops.pesticide.savedPct * 100,
    makespanMin: cpm.makespan,
    routePloughPct: routePlow.savedPct * 100,
    ml: mlSummary,
  };
  const run = saveRun(db, { fieldId: fid, threshold: 0.3, summary });
  console.log(`\n✓ saved run #${run.id} for field #${fid} → ${dbPath}`);
}

if (daysArg > 0) {
  console.log("\n=== SEASON SIMULATION (real weather) ===");
  const end = new Date(); end.setDate(end.getDate() - 1);
  const start = new Date(); start.setDate(start.getDate() - daysArg);
  const startStr = start.toISOString().slice(0, 10).replace(/-/g, "");
  const endStr = end.toISOString().slice(0, 10).replace(/-/g, "");
  const weather = await fetchWeather({ lat: field.lat, lon: field.lon, start: startStr, end: endStr });
  const sim = simulateSeason({ field, matrix, moisture, days: weather });
  console.log("date        et0(mm)  rain(mm)  avgTheta  dryCells  irr(mm)");
  for (const d of sim.daily) {
    console.log(
      d.date + "  " + d.et0Mm.toFixed(2).padStart(6) + "  " + d.rainMm.toFixed(1).padStart(7) +
      "  " + d.avgTheta.toFixed(3).padStart(7) + "  " + String(d.dryCells).padStart(7) +
      "  " + d.irrigatedMm.toFixed(1).padStart(7),
    );
  }
  console.log("\nSimulated irrigation: " + sim.simulatedIrrigationL.toFixed(0) + " L over " + weather.length + " days");
}

console.log("\n done\n");