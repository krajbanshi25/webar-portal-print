/** getElementById that fails loudly if the markup and the code drift apart. */
export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} is missing from index.html`);
  return el as T;
}

const SCREENS = ["intro", "loading", "ar", "error", "viewer"] as const;
export type ScreenId = (typeof SCREENS)[number];

export function show(screen: ScreenId) {
  for (const id of SCREENS) $(id).hidden = id !== screen;
}

/** True on phones and tablets, where the rear camera is the point. */
export function isHandheld(): boolean {
  return matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;
}
