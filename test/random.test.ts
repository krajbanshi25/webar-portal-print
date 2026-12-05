import { expect, it } from "vitest";
import { mulberry32 } from "../src/lib/random";

it("repeats for the same seed and stays in [0, 1)", () => {
  const a = mulberry32(7), b = mulberry32(7);
  for (let i = 0; i < 1000; i++) {
    const v = a();
    expect(v).toBe(b());
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
  }
});
