import { describe, expect, it } from "vitest";
import { dirToUv, idealViewingDistance, pixelDir, viewToPano } from "../src/lib/pano";

describe("dirToUv", () => {
  it("puts forward at the centre of the panorama", () => {
    expect(dirToUv([0, 0, -1])).toEqual([0.5, 0.5]);
  });
  it("puts right a quarter turn along", () => {
    const [u, v] = dirToUv([1, 0, 0]);
    expect(u).toBeCloseTo(0.75);
    expect(v).toBeCloseTo(0.5);
  });
  it("puts straight up on the top row", () => {
    expect(dirToUv([0, 1, 0])[1]).toBeCloseTo(0);
  });
});

describe("viewToPano", () => {
  it("is the identity with no rotation", () => {
    const d = viewToPano([0.3, -0.2, -1], 0, 0);
    expect(d[0]).toBeCloseTo(0.3);
    expect(d[1]).toBeCloseTo(-0.2);
    expect(d[2]).toBeCloseTo(-1);
  });
  it("turns right for positive yaw", () => {
    const [u] = dirToUv(viewToPano([0, 0, -1], 90, 0));
    expect(u).toBeCloseTo(0.75);
  });
  it("looks up for positive pitch", () => {
    const [, v] = dirToUv(viewToPano([0, 0, -1], 0, 30));
    expect(v).toBeCloseTo(0.5 - 30 / 180);
  });
});

describe("pixelDir", () => {
  it("spans the field of view across the card", () => {
    const left = pixelDir(-0.5, 499.5, 1000, 1000, 90);
    expect(left[0]).toBeCloseTo(-1);
    expect(left[1]).toBeCloseTo(0);
  });
});

describe("idealViewingDistance", () => {
  it("is half a width away for a 90 degree card", () => {
    expect(idealViewingDistance(90)).toBeCloseTo(0.5);
  });
});
