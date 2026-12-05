// Downloads the original Poly Haven files into .sources/.
// Everything Poly Haven publishes is CC0: https://polyhaven.com/license
import fs from "node:fs/promises";
import path from "node:path";
import { WORLDS } from "../src/lib/worlds.ts";
import { SOURCES } from "./paths.ts";

const API = "https://api.polyhaven.com";
const headers = { "User-Agent": "portal-print-asset-script" };

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return (await res.json()) as T;
}

async function download(url: string, dest: string) {
  try {
    await fs.access(dest);
    return; // already there
  } catch {
    // fall through
  }
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, Buffer.from(await res.arrayBuffer()));
  console.log("  ", path.relative(SOURCES, dest));
}

interface FileEntry { url: string; include?: Record<string, { url: string }> }

for (const world of WORLDS) {
  console.log(world.hdri);
  const files = await getJson<{ tonemapped: FileEntry }>(`${API}/files/${world.hdri}`);
  await download(files.tonemapped.url, path.join(SOURCES, "hdri", `${world.hdri}.jpg`));
}

const props = [...new Set(WORLDS.flatMap((w) => w.props.map((p) => p.model)))];
for (const id of props) {
  console.log(id);
  const files = await getJson<{ gltf: Record<string, { gltf: FileEntry }> }>(`${API}/files/${id}`);
  const entry = files.gltf["1k"]!.gltf;
  const dir = path.join(SOURCES, "models", id);
  await download(entry.url, path.join(dir, `${id}.gltf`));
  for (const [rel, f] of Object.entries(entry.include ?? {})) {
    await download(f.url, path.join(dir, rel));
  }
}
