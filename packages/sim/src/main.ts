import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { runSimulation, type Simulation } from "./engine.js";
import { createPicker } from "./map/picker.js";
import { fetchHeightmap } from "./terrain/gedtm.js";
import { buildTerrainMesh } from "./terrain/mesh.js";
import { createVazire, type Vazire } from "./vazire.js";
import { createPlantField, type PlantField, type PlantInstance } from "./plants.js";
import { fetchWeatherBrowser } from "./weather.js";
import { advise, type Plan } from "./advisor.js";
import { showPlanCard } from "./ui.js";
import { createDock, type LandResult } from "./dock.js";
import { vazireSay, vazirePanel } from "./vazire-ui.js";
import { createSoilField, type SoilField } from "./shaders/soil.js";
import { createSky, type Sky } from "./sky.js";
import { createDayCycle, phaseToClock, type DayCycle } from "./daycycle.js";
import { createGround } from "./ground.js";
import type { Polygon } from "./polygon.js";
import "./styles.css";

const app = document.getElementById("app")!;
const statusEl = document.getElementById("hud-status")!;

// ── renderer ──
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x020a04);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
app.appendChild(renderer.domElement);

// ── scene + camera ──
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x020a04, 0.002);

const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 4000);
camera.position.set(40, 42, 55);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minPolarAngle = 0.08;
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.minDistance = 10;
controls.maxDistance = 180;
controls.target.set(0, 0, 0);

// ── lights ──
scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x2a3a1e, 0.55));

const sun = new THREE.DirectionalLight(0xfff5e0, 1.5);
sun.position.set(60, 100, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 300;
sun.shadow.camera.left = -110;
sun.shadow.camera.right = 110;
sun.shadow.camera.top = 110;
sun.shadow.camera.bottom = -110;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);

const rim = new THREE.DirectionalLight(0x6fa8ff, 0.45);
rim.position.set(-70, 40, -80);
scene.add(rim);

let sky: Sky | null = createSky(scene, sun);

const ground = createGround(1600, -1.5);
scene.add(ground.mesh);

// 5 minutes per sim day
const SECONDS_PER_DAY = 300;
let cycle: DayCycle = createDayCycle(SECONDS_PER_DAY);

const mapPanel = document.createElement("div");
mapPanel.id = "map-panel";
document.body.appendChild(mapPanel);

let sim: Simulation | null = null;
let terrainMesh: THREE.Mesh | null = null;
let fieldGroup: THREE.Group | null = null;
let vazire: Vazire | null = null;
let plantField: PlantField | null = null;
let plantInstances: PlantInstance[] = [];
let soilField: SoilField | null = null;
const moistureMap = new Map<string, number>();

const LEASH = 110;
function clampView() {
  const tgt = controls.target;
  const d = Math.hypot(tgt.x, tgt.z);
  if (d > LEASH) {
    tgt.x = (tgt.x / d) * LEASH;
    tgt.z = (tgt.z / d) * LEASH;
  }
  tgt.y = Math.max(0, Math.min(8, tgt.y));
  camera.position.y = Math.max(2.5, camera.position.y);
}

function clearField() {
  if (plantField) {
    plantField.dispose();
    plantField = null;
  }
  if (soilField) {
    soilField.dispose();
    soilField = null;
  }
  plantInstances = [];
  if (fieldGroup) {
    scene.remove(fieldGroup);
    fieldGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const m = o.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
    fieldGroup = null;
  }
}

