import { useCallback, useRef } from "react";
import { audioSynth } from "../utils/audioSynth";
import { drawCalibrationOverlay as drawOverlay } from "../utils/overlayDraw";
import type { ThemeColors } from "../types";

// Landmarks that must stay visible for calibration, per mode.
const FULL_BODY_INDICES = [11, 12, 23, 24, 25, 26, 27, 28]; // shoulders, hips, knees, ankles
const UPPER_BODY_INDICES = [11, 12, 23, 24]; // shoulders, hips
const CALIBRATION_MS = 3000;

interface PoseLandmarkLike {
  visibility?: number;
}

interface UseCalibrationOptions {
  calibratedRef: React.RefObject<boolean>;
  autoCalibModeRef: React.RefObject<"full" | "upper">;
  setCalibratedRef: React.RefObject<(val: boolean) => void>;
}

/**
 * Hands-free calibration: the required landmarks (visibility > 0.65) must
 * stay in frame for 3 s. The returned callbacks are stable, for use from the
 * once-created render loop.
 */
export const useCalibration = ({
  calibratedRef,
  autoCalibModeRef,
  setCalibratedRef,
}: UseCalibrationOptions) => {
  const calibrationProgressRef = useRef<number>(0);
  const calibrationTimerRef = useRef<number | null>(null);
  const isCalibratingRef = useRef<boolean>(false);
  const calibStartTimeRef = useRef<number>(0);

  const cancelCalibration = useCallback(() => {
    if (isCalibratingRef.current) {
      isCalibratingRef.current = false;
      if (calibrationTimerRef.current) {
        clearInterval(calibrationTimerRef.current);
        calibrationTimerRef.current = null;
      }
      calibrationProgressRef.current = 0;
    }
  }, []);

  const checkCalibration = useCallback((pose: ArrayLike<PoseLandmarkLike | undefined>) => {
    if (calibratedRef.current) return;

    const requiredIndices = autoCalibModeRef.current === "full"
      ? FULL_BODY_INDICES
      : UPPER_BODY_INDICES;

    const allVisible = requiredIndices.every((idx) => {
      const pt = pose[idx];
      return pt && pt.visibility! > 0.65;
    });

    if (allVisible) {
      if (!isCalibratingRef.current) {
        isCalibratingRef.current = true;
        calibStartTimeRef.current = Date.now();
        audioSynth.playCalibrationStart();

        if (calibrationTimerRef.current) clearInterval(calibrationTimerRef.current);

        calibrationTimerRef.current = window.setInterval(() => {
          const elapsed = Date.now() - calibStartTimeRef.current;
          const progress = Math.min(100, (elapsed / CALIBRATION_MS) * 100);
          calibrationProgressRef.current = progress;

          if (elapsed >= CALIBRATION_MS) {
            clearInterval(calibrationTimerRef.current!);
            calibrationTimerRef.current = null;
            isCalibratingRef.current = false;
            calibrationProgressRef.current = 0;
            setCalibratedRef.current(true);
            audioSynth.playCalibrationSuccess();
          }
        }, 50);
      }
    } else {
      cancelCalibration();
    }
  }, [calibratedRef, autoCalibModeRef, setCalibratedRef, cancelCalibration]);

  const drawCalibrationOverlay = useCallback((
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    colors: ThemeColors
  ) => {
    drawOverlay(ctx, width, height, colors, isCalibratingRef.current, calibrationProgressRef.current);
  }, []);

  return { checkCalibration, cancelCalibration, drawCalibrationOverlay };
};

export default useCalibration;
