import { describe, expect, it } from "vitest";
import { gamePoses } from "./usePoseMatchingGame";

const point = (x: number, y: number) => ({ x, y });
const shoulders = { lShoulder: point(100, 100), rShoulder: point(0, 100) };
const hips = { lHip: point(100, 100), rHip: point(0, 100) };
const knees = { lKnee: point(100, 200), rKnee: point(0, 200) };

function checkPose(name: string, joints: Record<string, ReturnType<typeof point>>) {
  const pose = gamePoses.find((candidate) => candidate.name === name);
  if (!pose) throw new Error(`Missing pose: ${name}`);
  return pose.checkMatch(joints, 600, 800);
}

describe("pose matching", () => {
  it.each(gamePoses.map(({ name }) => name))("%s rejects absent joints", (name) => {
    expect(checkPose(name, {})).toBe(false);
  });

  it.each([[157, false], [159, true]] as const)("T-POSE with a %i° elbow angle matches: %s", (angle, expected) => {
    const radians = (180 - angle) * Math.PI / 180;
    expect(checkPose("T-POSE", {
      ...shoulders,
      lElbow: point(150, 100),
      rElbow: point(-50, 100),
      lWrist: point(150 + 50 * Math.cos(radians), 100 + 50 * Math.sin(radians)),
      rWrist: point(-100, 100),
    })).toBe(expected);
  });

  it.each([[9, false], [10, true], [11, true]] as const)(
    "T-POSE with shoulder width %i matches: %s",
    (width, expected) => {
      expect(checkPose("T-POSE", {
        lShoulder: point(width, 100), rShoulder: point(0, 100),
        lElbow: point(50, 100), rElbow: point(-50, 100),
        lWrist: point(100, 100), rWrist: point(-100, 100),
      })).toBe(expected);
    },
  );

  it.each([[54, 131, true], [55, 131, false], [54, 130, false]] as const)(
    "STAR POSE with wrist y=%i and ankle separation %i matches: %s",
    (wristY, separation, expected) => {
      expect(checkPose("STAR POSE", {
        ...shoulders, lWrist: point(150, wristY), rWrist: point(-50, 54),
        lAnkle: point(separation, 300), rAnkle: point(0, 300),
      })).toBe(expected);
    },
  );

  it.each([[259, true], [260, false], [261, false]] as const)(
    "FLAMINGO with raised ankle y=%i matches: %s",
    (ankleY, expected) => {
      expect(checkPose("FLAMINGO", {
        ...shoulders, ...hips, ...knees,
        lAnkle: point(300, ankleY), rAnkle: point(0, 300),
      })).toBe(expected);
    },
  );

  it.each([[159, false], [161, true]] as const)(
    "ARCHER with extended elbow angle %i° matches: %s",
    (angle, expected) => {
      const radians = (180 - angle) * Math.PI / 180;
      expect(checkPose("ARCHER", {
        ...shoulders,
        lElbow: point(150, 100), rElbow: point(-50, 100),
        lWrist: point(150 + 50 * Math.cos(radians), 100 + 50 * Math.sin(radians)),
        rWrist: point(-50, 50),
      })).toBe(expected);
    },
  );

  it.each([[149, 103, true], [150, 103, false], [149, 104, false]] as const)(
    "CACTUS with elbow y=%i and wrist y=%i matches: %s",
    (elbowY, wristY, expected) => {
      expect(checkPose("CACTUS", {
        ...shoulders, lElbow: point(150, elbowY), rElbow: point(-50, 100),
        lWrist: point(150, wristY), rWrist: point(-50, 54),
      })).toBe(expected);
    },
  );

  it.each([[129, true], [131, false]] as const)(
    "SQUAT with knee angle %i° matches: %s",
    (angle, expected) => {
      const radians = angle * Math.PI / 180;
      const dx = 50 * Math.sin(radians);
      const y = 200 - 50 * Math.cos(radians);
      expect(checkPose("SQUAT", {
        ...shoulders, ...hips, ...knees,
        lAnkle: point(100 + dx, y), rAnkle: point(-dx, y),
      })).toBe(expected);
    },
  );
});
