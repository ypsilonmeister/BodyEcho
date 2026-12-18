// 180° correction for cameras mounted upside down.

import type { PoseLandmarks } from "./poseTracker";

const STORAGE_KEY = "bodyecho.rotate180";

/**
 * Rotates normalized landmarks by 180° into a new array. A rotation is not a
 * reflection, so the anatomical left/right labels stay as they are.
 */
export const rotateLandmarks180 = (landmarks: PoseLandmarks): PoseLandmarks =>
  landmarks.map((pose) => pose.map((pt) => ({ ...pt, x: 1 - pt.x, y: 1 - pt.y })));

export const loadRotate180 = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
};

export const saveRotate180 = (value: boolean): void => {
  try {
    localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // Storage unavailable: the setting just lasts until reload.
  }
};
