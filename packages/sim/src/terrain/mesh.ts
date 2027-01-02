import * as THREE from "three";
import type { Heightmap } from "./gedtm.js";

export function buildTerrainMesh(hm: Heightmap, worldSize: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(worldSize, worldSize, hm.n - 1, hm.n - 1);
  const pos = geo.attributes.position!;
  const span = Math.max(1e-6, hm.maxM - hm.minM);

  const centerIdx = Math.floor(hm.n / 2) * hm.n + Math.floor(hm.n / 2);
  const centerM = hm.data[centerIdx] ?? hm.minM;
  const verticalScale = Math.min(1, (worldSize * 0.07) / span);

  const padFrac = 0.45;
  const blendEnd = padFrac + 0.25;

  for (let j = 0; j < hm.n; j++) {
    for (let i = 0; i < hm.n; i++) {
      const idx = j * hm.n + i;
      const x = pos.getX(idx);
      const y = pos.getY(idx);
      const rNorm = Math.max(Math.abs(x), Math.abs(y)) / (worldSize / 2);

      const v = hm.data[idx] ?? centerM;
      let h = (v - centerM) * verticalScale;

      if (rNorm <= padFrac) h = 0;
      else if (rNorm < blendEnd) {
        const t = (rNorm - padFrac) / (blendEnd - padFrac);
        const smooth = t * t * (3 - 2 * t);
        h = h * smooth;
      }
      // skirt: drop the border ring down
      const edge = rNorm > 0.94;
      if (edge) h -= (rNorm - 0.94) * 120;

      pos.setZ(idx, h);
    }
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0x3a5a2e,
    roughness: 0.95,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  mesh.receiveShadow = true;
  return mesh;
}