import { renderSVG } from "uqr";

export function renderQr(target: HTMLElement, url: string) {
  target.innerHTML = renderSVG(url, { border: 1, whiteColor: "#f2ede4", blackColor: "#1e1b17" });
}
