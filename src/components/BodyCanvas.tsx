import React, { useRef, useEffect, useCallback } from "react";
import useGames from "./games/useGames";
import { kanjiList } from "./games/useKanjiWritingGame";
import { KanjiGameOverlay, PoseGameOverlay, TraceGameOverlay } from "./GameOverlays";
import useAirButtons from "../hooks/useAirButtons";
import useCalibration from "../hooks/useCalibration";
import useCanvasResize from "../hooks/useCanvasResize";
import useMeasuredHeight from "../hooks/useMeasuredHeight";
import useResetGesture from "../hooks/useResetGesture";
import { createSmoothedJoints, getBodyJoints, updateSmoothedJoints } from "../utils/bodyJoints";
import { updateAndDrawParticles, updateAndDrawRipples } from "../utils/canvasDraw";
import { rotateLandmarks180 } from "../utils/cameraRotation";
import { createFrameLimiter } from "../utils/frameLimiter";
import { createJointTrails, drawJointTrails, updateJointTrails } from "../utils/jointTrails";
import { getKanjiLayout, getAirButtonRadius } from "../utils/kanjiLayout";
import { drawKanjiGuide } from "../utils/overlayDraw";
import { spawnFireworks, spawnTrailSparkles } from "../utils/particleEffects";
import {
  createStraightState,
  drawSkeleton,
  getJointAngles,
  updateStretchFeedback,
} from "../utils/skeletonDraw";
import { readThemeColors } from "../utils/themeColors";
import type { GameType, Particle, Ripple, ThemeColors } from "../types";
import type { PoseLandmarks } from "../utils/poseTracker";

interface BodyCanvasProps {
  // Latest raw pose. A ref, so that a new pose does not re-render React.
  landmarksRef: React.RefObject<PoseLandmarks | null>;
  calibrated: boolean;
  setCalibrated: (val: boolean) => void;
  showTrails: boolean;
  theme: string;
  autoCalibMode: "full" | "upper";
  onResetTriggered: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraBackground: "calibration" | "always" | "never";
  // Rotates both the landmarks and the camera video by 180°.
  rotate180: boolean;
  gameMode: boolean;
  setGameMode: (val: boolean) => void;
  gameType: GameType;
  setGameType: (val: GameType) => void;
  traceHand: "left" | "right";
  tracePathType: "horizontal" | "vertical" | "sine" | "circle";
  setTracePathType: (val: "horizontal" | "vertical" | "sine" | "circle") => void;
  traceSpeed: "slow" | "medium" | "fast";
  stretchHighlights: boolean;
  kanjiHand: "left" | "right";
  kanjiChar: string;
  setKanjiChar: (val: string) => void;
  kanjiBrushStyle: "neon" | "flame" | "rainbow";
}

/**
 * The mirror canvas: owns the once-created 60 fps render loop and composes
 * the per-frame pieces (camera background, calibration, air buttons, skeleton,
 * trails, effects, kanji guide, the active game, reset gesture) plus the HTML
 * game overlays.
 */
