import { NoToneMapping, PMREMGenerator, Scene, Vector3, WebGLRenderer, type Texture } from "three";
import type { PerspectiveCamera } from "three";

/** Owns the WebGL canvas and the frame loop. */
export class Stage {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  private readonly pmrem: PMREMGenerator;
  private readonly envCache = new Map<Texture, Texture>();
  private readonly cameraPos = new Vector3();

  constructor(container: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // No tone mapping: the panorama has to match the printed photo pixel for pixel.
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    container.append(this.renderer.domElement);
    this.pmrem = new PMREMGenerator(this.renderer);
    new ResizeObserver(() => this.renderer.setSize(container.clientWidth, container.clientHeight, false)).observe(container);
    this.renderer.setSize(container.clientWidth, container.clientHeight, false);
  }

  /** Lights props with the panorama they sit in. Prefiltered once per texture. */
  useEnvironment(panorama: Texture, intensity: number) {
    let env = this.envCache.get(panorama);
    if (!env) {
      env = this.pmrem.fromEquirectangular(panorama).texture;
      this.envCache.set(panorama, env);
    }
    this.scene.environment = env;
    this.scene.environmentIntensity = intensity;
  }

  get maxAnisotropy() {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  get drawingHeight() {
    return this.renderer.domElement.height;
  }

  cameraWorld(camera: PerspectiveCamera) {
    return this.cameraPos.setFromMatrixPosition(camera.matrixWorld);
  }

  start(onFrame: (dt: number, time: number) => void, camera: PerspectiveCamera) {
    let last = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      this.scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      onFrame(dt, now / 1000);
      this.renderer.render(this.scene, camera);
    });
  }

  stop() {
    this.renderer.setAnimationLoop(null);
  }
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}
