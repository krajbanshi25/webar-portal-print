import { BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3, type Texture } from "three";
import type { WorldView } from "../lib/worlds";
import { idealViewingDistance } from "../lib/pano";

// The panorama behind the postcard.
//
// Each pixel's ray is traced to the point where it crosses the card, and the
// panorama is looked up from a "virtual eye" that sits at the postcard's ideal
// viewing distance, on the same line as the real camera. Looking straight at
// the card, that reproduces the printed photo exactly, whatever the real
// distance; moving the phone still changes the angle, so the window parallax
// is kept. (A plain infinitely-distant panorama only lines up with the photo
// from one distance, which for a wide postcard is a few centimetres away.)

const vertexShader = /* glsl */ `
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// viewToPano() and dirToUv() from src/lib/pano.ts, in GLSL.
const fragmentShader = /* glsl */ `
  uniform sampler2D uPano;
  uniform vec3 uEye;      // camera position in target space
  uniform vec3 uVirtualEye;
  uniform float uYaw;
  uniform float uPitch;
  uniform float uNight;   // 0 day, 1 night
  uniform float uTime;
  varying vec3 vLocal;

  const float PI = 3.14159265359;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    // Only the half-space behind the card exists.
    if (vLocal.z > 0.0) discard;

    vec3 ray = normalize(vLocal - uEye);
    if (ray.z > -1e-4) discard;
    vec3 onCard = uEye + ray * (-uEye.z / ray.z);
    vec3 d = normalize(onCard - uVirtualEye);
    float cp = cos(uPitch), sp = sin(uPitch), cy = cos(uYaw), sy = sin(uYaw);
    float y2 = d.y * cp - d.z * sp;
    float z2 = d.y * sp + d.z * cp;
    vec3 p = vec3(d.x * cy - z2 * sy, y2, d.x * sy + z2 * cy);

    vec2 uv = vec2(atan(p.x, -p.z) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(p.y, -1.0, 1.0)) / PI);
    uv.y = 1.0 - uv.y; // textures are flipped on upload

    // u wraps from 1 to 0 behind the viewer; without this the GPU picks the
    // smallest mip level along that seam and draws a visible line.
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    dx.x -= floor(dx.x + 0.5);
    dy.x -= floor(dy.x + 0.5);
    vec3 col = textureGrad(uPano, uv, dx, dy).rgb;

    if (uNight > 0.0) {
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // Bright pixels well above the horizon are open sky (lower down they are
      // more likely water or snow, which should stay lit).
      float sky = smoothstep(0.5, 0.85, lum) * smoothstep(0.12, 0.35, p.y);
      // pow() lifts the shadows so dark scenes don't go to black.
      vec3 night = vec3(pow(lum, 0.8)) * vec3(0.2, 0.26, 0.42);
      night = mix(night, vec3(0.012, 0.02, 0.05), sky);

      vec3 cell = floor(p * 260.0);
      float h = hash(cell);
      vec3 f = fract(p * 260.0) - 0.5;
      float twinkle = 0.65 + 0.35 * sin(uTime * (1.5 + h * 3.0) + h * 40.0);
      float star = step(0.986, h) * smoothstep(0.32, 0.0, length(f)) * sky * twinkle;
      night += vec3(0.85, 0.9, 1.0) * star;

      col = mix(col, night, uNight);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export class Sky extends Mesh<SphereGeometry, ShaderMaterial> {
  private readonly eye = new Vector3();
  private readonly idealDistance: number;

  constructor(view: WorldView) {
    super(
      new SphereGeometry(60, 48, 24),
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: BackSide,
        depthWrite: false,
        uniforms: {
          uPano: { value: null },
          uEye: { value: new Vector3() },
          uVirtualEye: { value: new Vector3() },
          uYaw: { value: (view.yaw * Math.PI) / 180 },
          uPitch: { value: (view.pitch * Math.PI) / 180 },
          uNight: { value: 0 },
          uTime: { value: 0 },
        },
      }),
    );
    this.renderOrder = 0;
    this.frustumCulled = false;
    this.idealDistance = idealViewingDistance(view.fov);
  }

  set texture(t: Texture) {
    this.material.uniforms.uPano!.value = t;
  }

  /** Call once per frame after the anchor matrix has been updated. */
  update(cameraWorld: Vector3, night: number, time: number) {
    this.eye.copy(cameraWorld);
    this.worldToLocal(this.eye);
    const u = this.material.uniforms;
    (u.uEye!.value as Vector3).copy(this.eye);
    (u.uVirtualEye!.value as Vector3).copy(this.eye).setLength(this.idealDistance);
    u.uNight!.value = night;
    u.uTime!.value = time;
  }
}
