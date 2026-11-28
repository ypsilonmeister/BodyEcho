import { expect, it } from "vitest";
import { isCommandMet } from "./useCommandGame";

const base = { x: 100, y: 100, sw: 100 };
const nose = { x: base.x, y: base.y, visibility: 1 };

it.each([
  ["jump", "y", 49, 50, 51],
  ["squat", "y", 151, 150, 149],
  ["right", "x", 161, 160, 159],
  ["left", "x", 39, 40, 41],
] as const)("%s requires %s to cross the movement threshold", (command, axis, beyond, at, before) => {
  const matches = (coordinate: number) => isCommandMet(command, { nose: { ...nose, [axis]: coordinate } }, base);
  expect(matches(beyond)).toBe(true);
  expect(matches(at)).toBe(false);
  expect(matches(before)).toBe(false);
});

it.each([
  ["spinRight", -0.021, -0.02, -0.019],
  ["spinLeft", 0.021, 0.02, 0.019],
] as const)("%s requires narrow shoulders and sufficient depth difference in the correct direction", (command, beyond, at, before) => {
  const matches = (width: number, z: number) => isCommandMet(command, {
    nose,
    lShoulder: { x: width, y: 0, z },
    rShoulder: { x: 0, y: 0, z: 0 },
  }, base);
  expect(matches(69, beyond)).toBe(true);
  expect(matches(70, beyond)).toBe(false);
  expect(matches(71, beyond)).toBe(false);
  expect(matches(69, at)).toBe(false);
  expect(matches(69, before)).toBe(false);
  expect(matches(69, -beyond)).toBe(false);
});

it("rejects missing noses and visibility below 0.5", () => {
  expect(isCommandMet("jump", {}, base)).toBe(false);
  expect(isCommandMet("jump", { nose: { ...nose, y: 49, visibility: 0.49 } }, base)).toBe(false);
  expect(isCommandMet("jump", { nose: { ...nose, y: 49, visibility: 0.5 } }, base)).toBe(true);
});

it.each(["spinRight", "spinLeft"] as const)("%s rejects missing shoulders or absent depth", (command) => {
  const lShoulder = { x: 50, y: 0 };
  const rShoulder = { x: 0, y: 0 };
  expect(isCommandMet(command, { nose, lShoulder }, base)).toBe(false);
  expect(isCommandMet(command, { nose, rShoulder }, base)).toBe(false);
  expect(isCommandMet(command, { nose, lShoulder, rShoulder }, base)).toBe(false);
});
