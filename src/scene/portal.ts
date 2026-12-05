import {
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  Path,
  SRGBColorSpace,
  type Object3D,
  type Texture,
  type Vector3,
} from "three";
import { CARD_ASPECT, type World } from "../lib/worlds";
import { Particles } from "./particles";
import { Sky } from "./sky";

const W = 1;
const H = CARD_ASPECT;
const DEPTH = 0.035; // thickness of the "window frame" you see at an angle

/**
 * Everything attached to one postcard: an invisible mask around the card so
 * only the hole shows what's behind it, a thin frame, the panorama, props and
 * particles, plus a copy of the photo that fades out when the portal opens.
 */
export class Portal {
  readonly root = new Group();
  readonly world: World;
  private readonly sky: Sky;
  private readonly cover: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly dayFx: Particles;
  private readonly nightFx: Particles;
  private readonly frameMaterial = new MeshStandardMaterial({ color: 0x2b2622, roughness: 0.95, side: DoubleSide });
  private props: Object3D[] = [];
  private ready = false;
  private openAmount = 0;
  private opening = false;

  constructor(world: World, index: number) {
    this.world = world;

    // Depth-only mask: a large sheet in the card's plane with a card-sized hole.
    // It writes depth but no colour, so the camera feed shows through it while
    // anything behind it is hidden.
    const outer = new Shape().moveTo(-60, -60).lineTo(60, -60).lineTo(60, 60).lineTo(-60, 60).lineTo(-60, -60);
    outer.holes.push(new Path().moveTo(-W / 2, -H / 2).lineTo(-W / 2, H / 2).lineTo(W / 2, H / 2).lineTo(W / 2, -H / 2).lineTo(-W / 2, -H / 2));
    const mask = new Mesh(new ShapeGeometry(outer), new MeshBasicMaterial({ colorWrite: false }));
    mask.renderOrder = -1;
    this.root.add(mask);

    // Four inside faces of the frame, running from the card plane back to -DEPTH.
    const horizontal = new PlaneGeometry(W, DEPTH).rotateX(Math.PI / 2);
    const vertical = new PlaneGeometry(DEPTH, H).rotateY(Math.PI / 2);
    const faces: [PlaneGeometry, number, number][] = [
      [horizontal, 0, H / 2],
      [horizontal, 0, -H / 2],
      [vertical, -W / 2, 0],
      [vertical, W / 2, 0],
    ];
    for (const [geo, x, y] of faces) {
      const face = new Mesh(geo, this.frameMaterial);
      face.position.set(x, y, -DEPTH / 2);
      face.renderOrder = 1;
      this.root.add(face);
    }

    this.sky = new Sky(world.view);
    this.root.add(this.sky);

    this.dayFx = new Particles(world.day, 11 + index);
    this.nightFx = new Particles(world.night, 101 + index);
    this.root.add(this.dayFx, this.nightFx);

    this.cover = new Mesh(
      new PlaneGeometry(W, H),
      new MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false }),
    );
    this.cover.position.z = 0.002;
    this.cover.renderOrder = 3;
    this.root.add(this.cover);
  }

  /** Hand over loaded assets. Until this is called the portal shows the photo only. */
  setAssets(panorama: Texture, card: Texture, props: Object3D[]) {
    card.colorSpace = SRGBColorSpace;
    this.cover.material.map = card;
    this.cover.material.needsUpdate = true;
    this.sky.texture = panorama;
    this.props = props;
    props.forEach((p) => this.root.add(p));
    this.ready = true;
  }

  get isReady() {
    return this.ready;
  }

  /** Start the photo-to-portal dissolve (if assets are in). */
  open() {
    this.opening = true;
  }

  /** Reset so the next sighting dissolves again. */
  close() {
    this.opening = false;
    this.openAmount = 0;
  }

  update(dt: number, time: number, night: number, cameraWorld: Vector3, viewportHeight: number) {
    if (this.opening && this.ready) this.openAmount = Math.min(1, this.openAmount + dt / 0.9);
    const open = this.openAmount * this.openAmount * (3 - 2 * this.openAmount); // smoothstep
    this.cover.material.opacity = this.cover.material.map ? 1 - open : 0;
    this.cover.visible = this.cover.material.opacity > 0.001;

    this.sky.update(cameraWorld, night, time);
    const fx = open * (this.ready ? 1 : 0);
    if (this.world.day === this.world.night) {
      this.dayFx.update(time, fx, viewportHeight);
      this.nightFx.update(time, 0, viewportHeight);
    } else {
      this.dayFx.update(time, fx * (1 - night), viewportHeight);
      this.nightFx.update(time, fx * night, viewportHeight);
    }
    this.frameMaterial.color.setRGB(0.17, 0.15, 0.13).multiplyScalar(1 - night * 0.7);
    for (const p of this.props) p.userData.sway?.(time);
  }
}
