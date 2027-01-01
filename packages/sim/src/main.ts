import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { runSimulation, type Simulation } from "./engine.js";
import { createPicker } from "./map/picker.js";
import { fetchHeightmap } from "./terrain/gedtm.js";
import { buildTerrainMesh } from "./terrain/mesh.js";
import { createVazire, type Vazire } from "./vazire.js";
import "./styles.css";

const app = document.getElementById("app")!;
const statusEl = document.getElementById("hud-status")!;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x020a04);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x020a04, 0.002);

const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 4000);
camera.position.set(40, 42, 55);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI / 2.05;
controls.minDistance = 8;
controls.maxDistance = 300;
controls.target.set(0, 0, 0);

scene.add(new THREE.AmbientLight(0xffe8c0, 0.55));
const sun = new THREE.DirectionalLight(0xfff5e0, 1.3);
sun.position.set(60, 100, 40);
scene.add(sun);
const fill = new THREE.DirectionalLight(0x22c55e, 0.35);
fill.position.set(-60, 30, -40);
scene.add(fill);

const mapPanel = document.createElement("div");
mapPanel.id = "map-panel";
document.body.appendChild(mapPanel);

let sim: Simulation | null = null;
let terrainMesh: THREE.Mesh | null = null;
let fieldGroup: THREE.Group | null = null;
let vazire: Vazire | null = null;
let day = 0;
const moistureMap = new Map<string, number>();
let plantColorMesh: THREE.InstancedMesh | null = null;
let plantColorCells: { r: number; c: number }[] = [];

function clearField() {
  if (fieldGroup) {
    scene.remove(fieldGroup);
    fieldGroup.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) {
        o.geometry.dispose();
        const m = o.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
    fieldGroup = null;
  }
  plantColorMesh = null;
  plantColorCells = [];
}

function buildField(sim: Simulation) {
  clearField();
  fieldGroup = new THREE.Group();

  const worldMax = 60;
  const scale = worldMax / Math.max(sim.field.widthM, sim.field.heightM);
  const worldW = sim.field.widthM * scale;
  const worldH = sim.field.heightM * scale;
  const rows = sim.matrix.rows;
  const cols = sim.matrix.cols;
  const cellW = worldW / cols;
  const cellH = worldH / rows;
  const xOf = (c: number) => -worldW / 2 + (c + 0.5) * cellW;
  const zOf = (r: number) => worldH / 2 - (r + 0.5) * cellH;

  const dummy = new THREE.Object3D();
  const planeGeo = new THREE.PlaneGeometry(1, 1);

  const plantCellsList: { r: number; c: number }[] = [];
  const bufferCellsList: { r: number; c: number }[] = [];
  const pestCellsList: { r: number; c: number }[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (sim.matrix.data[r]![c] === 1) plantCellsList.push({ r, c });
      else if (sim.matrix.pest[r]![c]) pestCellsList.push({ r, c });
      else bufferCellsList.push({ r, c });
    }
  }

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

  const plantMesh = makeInstanced(plantCellsList, 0xffffff, 0.45);
  if (plantMesh) {
    plantMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(plantCellsList.length * 3),
      3,
    );
    plantColorMesh = plantMesh;
    plantColorCells = plantCellsList;
    fieldGroup.add(plantMesh);
  }
  const bufferMesh = makeInstanced(bufferCellsList, 0x0a1f0e, 0.25);
  if (bufferMesh) fieldGroup.add(bufferMesh);
  const pestMesh = makeInstanced(pestCellsList, 0xf97316, 0.65);
  if (pestMesh) fieldGroup.add(pestMesh);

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
    new THREE.LineBasicMaterial({ color: 0x14532d, transparent: true, opacity: 0.4 }),
  );
  fieldGroup.add(gridLines);

  scene.add(fieldGroup);
  updatePlantColors();
}

function updatePlantColors() {
  if (!plantColorMesh || !sim) return;
  const cDry = new THREE.Color(0xf97316);
  const cWet = new THREE.Color(0x22c55e);
  for (let i = 0; i < plantColorCells.length; i++) {
    const cell = plantColorCells[i]!;
    const theta = moistureMap.get(`${cell.r},${cell.c}`) ?? 0.3;
    const t = Math.max(0, Math.min(1, (theta - 0.18) / (0.4 - 0.18)));
    const col = cDry.clone().lerp(cWet, t);
    plantColorMesh.setColorAt(i, col);
  }
  if (plantColorMesh.instanceColor) plantColorMesh.instanceColor.needsUpdate = true;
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

function startSim(config: Parameters<typeof runSimulation>[0]) {
  sim = runSimulation(config);
  buildField(sim);
  moistureMap.clear();
  for (const m of sim.moisture) moistureMap.set(`${m.r},${m.c}`, m.theta);
  day = 0;
  statusEl.textContent =
    `grid ${sim.field.gridRows}×${sim.field.gridCols} · ${config.acres.toFixed(2)} ac · ${sim.plants.length} plant cells`;
}

// initial sim so page isn't blank
startSim({ acres: 1, crop: "Tomato" });
vazire = createVazire();
scene.add(vazire.group);
vazire.moveTo(0, 0);

createPicker(mapPanel, undefined, async (res) => {
  statusEl.textContent = `picked ${res.areaAcres.toFixed(2)} ac · fetching terrain…`;
  try {
    const hm = await fetchHeightmap(res.bounds, 16);
    statusEl.textContent = `terrain ${hm.minM.toFixed(0)}–${hm.maxM.toFixed(0)} m · building…`;

    if (terrainMesh) {
      scene.remove(terrainMesh);
      terrainMesh.geometry.dispose();
      (terrainMesh.material as THREE.Material).dispose();
    }
    const worldSize = 120;
    terrainMesh = buildTerrainMesh(hm, worldSize);
    scene.add(terrainMesh);

    startSim({
      acres: Math.max(0.05, res.areaAcres),
      crop: "Tomato",
      widthM: res.widthM,
      heightM: res.heightM,
      lat: res.center.lat,
      lon: res.center.lng,
    });
    if (vazire) vazire.moveTo(0, 0);
  } catch (err) {
    statusEl.textContent = "terrain fetch error: " + (err as Error).message;
  }
});

const clock = new THREE.Clock();
let t = 0;
let tickTimer = 0;

function tickDay() {
  if (!sim) return;
  day++;
  for (let r = 0; r < sim.matrix.rows; r++) {
    for (let c = 0; c < sim.matrix.cols; c++) {
      if (sim.matrix.data[r]![c] !== 1) continue;
      const key = `${r},${c}`;
      const theta = Math.max(0.05, (moistureMap.get(key) ?? 0.3) - 0.008);
      moistureMap.set(key, theta);
    }
  }
  updatePlantColors();
  statusEl.textContent =
    `day ${day} · avg θ ${avgTheta().toFixed(3)} · ${sim.plants.length} plant cells`;
}

function loop() {
  requestAnimationFrame(loop);
  const dt = clock.getDelta();
  t += dt;
  tickTimer += dt;
  if (tickTimer > 1.5) {
    tickTimer = 0;
    tickDay();
  }
  if (vazire) vazire.update(dt, t);
  controls.update();
  renderer.render(scene, camera);
}

addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

loop();