function buildField(sim: Simulation) {
  clearField();
  fieldGroup = new THREE.Group();

  const worldMax = 160;
  const scale = worldMax / Math.max(sim.field.widthM, sim.field.heightM);
  const worldW = sim.field.widthM * scale;
  const worldH = sim.field.heightM * scale;
  const rows = sim.matrix.rows;
  const cols = sim.matrix.cols;
  const cellW = worldW / cols;
  const cellH = worldH / rows;
  const xOf = (c: number) => -worldW / 2 + (c + 0.5) * cellW;
  const zOf = (r: number) => worldH / 2 - (r + 0.5) * cellH;

  soilField = createSoilField(rows, cols, worldW, worldH, sim.matrix.inside);
  fieldGroup.add(soilField.mesh);

  const plantCellsList: { r: number; c: number }[] = [];
  const bufferCellsList: { r: number; c: number }[] = [];
  const pestCellsList: { r: number; c: number }[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!sim.matrix.inside[r]?.[c]) continue;
      if (sim.matrix.data[r]![c] === 1) plantCellsList.push({ r, c });
      else if (sim.matrix.pest[r]![c]) pestCellsList.push({ r, c });
      else bufferCellsList.push({ r, c });
    }
  }

  const dummy = new THREE.Object3D();
  const planeGeo = new THREE.PlaneGeometry(1, 1);

  function makeInstanced(list: { r: number; c: number }[], color: number, opacity: number) {
    if (list.length === 0) return null;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const inst = new THREE.InstancedMesh(planeGeo.clone(), mat, list.length);
    list.forEach((cell, idx) => {
      dummy.position.set(xOf(cell.c), 0.05, zOf(cell.r));
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(cellW * 0.9, cellH * 0.9, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    return inst;
  }

  const bufferMesh = makeInstanced(bufferCellsList, 0x0a1f0e, 0.25);
  if (bufferMesh) fieldGroup.add(bufferMesh);
  const pestMesh = makeInstanced(pestCellsList, 0xf97316, 0.65);
  if (pestMesh) fieldGroup.add(pestMesh);

  if (plantCellsList.length > 0) {
    plantInstances = plantCellsList.map((cell) => ({
      r: cell.r,
      c: cell.c,
      x: xOf(cell.c),
      z: zOf(cell.r),
    }));
    plantField = createPlantField(plantInstances, cellW, cellH, sim.field.crop.name);
    plantField.mesh.scale.set(cellW * 0.8, 1, cellH * 0.8);
    fieldGroup.add(plantField.mesh);
  }

  const gridPts: THREE.Vector3[] = [];
  for (let i = 0; i <= rows; i++) {
    const z = worldH / 2 - i * cellH;
    gridPts.push(new THREE.Vector3(-worldW / 2, 0.08, z), new THREE.Vector3(worldW / 2, 0.08, z));
  }
  for (let i = 0; i <= cols; i++) {
    const x = -worldW / 2 + i * cellW;
    gridPts.push(new THREE.Vector3(x, 0.08, -worldH / 2), new THREE.Vector3(x, 0.08, worldH / 2));
  }
  const gridLines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(gridPts),
    new THREE.LineBasicMaterial({ color: 0x14532d, transparent: true, opacity: 0.35 }),
  );
  fieldGroup.add(gridLines);

  scene.add(fieldGroup);
  updatePlantColors();
}

function updatePlantColors() {
  if (!plantField || !sim) return;
  for (let i = 0; i < plantInstances.length; i++) {
    const cell = plantInstances[i]!;
    const theta = moistureMap.get(`${cell.r},${cell.c}`) ?? 0.3;
    const wet = Math.max(0, Math.min(1, (theta - 0.12) / 0.32));
    plantField.setColor(i, wet);
    if (soilField) soilField.setTheta(cell.r, cell.c, theta);
  }
}

function avgTheta(): number {
  let s = 0;
  let n = 0;
  for (const v of moistureMap.values()) {
    s += v;
    n++;
  }
  return n > 0 ? s / n : 0;
}

function onSimDay(newDay: number) {
  if (!sim) return;
  let dry = 0;
  for (let r = 0; r < sim.matrix.rows; r++) {
    for (let c = 0; c < sim.matrix.cols; c++) {
      if (!sim.matrix.inside[r]?.[c]) continue;
      if (sim.matrix.data[r]![c] !== 1) continue;
      const key = `${r},${c}`;
      const theta = Math.max(0.05, (moistureMap.get(key) ?? 0.3) - 0.008);
      moistureMap.set(key, theta);
      if (theta < 0.3) dry++;
    }
  }
  const g = Math.min(1, 0.08 + newDay / 30);
  if (plantField) for (let i = 0; i < plantInstances.length; i++) plantField.setGrowth(i, g);
  updatePlantColors();

  if (newDay === 2) vazireSay("Day 2 — plants are sprouting.", "info");
  if (newDay % 5 === 0 && dry > 0) {
    vazireSay(`Day ${newDay}: ${dry} cells dry — irrigation needed.`, "warn");
  }
  if (newDay === 30) vazireSay("Day 30 — crops maturing.", "plan");
  if (newDay % 15 === 0) vazireSay(`Day ${newDay} · avg θ ${avgTheta().toFixed(2)}.`, "info");
}

function startSim(config: Parameters<typeof runSimulation>[0], mask?: boolean[][]) {
  sim = runSimulation(config, mask);
  buildField(sim);
  moistureMap.clear();
  for (const m of sim.moisture) moistureMap.set(`${m.r},${m.c}`, m.theta);
  cycle = createDayCycle(SECONDS_PER_DAY);
  cycle.onDay = onSimDay;
  statusEl.textContent =
    `grid ${sim.field.gridRows}×${sim.field.gridCols} · ${config.acres.toFixed(2)} ac · ${sim.plants.length} plant cells`;
}

startSim({ acres: 1, crop: "Tomato" });
vazire = createVazire();
scene.add(vazire.group);
vazire.moveTo(0, 0);

vazirePanel();
vazireSay("VALA VAYAL online. I am VAZIRE — your farm's minister.", "praise");
vazireSay("Choose your land to begin.", "info");

async function handleLand(poly: Polygon) {
  vazireSay(`Reading terrain for ${poly.areaAcres.toFixed(2)} ac…`, "info");
  statusEl.textContent = `land ${poly.areaAcres.toFixed(2)} ac · fetching terrain…`;
  try {
    const hm = await fetchHeightmap(poly.bounds, 16);
    vazireSay(`Terrain ${hm.minM.toFixed(0)}–${hm.maxM.toFixed(0)} m. Building mesh.`, "info");
    statusEl.textContent = `terrain ${hm.minM.toFixed(0)}–${hm.maxM.toFixed(0)} m · building…`;

    if (terrainMesh) {
      scene.remove(terrainMesh);
      terrainMesh.geometry.dispose();
      (terrainMesh.material as THREE.Material).dispose();
    }
    terrainMesh = buildTerrainMesh(hm, 160);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = false;
    scene.add(terrainMesh);

    vazireSay("Fetching 90 days of weather…", "info");
    statusEl.textContent = "fetching 90-day weather…";
    const today = new Date();
    const end = new Date(today);
    end.setDate(end.getDate() - 1);
    const start = new Date(today);
    start.setDate(start.getDate() - 90);
    const startStr = start.toISOString().slice(0, 10).replace(/-/g, "");
    const endStr = end.toISOString().slice(0, 10).replace(/-/g, "");
    const weather = await fetchWeatherBrowser(poly.center.lat, poly.center.lng, startStr, endStr);

    const plan = advise(poly, weather);
    vazireSay(`Season: ET₀ ${plan.weather.et0SumMm.toFixed(0)}mm · rain ${plan.weather.rainSumMm.toFixed(0)}mm.`, "info");
    vazireSay(`Plan ready. Best crop: ${plan.chosenCrop}.`, "plan");
    vazireSay(
      `Savings: water −${plan.savings.waterPct.toFixed(0)}% · pesticide −${plan.savings.pesticidePct.toFixed(0)}% · fertilizer −${plan.savings.fertPct.toFixed(0)}%.`,
      "praise",
    );
    statusEl.textContent = `VAZIRE planning · ${plan.chosenCrop} · ${poly.areaAcres.toFixed(2)} ac`;

    const launch = (p: Plan) => {
      const cfg = {
        acres: Math.max(0.05, p.land.areaAcres),
        crop: p.chosenCrop,
        widthM: p.land.widthM,
        heightM: p.land.heightM,
        lat: p.land.lat,
        lon: p.land.lon,
      };
      startSim(cfg, p.mask);
      vazireSay(`Season begins on ${p.chosenCrop}. Watch the field.`, "done");
      if (vazire) vazire.moveTo(0, 0);
      controls.target.set(0, 0, 0);
      camera.position.set(70, 65, 95);
      camera.updateProjectionMatrix();
    };

    showPlanCard(plan, {
      onAccept: (p) => launch(p),
      onOverride: (crop) => {
        vazireSay(`Overriding crop to ${crop}. Re-planning.`, "plan");
        launch(advise(poly, weather, crop));
      },
      onClose: () => {},
    });
  } catch (err) {
    vazireSay("Something went wrong: " + (err as Error).message, "warn");
    statusEl.textContent = "error: " + (err as Error).message;
  }
}

const picker = createPicker(mapPanel, undefined, async (poly) => {
  await handleLand(poly);
});
picker.hide();

createDock({
  onLand: (res: LandResult) => {
    if (res.polygon) {
      vazireSay(`Land selected: ${res.kind} · ${res.polygon.areaAcres.toFixed(2)} ac`, "plan");
      void handleLand(res.polygon);
    }
  },
  onDynamic: () => {
    picker.show();
    vazireSay("Show me your land — click at least 3 points, then finalise.", "info");
    statusEl.textContent = "draw your land on the map · click ≥3 points · ✓ Finalise land";
  },
  onFastForward: () => {
    cycle.fastForward();
    vazireSay(`Fast-forwarded to day ${cycle.day()}.`, "info");
  },
  onTogglePause: () => {
    cycle.togglePause();
    vazireSay(cycle.paused ? "Time paused." : "Time resumed.", "info");
  },
});

const clock = new THREE.Clock();
let t = 0;

function loop() {
  requestAnimationFrame(loop);
  const dt = clock.getDelta();
  t += dt;

  cycle.update(dt);
  const p = cycle.phase();
  sky?.update(p);

  if (plantField) plantField.tick(t);
  if (soilField) soilField.tick(t);
  if (vazire) vazire.update(dt, t);

  clampView();
  controls.update();

  if (sim) {
    statusEl.textContent = `day ${cycle.day()} · ${phaseToClock(p)} · avg θ ${avgTheta().toFixed(3)} · ${sim.plants.length} plant cells`;
  }

  renderer.render(scene, camera);
}

addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

loop();