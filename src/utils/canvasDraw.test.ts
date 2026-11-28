import { expect, it } from "vitest";
import { calculateAngle } from "./canvasDraw";

const vertex = { x: 2, y: 3 };
const first = { x: 3, y: 3 };

it.each([
  [0, 0],
  [1, 1],
  [90, 90],
  [179, 179],
  [180, 180],
  [181, 179],
  [359, 1],
  [360, 0],
])("maps a %i° rotation to an unsigned %i° angle", (rotation, expected) => {
  const radians = rotation * Math.PI / 180;
  const last = { x: vertex.x + Math.cos(radians), y: vertex.y + Math.sin(radians) };
  expect(calculateAngle(first, vertex, last)).toBeCloseTo(expected);
});

it.each([
  [null, vertex, first],
  [first, null, first],
  [first, vertex, null],
  [vertex, vertex, first],
  [first, vertex, vertex],
])("returns zero for a missing point or zero-length vector (%j, %j, %j)", (a, b, c) => {
  expect(calculateAngle(a, b, c)).toBe(0);
});
