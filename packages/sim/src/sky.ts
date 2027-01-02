/**
 * Sky + sun driven by a 0..1 day-phase (0 = midnight, 0.25 = sunrise, 0.5 = noon,
 * 0.75 = sunset, 1 = midnight). Updates sky color, sun position/intensity, fog.
 */

import * as THREE from "three";

export type Sky = {
  update: (dayPhase: number) => void;
  /** light for shadows (kept from main) */
  sun: THREE.DirectionalLight;
  dispose: () => void;
};

export function createSky(scene: THREE.Scene, sun: THREE.DirectionalLight): Sky {
  // sky dome (large inverted sphere)
  const skyGeo = new THREE.SphereGeometry(1200, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x020a04) },
      uBottom: { value: new THREE.Color(0x0a1a10) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop; uniform vec3 uBottom; varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        gl_FragColor = vec4(mix(uBottom, uTop, pow(h, 0.8)), 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // round soft sun — radial gradient sprite
  const sunCanvas = document.createElement("canvas");
  sunCanvas.width = sunCanvas.height = 256;
  const sctx = sunCanvas.getContext("2d")!;
  const grad = sctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0.0, "rgba(255, 252, 235, 1.0)");
  grad.addColorStop(0.18, "rgba(255, 246, 200, 1.0)");
  grad.addColorStop(0.42, "rgba(255, 224, 150, 0.55)");
  grad.addColorStop(0.72, "rgba(255, 200, 110, 0.18)");
  grad.addColorStop(1.0, "rgba(255, 190, 90, 0.0)");
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 256);
  const sunTex = new THREE.CanvasTexture(sunCanvas);
  sunTex.colorSpace = THREE.SRGBColorSpace;

  const sunSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: sunTex,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: false, // always visible, even behind terrain edges
      blending: THREE.AdditiveBlending,
      color: 0xffffff,
    }),
  );
  sunSprite.scale.setScalar(220);
  sunSprite.renderOrder = 5;
  scene.add(sunSprite);

  // colors
  const nightTop = new THREE.Color(0x01050a);
  const nightBot = new THREE.Color(0x03101a);
  const dawnTop = new THREE.Color(0x2a1e3a);
  const dawnBot = new THREE.Color(0xf97316);
  const dayTop = new THREE.Color(0x0a2a44);
  const dayBot = new THREE.Color(0x1e6a4a);

  function lerp3(a: THREE.Color, b: THREE.Color, c: THREE.Color, t: number): THREE.Color {
    // t 0..1: a → b (t<0.5) → c
    return t < 0.5 ? a.clone().lerp(b, t * 2) : b.clone().lerp(c, (t - 0.5) * 2);
  }

  return {
    sun,
    update: (p) => {
      // sun elevation: sin over the day (negative = night)
      const elev = Math.sin((p - 0.25) * Math.PI * 2); // -1 at midnight, +1 at noon
      const ang = (p - 0.25) * Math.PI * 2;
      sun.position.set(Math.cos(ang) * 120, Math.max(-20, elev * 140), 60);

      const dayness = Math.max(0, Math.min(1, (elev + 0.15) / 0.5)); // 0 night → 1 day
      sun.intensity = 0.15 + dayness * 1.5;
      sun.color.setHex(dayness > 0.6 ? 0xfff5e0 : 0xffb070);

      // sky colors: night → dawn → day
      const top =
        dayness < 0.25
          ? nightTop.clone().lerp(dawnTop, dayness / 0.25)
          : dawnTop.clone().lerp(dayTop, (dayness - 0.25) / 0.75);
      const bot =
        dayness < 0.25
          ? nightBot.clone().lerp(dawnBot, dayness / 0.25)
          : dawnBot.clone().lerp(dayBot, (dayness - 0.25) / 0.75);
      skyMat.uniforms.uTop!.value.copy(top);
      skyMat.uniforms.uBottom!.value.copy(bot);

      // sun sprite
      sunSprite.position.copy(sun.position).multiplyScalar(2.2);
      sunSprite.material.opacity = Math.max(0, elev) * 0.9;

      // fog follows the sky bottom-ish
      const fog = scene.fog as THREE.FogExp2 | null;
      if (fog) fog.color.copy(bot).multiplyScalar(0.6);
      (scene.background as THREE.Color | null)?.copy(bot).multiplyScalar(0.35);
    },
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      scene.remove(skyMesh);
      sunSprite.material.dispose();
      sunTex.dispose();
      scene.remove(sunSprite);
    },
  };
}