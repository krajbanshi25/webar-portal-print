import { Group, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from "three";
import type { Controller as MindController } from "mind-ar/dist/mindar-image.prod.js";
import { CameraError, classifyCameraError } from "./camera-errors";

// A small replacement for MindAR's own MindARThree class. MindAR 1.2.5's
// wrapper still imports `sRGBEncoding`, which three.js removed in r162, so it
// can't be bundled with a current three. This keeps MindAR's tracking
// controller and does the camera, projection and anchor work itself.

export interface Anchor {
  readonly targetIndex: number;
  /** Units are target widths; the target's centre is the origin, +Z points out of the page. */
  readonly group: Group;
  visible: boolean;
}

export interface TrackerOptions {
  container: HTMLElement;
  /** One Euro filter settings. Lower minCF = smoother but laggier. */
  filterMinCF?: number;
  filterBeta?: number;
  /** Frames a target must be seen before it counts as found, and missed before it counts as lost. */
  warmupTolerance?: number;
  missTolerance?: number;
  onFound?: (anchor: Anchor) => void;
  onLost?: (anchor: Anchor) => void;
}

const HIDDEN = new Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);

export class ImageTracker {
  readonly camera = new PerspectiveCamera();
  readonly anchors: Anchor[] = [];
  readonly video: HTMLVideoElement;

  private controller: MindController | null = null;
  private postMatrices: Matrix4[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private inputSize = { w: 0, h: 0 };
  private targets = new ArrayBuffer(0);
  private readonly opts: TrackerOptions;

  constructor(opts: TrackerOptions) {
    this.opts = opts;
    this.video = document.createElement("video");
    this.video.setAttribute("playsinline", "");
    this.video.muted = true;
    this.video.autoplay = true;
    this.video.className = "camera-feed";
    opts.container.prepend(this.video);
  }

  addAnchor(targetIndex: number): Anchor {
    const group = new Group();
    group.matrixAutoUpdate = false;
    group.visible = false;
    const anchor: Anchor = { targetIndex, group, visible: false };
    this.anchors.push(anchor);
    return anchor;
  }

  /** Opens the rear camera. Throws a CameraError with a reason the UI can explain. */
  async openCamera(): Promise<void> {
    if (!window.isSecureContext) throw new CameraError("insecure");
    if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("unsupported");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (err) {
      throw new CameraError(classifyCameraError(err), err);
    }
    this.video.srcObject = stream;
    await new Promise<void>((resolve) => {
      if (this.video.readyState >= 1) resolve();
      else this.video.addEventListener("loadedmetadata", () => resolve(), { once: true });
    });
    await this.video.play().catch(() => {
      // iOS sometimes rejects play() even though the muted stream runs; tracking still works.
    });
  }

  /**
   * Loads the controller (and tfjs with it) and starts tracking.
   * @param targets raw contents of a compiled .mind file
   */
  async start(targets: ArrayBuffer): Promise<void> {
    this.targets = targets;
    const { Controller } = await import("mind-ar/dist/mindar-image.prod.js");
    this.createController(Controller);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.opts.container);
    // The camera stream swaps width and height when the phone rotates.
    this.video.addEventListener("resize", () => {
      if (this.video.videoWidth !== this.inputSize.w || this.video.videoHeight !== this.inputSize.h) {
        this.createController(Controller);
      }
    });
  }

  stop() {
    this.controller?.stopProcessVideo();
    this.controller?.dispose();
    this.controller = null;
    this.resizeObserver?.disconnect();
    const stream = this.video.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    this.video.srcObject = null;
  }

  private createController(Controller: typeof MindController) {
    if (this.controller) {
      this.controller.stopProcessVideo();
      this.controller.dispose();
    }
    const { opts, video } = this;
    this.inputSize = { w: video.videoWidth, h: video.videoHeight };
    video.width = video.videoWidth;
    video.height = video.videoHeight;

    const controller = new Controller({
      inputWidth: video.videoWidth,
      inputHeight: video.videoHeight,
      maxTrack: 1,
      filterMinCF: opts.filterMinCF ?? null,
      filterBeta: opts.filterBeta ?? null,
      warmupTolerance: opts.warmupTolerance ?? null,
      missTolerance: opts.missTolerance ?? null,
      onUpdate: (data) => {
        if (data.type !== "updateMatrix" || data.targetIndex === undefined) return;
        this.update(data.targetIndex, data.worldMatrix ?? null);
      },
    });
    // The buffer is copied because MindAR's msgpack decoder keeps views into it.
    const { dimensions } = controller.addImageTargetsFromBuffer(this.targets.slice(0));

    // MindAR reports poses in target pixels with the origin at a corner. Move the
    // origin to the centre and scale so the target is 1 unit wide.
    this.postMatrices = dimensions.map(([w, h]) =>
      new Matrix4().compose(new Vector3(w / 2, h / 2, 0), new Quaternion(), new Vector3(w, w, w)),
    );

    this.controller = controller;
    this.resize();
    controller.dummyRun(video);
    controller.processVideo(video);
  }

  private update(targetIndex: number, worldMatrix: number[] | null) {
    for (const anchor of this.anchors) {
      if (anchor.targetIndex !== targetIndex) continue;
      if (worldMatrix) {
        anchor.group.matrix.fromArray(worldMatrix).multiply(this.postMatrices[targetIndex]!);
        anchor.group.matrixWorldNeedsUpdate = true;
        anchor.group.visible = true;
        if (!anchor.visible) {
          anchor.visible = true;
          this.opts.onFound?.(anchor);
        }
      } else {
        anchor.group.matrix.copy(HIDDEN);
        anchor.group.visible = false;
        if (anchor.visible) {
          anchor.visible = false;
          this.opts.onLost?.(anchor);
        }
      }
    }
  }

  /**
   * Covers the container with the video (like object-fit: cover) and derives a
   * three.js camera from MindAR's projection matrix so the overlay lines up.
   */
  resize() {
    const { controller, video, camera } = this;
    const box = this.opts.container;
    if (!controller || !video.videoWidth) return;
    const cw = box.clientWidth, ch = box.clientHeight;
    const videoRatio = video.videoWidth / video.videoHeight;
    const boxRatio = cw / ch;
    const vw = videoRatio > boxRatio ? ch * videoRatio : cw;
    const vh = videoRatio > boxRatio ? ch : cw / videoRatio;

    Object.assign(video.style, {
      width: `${vw}px`,
      height: `${vh}px`,
      left: `${(cw - vw) / 2}px`,
      top: `${(ch - vh) / 2}px`,
    });

    const proj = controller.getProjectionMatrix();
    // How much of the video's height is visible once it's been cropped to the container.
    const visibleFraction = ch / vh;
    camera.fov = (2 * Math.atan((1 / proj[5]!) * visibleFraction) * 180) / Math.PI;
    camera.near = proj[14]! / (proj[10]! - 1);
    camera.far = proj[14]! / (proj[10]! + 1);
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
  }
}
