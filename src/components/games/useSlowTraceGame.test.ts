import { expect, it } from "vitest";
import { getTracePathPoint } from "./useSlowTraceGame";

const anchor = { xMid: 200, yMid: 300, wShoulder: 100 };

it.each([
  ["horizontal", 0, 65, 315],
  ["horizontal", 1, 335, 315],
  ["vertical", 0, 200, 165],
  ["vertical", 1, 200, 435],
  ["sine", 0, 65, 315],
  ["sine", 0.25, 132.5, 360],
  ["sine", 0.75, 267.5, 270],
  ["sine", 1, 335, 315],
  ["circle", 0, 65, 335],
  ["circle", 0.5, 200, 200],
  ["circle", 1, 335, 335],
] as const)("%s path at progress %f reaches (%f, %f)", (path, progress, x, y) => {
  const point = getTracePathPoint(progress, path, anchor);
  expect(point.x).toBeCloseTo(x);
  expect(point.y).toBeCloseTo(y);
});

it.each(["horizontal", "vertical", "sine", "circle"] as const)(
  "%s collapses to the anchor at zero shoulder width",
  (path) => {
    expect(getTracePathPoint(0.25, path, { ...anchor, wShoulder: 0 }))
      .toEqual({ x: 200, y: 300 });
  },
);
