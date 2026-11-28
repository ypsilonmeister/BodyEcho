import { useCallback, useRef } from "react";
import { audioSynth } from "../utils/audioSynth";
import { drawResetRing as drawRing } from "../utils/overlayDraw";
import type { Landmark, ThemeColors } from "../types";

const RESET_HOLD_MS = 1500;

interface PoseLandmarkLike {
  y: number;
  visibility?: number;
}

interface UseResetGestureOptions {
  calibratedRef: React.RefObject<boolean>;
  gameModeRef: React.RefObject<boolean>;
  onResetTriggeredRef: React.RefObject<() => void>;
  setCalibratedRef: React.RefObject<(val: boolean) => void>;
}

/**
 * "Banzai" reset: both wrists above the head for 1.5 s resets calibration.
 * Disabled while a game is active. The returned callbacks are stable, for use
 * from the once-created render loop.
 */
export const useResetGesture = ({
  calibratedRef,
  gameModeRef,
  onResetTriggeredRef,
  setCalibratedRef,
}: UseResetGestureOptions) => {
  const resetProgressRef = useRef<number>(0);
  const resetTimerRef = useRef<number | null>(null);
  const isResettingRef = useRef<boolean>(false);
  const resetStartTimeRef = useRef<number>(0);

  const cancelReset = useCallback(() => {
    if (isResettingRef.current) {
      isResettingRef.current = false;
      if (resetTimerRef.current) {
        clearInterval(resetTimerRef.current);
        resetTimerRef.current = null;
      }
      resetProgressRef.current = 0;
    }
  }, []);

  const checkResetGesture = useCallback((pose: ArrayLike<PoseLandmarkLike | undefined>) => {
    if (!calibratedRef.current) return;

    // Disable the banzai/Y-pose reset while a game is active: games have their
    // own quit button, and raising both arms collides with poses like STAR.
    if (gameModeRef.current) {
      cancelReset();
      return;
    }

    const lWrist = pose[15];
    const rWrist = pose[16];
    const nose = pose[0];
    const lEye = pose[2];
    const rEye = pose[5];

    const headTopY = nose && lEye && rEye
      ? Math.min(nose.y, lEye.y, rEye.y)
      : 0.2;

    const isWristAboveHead = (wrist: PoseLandmarkLike | undefined) => {
      return wrist && wrist.visibility! > 0.65 && wrist.y < headTopY - 0.08;
    };

    const isResetGestureActive = isWristAboveHead(lWrist) && isWristAboveHead(rWrist);

    if (isResetGestureActive) {
      if (!isResettingRef.current) {
        isResettingRef.current = true;
        resetStartTimeRef.current = Date.now();

        if (resetTimerRef.current) clearInterval(resetTimerRef.current);

        resetTimerRef.current = window.setInterval(() => {
          const elapsed = Date.now() - resetStartTimeRef.current;
          const progress = Math.min(100, (elapsed / RESET_HOLD_MS) * 100);
          resetProgressRef.current = progress;

          if (elapsed >= RESET_HOLD_MS) {
            clearInterval(resetTimerRef.current!);
            resetTimerRef.current = null;
            isResettingRef.current = false;
            resetProgressRef.current = 0;

            audioSynth.playReset();
            onResetTriggeredRef.current();
            setCalibratedRef.current(false);
          }
        }, 50);
      }
    } else {
      cancelReset();
    }
  }, [calibratedRef, gameModeRef, onResetTriggeredRef, setCalibratedRef, cancelReset]);

  /** Draws the progress ring around the nose while the gesture is held. */
  const drawResetRing = useCallback((
    ctx: CanvasRenderingContext2D,
    nose: Landmark,
    height: number,
    colors: ThemeColors
  ) => {
    if (!isResettingRef.current) return;
    drawRing(ctx, nose, height, colors, resetProgressRef.current);
  }, []);

  return { checkResetGesture, cancelReset, drawResetRing };
};

export default useResetGesture;
