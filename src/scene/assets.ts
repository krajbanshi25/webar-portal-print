import {
  Box3,
  EquirectangularReflectionMapping,
  Group,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  type Object3D,
  type Texture,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { PropPlacement, World } from "../lib/worlds";

const textures = new TextureLoader();
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = new Map<string, Promise<Group>>();

function loadTexture(url: string): Promise<Texture> {
  return new Promise((resolve, reject) => textures.load(url, resolve, undefined, reject));
}

function loadModel(id: string): Promise<Group> {
  let p = models.get(id);
  if (!p) {
    p = gltf.loadAsync(`/models/${id}.glb`).then((g) => g.scene);
    models.set(id, p);
  }
  return p;
}

async function placeProp(placement: PropPlacement, seed: number): Promise<Object3D> {
  const source = await loadModel(placement.model);
  // Poly Haven often ships several variants side by side in one file
  // (fern_02_a, fern_02_b, ...). Take just the one asked for.
  const part = placement.part ? source.getObjectByName(`${placement.model}_${placement.part}`) : source;
  if (!part) throw new Error(`${placement.model} has no part "${placement.part}"`);
  const model = part.clone(true);
  model.position.set(0, 0, 0);
  model.updateMatrixWorld(true);
  const box = new Box3().setFromObject(model, true);
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const k = placement.height / size.y;
  const scaled = new Group();
  scaled.scale.setScalar(k);
  // Centre it on x/z and stand it on y = 0 so the pivot sits at its base.
  model.position.set(-center.x, -box.min.y, -center.z);
  scaled.add(model);
  const pivot = new Group();
  pivot.add(scaled);
  pivot.position.set(placement.x, placement.y, placement.z);
  pivot.rotation.y = (placement.turn * Math.PI) / 180;
  pivot.renderOrder = 2;
  model.traverse((o) => (o.renderOrder = 2));
  const phase = seed * 1.7;
  pivot.userData.sway = (t: number) => {
    pivot.rotation.z = Math.sin(t * 0.9 + phase) * 0.025 + Math.sin(t * 2.3 + phase) * 0.008;
  };
  return pivot;
}

export interface WorldAssets {
  panorama: Texture;
  card: Texture;
  props: Object3D[];
}

const cache = new Map<string, Promise<WorldAssets>>();

/** Loads a world once; later calls get the same promise. */
export function loadWorld(world: World, maxAnisotropy: number): Promise<WorldAssets> {
  let p = cache.get(world.id);
  if (!p) {
    p = (async () => {
      const [panorama, card, props] = await Promise.all([
        loadTexture(`/worlds/${world.id}.webp`),
        loadTexture(`/targets/${world.id}.jpg`),
        Promise.all(world.props.map((pl, i) => placeProp(pl, i))),
      ]);
      panorama.colorSpace = SRGBColorSpace;
      panorama.minFilter = LinearMipmapLinearFilter;
      panorama.anisotropy = maxAnisotropy;
      panorama.mapping = EquirectangularReflectionMapping;
      return { panorama, card, props };
    })();
    cache.set(world.id, p);
  }
  return p;
}

/** fetch() with download progress. Falls back to "unknown size" when there's no Content-Length. */
export async function fetchWithProgress(url: string, onProgress: (fraction: number | null) => void): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Couldn't load ${url} (${res.status})`);
  const total = Number(res.headers.get("Content-Length")) || 0;
  // Compressed responses report the compressed length, so the count can overshoot; clamp it.
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    onProgress(total ? Math.min(1, received / total) : null);
  }
  const out = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out.buffer;
}
