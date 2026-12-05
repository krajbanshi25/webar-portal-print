// Direction <-> equirectangular maths shared by the postcard script and the
// sky shader (src/scene/sky.ts mirrors viewToPano/dirToUv in GLSL; keep them in
// step). Conventions: forward is -Z, up is +Y, yaw 0 faces u = 0.5.

export type Vec3 = [number, number, number];

const DEG = Math.PI / 180;

/** Rotate a direction from postcard space into panorama space: pitch about X, then yaw about Y. */
export function viewToPano([x, y, z]: Vec3, yawDeg: number, pitchDeg: number): Vec3 {
  const cp = Math.cos(pitchDeg * DEG), sp = Math.sin(pitchDeg * DEG);
  const cy = Math.cos(yawDeg * DEG), sy = Math.sin(yawDeg * DEG);
  const y2 = y * cp - z * sp;
  const z2 = y * sp + z * cp;
  return [x * cy - z2 * sy, y2, x * sy + z2 * cy];
}

/** Map a direction to equirectangular texture coordinates (u right, v down, both 0..1). */
export function dirToUv([x, y, z]: Vec3): [number, number] {
  const len = Math.hypot(x, y, z);
  const theta = Math.atan2(x, -z);
  const phi = Math.asin(Math.max(-1, Math.min(1, y / len)));
  return [theta / (2 * Math.PI) + 0.5, 0.5 - phi / Math.PI];
}

/** Direction through pixel (i, j) of a W x H postcard with horizontal field of view fovDeg. */
export function pixelDir(i: number, j: number, w: number, h: number, fovDeg: number): Vec3 {
  const f = Math.tan((fovDeg * DEG) / 2);
  return [(2 * (i + 0.5) / w - 1) * f, (1 - 2 * (j + 0.5) / h) * f * (h / w), -1];
}

/**
 * Where the eye has to be, in target widths in front of the card, for the
 * panorama seen through the card to line up exactly with the printed photo.
 */
export function idealViewingDistance(fovDeg: number): number {
  return 0.5 / Math.tan((fovDeg * DEG) / 2);
}
