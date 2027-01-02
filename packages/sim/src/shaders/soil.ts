import * as THREE from "three";

export type SoilField = {
  mesh: THREE.Mesh;
  setTheta: (r: number, c: number, theta: number) => void;
  tick: (t: number) => void;
  dispose: () => void;
};

export function createSoilField(
  rows: number,
  cols: number,
  worldW: number,
  worldH: number,
  mask?: boolean[][],
): SoilField {
  const data = new Float32Array(rows * cols);
  const tex = new THREE.DataTexture(data, cols, rows, THREE.RedFormat, THREE.FloatType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  // inside mask as a texture (1 = inside, 0 = outside)
  const maskData = new Float32Array(rows * cols);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      maskData[r * cols + c] = mask ? (mask[r]?.[c] ? 1 : 0) : 1;
  const maskTex = new THREE.DataTexture(maskData, cols, rows, THREE.RedFormat, THREE.FloatType);
  maskTex.minFilter = THREE.LinearFilter;
  maskTex.magFilter = THREE.LinearFilter;
  maskTex.needsUpdate = true;

  const geo = new THREE.PlaneGeometry(worldW, worldH, 1, 1);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTheta: { value: tex },
      uMask: { value: maskTex },
      uTime: { value: 0 },
      uGrid: { value: new THREE.Vector2(cols, rows) },
      uThreshold: { value: 0.3 },
      uWorld: { value: new THREE.Vector2(worldW, worldH) },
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
      uniform sampler2D uMask;
      uniform float uTime;
      uniform vec2 uGrid;
      uniform float uThreshold;
      uniform vec2 uWorld;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                   mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }

      void main() {
        vec2 cell = floor(vUv * uGrid);
        vec2 cuv = (cell + 0.5) / uGrid;
        float inside = texture2D(uMask, cuv).r;
        if (inside < 0.5) { discard; }

        float theta = texture2D(uTheta, cuv).r;
        float t = clamp((theta - 0.12) / 0.35, 0.0, 1.0);

        vec3 dry = vec3(0.62, 0.50, 0.34);
        vec3 wet = vec3(0.05, 0.16, 0.08);
        vec3 col = mix(dry, wet, t);

        float crackMask = 1.0 - smoothstep(0.05, 0.30, theta);
        vec2 wp = vUv * uWorld * 0.06;
        float n = noise(wp * 1.5) * noise(wp * 0.7 + 7.0);
        col = mix(col, vec3(0.20, 0.16, 0.10), crackMask * smoothstep(0.35, 0.65, n) * 0.8);
        col *= 0.94 + 0.06 * noise(vUv * uWorld * 0.12);
        col += wet * 0.4 * smoothstep(0.35, 0.55, theta);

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
      maskTex.dispose();
    },
  };
}