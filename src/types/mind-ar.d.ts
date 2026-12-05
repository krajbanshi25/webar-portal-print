// MindAR ships plain JS with no types. These cover only what this project uses.

declare module "mind-ar/dist/mindar-image.prod.js" {
  export interface ImageControllerUpdate {
    type: "updateMatrix" | "processDone";
    targetIndex?: number;
    worldMatrix?: number[] | null;
  }
  export interface ImageControllerOptions {
    inputWidth: number;
    inputHeight: number;
    onUpdate?: (data: ImageControllerUpdate) => void;
    maxTrack?: number;
    filterMinCF?: number | null;
    filterBeta?: number | null;
    warmupTolerance?: number | null;
    missTolerance?: number | null;
  }
  export class Controller {
    constructor(options: ImageControllerOptions);
    inputWidth: number;
    inputHeight: number;
    addImageTargetsFromBuffer(buffer: ArrayBuffer): { dimensions: [number, number][] };
    getProjectionMatrix(): number[];
    dummyRun(input: HTMLVideoElement): void;
    processVideo(input: HTMLVideoElement): void;
    stopProcessVideo(): void;
    dispose(): void;
  }
}

declare module "mind-ar/src/image-target/offline-compiler.js" {
  export class OfflineCompiler {
    compileImageTargets(images: unknown[], progress: (percent: number) => void): Promise<unknown[]>;
    exportData(): Uint8Array;
  }
}
