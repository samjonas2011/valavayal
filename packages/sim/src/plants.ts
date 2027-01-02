/**
 * Instanced 3D plant field — per-crop geometry designs.
 * LOD: simple geometry above 20k plants (keeps huge fields fast).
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
  crop = "Tomato",
): PlantField {
  const n = instances.length;
  const lod: "simple" | "full" = n > 20000 ? "simple" : "full";
  const geo = buildPlantGeometry(crop, lod);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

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
  mesh.castShadow = true;
  mesh.receiveShadow = false;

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

/* ─── per-crop geometry ─── */

type Part = { geo: THREE.BufferGeometry; color: number };

function buildPlantGeometry(crop: string, lod: "simple" | "full" = "full"): THREE.BufferGeometry {
  const parts: Part[] = [];
  const add = (geo: THREE.BufferGeometry, color: number) => parts.push({ geo, color });

  const stem = (h: number, r0 = 0.045, r1 = 0.07, y = 0) => {
    const g = new THREE.CylinderGeometry(r0, r1, h, 6);
    g.translate(0, y + h / 2, 0);
    return g;
  };
  const leaf = (w: number, l: number, y: number, tilt: number, yaw: number, color = 0x22c55e) => {
    const g = new THREE.PlaneGeometry(w, l);
    g.translate(0, l / 2, 0);
    g.rotateX(tilt);
    g.rotateY(yaw);
    g.translate(0, y, 0);
    add(g, color);
  };
  const sphere = (r: number, x: number, y: number, z: number, color: number) => {
    const g = new THREE.SphereGeometry(r, 8, 6);
    g.translate(x, y, z);
    add(g, color);
  };
  const cone = (r: number, h: number, x: number, y: number, z: number, color: number) => {
    const g = new THREE.ConeGeometry(r, h, 6);
    g.translate(x, y, z);
    add(g, color);
  };

  // LOD: simple
  if (lod === "simple") {
    add(stem(1.0), 0x22c55e);
    leaf(0.3, 0.45, 0.35, -0.5, 0.4);
    leaf(0.3, 0.45, 0.35, -0.5, 2.6);
    return mergeParts(parts);
  }

  const c = crop.toLowerCase();

  if (c.includes("onion")) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const h = 0.7 + (i % 3) * 0.12;
      const g = new THREE.CylinderGeometry(0.02, 0.05, h, 5);
      g.translate(Math.cos(a) * 0.12, h / 2, Math.sin(a) * 0.12);
      g.rotateZ(Math.cos(a) * 0.25);
      g.rotateX(Math.sin(a) * 0.25);
      add(g, 0x4ade80);
    }
  } else if (c.includes("chilli")) {
    add(stem(1.1), 0x14532d);
    leaf(0.28, 0.5, 0.4, -0.5, 0.4);
    leaf(0.28, 0.5, 0.55, -0.5, 2.4);
    leaf(0.26, 0.45, 0.75, -0.4, 4.2);
    sphere(0.06, 0.16, 0.7, 0.1, 0xef4444);
    sphere(0.06, -0.14, 0.55, -0.08, 0xef4444);
    cone(0.05, 0.2, 0.16, 0.58, 0.1, 0xef4444);
  } else if (c.includes("maize")) {
    add(stem(2.2, 0.05, 0.08), 0x3f6212);
    for (let i = 0; i < 5; i++) leaf(0.3, 1.1, 0.4 + i * 0.32, -0.9, (i / 5) * Math.PI * 2);
    cone(0.12, 0.5, 0, 2.45, 0, 0xd9b24b);
  } else if (c.includes("paddy")) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const h = 0.9 + Math.random() * 0.4;
      const g = new THREE.PlaneGeometry(0.08, h);
      g.translate(0, h / 2, 0);
      g.rotateX(-0.25);
      g.rotateY(a);
      g.translate(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1);
      add(g, 0x84cc16);
    }
  } else if (c.includes("sugarcane")) {
    add(stem(2.8, 0.06, 0.09), 0x65a30d);
    for (let i = 0; i < 6; i++) leaf(0.22, 1.2, 0.8 + i * 0.3, -0.9, i * 1.2, 0x65a30d);
  } else if (c.includes("cotton")) {
    add(stem(1.0, 0.05, 0.07), 0x3f6212);
    leaf(0.3, 0.45, 0.35, -0.5, 0.5);
    leaf(0.3, 0.45, 0.4, -0.5, 2.6);
    leaf(0.28, 0.4, 0.55, -0.4, 4.4);
    sphere(0.12, 0.18, 0.85, 0.1, 0xf4f4f5);
    sphere(0.11, -0.16, 0.75, -0.06, 0xf4f4f5);
    sphere(0.1, 0.05, 0.95, -0.15, 0xf4f4f5);
  } else if (c.includes("groundnut")) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      leaf(0.2, 0.32, 0.12 + (i % 2) * 0.08, -0.9, a, 0x16a34a);
    }
    sphere(0.05, 0, 0.15, 0, 0xa3a3a3);
  } else if (c.includes("banana")) {
    add(stem(2.0, 0.12, 0.18), 0x365314);
    for (let i = 0; i < 6; i++) leaf(0.65, 1.6, 1.9, -0.6, (i / 6) * Math.PI * 2, 0x22c55e);
  } else if (c.includes("coconut")) {
    add(stem(3.2, 0.08, 0.14), 0x7c5a3a);
    for (let i = 0; i < 9; i++) leaf(0.25, 1.5, 3.1, -1.0, (i / 9) * Math.PI * 2, 0x16a34a);
    sphere(0.18, 0.15, 3.0, 0.1, 0x6b4f2a);
    sphere(0.16, -0.15, 3.0, -0.08, 0x6b4f2a);
  } else {
    // Tomato (default)
    add(stem(1.1, 0.05, 0.08), 0x14532d);
    leaf(0.36, 0.55, 0.3, -0.55, 0.4);
    leaf(0.36, 0.55, 0.45, -0.55, 2.5);
    leaf(0.32, 0.5, 0.6, -0.45, 4.4);
    leaf(0.3, 0.45, 0.25, -0.7, 1.5);
    sphere(0.1, 0.16, 0.55, 0.08, 0xef4444);
    sphere(0.09, -0.14, 0.45, -0.06, 0xef4444);
    sphere(0.08, 0.04, 0.72, -0.12, 0xef4444);
  }

  return mergeParts(parts);
}

function mergeParts(parts: Part[]): THREE.BufferGeometry {
  let total = 0;
  for (const p of parts) total += p.geo.attributes.position!.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  let offset = 0;
  for (const p of parts) {
    const pa = p.geo.attributes.position!;
    const na = p.geo.attributes.normal;
    const n = pa.count;
    pos.set(pa.array as Float32Array, offset * 3);
    if (na) nor.set(na.array as Float32Array, offset * 3);
    const c = new THREE.Color(p.color);
    for (let i = 0; i < n; i++) {
      col[(offset + i) * 3] = c.r;
      col[(offset + i) * 3 + 1] = c.g;
      col[(offset + i) * 3 + 2] = c.b;
    }
    offset += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return out;
}