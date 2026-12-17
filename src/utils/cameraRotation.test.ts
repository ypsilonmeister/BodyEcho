import { afterEach, describe, expect, it, vi } from "vitest";
import { createSmoothedJoints, updateSmoothedJoints } from "./bodyJoints";
import { loadRotate180, rotateLandmarks180, saveRotate180 } from "./cameraRotation";

const landmarks = () => [
  [
    { x: 0.5, y: 0.5, z: -0.2, visibility: 0.9 },
    { x: 0, y: 1, z: 0.1, visibility: 0.3 },
    { x: 1.25, y: -0.1, z: 0, visibility: 1 },
  ],
];

describe("rotateLandmarks180", () => {
  it("maps x and y to 1 - value, including off-frame points", () => {
    const [pose] = rotateLandmarks180(landmarks());
    const expected = [[0.5, 0.5], [1, 0], [-0.25, 1.1]];
    expect(pose).toHaveLength(expected.length);
    expected.forEach(([x, y], i) => {
      expect(pose[i].x).toBeCloseTo(x);
      expect(pose[i].y).toBeCloseTo(y);
    });
  });

  it("keeps z and visibility, and does not modify the input", () => {
    const input = landmarks();
    const [pose] = rotateLandmarks180(input);
    expect(pose.map((p) => [p.z, p.visibility])).toEqual([[-0.2, 0.9], [0.1, 0.3], [0, 1]]);
    expect(input).toEqual(landmarks());
  });

  it("returns to the original when applied twice", () => {
    const original = landmarks()[0];
    const [pose] = rotateLandmarks180(rotateLandmarks180(landmarks()));
    pose.forEach((pt, i) => {
      expect(pt.x).toBeCloseTo(original[i].x);
      expect(pt.y).toBeCloseTo(original[i].y);
    });
  });

  it("handles no poses", () => {
    expect(rotateLandmarks180([])).toEqual([]);
  });
});

// BodyCanvas clears the smoothing history when the toggle changes.
describe("smoothing after a history reset", () => {
  it("starts at the current position, then lerps by 25%", () => {
    const smoothed = createSmoothedJoints();
    updateSmoothedJoints(smoothed, [{ x: 0.8, y: 0.2, z: 0 }], 100, 100);
    smoothed.fill(null);

    updateSmoothedJoints(smoothed, [{ x: 0.2, y: 0.8, z: 0 }], 100, 100);
    expect(smoothed[0]?.x).toBeCloseTo(80);
    expect(smoothed[0]?.y).toBeCloseTo(80);

    updateSmoothedJoints(smoothed, [{ x: 0.6, y: 0.4, z: 0 }], 100, 100);
    expect(smoothed[0]?.x).toBeCloseTo(70);
    expect(smoothed[0]?.y).toBeCloseTo(70);
  });
});

describe("rotate180 persistence", () => {
  const stubStorage = () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    });
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is off when nothing is saved", () => {
    stubStorage();
    expect(loadRotate180()).toBe(false);
  });

  it("reads back the saved value", () => {
    stubStorage();
    saveRotate180(true);
    expect(loadRotate180()).toBe(true);
    saveRotate180(false);
    expect(loadRotate180()).toBe(false);
  });

  it("does not throw when storage is unavailable", () => {
    const fail = () => {
      throw new Error("denied");
    };
    vi.stubGlobal("localStorage", { getItem: fail, setItem: fail });
    expect(loadRotate180()).toBe(false);
    expect(() => saveRotate180(true)).not.toThrow();
  });
});
