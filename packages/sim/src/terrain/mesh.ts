import * as THREE from "three";
import type { Heightmap } from "./gedtm.js";

export function buildTerrainMesh(hm: Heightmap, worldSize: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(worldSize, worldSize, hm.n - 1, hm.n - 1);
  const pos = geo.attributes.position!;
  const span = Math.max(1e-6, hm.maxM - hm.minM);
  const relief = worldSize * 0.05;

  const centerIdx = Math.floor(hm.n / 2) * hm.n + Math.floor(hm.n / 2);
  const centerNorm = ((hm.data[centerIdx] ?? hm.minM) - hm.minM) / span;

  for (let j = 0; j < hm.n; j++) {
    for (let i = 0; i < hm.n; i++) {
      const v = hm.data[j * hm.n + i]!;
      const norm = (v - hm.minM) / span;
      const idx = j * hm.n + i;
      pos.setZ(idx, (norm - centerNorm) * relief);
    }
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0x3c4046,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}