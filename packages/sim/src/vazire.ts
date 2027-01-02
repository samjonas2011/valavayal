/**
 * VAZIRE — shadow-silver crystal falcon.
 * Jointed wings of layered blades, plated body, fan tail,
 * silver ribbon trails, sparks, dark smoke and drifting triangles.
 * Faces +Z. Assumes a perspective camera and a dark background.
 */

import * as THREE from "three";

export type Vazire = {
  group: THREE.Group;
  moveTo: (x: number, z: number) => void;
  flag: (x: number, z: number) => void;
  update: (dt: number, t: number) => void;
  dispose: () => void;
};

// ── tuning ──
const SIZE = 0.50; // overall scale
const HOVER_Y = 9;
const TILT = 0.45; // nose-up, shows more of the bird to the camera
const FLAP_SPEED = 3.2;
const MAX_SPEED = 14;

const SILVER = 0xdfe6ee;
const STEEL = 0x8e9baa;
const SHADOW = 0x343d4a;
const EMERALD = 0xc0c6ce;
const AMBER = 0x7f9cc4;

/** Faceted metal with a cold rim light, so edges glow while faces stay dark. */
function metal(color: number, rim: number, roughness = 0.24) {
  const m = new THREE.MeshStandardMaterial({
    color,
    metalness: 0.72,
    roughness,
    flatShading: true,
    emissive: color,
    emissiveIntensity: 0.08,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: rim };
    shader.fragmentShader =
      "uniform float uRim;\n" +
      shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2);
        totalEmissiveRadiance += vec3(0.62, 0.74, 0.9) * rim * uRim;`,
      );
  };
  return m;
}

/** Curved feather along +X: raised spine, notched edges, drooping tip. */
function featherGeometry(widthMul = 1, lift = 0): THREE.BufferGeometry {
  const T = [0, 0.1, 0.22, 0.36, 0.39, 0.54, 0.57, 0.72, 0.75, 0.88, 1];
  const W = [0.12, 0.4, 0.5, 0.47, 0.33, 0.37, 0.24, 0.26, 0.15, 0.12, 0];
  const ring = (i: number) => {
    const t = T[i]!, w = W[i]! * widthMul, h = 0.5 * (1 - t) + 0.04;
    const y = -0.9 * t * t + lift;
    return [[t, y, w], [t, y + h, 0], [t, y, -w], [t, y - h * 0.35, 0]];
  };
  const tris: number[] = [];
  for (let i = 0; i < T.length - 1; i++) {
    const a = ring(i), b = ring(i + 1);
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      tris.push(...a[k]!, ...b[k]!, ...a[n]!, ...a[n]!, ...b[k]!, ...b[n]!);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tris, 3));
  g.computeVertexNormals();
  return g;
}

/** Studio sky for the metal to reflect: dark floor, cold bands overhead. */
function skyTexture(): THREE.DataTexture {
  const w = 128, h = 64;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = y / (h - 1); // 1 = straight up
      const strip = Math.pow(Math.max(0, Math.cos((x / w) * Math.PI * 6)), 12);
      const l = 8 + 90 * v * v + (v > 0.55 ? 150 * strip : 25 * strip);
      data.set([l * 0.85, l * 0.93, Math.min(255, l * 1.08), 255], (y * w + x) * 4);
    }
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

type Blade = {
  p: [number, number, number];
  yaw: number; // 0 = +X, PI/2 = backwards
  len: number;
  wid: number;
  roll?: number;
  pitch?: number;
};

function blades(geo: THREE.BufferGeometry, mat: THREE.Material, list: Blade[]) {
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const o = new THREE.Object3D();
  o.rotation.order = "YZX";
  list.forEach((s, i) => {
    o.position.set(...s.p);
    o.rotation.set(s.roll ?? 0, s.yaw, s.pitch ?? 0);
    o.scale.set(s.len, 0.22, s.wid);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  mesh.frustumCulled = false;
  return mesh;
}

/** Soft round particles. Silver sparks use additive blending, smoke does not. */
function particles(count: number, color: number, blending: THREE.Blending, strength: number) {
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  const vel = Array.from({ length: count }, () => new THREE.Vector3());
  const life = new Float32Array(count);
  const base = new Float32Array(count);
  const durations = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) } },
    vertexShader: `
      attribute float aSize; attribute float aAlpha; varying float vA;
      void main() {
        vA = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * 300.0 / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(uColor, vA * smoothstep(1.0, 0.0, d));
      }`,
    transparent: true,
    depthWrite: false,
    blending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  let next = 0;
  return {
    points,
    emit(p: THREE.Vector3, spread: number, s: number, seconds: number) {
      const i = next;
      next = (next + 1) % count;
      pos.set([p.x, p.y, p.z], i * 3);
      vel[i]!.randomDirection().multiplyScalar(spread * Math.random());
      vel[i]!.y -= 0.4;
      life[i] = 1;
      base[i] = s * (0.5 + Math.random());
      size[i] = base[i]!;
      durations[i] = seconds;
    },
    step(dt: number) {
      for (let i = 0; i < count; i++) {
        if (life[i]! <= 0) { alpha[i] = 0; continue; }
        life[i] = life[i]! - dt / durations[i]!;
        const v = vel[i]!;
        pos[i * 3] = pos[i * 3]! + v.x * dt;
        pos[i * 3 + 1] = pos[i * 3 + 1]! + v.y * dt;
        pos[i * 3 + 2] = pos[i * 3 + 2]! + v.z * dt;
        const k = Math.max(0, life[i]!);
        alpha[i] = k * strength;
        size[i] = base[i]! * (blending === THREE.NormalBlending ? 2 - k : k);
      }
      for (const n of ["position", "aSize", "aAlpha"]) geo.attributes[n]!.needsUpdate = true;
    },
  };
}

/** Ribbon swept between two moving points; fades to nothing at the tail. */
function ribbon(a: THREE.Object3D, b: THREE.Object3D, segments: number, strength: number) {
  const pos = new Float32Array(segments * 6);
  const col = new Float32Array(segments * 6);
  const index: number[] = [];
  const c = new THREE.Color(SILVER);
  for (let i = 0; i < segments; i++) {
    const k = Math.pow(1 - i / (segments - 1), 1.8) * strength;
    col.set([c.r * k, c.g * k, c.b * k, c.r * k * 0.15, c.g * k * 0.15, c.b * k * 0.15], i * 6);
    if (i < segments - 1) {
      const n = i * 2;
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  const pa = new THREE.Vector3();
  const pb = new THREE.Vector3();
  let started = false;
  return {
    mesh,
    step(space: THREE.Object3D, shift: boolean) {
      space.worldToLocal(a.getWorldPosition(pa));
      space.worldToLocal(b.getWorldPosition(pb));
      if (!started) {
        for (let i = 0; i < segments; i++) pos.set([pa.x, pa.y, pa.z, pb.x, pb.y, pb.z], i * 6);
        started = true;
      } else if (shift) {
        pos.copyWithin(6, 0, (segments - 1) * 6);
      }
      pos.set([pa.x, pa.y, pa.z, pb.x, pb.y, pb.z], 0);
      geo.attributes.position!.needsUpdate = true;
    },
  };
}

export function createVazire(): Vazire {
  const group = new THREE.Group();
  const rig = new THREE.Group(); // pitch and bank
  rig.rotation.order = "YXZ";
  rig.scale.setScalar(SIZE);
  group.add(rig);

  const silver = metal(SILVER, 0.55, 0.16);
  const steel = metal(STEEL, 0.45);
  const shade = metal(SHADOW, 0.6, 0.35);
  const eyeMat = new THREE.MeshBasicMaterial({ color: EMERALD });
  const blade = featherGeometry();
  const quill = featherGeometry(0.12, 0.12);
  const sky = skyTexture();
  for (const m of [silver, steel, shade]) {
    m.envMap = sky;
    m.envMapIntensity = 1.4;
  }
  const emitters: THREE.Object3D[] = [];

  const anchor = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };

  // ── wings: three jointed segments, four layers of feathers ──
  const BONES: [number, number][] = [[2.0, 0.45], [2.1, 0.15], [2.0, -0.45]];
  const trailPairs: [THREE.Object3D, THREE.Object3D, number, number][] = [];

  function wing(side: 1 | -1) {
    const mirror = new THREE.Group();
    mirror.scale.x = side;
    mirror.position.set(side * 0.35, 0.05, 0.5);
    rig.add(mirror);
    const joints: THREE.Group[] = [];
    let parent: THREE.Object3D = mirror;

    BONES.forEach(([bx, bz], seg) => {
      const joint = new THREE.Group();
      if (seg > 0) joint.position.set(BONES[seg - 1]![0], 0, BONES[seg - 1]![1]);
      parent.add(joint);
      joints.push(joint);
      parent = joint;

      const layer = (n: number, mul: number, wid: number, y: number, back: number): Blade[] =>
        Array.from({ length: n }, (_, i) => {
          const f = (i + 0.5) / n;
          const u = (seg + f) / 3; // 0 at shoulder, 1 at wingtip
          return {
            p: [bx * f, y - i * 0.002 + Math.sin(Math.PI * f) * 0.1, bz * f - back],
            yaw: 1.5 - 1.25 * u * u + (i % 2) * 0.05,
            len: (1.15 + 1.5 * u + (i % 2) * 0.22) * mul,
            wid,
            roll: 0.3,
            pitch: 0.06 - u * 0.1,
          };
        });

      joint.add(
        blades(blade, shade, layer(11, 1.15, 0.3, -0.09, 0.25)),
        blades(blade, steel, layer(13, 0.92, 0.25, 0, 0.12)),
        blades(blade, silver, layer(15, 0.55, 0.22, 0.09, 0.02)),
        blades(blade, silver, layer(17, 0.26, 0.17, 0.16, -0.08)),
      );
      const flight = layer(13, 0.92, 0.07, 0.04, 0.12);
      joint.add(
        blades(quill, silver, flight),
        blades(blade, steel, layer(12, 0.5, 0.24, -0.18, 0.05)), // underside
        blades(blade, shade, layer(16, 0.25, 0.2, -0.24, -0.06)),
      );
      const muscle = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), steel);
      muscle.scale.set(Math.hypot(bx, bz) * 0.55, 0.2 - seg * 0.05, 0.3 - seg * 0.07);
      muscle.position.set(bx / 2, 0, bz / 2);
      muscle.rotation.y = -Math.atan2(bz, bx);
      joint.add(muscle);
      // leading-edge bone
      joint.add(
        blades(blade, silver, [
          { p: [0, 0.14, 0.08], yaw: -Math.atan2(bz, bx), len: Math.hypot(bx, bz) * 1.12, wid: 0.3 },
        ]),
      );
    });

    // splayed fingers at the wingtip
    const hand = joints[2]!;
    const [hx, hz] = BONES[2]!;
    hand.add(
      blades(
        blade,
        silver,
        Array.from({ length: 7 }, (_, i) => ({
          p: [hx - i * 0.12, 0.03 - i * 0.012, hz] as [number, number, number],
          yaw: -0.22 + i * 0.17,
          len: 3.0 - i * 0.2,
          wid: 0.2,
        })),
      ),
    );

    trailPairs.push(
      [anchor(hand, hx + 2.85, 0, hz + 0.62), anchor(hand, hx + 2.0, 0, hz + 0.2), 46, 0.75],
      [anchor(hand, hx + 2.1, 0, hz - 1.1), anchor(hand, hx + 1.6, 0, hz - 0.9), 34, 0.45],
      [anchor(joints[1]!, 2.0, 0, -2.0), anchor(joints[1]!, 1.8, 0, -1.6), 26, 0.28],
    );
    emitters.push(anchor(hand, hx + 2.2, 0, hz), anchor(hand, 1.4, 0, -1.6), anchor(joints[1]!, 1.2, 0, -1.6));
    return joints;
  }

  const wings = [wing(1), wing(-1)];

  // ── body: dark core wrapped in overlapping plates ──
  const torsoGeo = new THREE.IcosahedronGeometry(1, 1);
  const torso = new THREE.Mesh(torsoGeo, shade);
  torso.scale.set(0.6, 0.66, 1.35);
  rig.add(torso);

  const plates: Blade[] = [];
  for (let row = 0; row < 9; row++) {
    const z = 1.0 - row * 0.25;
    const r = Math.sqrt(Math.max(0.08, 1 - (z / 1.35) ** 2));
    for (let i = 0; i < 12; i++) {
      const a = ((i + (row % 2) * 0.5) / 12) * Math.PI * 2;
      plates.push({
        p: [Math.cos(a) * 0.57 * r, Math.sin(a) * 0.68 * r, z],
        yaw: Math.PI / 2 - Math.cos(a) * 0.12,
        len: 0.55 + row * 0.03,
        wid: 0.24,
        roll: a - Math.PI / 2,
      });
    }
  }
  rig.add(blades(blade, steel, plates));

  const ruff: Blade[] = [];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 14; i++) {
      const a = ((i + row * 0.5) / 14) * Math.PI * 2;
      const r = 0.34 + row * 0.08;
      ruff.push({
        p: [Math.cos(a) * r, 0.08 + Math.sin(a) * r, 1.4 - row * 0.2],
        yaw: Math.PI / 2 - Math.cos(a) * 0.3,
        pitch: Math.sin(a) * 0.25,
        len: 0.6 + row * 0.15,
        wid: 0.18,
        roll: a - Math.PI / 2,
      });
    }
  }
  rig.add(blades(blade, silver, ruff));

  const keel = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), silver);
  keel.scale.set(0.24, 0.4, 0.85);
  keel.position.set(0, -0.42, 0.35);
  rig.add(keel);

  // tucked legs with curved talons
  const legGeo = new THREE.CylinderGeometry(0.1, 0.055, 0.8, 5);
  const clawGeo = new THREE.ConeGeometry(0.045, 0.36, 4);
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.28, -0.52, -0.35);
    leg.rotation.x = 0.9;
    const shin = new THREE.Mesh(legGeo, steel);
    shin.position.y = -0.4;
    leg.add(shin);
    for (const c of [-1, 0, 1, 2]) {
      const claw = new THREE.Mesh(clawGeo, silver);
      const rear = c === 2;
      claw.position.set(rear ? 0 : c * 0.11, -0.86, rear ? -0.13 : 0.13);
      claw.rotation.set(rear ? -2.1 : 2.1, 0, rear ? 0 : c * 0.3);
      leg.add(claw);
    }
    rig.add(leg);
  }

  // ── head: hooded crystal, hooked beak, brow crest ──
  const head = new THREE.Group();
  head.position.set(0, 0.18, 1.55);
  rig.add(head);
  const skullGeo = new THREE.DodecahedronGeometry(0.42, 0);
  const skull = new THREE.Mesh(skullGeo, silver);
  skull.scale.set(0.9, 0.82, 1.2);
  head.add(skull);

  const beakGeo = new THREE.ConeGeometry(0.17, 0.6, 4);
  const beak = new THREE.Mesh(beakGeo, steel);
  beak.rotation.x = Math.PI / 2 + 0.22;
  beak.position.set(0, -0.06, 0.65);
  head.add(beak);

  const eyeGeo = new THREE.OctahedronGeometry(0.065, 0);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(s * 0.27, 0.08, 0.34);
    head.add(eye);
  }
  head.add(
    blades(
      blade,
      silver,
      [-2, -1, 0, 1, 2].map((i) => ({
        p: [i * 0.11, 0.3 - Math.abs(i) * 0.04, 0.22] as [number, number, number],
        yaw: Math.PI / 2 - i * 0.13,
        len: 0.9 - Math.abs(i) * 0.14,
        wid: 0.14,
        pitch: 0.12,
      })),
    ),
  );

  // ── tail: three layered fans ──
  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.95);
  rig.add(tail);
  const fan = (n: number, spread: number, len: number, y: number): Blade[] =>
    Array.from({ length: n }, (_, i) => {
      const f = (i / (n - 1)) * 2 - 1;
      return {
        p: [f * 0.3, y - Math.abs(f) * 0.05, 0],
        yaw: Math.PI / 2 - f * spread,
        len: len * (1 - Math.abs(f) * 0.3) + (i % 2) * 0.25,
        wid: 0.26,
      };
    });
  tail.add(
    blades(blade, shade, fan(13, 0.85, 3.4, -0.1)),
    blades(blade, steel, fan(11, 0.65, 2.6, 0.02)),
    blades(blade, silver, fan(9, 0.45, 1.7, 0.13)),
  );
  trailPairs.push([anchor(tail, -0.25, 0, -3.3), anchor(tail, 0.25, 0, -3.3), 40, 0.4]);
  emitters.push(anchor(tail, 0, 0, -2.6), anchor(rig, 0, 0, -0.6));

  // ── cold lights that travel with the bird ──
  const key = new THREE.PointLight(0xdbe9ff, 2.2, 30, 0);
  key.position.set(3, 7, 5);
  const back = new THREE.PointLight(0x6f86b8, 1.6, 30, 0);
  back.position.set(-5, 2, -7);
  group.add(key, back);

  // ── world-space effects ──
  const fx = new THREE.Group();
  const trails = trailPairs.map(([a, b, n, s]) => ribbon(a, b, n, s));
  const sparks = particles(900, 0xe6f1ff, THREE.AdditiveBlending, 0.85);
  const smoke = particles(260, 0x1b2230, THREE.NormalBlending, 0.35);
  fx.add(smoke.points, sparks.points, ...trails.map((r) => r.mesh));

  // ── drifting triangles ──
  const triGeo = new THREE.TetrahedronGeometry(0.14, 0);
  const drift = Array.from({ length: 36 }, (_, i) => {
    const m = new THREE.Mesh(triGeo, i % 3 ? silver : steel);
    m.scale.set(1, 0.25, 0.6 + Math.random());
    group.add(m);
    return {
      m,
      ang: Math.random() * Math.PI * 2,
      rad: 5 + Math.random() * 6,
      y: (Math.random() - 0.5) * 4,
      spin: (Math.random() - 0.5) * 3,
    };
  });

  // ── flag pulses ──
  const pulseGeo = new THREE.RingGeometry(0.3, 0.42, 32);
  const pulses: { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; life: number }[] = [];

  // ── state ──
  const target = new THREE.Vector2(0, 0);
  const pos = new THREE.Vector2(0, 0);
  const spot = new THREE.Vector3();
  let heading = 0;
  let speed = 0;
  let bank = 0;
  let phase = 0;
  let clock = 0;
  let disposed = false;

    // cast shadows from all VAZIRE meshes
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });


  return {
    group,
    moveTo: (x, z) => target.set(x, z),
    flag: (x, z) => {
      const mesh = new THREE.Mesh(
        pulseGeo,
        new THREE.MeshBasicMaterial({
          color: AMBER,
          transparent: true,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.2, z);
      (group.parent ?? group).add(mesh);
      pulses.push({ mesh, life: 0 });
    },
    update: (dt, t) => {
      if (disposed) return;
      dt = Math.min(dt, 0.05);

      // steering: arc toward the target, slowing when facing away
      const dx = target.x - pos.x;
      const dz = target.y - pos.y;
      const dist = Math.hypot(dx, dz);
      let turn = 0;
      let wanted = 0;
      if (dist > 0.3) {
        const diff = Math.atan2(
          Math.sin(Math.atan2(dx, dz) - heading),
          Math.cos(Math.atan2(dx, dz) - heading),
        );
        const limit = 2.4 + 6 / (dist + 1);
        turn = THREE.MathUtils.clamp(diff * 3, -limit, limit);
        heading += turn * dt;
        wanted = Math.min(MAX_SPEED, dist * 2) * Math.max(0.15, Math.cos(diff));
      }
      speed = THREE.MathUtils.damp(speed, wanted, 3, dt);
      pos.x += Math.sin(heading) * speed * dt;
      pos.y += Math.cos(heading) * speed * dt;
      const glide = speed / MAX_SPEED;

      group.position.set(pos.x, HOVER_Y + Math.sin(t * 1.4) * 0.25, pos.y);
      group.rotation.y = heading;
      bank = THREE.MathUtils.damp(bank, THREE.MathUtils.clamp(-turn * 0.28, -0.7, 0.7), 4, dt);

      // wingbeat: each joint lags the one before it
      phase += dt * FLAP_SPEED * (1 - glide * 0.35);
      const amp = 1 - glide * 0.55;
      const fold = Math.max(0, Math.cos(phase));
      wings.forEach(([shoulder, elbow, hand], i) => {
        const outer = (i === 0 ? 1 : -1) * turn > 0 ? 1 : 0; // lift differs in turns
        shoulder!.rotation.z = 0.16 + Math.sin(phase) * 0.36 * amp + outer * Math.abs(bank) * 0.15;
        shoulder!.rotation.y = glide * 0.18;
        elbow!.rotation.z = 0.06 + Math.sin(phase - 0.7) * 0.25 * amp;
        elbow!.rotation.y = fold * 0.14 * amp + glide * 0.1;
        hand!.rotation.z = 0.04 + Math.sin(phase - 1.4) * 0.3 * amp;
        hand!.rotation.y = fold * 0.32 * amp + glide * 0.2;
        hand!.rotation.x = -Math.sin(phase - 1.4) * 0.12 * amp;
      });

      rig.position.y = -Math.sin(phase) * 0.3 * amp;
      rig.rotation.set(-TILT + glide * 0.18 + Math.cos(phase) * 0.04, 0, bank);
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, turn * 0.2, 5, dt);
      head.rotation.z = -bank * 0.6; // head stays level
      tail.rotation.x = Math.sin(phase - 1.8) * 0.12;
      tail.rotation.z = bank * 0.5;
      tail.rotation.y = turn * 0.08;

      for (const d of drift) {
        d.ang += dt * 0.2;
        d.m.position.set(Math.cos(d.ang) * d.rad, d.y + Math.sin(t + d.rad) * 0.5, Math.sin(d.ang) * d.rad);
        d.m.rotation.x += dt * d.spin;
        d.m.rotation.z += dt * d.spin * 0.6;
      }

      // trails and particles
      const space = group.parent;
      if (space) {
        if (fx.parent !== space) space.add(fx);
        fx.visible = group.visible;
        group.updateWorldMatrix(true, true);
        clock += dt;
        const shift = clock >= 1 / 60;
        if (shift) clock %= 1 / 60;
        for (const r of trails) r.step(space, shift);
        for (const e of emitters) {
          space.worldToLocal(e.getWorldPosition(spot));
          if (Math.random() < dt * (14 + glide * 40)) sparks.emit(spot, 1.2, 0.16, 1.4);
          if (Math.random() < dt * 7) smoke.emit(spot, 0.6, 1.1, 1.8);
        }
        sparks.step(dt);
        smoke.step(dt);
      }

      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i]!;
        p.life += dt * 1.6;
        p.mesh.scale.setScalar(1 + p.life * 6);
        p.mesh.material.opacity = Math.max(0, 1 - p.life);
        if (p.life >= 1) {
          p.mesh.removeFromParent();
          p.mesh.material.dispose();
          pulses.splice(i, 1);
        }
      }
    },
    dispose: () => {
      disposed = true;
      for (const p of pulses) {
        p.mesh.removeFromParent();
        p.mesh.material.dispose();
      }
      pulses.length = 0;
      pulseGeo.dispose();
      sky.dispose();
      for (const root of [group, fx]) {
        root.traverse((o) => {
          if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
            o.geometry.dispose();
            (o.material as THREE.Material).dispose();
          }
          if (o instanceof THREE.InstancedMesh) o.dispose();
        });
      }
      fx.removeFromParent();
    },
  };
}