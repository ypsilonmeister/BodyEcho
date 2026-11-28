import type { Landmark } from "../types";

// MediaPipe Pose returns 33 landmarks per pose.
export const POSE_LANDMARK_COUNT = 33;

// Share of the distance to the raw landmark covered per frame.
const JOINT_LERP_FACTOR = 0.25;

/** Smoothed canvas-space landmarks, one slot per MediaPipe index. */
export type SmoothedJoints = Array<Landmark | null>;

export const createSmoothedJoints = (): SmoothedJoints =>
  Array(POSE_LANDMARK_COUNT).fill(null);

/** A raw MediaPipe landmark (normalized coordinates, optional visibility). */
interface RawLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

/**
 * Lerps the raw pose into `smoothed` in place. Coordinates are mirrored
 * horizontally (x = (1 - raw.x) * width) so the canvas behaves like a mirror.
 */
export const updateSmoothedJoints = (
  smoothed: SmoothedJoints,
  pose: ArrayLike<RawLandmark | undefined>,
  width: number,
  height: number
) => {
  for (let i = 0; i < POSE_LANDMARK_COUNT; i++) {
    const rawPt = pose[i];
    if (!rawPt) {
      smoothed[i] = null;
      continue;
    }

    const targetX = (1.0 - rawPt.x) * width;
    const targetY = rawPt.y * height;
    const targetZ = rawPt.z;
    const targetVis = rawPt.visibility !== undefined ? rawPt.visibility : 1.0;

    const current = smoothed[i];
    if (!current) {
      smoothed[i] = { x: targetX, y: targetY, z: targetZ, visibility: targetVis };
    } else {
      current.x += (targetX - current.x) * JOINT_LERP_FACTOR;
      current.y += (targetY - current.y) * JOINT_LERP_FACTOR;
      current.z += (targetZ - current.z) * JOINT_LERP_FACTOR;
      current.visibility += (targetVis - current.visibility) * JOINT_LERP_FACTOR;
    }
  }
};

// Named joints used by the render path and the game hooks (MediaPipe indices).
const JOINT_INDICES = {
  nose: 0,
  lEye: 2,
  rEye: 5,
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lHip: 23,
  rHip: 24,
  lKnee: 25,
  rKnee: 26,
  lAnkle: 27,
  rAnkle: 28,
  lIndex: 19,
  rIndex: 20,
  lPinky: 17,
  rPinky: 18,
  lThumb: 21,
  rThumb: 22,
} as const;

export type BodyJoints = Record<keyof typeof JOINT_INDICES, Landmark | null>;

/**
 * Snapshot of the smoothed joints for this frame. Each joint is a copy, so
 * consumers can't alter the smoothing state.
 */
export const getBodyJoints = (smoothed: SmoothedJoints): BodyJoints => {
  const joints = {} as BodyJoints;
  for (const [name, index] of Object.entries(JOINT_INDICES) as Array<[keyof BodyJoints, number]>) {
    const pt = smoothed[index];
    joints[name] = pt ? { x: pt.x, y: pt.y, z: pt.z, visibility: pt.visibility } : null;
  }
  return joints;
};

/** Hand pointer for the air buttons: index finger, wrist as fallback. */
export const getHandPointer = (joints: BodyJoints, side: "l" | "r") => {
  const wrist = side === "l" ? joints.lWrist : joints.rWrist;
  const index = side === "l" ? joints.lIndex : joints.rIndex;
  return (index && index.visibility > 0.6) ? index : wrist;
};
