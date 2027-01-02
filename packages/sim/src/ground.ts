/**
 * Ground: large dark-earth plane under everything (so the field isn't floating),
 * with a subtle radial fade. Also a soft limit radius for the camera target.
 */

import * as THREE from "three";

export type Ground = {
  mesh: THREE.Mesh;
  dispose: () => void;
};

export function createGround(size = 1600, y = -1.5): Ground {
  const geo = new THREE.CircleGeometry(size / 2, 64);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0x0a120c) } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0; // 0 centre → 1 edge
        float fade = smoothstep(1.0, 0.35, d); // darker at edge
        // subtle grid
        vec2 g = abs(fract(vUv * 160.0 - 0.5) - 0.5) / fwidth(vUv * 160.0);
        float line = min(g.x, g.y);
        float grid = 1.0 - smoothstep(0.0, 1.2, line);
        vec3 col = uColor + vec3(0.02, 0.05, 0.03) * grid;
        float a = fade;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = -10;
  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}