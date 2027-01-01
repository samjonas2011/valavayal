import * as THREE from "three";

export type Orb = {
  group: THREE.Group;
  update: (dt: number, t: number) => void;
  moveTo: (x: number, z: number) => void;
};

export function createOrb(): Orb {
  const group = new THREE.Group();

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 24, 24),
    new THREE.MeshStandardMaterial({
      color: 0xc0c6ce,
      emissive: 0xc0c6ce,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.4,
    }),
  );
  group.add(core);

  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(1.8, 16, 16),
    new THREE.MeshBasicMaterial({
      color: 0xeef1f5,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(glow);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.6, 0.06, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0x7f9cc4 }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  const target = new THREE.Vector3(0, 3, 0);
  const pos = new THREE.Vector3(0, 3, 0);

  return {
    group,
    update: (dt, t) => {
      const bob = Math.sin(t * 2.2) * 0.35;
      pos.lerp(target, Math.min(1, dt * 4));
      group.position.set(pos.x, 3 + bob, pos.z);
      ring.rotation.z += dt * 1.5;
      glow.scale.setScalar(1 + 0.08 * Math.sin(t * 3));
    },
    moveTo: (x, z) => {
      target.set(x, 0, z);
    },
  };
}