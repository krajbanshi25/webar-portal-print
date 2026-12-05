import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, NormalBlending, Points, ShaderMaterial } from "three";
import type { ParticleKind } from "../lib/worlds";
import { mulberry32 } from "../lib/random";

// Everything moves in the vertex shader, so the CPU only updates a few
// uniforms per frame. Units are target widths; z < 0 is behind the card.

interface Style {
  count: number;
  size: number; // world size in target widths
  color: string;
  opacity: number;
  additive: boolean;
  /** Spawn box: [minX, maxX, minY, maxY, minZ, maxZ] */
  box: [number, number, number, number, number, number];
  motion: number; // index into the motion switch in the shader
}

const STYLES: Record<ParticleKind, Style> = {
  pollen: { count: 160, size: 0.006, color: "#fff2cf", opacity: 0.75, additive: true, box: [-1.2, 1.2, -0.8, 0.8, -2.2, 0.1], motion: 0 },
  mist: { count: 70, size: 0.22, color: "#e9f2f5", opacity: 0.07, additive: false, box: [-1.4, 1.4, -0.6, 0.2, -2.4, -0.1], motion: 1 },
  snow: { count: 650, size: 0.008, color: "#ffffff", opacity: 0.9, additive: false, box: [-1.3, 1.3, -0.7, 1.0, -2.6, 0.3], motion: 2 },
  fireflies: { count: 46, size: 0.02, color: "#dfff8a", opacity: 1, additive: true, box: [-1.1, 1.1, -0.45, 0.5, -2.0, 0.35], motion: 3 },
};

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uViewport;   // drawing buffer height in px
  uniform float uSize;
  uniform int uMotion;
  uniform vec3 uBoxMin;
  uniform vec3 uBoxMax;
  attribute vec4 aSeed;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float t = uTime;
    vAlpha = 1.0;
    vec3 size = uBoxMax - uBoxMin;

    if (uMotion == 0) {          // pollen: slow rise with a lazy wobble
      p.y = uBoxMin.y + mod(position.y - uBoxMin.y + t * (0.01 + 0.015 * aSeed.x), size.y);
      p.x += sin(t * 0.4 + aSeed.z * 6.28) * 0.04;
      p.z += cos(t * 0.3 + aSeed.w * 6.28) * 0.03;
      vAlpha = 0.5 + 0.5 * sin(t * 1.3 + aSeed.w * 20.0);
    } else if (uMotion == 1) {   // mist: big soft puffs drifting sideways
      p.x = uBoxMin.x + mod(position.x - uBoxMin.x + t * (0.02 + 0.02 * aSeed.x), size.x);
      p.y += sin(t * 0.2 + aSeed.y * 6.28) * 0.05;
      float edge = min(p.x - uBoxMin.x, uBoxMax.x - p.x) / (size.x * 0.25);
      vAlpha = clamp(edge, 0.0, 1.0);
    } else if (uMotion == 2) {   // snow: fall, wrap back to the top, sway
      p.y = uBoxMax.y - mod(uBoxMax.y - position.y + t * (0.05 + 0.05 * aSeed.x), size.y);
      p.x += sin(t * (0.6 + aSeed.y) + aSeed.z * 6.28) * 0.03;
      p.z += cos(t * 0.5 + aSeed.w * 6.28) * 0.02;
    } else {                     // fireflies: wander and blink
      p += vec3(
        sin(t * (0.21 + 0.2 * aSeed.x) + aSeed.y * 6.28),
        sin(t * (0.17 + 0.2 * aSeed.y) + aSeed.z * 6.28) * 0.6,
        cos(t * (0.19 + 0.2 * aSeed.z) + aSeed.w * 6.28)
      ) * 0.12;
      float blink = sin(t * (0.8 + aSeed.x) + aSeed.w * 30.0);
      vAlpha = smoothstep(-0.2, 0.9, blink);
    }

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    // Size in world units -> pixels, scaled by the anchor's own scale.
    float worldScale = length(modelViewMatrix[0].xyz);
    gl_PointSize = uSize * worldScale * projectionMatrix[1][1] * 0.5 * uViewport / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uAmount;
  varying float vAlpha;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(clamp(1.0 - r, 0.0, 1.0), 1.6);
    gl_FragColor = vec4(uColor, a * vAlpha * uOpacity * uAmount);
    #include <colorspace_fragment>
  }
`;

export class Particles extends Points<BufferGeometry, ShaderMaterial> {
  constructor(kind: ParticleKind, seed = 1) {
    const s = STYLES[kind];
    const rand = mulberry32(seed);
    const [x0, x1, y0, y1, z0, z1] = s.box;
    const pos = new Float32Array(s.count * 3);
    const seeds = new Float32Array(s.count * 4);
    for (let i = 0; i < s.count; i++) {
      pos[i * 3] = x0 + rand() * (x1 - x0);
      pos[i * 3 + 1] = y0 + rand() * (y1 - y0);
      pos[i * 3 + 2] = z0 + rand() * (z1 - z0);
      for (let k = 0; k < 4; k++) seeds[i * 4 + k] = rand();
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(pos, 3));
    geo.setAttribute("aSeed", new BufferAttribute(seeds, 4));

    super(
      geo,
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: s.additive ? AdditiveBlending : NormalBlending,
        uniforms: {
          uTime: { value: 0 },
          uViewport: { value: 1 },
          uSize: { value: s.size },
          uMotion: { value: s.motion },
          uBoxMin: { value: [x0, y0, z0] },
          uBoxMax: { value: [x1, y1, z1] },
          uColor: { value: new Color(s.color) },
          uOpacity: { value: s.opacity },
          uAmount: { value: 0 },
        },
      }),
    );
    this.frustumCulled = false;
    this.renderOrder = 4;
  }

  update(time: number, amount: number, viewportHeight: number) {
    const u = this.material.uniforms;
    u.uTime!.value = time;
    u.uAmount!.value = amount;
    u.uViewport!.value = viewportHeight;
    this.visible = amount > 0.001;
  }
}
