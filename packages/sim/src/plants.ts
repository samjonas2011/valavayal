/**
 * Instanced 3D plant field with per-instance growth + wind sway.
 * One InstancedMesh for all plants. Per-instance attributes:
 *   - aGrowth (0..1, from sim day)
 *   - aPhase  (sway phase)
 *   - instanceColor (dry ↔ wet from θ)
 */

import * as THREE from "three";

export type PlantInstance = { r: number; c: number; x: number; z: number };

export type PlantField = {
  mesh: THREE.InstancedMesh;
  setColor: (i: number, wetness: number) => void;
  setGrowth: (i: number, g: number) => void;
  tick: (t: number) => void;
  dispose: () => void;
};

const swayUniform = { value: 0 };

export function createPlantField(
  instances: PlantInstance[],
  cellW: number,
  cellH: number,
): PlantField {
  const n = instances.length;
  const geo = buildPlantGeometry();
  const mat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = swayUniform;
    shader.vertexShader =
      "uniform float uTime;\nattribute float aGrowth;\nattribute float aPhase;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
        #include <begin_vertex>
        float g = clamp(aGrowth, 0.06, 1.0);
        transformed.y *= g;
        transformed.xz *= (0.4 + 0.6 * g);
        float sway = sin(uTime * 1.8 + aPhase) * 0.12 * transformed.y * g;
        transformed.x += sway;
        transformed.z += cos(uTime * 1.4 + aPhase) * 0.06 * transformed.y * g;
        `,
      );
  };

  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const aGrowth = new Float32Array(n);
  const aPhase = new Float32Array(n);
  for (let i = 0; i < n; i++) aPhase[i] = Math.random() * Math.PI * 2;
  geo.setAttribute("aGrowth", new THREE.InstancedBufferAttribute(aGrowth, 1));
  geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(aPhase, 1));

  const colorAttr = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  mesh.instanceColor = colorAttr;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const p = instances[i]!;
    dummy.position.set(p.x, 0.05, p.z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  let colorDirty = false;
  let growthDirty = false;

  return {
    mesh,
    setColor: (i, wetness) => {
      const cDry = new THREE.Color(0xf97316);
      const cWet = new THREE.Color(0x22c55e);
      const col = cDry.clone().lerp(cWet, wetness);
      colorAttr.setXYZ(i, col.r, col.g, col.b);
      colorDirty = true;
    },
    setGrowth: (i, g) => {
      aGrowth[i] = g;
      growthDirty = true;
    },
    tick: (t) => {
      swayUniform.value = t;
      if (colorDirty) {
        mesh.instanceColor!.needsUpdate = true;
        colorDirty = false;
      }
      if (growthDirty) {
        geo.attributes.aGrowth!.needsUpdate = true;
        growthDirty = false;
      }
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}

/** A simple plant: 1 stem (thin cone) + 4 leaf quads. */
function buildPlantGeometry(): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];

  const stem = new THREE.CylinderGeometry(0.04, 0.07, 1.0, 5);
  stem.translate(0, 0.5, 0);
  geos.push(stem);

  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.PlaneGeometry(0.35, 0.5);
    leaf.translate(0, 0.25, 0);
    const m = new THREE.Matrix4();
    m.makeRotationY((i / 4) * Math.PI * 2);
    const tilt = new THREE.Matrix4().makeRotationX(-0.6);
    m.multiply(tilt);
    const lift = new THREE.Matrix4().makeTranslation(0, 0.35 + i * 0.15, 0);
    m.premultiply(lift);
    leaf.applyMatrix4(m);
    geos.push(leaf);
  }

  return mergeGeometries(geos);
}

/** Minimal geometry merge (position + normal only). */
function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let total = 0;
  for (const g of list) total += g.attributes.position!.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  let offset = 0;
  for (const g of list) {
    const p = g.attributes.position!;
    const nAttr = g.attributes.normal;
    pos.set(p.array as Float32Array, offset * 3);
    if (nAttr) nor.set(nAttr.array as Float32Array, offset * 3);
    offset += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return out;
}