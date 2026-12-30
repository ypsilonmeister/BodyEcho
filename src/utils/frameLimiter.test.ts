import { describe, expect, it } from "vitest";
import { createFrameLimiter } from "./frameLimiter";

// Frames drawn over 10 s of a display refreshing at `hz`.
const drawnPerSecond = (hz: number) => {
  const isDue = createFrameLimiter();
  let drawn = 0;
  for (let i = 0; i < hz * 10; i++) {
    if (isDue((i * 1000) / hz)) drawn++;
  }
  return drawn / 10;
};

describe("createFrameLimiter", () => {
  it.each([30, 50, 60])("draws every frame at %i Hz", (hz) => {
    expect(drawnPerSecond(hz)).toBe(hz);
  });

  it.each([90, 120])("draws 60 frames a second at %i Hz", (hz) => {
    expect(drawnPerSecond(hz)).toBeCloseTo(60, 0);
  });

  it("stays at or below 60 at 144 Hz", () => {
    expect(drawnPerSecond(144)).toBeGreaterThan(55);
    expect(drawnPerSecond(144)).toBeLessThanOrEqual(60);
  });
});
