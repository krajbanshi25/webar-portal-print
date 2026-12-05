// Compiles the postcards into public/targets/targets.mind, in the order they
// appear in src/worlds.json (MindAR reports matches by index).
//
// This is the same compiler as https://hiukim.github.io/mind-ar-js-doc/tools/compile
// run under Node, so the target file can be rebuilt from the repo.
import fs from "node:fs/promises";
import path from "node:path";
import { createCanvas, loadImage } from "canvas";
import { OfflineCompiler } from "mind-ar/src/image-target/offline-compiler.js";
import { WORLDS } from "../src/lib/worlds.ts";
import { PUBLIC } from "./paths.ts";

// MindAR's own guidance is ~1000px on the long side: more pixels make a bigger
// .mind file without tracking noticeably better.
const COMPILE_WIDTH = 1000;
const images = await Promise.all(
  WORLDS.map(async (w) => {
    const img = await loadImage(path.join(PUBLIC, "targets", `${w.id}.jpg`));
    const h = Math.round((img.height * COMPILE_WIDTH) / img.width);
    const canvas = createCanvas(COMPILE_WIDTH, h);
    canvas.getContext("2d").drawImage(img, 0, 0, COMPILE_WIDTH, h);
    return canvas;
  }),
);
const compiler = new OfflineCompiler();
let shown = 0;
const data = (await compiler.compileImageTargets(images, (p) => {
  if (p - shown >= 10) {
    shown = p;
    process.stdout.write(`${Math.round(p)}% `);
  }
})) as { trackingData: { points: unknown[] }[] }[];
process.stdout.write("\n");

data.forEach((d, i) => {
  // Fewer than ~20 tracking points at the top scale tends to mean a jittery target.
  const points = d.trackingData.map((t) => t.points.length).join(" / ");
  console.log(`${WORLDS[i]!.id}: tracking points ${points}`);
});

const out = path.join(PUBLIC, "targets", "targets.mind");
await fs.writeFile(out, Buffer.from(compiler.exportData()));
console.log("wrote", path.relative(process.cwd(), out));
