// One postcard per A4 page, 180 mm wide, with a caption under it.
import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { WORLDS } from "../src/lib/worlds.ts";
import { PUBLIC } from "./paths.ts";

const mm = (v: number) => (v * 72) / 25.4;
const pdf = await PDFDocument.create();
pdf.setTitle("Portal Print postcards");
const serif = await pdf.embedFont(StandardFonts.TimesRoman);
const serifItalic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
const ink = rgb(0.12, 0.11, 0.09);
const grey = rgb(0.45, 0.43, 0.4);

for (const [i, world] of WORLDS.entries()) {
  const page = pdf.addPage([mm(210), mm(297)]);
  const img = await pdf.embedJpg(await fs.readFile(path.join(PUBLIC, "targets", `${world.id}.jpg`)));
  const w = mm(180), h = (w * img.height) / img.width;
  const x = mm(15), y = mm(297) - mm(30) - h;
  page.drawImage(img, { x, y, width: w, height: h });
  page.drawText(world.title, { x, y: y - mm(10), size: 16, font: serif, color: ink });
  page.drawText(world.note, { x, y: y - mm(16), size: 11, font: serifItalic, color: grey });
  page.drawText(`${i + 1} / ${WORLDS.length}`, { x: x + w - mm(12), y: y - mm(10), size: 10, font: serif, color: grey });
  const foot = [
    "Print at 100% (no \"fit to page\"). Matte paper works best; glossy paper reflects lights and loses tracking.",
    "You can also show the image full screen on a laptop or tablet instead of printing it.",
    `Panorama by ${world.author}, Poly Haven (CC0).`,
  ];
  foot.forEach((line, n) => page.drawText(line, { x, y: mm(28) - n * mm(5), size: 9, font: serif, color: grey }));
}

const out = path.join(PUBLIC, "targets", "portal-print-postcards.pdf");
await fs.writeFile(out, await pdf.save());
console.log("wrote", path.relative(process.cwd(), out));
