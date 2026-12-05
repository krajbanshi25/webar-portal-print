import raw from "../worlds.json";

export type ParticleKind = "pollen" | "mist" | "snow" | "fireflies";

export interface WorldView {
  /** Degrees. 0 looks at the centre of the panorama, positive turns right. */
  yaw: number;
  /** Degrees. Positive looks up. */
  pitch: number;
  /** Horizontal field of view of the postcard, degrees. */
  fov: number;
}

export interface World {
  id: string;
  title: string;
  note: string;
  hdri: string;
  author: string;
  view: WorldView;
  /** Linear grade applied to the panorama and the postcard alike (out = in * gain + lift). */
  grade: { gain: number; lift: number };
  day: ParticleKind;
  night: ParticleKind;
  props: PropPlacement[];
}

/** A prop placed behind the card. Position in target widths, height in target widths, turn in degrees. */
export interface PropPlacement {
  model: string;
  /** Variant suffix when the file holds several (fern_02_b -> "b"). */
  part?: string;
  x: number;
  y: number;
  z: number;
  height: number;
  turn: number;
}

export const WORLDS = raw as World[];

/** Postcards are 3:2 landscape; MindAR measures everything in target widths. */
export const CARD_ASPECT = 2 / 3;
