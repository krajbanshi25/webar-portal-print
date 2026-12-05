import { describe, expect, it } from "vitest";
import { classifyCameraError } from "../src/ar/camera-errors";

const named = (name: string) => Object.assign(new Error("x"), { name });

describe("classifyCameraError", () => {
  it.each([
    ["NotAllowedError", "denied"],
    ["SecurityError", "denied"],
    ["NotFoundError", "missing"],
    ["OverconstrainedError", "missing"],
    ["NotReadableError", "busy"],
    ["SomethingNew", "unknown"],
  ])("%s -> %s", (name, expected) => {
    expect(classifyCameraError(named(name))).toBe(expected);
  });

  it("copes with non-errors", () => {
    expect(classifyCameraError("nope")).toBe("unknown");
    expect(classifyCameraError(undefined)).toBe("unknown");
  });
});