export const BodyCanvas: React.FC<BodyCanvasProps> = ({
  landmarksRef,
  calibrated,
  setCalibrated,
  showTrails,
  theme,
  autoCalibMode,
  onResetTriggered,
  videoRef,
  cameraBackground,
  rotate180,
  gameMode,
  setGameMode,
  gameType,
  setGameType,
  traceHand,
  tracePathType,
  setTracePathType,
  traceSpeed,
  stretchHighlights,
  kanjiHand,
  kanjiChar,
  setKanjiChar,
  kanjiBrushStyle,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  // Rendered height of the kanji text, which the kanji layout makes room for.
  const {
    height: kanjiTextHeight,
    heightRef: kanjiTextHeightRef,
    measureRef: measureKanjiText,
  } = useMeasuredHeight();

  // Transient visual state (refs, not React state): trails, effects, the
  // straight-limb click state and the smoothed joints.
  const trailsRef = useRef(createJointTrails());
  const ripplesRef = useRef<Ripple[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const prevStraightRef = useRef(createStraightState());
  const smoothedJointsRef = useRef(createSmoothedJoints());

  // Game hooks integration
  const {
    currentPose,
    resetAllGames,
    isKanjiWriting,
    completeKanji,
    updateAndDrawActiveGame,
  } = useGames({
    calibrated,
    gameMode,
    setGameMode,
    gameType,
    autoCalibMode,
    traceHand,
    tracePathType,
    setTracePathType,
    traceSpeed,
    kanjiHand,
    kanjiChar,
    setKanjiChar,
    kanjiBrushStyle,
  });

  // Sync props and state into refs to avoid recreating the continuous 60fps render loop
  const calibratedRef = useRef(calibrated);
  const showTrailsRef = useRef(showTrails);
  const themeRef = useRef(theme);
  const autoCalibModeRef = useRef(autoCalibMode);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const cameraBackgroundRef = useRef(cameraBackground);
  const rotate180Ref = useRef(rotate180);
  const gameModeRef = useRef(gameMode);
  const setGameModeRef = useRef(setGameMode);
  const gameTypeRef = useRef(gameType);
  const setGameTypeRef = useRef(setGameType);
  const traceHandRef = useRef(traceHand);
  const tracePathTypeRef = useRef(tracePathType);
  const traceSpeedRef = useRef(traceSpeed);
  const stretchHighlightsRef = useRef(stretchHighlights);
  const onResetTriggeredRef = useRef(onResetTriggered);
  const setCalibratedRef = useRef(setCalibrated);
  const kanjiCharRef = useRef(kanjiChar);
  const kanjiHandRef = useRef(kanjiHand);
  const setKanjiCharRef = useRef(setKanjiChar);

  // Cached theme color values, refreshed only when the theme changes (avoids
  // calling getComputedStyle every frame inside the 60fps render loop)
  const colorsRef = useRef<ThemeColors | null>(null);

  useEffect(() => {
    calibratedRef.current = calibrated;
    showTrailsRef.current = showTrails;
    themeRef.current = theme;
    autoCalibModeRef.current = autoCalibMode;
    videoElementRef.current = videoRef.current;
    cameraBackgroundRef.current = cameraBackground;
    if (rotate180Ref.current !== rotate180) {
      // Don't lerp or draw trails from the old orientation to the new one.
      smoothedJointsRef.current.fill(null);
      trailsRef.current = createJointTrails();
      rotate180Ref.current = rotate180;
    }
    gameModeRef.current = gameMode;
    setGameModeRef.current = setGameMode;
    gameTypeRef.current = gameType;
    setGameTypeRef.current = setGameType;
    traceHandRef.current = traceHand;
    tracePathTypeRef.current = tracePathType;
    traceSpeedRef.current = traceSpeed;
    stretchHighlightsRef.current = stretchHighlights;
    onResetTriggeredRef.current = onResetTriggered;
    setCalibratedRef.current = setCalibrated;
    kanjiCharRef.current = kanjiChar;
    kanjiHandRef.current = kanjiHand;
    setKanjiCharRef.current = setKanjiChar;
  }, [calibrated, showTrails, theme, autoCalibMode, videoRef, cameraBackground, rotate180, gameMode, setGameMode, gameType, setGameType, traceHand, tracePathType, traceSpeed, stretchHighlights, onResetTriggered, setCalibrated, kanjiChar, kanjiHand, setKanjiChar]);

  // Refresh cached theme colors whenever the theme changes
  useEffect(() => {
    colorsRef.current = readThemeColors();
  }, [theme]);

  // Hands-free calibration, reset gesture and air buttons (state in refs;
  // the returned callbacks are stable for the render loop).
  const { checkCalibration, cancelCalibration, drawCalibrationOverlay } = useCalibration({
    calibratedRef,
    autoCalibModeRef,
    setCalibratedRef,
  });
  const { checkResetGesture, cancelReset, drawResetRing } = useResetGesture({
    calibratedRef,
    gameModeRef,
    onResetTriggeredRef,
    setCalibratedRef,
  });
  const { resetAirButtons, updateAndDrawAirButtons } = useAirButtons({
    gameModeRef,
    gameTypeRef,
    setGameModeRef,
    setGameTypeRef,
    particlesRef,
  });

  // Track calibration toggle state
  const prevCalibrated = useRef<boolean>(calibrated);

  // Canvas scaling and resizing
  const viewport = useCanvasResize(canvasRef, containerRef);

  // Watch for calibration changes: losing calibration clears trails, visual
  // effects, air-button state and every game. Runs after every render
  // (resetAllGames is recreated each time, as the game hooks' resets are), but
  // only acts when `calibrated` actually changed.
  useEffect(() => {
    if (calibrated !== prevCalibrated.current) {
      if (!calibrated) {
        trailsRef.current = createJointTrails();
        ripplesRef.current = [];
        particlesRef.current = [];
        resetAirButtons();
        resetAllGames();
      }
      prevCalibrated.current = calibrated;
    }
  }, [calibrated, resetAirButtons, resetAllGames]);

  // Helper: Spawn fireworks particles on clear
  const triggerFireworks = useCallback((centerX: number, centerY: number, colors: ThemeColors) => {
    spawnFireworks(particlesRef.current, centerX, centerY, colors);
  }, []);

  // Helper: Spawn sparkles for high-velocity joint trails
  const triggerTrailSparkles = useCallback((x: number, y: number, color: string, speed: number) => {
    spawnTrailSparkles(particlesRef.current, x, y, color, speed);
  }, []);

  // Continuous render loop, capped at 60 FPS. Created once: every dependency below is a
  // stable callback, and props are read through the refs synced above.
  useEffect(() => {
    let animationFrameId: number;
    const isFrameDue = createFrameLimiter();
    // Rotated copy of the latest pose, rebuilt only when the pose changes.
    let rotatedFrom: PoseLandmarks | null = null;
    let rotated: PoseLandmarks | null = null;

    const drawFrame = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const width = canvas.width / (window.devicePixelRatio || 1);
      const height = canvas.height / (window.devicePixelRatio || 1);

      // Clear canvas background
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "rgba(0, 0, 0, 0)";
      ctx.fillRect(0, 0, width, height);

      // Render camera feed as background if requested
      const shouldShowCamera = cameraBackgroundRef.current === "always" ||
        (!calibratedRef.current && cameraBackgroundRef.current === "calibration");
      if (shouldShowCamera && videoElementRef.current && videoElementRef.current.readyState >= 2) {
        ctx.save();
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
        if (rotate180Ref.current) {
          ctx.translate(width, height);
          ctx.scale(-1, -1);
        }
        ctx.globalAlpha = 0.25;
        ctx.drawImage(videoElementRef.current, 0, 0, width, height);
        ctx.restore();
      }

      // Use cached theme color values (refreshed on theme change) instead of
      // calling getComputedStyle on every frame
      if (!colorsRef.current) {
        colorsRef.current = readThemeColors();
      }
      const colors = colorsRef.current;

      // Draw grid background guidelines if not calibrated
      if (!calibratedRef.current) {
        drawCalibrationOverlay(ctx, width, height, colors);
      }

      let activeLandmarks = landmarksRef.current;
      if (rotate180Ref.current && activeLandmarks) {
        if (activeLandmarks !== rotatedFrom) {
          rotatedFrom = activeLandmarks;
          rotated = rotateLandmarks180(activeLandmarks);
        }
        activeLandmarks = rotated;
      }

      if (!activeLandmarks || activeLandmarks.length === 0) {
        cancelCalibration();
        cancelReset();
        smoothedJointsRef.current.fill(null);
        return;
      }

      const pose = activeLandmarks[0];

      // Update smoothed joints based on the new raw pose coordinates using lerp
      updateSmoothedJoints(smoothedJointsRef.current, pose, width, height);

      // Check calibration & reset states
      checkCalibration(pose);
      checkResetGesture(pose);

      if (calibratedRef.current) {
        const jointRadius = height * 0.011;
        const boneWidth = height * 0.005;
        const joints = getBodyJoints(smoothedJointsRef.current);

        // Responsive dynamic sizing for Air Buttons (larger on PC due to user distance, scaled for tablet/mobile)
        // In kanji mode the layout also places the writing box, and may use
        // smaller buttons to fit short screens.
        const kanjiLayout = gameModeRef.current && gameTypeRef.current === "kanji"
          ? getKanjiLayout(width, height, kanjiTextHeightRef.current)
          : null;
        const btnRadius = kanjiLayout?.buttonRadius ?? getAirButtonRadius(width, height);

        // AR air buttons: layout, hover progress, trigger and drawing
        updateAndDrawAirButtons({
          ctx,
          joints,
          width,
          height,
          colors,
          btnRadius,
          kanjiLayout,
          kanjiWriting: isKanjiWriting(),
          triggerFireworks,
          onKanjiDone: () => completeKanji(width, height, colors, triggerFireworks),
        });

        // 1. Calculate Joint Angles
        const angles = getJointAngles(joints);

        // 2. Trigonometry Stretches Feedback (Ripples & Clicks)
        if (stretchHighlightsRef.current) {
          updateStretchFeedback(
            prevStraightRef.current,
            ripplesRef.current,
            angles,
            joints,
            colors,
            jointRadius,
            autoCalibModeRef.current === "full"
          );
        }

        // 3. Update Joint Trails (Speed Responsive)
        if (showTrailsRef.current) {
          updateJointTrails(trailsRef.current, joints);
          drawJointTrails(ctx, trailsRef.current, colors, height, triggerTrailSparkles);
        }

        // 4. Update and Render Ripples & Sparkle Particles
        updateAndDrawRipples(ctx, ripplesRef.current, height);
        updateAndDrawParticles(ctx, particlesRef.current);

        // Draw Kanji guide outline on the canvas background. The same box
        // goes to the kanji game below, so the visible frame and the
        // hit-test stay in lock-step.
        if (kanjiLayout) {
          const activeKanji = kanjiList.find(k => k.char === kanjiCharRef.current) || kanjiList[0];
          const brushColor = kanjiHandRef.current === "right" ? colors.right : colors.left;
          drawKanjiGuide(ctx, kanjiLayout.box, activeKanji.char, brushColor);
        }

        // 5. Draw Skeleton Bones & Joints
        drawSkeleton(ctx, joints, angles, colors, boneWidth, jointRadius, stretchHighlightsRef.current);

        // 6. Game Mode Overlay & Posture Checks
        if (gameModeRef.current) {
          updateAndDrawActiveGame(gameTypeRef.current, {
            ctx,
            joints,
            width,
            height,
            colors,
            jointRadius,
            particlesRef,
            triggerFireworks,
            kanjiLayout,
          });
        }

        // Reset Gesture Ring (drawn only while the gesture is held)
        if (joints.nose) {
          drawResetRing(ctx, joints.nose, height, colors);
        }
      }
    };

    const tick = (now: number) => {
      animationFrameId = requestAnimationFrame(tick);
      if (isFrameDue(now)) drawFrame();
    };
    animationFrameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animationFrameId);
      cancelCalibration();
      cancelReset();
    };
  }, [
    landmarksRef,
    checkCalibration,
    cancelCalibration,
    drawCalibrationOverlay,
    checkResetGesture,
    cancelReset,
    drawResetRing,
    updateAndDrawAirButtons,
    isKanjiWriting,
    completeKanji,
    updateAndDrawActiveGame,
    triggerFireworks,
    triggerTrailSparkles,
    kanjiTextHeightRef,
  ]);

  const kanjiLayout = calibrated && gameMode && gameType === "kanji"
    ? getKanjiLayout(viewport.width, viewport.height, kanjiTextHeight)
    : null;

  return (
    <div
      className={kanjiLayout?.hideBanner ? "app-container hides-banner" : "app-container"}
      ref={containerRef}
    >
      {/* Dynamic Game Title Overlay inside Canvas viewport */}
      {calibrated && gameMode && gameType === "pose" && currentPose && (
        <PoseGameOverlay pose={currentPose} />
      )}

      {/* Slow Trace Mode instruction overlay */}
      {calibrated && gameMode && gameType === "trace" && (
        <TraceGameOverlay traceHand={traceHand} tracePathType={tracePathType} />
      )}

      {/* AR Kanji Mode instruction and gesture status overlay */}
      {kanjiLayout && (
        <KanjiGameOverlay
          layout={kanjiLayout}
          kanjiHand={kanjiHand}
          kanjiChar={kanjiChar}
          measureRef={measureKanjiText}
        />
      )}
      <canvas className="render-canvas" ref={canvasRef} />
    </div>
  );
};
export default BodyCanvas;
