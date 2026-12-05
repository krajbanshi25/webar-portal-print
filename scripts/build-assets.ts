// Turns the Poly Haven originals in .sources/ into what the app ships:
//   public/targets/<id>.jpg  the postcard (also the MindAR target image)
//   public/worlds/<id>.webp  the panorama seen through the postcard
//   public/models/<id>.glb   props, meshopt-compressed with 512px WebP textures
import fs from "node:fs/promises";
import path from "node:path";
import sharp, { type Sharp } from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { dirToUv, pixelDir, viewToPano } from "../src/lib/pano.ts";
import { WORLDS, type World } from "../src/lib/worlds.ts";
import { PUBLIC, SOURCES } from "./paths.ts";

const CARD_W = 1500;
const CARD_H = 1000;
const PANO_W = 4096;

function grade(img: Sharp, world: World) {
  const { gain, lift } = world.grade;
  return gain === 1 && lift === 0 ? img : img.linear(gain, lift);
}

async function postcard(world: World, pano: { data: Buffer; width: number; height: number }) {
  const { data, width: PW, height: PH } = pano;
  const out = Buffer.alloc(CARD_W * CARD_H * 3);
  const px = (x: number, y: number, c: number) => {
    const xx = ((x % PW) + PW) % PW;
    const yy = Math.min(PH - 1, Math.max(0, y));
    return data[(yy * PW + xx) * 3 + c]!;
  };
  for (let j = 0; j < CARD_H; j++) {
    for (let i = 0; i < CARD_W; i++) {
      const d = viewToPano(pixelDir(i, j, CARD_W, CARD_H, world.view.fov), world.view.yaw, world.view.pitch);
      const [u, v] = dirToUv(d);
      const x = u * PW - 0.5, y = v * PH - 0.5;
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      for (let c = 0; c < 3; c++) {
        const top = px(x0, y0, c) * (1 - fx) + px(x0 + 1, y0, c) * fx;
        const bottom = px(x0, y0 + 1, c) * (1 - fx) + px(x0 + 1, y0 + 1, c) * fx;
        out[(j * CARD_W + i) * 3 + c] = Math.round(top * (1 - fy) + bottom * fy);
      }
    }
  }
  return sharp(out, { raw: { width: CARD_W, height: CARD_H, channels: 3 } });
}

async function buildWorld(world: World) {
  const src = path.join(SOURCES, "hdri", `${world.hdri}.jpg`);
  const graded = await grade(sharp(src, { limitInputPixels: false }), world).removeAlpha().toBuffer();
  const raw = await sharp(graded, { limitInputPixels: false }).raw().toBuffer({ resolveWithObject: true });

  const card = await postcard(world, { data: raw.data, width: raw.info.width, height: raw.info.height });
  await card.jpeg({ quality: 90, mozjpeg: true }).toFile(path.join(PUBLIC, "targets", `${world.id}.jpg`));

  await sharp(graded, { limitInputPixels: false })
    .resize(PANO_W, PANO_W / 2)
    .webp({ quality: 80, effort: 6 })
    .toFile(path.join(PUBLIC, "worlds", `${world.id}.webp`));
  console.log("world", world.id);
}

async function buildProp(id: string) {
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  const doc = await io.read(path.join(SOURCES, "models", id, `${id}.gltf`));
  await doc.transform(
    dedup(),
    prune(),
    weld(),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [512, 512] }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  await io.write(path.join(PUBLIC, "models", `${id}.glb`), doc);
  console.log("model", id);
}

for (const dir of ["targets", "worlds", "models"]) await fs.mkdir(path.join(PUBLIC, dir), { recursive: true });
for (const world of WORLDS) await buildWorld(world);
for (const id of new Set(WORLDS.flatMap((w) => w.props.map((p) => p.model)))) await buildProp(id);
