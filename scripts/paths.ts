import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Original downloads. Not committed; `npm run assets:fetch` recreates it. */
export const SOURCES = path.join(ROOT, ".sources");
export const PUBLIC = path.join(ROOT, "public");
