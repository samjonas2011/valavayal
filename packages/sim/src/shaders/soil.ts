/**
 * Soil shader: per-cell θ rendered as a DataTexture.
 * wet → dark green/glossy · dry → pale tan/cracked · below-threshold → amber pulse.
 */

import * as THREE from "three";

export type SoilField = {
  mesh: THREE.Mesh;
  /** update one cell's θ (0..0.6) */
  setTheta: (r: number, c: number, theta: number) => void;
  /** call each frame (time uniform + pulse) */
  tick: (t: number) => void;
  dispose: () => void;
};

export function createSoilField(rows: number, cols: number, worldW: number, worldH: number): SoilField {
  // θ data texture: 1 float (R channel) per cell
  const data = new Float32Array(rows * cols);
  const tex = new THREE.DataTexture(data, cols, rows, THREE.RedFormat, THREE.FloatType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  const geo = new THREE.PlaneGeometry(worldW, worldH, 1, 1);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTheta: { value: tex },
      uTime: { value: 0 },
      uGrid: { value: new THREE.Vector2(cols, rows) },
      uThreshold: { value: 0.3 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uTheta;
      uniform float uTime;
      uniform vec2 uGrid;
      uniform float uThreshold;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                   mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }

      void main() {
        // cell centre θ
        vec2 cell = floor(vUv * uGrid);
        vec2 cuv = (cell + 0.5) / uGrid;
        float theta = texture2D(uTheta, cuv).r;

        float t = clamp((theta - 0.12) / 0.35, 0.0, 1.0);

        // dry = pale tan, wet = dark rich green
        vec3 dry = vec3(0.62, 0.50, 0.34);
        vec3 wet = vec3(0.05, 0.16, 0.08);
        vec3 col = mix(dry, wet, t);

        // cracks when dry
        float crackMask = 1.0 - smoothstep(0.05, 0.30, theta);
        float n = noise(vUv * uGrid * 9.0) * noise(vUv * uGrid * 4.0 + 7.0);
        col = mix(col, vec3(0.20, 0.16, 0.10), crackMask * smoothstep(0.35, 0.65, n) * 0.8);

        // glossy sheen when wet
        col += wet * 0.4 * smoothstep(0.35, 0.55, theta);

        // dry pulse (amber) when below threshold
        float pulse = 0.5 + 0.5 * sin(uTime * 3.0);
        float warn = 1.0 - smoothstep(uThreshold - 0.02, uThreshold + 0.02, theta);
        col = mix(col, vec3(0.98, 0.55, 0.12), warn * pulse * 0.35);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;

  return {
    mesh,
    setTheta: (r, c, theta) => {
      data[r * cols + c] = theta;
      tex.needsUpdate = true;
    },
    tick: (t) => {
      mat.uniforms.uTime!.value = t;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}