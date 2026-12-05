export type CameraProblem =
  | "insecure" // page not served over https
  | "unsupported" // no getUserMedia (old browser, or an in-app browser that blocks it)
  | "denied" // user or browser settings refused permission
  | "missing" // no camera at all
  | "busy" // another app or tab is using it
  | "unknown";

export class CameraError extends Error {
  readonly problem: CameraProblem;
  constructor(problem: CameraProblem, cause?: unknown) {
    super(`camera: ${problem}`, { cause });
    this.problem = problem;
  }
}

/** Maps a getUserMedia rejection to something we can explain to a person. */
export function classifyCameraError(err: unknown): CameraProblem {
  const name = err instanceof Error || err instanceof DOMException ? err.name : "";
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return "missing";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "busy";
    default:
      return "unknown";
  }
}

export const CAMERA_HELP: Record<CameraProblem, { title: string; body: string }> = {
  insecure: {
    title: "This page needs https",
    body: "Browsers only give the camera to secure pages. Open the https:// address (the dev server prints one), or use the deployed site.",
  },
  unsupported: {
    title: "This browser can't open the camera",
    body: "If you opened the link inside Instagram, Facebook or another app, use the menu to open it in Safari or Chrome instead.",
  },
  denied: {
    title: "Camera access is blocked",
    body: "Allow the camera for this site in your browser settings (on iPhone: Settings › Safari › Camera), then reload the page.",
  },
  missing: {
    title: "No camera found",
    body: "This device doesn't seem to have a camera the browser can use. Try it on a phone.",
  },
  busy: {
    title: "The camera is in use",
    body: "Another app or browser tab is using the camera. Close it and try again.",
  },
  unknown: {
    title: "The camera didn't start",
    body: "Reload the page and try again. If it keeps happening, try another browser.",
  },
};
