import React, { useRef, useEffect, useState, useCallback } from "react";
import { audioSynth } from "../utils/audioSynth";
import usePoseMatchingGame from "./games/usePoseMatchingGame";
import useSlowTraceGame from "./games/useSlowTraceGame";
import useKanjiWritingGame, { kanjiList, KANJI_GUIDE_FONT, KANJI_GUIDE_SCALE, KANJI_GUIDE_SLACK } from "./games/useKanjiWritingGame";
import useBalloonPopGame from "./games/useBalloonPopGame";
import useCatchDodgeGame from "./games/useCatchDodgeGame";
import useBalanceGame from "./games/useBalanceGame";
import useCommandGame from "./games/useCommandGame";
import {
  calculateAngle,
  drawBone,
  drawJoint,
  updateAndDrawParticles,
  updateAndDrawRipples,
} from "../utils/canvasDraw";
import {
  getKanjiLayout,
  getAirButtonRadius,
  AIR_BUTTON_HIT_SCALE,
  KANJI_OVERLAY_TOP,
  KANJI_OVERLAY_WIDTH,
} from "../utils/kanjiLayout";
import type { Particle, Ripple, Point2D, ThemeColors, Landmark } from "../types";
import type { PoseLandmarks } from "../utils/poseTracker";

// Canvas's ctx.font does NOT resolve CSS variables like var(--font-sans);
// an unparseable font string silently falls back to ~10px sans-serif. Use the
// literal stack shared with the kanji guide/mask for all canvas text.
const CANVAS_FONT = KANJI_GUIDE_FONT;

interface BodyCanvasProps {
  landmarks: PoseLandmarks | null;
  calibrated: boolean;
  setCalibrated: (val: boolean) => void;
  showTrails: boolean;
  theme: string;
  autoCalibMode: "full" | "upper";
  onResetTriggered: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraBackground: "calibration" | "always" | "never";
  gameMode: boolean;
  setGameMode: (val: boolean) => void;
  gameType: "pose" | "trace" | "kanji" | "balloon" | "catch" | "balance" | "command";
  setGameType: (val: "pose" | "trace" | "kanji" | "balloon" | "catch" | "balance" | "command") => void;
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

// Queue size for trails
const TRAIL_MAX_POINTS = 16;

export const BodyCanvas: React.FC<BodyCanvasProps> = ({
  landmarks,
  calibrated,
  setCalibrated,
  showTrails,
  theme,
  autoCalibMode,
  onResetTriggered,
  videoRef,
  cameraBackground,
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
  // Canvas size in CSS px, for placing the HTML overlays.
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  // Rendered height of the kanji text, which the kanji layout makes room for.
  const [kanjiTextHeight, setKanjiTextHeight] = useState(0);
  const kanjiTextHeightRef = useRef(0);
  const measureKanjiText = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const measure = () => {
      const height = el.getBoundingClientRect().height;
      kanjiTextHeightRef.current = height;
      setKanjiTextHeight(height);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);

  // Calibration State
  const calibrationProgressRef = useRef<number>(0);
  const calibrationTimerRef = useRef<number | null>(null);
  const isCalibratingRef = useRef<boolean>(false);
  const calibStartTimeRef = useRef<number>(0);

  // Gesture Reset State
  const resetProgressRef = useRef<number>(0);
  const resetTimerRef = useRef<number | null>(null);
  const isResettingRef = useRef<boolean>(false);
  const resetStartTimeRef = useRef<number>(0);

  // Joint Trails
  const leftWristTrail = useRef<Point2D[]>([]);
  const rightWristTrail = useRef<Point2D[]>([]);
  const leftAnkleTrail = useRef<Point2D[]>([]);
  const rightAnkleTrail = useRef<Point2D[]>([]);

  // Speed values for extremities
  const leftWristSpeed = useRef<number>(0);
  const rightWristSpeed = useRef<number>(0);
  const leftAnkleSpeed = useRef<number>(0);
  const rightAnkleSpeed = useRef<number>(0);

  // Interactive Visual Effects Arrays
  const ripplesRef = useRef<Ripple[]>([]);
  const particlesRef = useRef<Particle[]>([]);

  // Straight Joint Click Trigger States (prevent repeated play)
  const prevStraightRef = useRef({
    lElbow: false,
    rElbow: false,
    lKnee: false,
    rKnee: false,
  });

  // Game hooks integration
  const {
    currentPose,
    reset: resetPoseGame,
    updateAndDrawPoseGame
  } = usePoseMatchingGame({ autoCalibMode });

  const {
    reset: resetTraceGame,
    updateAndDrawTraceGame
  } = useSlowTraceGame({
    calibrated,
    gameMode,
    gameType,
    traceHand,
    tracePathType,
    setTracePathType,
    traceSpeed,
    setGameMode
  });

  const {
    kanjiState,
    triggerSuccess: triggerKanjiSuccess,
    clearCanvas: clearKanjiCanvas,
    updateAndDrawKanjiGame
  } = useKanjiWritingGame({
    calibrated,
    gameMode,
    gameType,
    kanjiHand,
    kanjiChar,
    kanjiBrushStyle,
    setKanjiChar
  });

  const { reset: resetBalloonGame, updateAndDrawBalloonGame } = useBalloonPopGame({
    calibrated,
    gameMode,
    gameType,
  });

  const { reset: resetCatchGame, updateAndDrawCatchGame } = useCatchDodgeGame({
    calibrated,
    gameMode,
    gameType,
  });

  const { reset: resetBalanceGame, updateAndDrawBalanceGame } = useBalanceGame({
    calibrated,
    gameMode,
    gameType,
  });

  const { reset: resetCommandGame, updateAndDrawCommandGame } = useCommandGame({
    calibrated,
    gameMode,
    gameType,
  });

  // Latest-ref mirrors for game callbacks/state consumed inside the once-created
  // 60fps render loop. The loop captures the FIRST closure of each hook return,
  // so reading them directly would freeze stale values. Reassigning these refs in
  // the component body every render lets the loop call the freshest closure.
  const updateAndDrawPoseGameRef = useRef(updateAndDrawPoseGame);
  const updateAndDrawTraceGameRef = useRef(updateAndDrawTraceGame);
  const updateAndDrawKanjiGameRef = useRef(updateAndDrawKanjiGame);
  const updateAndDrawBalloonGameRef = useRef(updateAndDrawBalloonGame);
  const updateAndDrawCatchGameRef = useRef(updateAndDrawCatchGame);
  const updateAndDrawBalanceGameRef = useRef(updateAndDrawBalanceGame);
  const updateAndDrawCommandGameRef = useRef(updateAndDrawCommandGame);
  const triggerKanjiSuccessRef = useRef(triggerKanjiSuccess);
  const kanjiStateMirrorRef = useRef(kanjiState);
  useEffect(() => {
    updateAndDrawPoseGameRef.current = updateAndDrawPoseGame;
    updateAndDrawTraceGameRef.current = updateAndDrawTraceGame;
    updateAndDrawKanjiGameRef.current = updateAndDrawKanjiGame;
    updateAndDrawBalloonGameRef.current = updateAndDrawBalloonGame;
    updateAndDrawCatchGameRef.current = updateAndDrawCatchGame;
    updateAndDrawBalanceGameRef.current = updateAndDrawBalanceGame;
    updateAndDrawCommandGameRef.current = updateAndDrawCommandGame;
    triggerKanjiSuccessRef.current = triggerKanjiSuccess;
    kanjiStateMirrorRef.current = kanjiState;
  }, [
    updateAndDrawPoseGame,
    updateAndDrawTraceGame,
    updateAndDrawKanjiGame,
    updateAndDrawBalloonGame,
    updateAndDrawCatchGame,
    updateAndDrawBalanceGame,
    updateAndDrawCommandGame,
    triggerKanjiSuccess,
    kanjiState,
  ]);

  const btnHoverProgressesRef = useRef<Record<string, number>>({
    pose: 0,
    trace: 0,
    kanji: 0,
    balloon: 0,
    catch: 0,
    balance: 0,
    command: 0,
    quit: 0,
    done: 0,
  });
  // Timestamp until which air-button hovering is ignored. Set when any button
  // fires, so a hand still lingering over the (now-changed) button layout can't
  // instantly re-trigger a different button — e.g. quitting a game and having
  // the centered menu button fire immediately. (ms epoch)
  const btnCooldownUntilRef = useRef<number>(0);
  // Set when "完" fires. Each hand listed here is ignored by the air buttons
  // until it has moved away, so a hand held there can't fire the next button.
  const doneHoldRef = useRef<{ x: number; y: number; hands: Set<"l" | "r"> } | null>(null);

  // Persistent smoothed joints array (for 33 landmarks)
  const smoothedJointsRef = useRef<Array<{ x: number; y: number; z: number; visibility: number } | null>>(
    Array(33).fill(null)
  );

  // Sync props and state into refs to avoid recreating the continuous 60fps render loop
  const landmarksRef = useRef(landmarks);
  const calibratedRef = useRef(calibrated);
  const showTrailsRef = useRef(showTrails);
  const themeRef = useRef(theme);
  const autoCalibModeRef = useRef(autoCalibMode);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const cameraBackgroundRef = useRef(cameraBackground);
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
  const colorsRef = useRef<{
    right: string;
    left: string;
    center: string;
    rightGlow: string;
    leftGlow: string;
    centerGlow: string;
    textSecondary: string;
  } | null>(null);

  const refreshThemeColors = () => {
    const style = getComputedStyle(document.body);
    colorsRef.current = {
      right: style.getPropertyValue("--color-right").trim() || "#00f0ff",
      left: style.getPropertyValue("--color-left").trim() || "#ff007f",
      center: style.getPropertyValue("--color-center").trim() || "#ffffff",
      rightGlow: style.getPropertyValue("--color-right-glow").trim() || "rgba(0, 240, 255, 0.4)",
      leftGlow: style.getPropertyValue("--color-left-glow").trim() || "rgba(255, 0, 127, 0.4)",
      centerGlow: style.getPropertyValue("--color-center-glow").trim() || "rgba(255, 255, 255, 0.3)",
      textSecondary: style.getPropertyValue("--text-secondary").trim() || "#9aa0c0",
    };
  };

  useEffect(() => {
    landmarksRef.current = landmarks;
    calibratedRef.current = calibrated;
    showTrailsRef.current = showTrails;
    themeRef.current = theme;
    autoCalibModeRef.current = autoCalibMode;
    videoElementRef.current = videoRef.current;
    cameraBackgroundRef.current = cameraBackground;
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
  }, [landmarks, calibrated, showTrails, theme, autoCalibMode, videoRef, cameraBackground, gameMode, setGameMode, gameType, setGameType, traceHand, tracePathType, traceSpeed, stretchHighlights, onResetTriggered, setCalibrated, kanjiChar, kanjiHand, setKanjiChar]);

  // Refresh cached theme colors whenever the theme changes
  useEffect(() => {
    refreshThemeColors();
  }, [theme]);

  // Track calibration toggle state
  const prevCalibrated = useRef<boolean>(calibrated);

  // Clear trails and visual effects helper
  const clearTrails = () => {
    leftWristTrail.current = [];
    rightWristTrail.current = [];
    leftAnkleTrail.current = [];
    rightAnkleTrail.current = [];
    ripplesRef.current = [];
    particlesRef.current = [];
    btnHoverProgressesRef.current = {
      pose: 0,
      trace: 0,
      kanji: 0,
      balloon: 0,
      catch: 0,
      balance: 0,
      command: 0,
      quit: 0,
      done: 0
    };
    doneHoldRef.current = null;
    resetPoseGame();
    resetTraceGame();
    clearKanjiCanvas();
    resetBalloonGame();
    resetCatchGame();
    resetBalanceGame();
    resetCommandGame();
  };

  // Canvas scaling and resizing
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = container.getBoundingClientRect();
      
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(dpr, dpr);
      }
      setViewport({ width: canvas.width / dpr, height: canvas.height / dpr });
    };

    window.addEventListener("resize", handleResize);
    handleResize(); // Initial call

    const timer = setTimeout(handleResize, 100);

    return () => {
      window.removeEventListener("resize", handleResize);
      clearTimeout(timer);
    };
  }, []);

  // Watch for calibration changes
  useEffect(() => {
    if (calibrated !== prevCalibrated.current) {
      if (!calibrated) {
        clearTrails();
      }
      prevCalibrated.current = calibrated;
    }
  }, [calibrated]);



  // Helper: Spawn fireworks particles on clear
  const triggerFireworks = (centerX: number, centerY: number, colors: ThemeColors) => {
    const particles = particlesRef.current;
    const palette = [colors.right, colors.left, "#ffffff", "#ffb700", "#00ffaa"];
    
    for (let i = 0; i < 40; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 8 + 3;
      particles.push({
        x: centerX,
        y: centerY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 1.0,
        size: Math.random() * 4 + 2,
        life: Math.random() * 0.02 + 0.015,
      });
    }
  };

  // Helper: Spawn sparkles for high-velocity joint trails
  const triggerTrailSparkles = (x: number, y: number, color: string, speed: number) => {
    const particles = particlesRef.current;
    const particleCount = Math.min(3, Math.floor(speed / 6));

    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = Math.random() * 2 + 1;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 0.5, // slight upward float
        color: color,
        alpha: 0.8,
        size: Math.random() * 2.5 + 1,
        life: 0.03, // quick fade
      });
    }
  };



  // Continuous 60 FPS render loop
  useEffect(() => {
    let animationFrameId: number;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }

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
        ctx.globalAlpha = 0.25;
        ctx.drawImage(videoElementRef.current, 0, 0, width, height);
        ctx.restore();
      }

      // Use cached theme color values (refreshed on theme change) instead of
      // calling getComputedStyle on every frame
      if (!colorsRef.current) {
        refreshThemeColors();
      }
      const colors = colorsRef.current!;

      // Draw grid background guidelines if not calibrated
      if (!calibratedRef.current) {
        drawCalibrationOverlay(ctx, width, height, colors);
      }

      const activeLandmarks = landmarksRef.current;

      if (!activeLandmarks || activeLandmarks.length === 0) {
        cancelCalibration();
        cancelReset();
        smoothedJointsRef.current.fill(null);
        animationFrameId = requestAnimationFrame(render);
        return;
      }

      const pose = activeLandmarks[0];

      // Update smoothed joints based on the new raw pose coordinates using lerp
      for (let i = 0; i < 33; i++) {
        const rawPt = pose[i];
        if (!rawPt) {
          smoothedJointsRef.current[i] = null;
          continue;
        }

        const targetX = (1.0 - rawPt.x) * width;
        const targetY = rawPt.y * height;
        const targetZ = rawPt.z;
        const targetVis = rawPt.visibility !== undefined ? rawPt.visibility : 1.0;

        if (!smoothedJointsRef.current[i]) {
          smoothedJointsRef.current[i] = { x: targetX, y: targetY, z: targetZ, visibility: targetVis };
        } else {
          const current = smoothedJointsRef.current[i]!;
          const lerpFactor = 0.25; // 25% smooth linear interpolation per frame
          current.x += (targetX - current.x) * lerpFactor;
          current.y += (targetY - current.y) * lerpFactor;
          current.z += (targetZ - current.z) * lerpFactor;
          current.visibility += (targetVis - current.visibility) * lerpFactor;
        }
      }

      // Check calibration & reset states
      handleCalibrationCheck(pose);
      handleResetCheck(pose);

      if (calibratedRef.current) {
        const jointRadius = height * 0.011;
        const boneWidth = height * 0.005;

        const getCanvasPoint = (index: number) => {
          const pt = smoothedJointsRef.current[index];
          if (!pt) return null;
          return {
            x: pt.x,
            y: pt.y,
            z: pt.z,
            visibility: pt.visibility,
          };
        };

        const joints = {
          nose: getCanvasPoint(0),
          lEye: getCanvasPoint(2),
          rEye: getCanvasPoint(5),
          lShoulder: getCanvasPoint(11),
          rShoulder: getCanvasPoint(12),
          lElbow: getCanvasPoint(13),
          rElbow: getCanvasPoint(14),
          lWrist: getCanvasPoint(15),
          rWrist: getCanvasPoint(16),
          lHip: getCanvasPoint(23),
          rHip: getCanvasPoint(24),
          lKnee: getCanvasPoint(25),
          rKnee: getCanvasPoint(26),
          lAnkle: getCanvasPoint(27),
          rAnkle: getCanvasPoint(28),
          lIndex: getCanvasPoint(19),
          rIndex: getCanvasPoint(20),
          lPinky: getCanvasPoint(17),
          rPinky: getCanvasPoint(18),
          lThumb: getCanvasPoint(21),
          rThumb: getCanvasPoint(22),
        };

        // Dynamic Comfort Reach Y-Coordinate Calculation
        let btnY = height * 0.14; // Default screen-relative fallback
        const lSh = joints.lShoulder;
        const rSh = joints.rShoulder;
        
        if (lSh && rSh && lSh.visibility > 0.5 && rSh.visibility > 0.5) {
          const yShoulder = (lSh.y + rSh.y) / 2;
          
          // Calculate average arm length from shoulder to elbow to wrist
          const lEl = joints.lElbow;
          const lWr = joints.lWrist;
          const rEl = joints.rElbow;
          const rWr = joints.rWrist;
          
          let armLength = 0;
          let armCount = 0;
          if (lEl && lWr && lEl.visibility > 0.5 && lWr.visibility > 0.5) {
            armLength += Math.hypot(lSh.x - lEl.x, lSh.y - lEl.y) +
                        Math.hypot(lEl.x - lWr.x, lEl.y - lWr.y);
            armCount++;
          }
          if (rEl && rWr && rEl.visibility > 0.5 && rWr.visibility > 0.5) {
            armLength += Math.hypot(rSh.x - rEl.x, rSh.y - rEl.y) +
                        Math.hypot(rEl.x - rWr.x, rEl.y - rWr.y);
            armCount++;
          }
          
          if (armCount > 0) {
            armLength /= armCount;
          } else {
            // Proxy arm length as 1.4 * shoulder width
            const shoulderWidth = Math.hypot(lSh.x - rSh.x, lSh.y - rSh.y);
            armLength = shoulderWidth * 1.4;
          }
          
          // Comfort reach Y zone: 0.75 * armLength above shoulders
          const calculatedY = yShoulder - armLength * 0.75;
          // Clamp btnY between height * 0.08 and height * 0.22 so they stay on screen
          btnY = Math.max(height * 0.08, Math.min(height * 0.22, calculatedY));
        }

        // Responsive dynamic sizing for Air Buttons (larger on PC due to user distance, scaled for tablet/mobile)
        // In kanji mode the layout also places the writing box, and may use
        // smaller buttons to fit short screens.
        const kanjiLayout = gameModeRef.current && gameTypeRef.current === "kanji"
          ? getKanjiLayout(width, height, kanjiTextHeightRef.current)
          : null;
        const btnRadius = kanjiLayout?.buttonRadius ?? getAirButtonRadius(width, height);

        const collisionRadius = btnRadius * AIR_BUTTON_HIT_SCALE;

        // Horizontal layout for air buttons: derive x positions from the button
        // radius (not a fixed width fraction) so buttons never overlap on narrow
        // or portrait screens. Positions are clamped to stay on-screen with a
        // one-radius margin on each edge.
        const btnCenterX = width / 2;
        const clampBtnX = (x: number) =>
          Math.max(btnRadius + 8, Math.min(width - btnRadius - 8, x));

        // In game mode the centered HTML title overlay (~top 76px, up to ~3 lines)
        // can collide with the air buttons when the comfort-reach Y pushes them to
        // the top. Keep the button top edge below ~150px while playing.
        if (gameModeRef.current) {
          const gameMinBtnY = btnRadius + 150;
          btnY = Math.min(Math.max(btnY, gameMinBtnY), height * 0.32);
        }

        // Pointer checking helpers (Index finger as primary, Wrist as fallback)
        const getHandPointer = (side: "l" | "r") => {
          const wrist = side === "l" ? joints.lWrist : joints.rWrist;
          const index = side === "l" ? joints.lIndex : joints.rIndex;
          return (index && index.visibility > 0.6) ? index : wrist;
        };

        const lPointer = getHandPointer("l");
        const rPointer = getHandPointer("r");

        // Switch Buttons Configuration (dynamic based on gameplay state).
        // Each button carries its own (x, y) so the menu can fan out radially
        // around the player's face instead of a single ever-widening row.
        const buttonsConfig: Array<{
          id: string; x: number; y: number; kanji: string; reading: string;
          isActive: boolean; action: () => void;
        }> = [];
        const clampBtnY = (y: number) =>
          Math.max(btnRadius + 8, Math.min(height - btnRadius - 8, y));
        if (!gameModeRef.current) {
          // Mode buttons arranged on an arc centered on the face (nose), so they
          // surround the child within easy reach and never run off the sides as
          // more games are added. Falls back to screen-center if no face yet.
          const menuButtons = [
            { id: "pose" as const, kanji: "形", reading: "ポーズあそび", type: "pose" as const },
            { id: "trace" as const, kanji: "道", reading: "イライラぼう", type: "trace" as const },
            { id: "kanji" as const, kanji: "書", reading: "かんじかき", type: "kanji" as const },
            { id: "balloon" as const, kanji: "風", reading: "ふうせんわり", type: "balloon" as const },
            { id: "catch" as const, kanji: "心", reading: "キャッチ", type: "catch" as const },
            { id: "balance" as const, kanji: "止", reading: "だるまさん", type: "balance" as const },
            { id: "command" as const, kanji: "令", reading: "しれいゲーム", type: "command" as const },
          ];
          const n = menuButtons.length;
          const faceX = joints.nose && joints.nose.visibility > 0.5 ? joints.nose.x : btnCenterX;
          const faceY = joints.nose && joints.nose.visibility > 0.5 ? joints.nose.y : height * 0.3;
          // Arc radius: comfortably outside the head, scaled to the screen.
          const ringR = Math.min(width, height) * 0.3;
          // Spread across the upper arc (above shoulder line) so buttons sit
          // around the head, left→right. -174°..-6° measured from +x axis
          // (28° between neighbors with 7 buttons).
          const a0 = (-174 * Math.PI) / 180;
          const a1 = (-6 * Math.PI) / 180;
          menuButtons.forEach((b, i) => {
            const t = n === 1 ? 0.5 : i / (n - 1);
            const ang = a0 + (a1 - a0) * t;
            const x = clampBtnX(faceX + Math.cos(ang) * ringR);
            const y = clampBtnY(faceY + Math.sin(ang) * ringR);
            buttonsConfig.push({
              id: b.id, x, y, kanji: b.kanji, reading: b.reading, isActive: false,
              action: () => {
                setGameModeRef.current(true);
                setGameTypeRef.current(b.type);
              }
            });
          });
        } else {
          // In-game: a single centered Quit button. Kanji mode instead places
          // Quit and Done around its writing box and text (see getKanjiLayout);
          // Quit keeps that spot while the success message is shown.
          const rowY = kanjiLayout ? kanjiLayout.clampButtonY(btnY) : btnY;
          buttonsConfig.push({
            id: "quit" as const,
            x: kanjiLayout ? clampBtnX(btnCenterX + kanjiLayout.buttonOffsetX) : btnCenterX,
            y: rowY,
            kanji: "戻",
            reading: "やめる",
            isActive: false,
            action: () => {
              setGameModeRef.current(false);
            }
          });

          // In Kanji game: also show Done button on the opposite side of center
          if (kanjiLayout && kanjiStateMirrorRef.current === "writing") {
            const doneX = clampBtnX(btnCenterX - kanjiLayout.buttonOffsetX);
            buttonsConfig.push({
              id: "done" as const,
              x: doneX,
              y: rowY,
              kanji: "完",
              reading: "できた！",
              isActive: false,
              action: () => {
                doneHoldRef.current = { x: doneX, y: rowY, hands: new Set(["l", "r"]) };
                triggerKanjiSuccessRef.current(width, height, colors, triggerFireworks);
              }
            });
          }
        }

        // Resolve hovers so each pointer activates only its single NEAREST
        // button within range. With the radial menu, neighboring hit-circles can
        // overlap; without this, one hand could sit inside two buttons and drive
        // both ("複数選択"). Map: button id -> the pointer hovering it.
        const hoveredBy: Record<string, { x: number; y: number }> = {};
        if (!(gameModeRef.current && gameTypeRef.current === "kanji")) {
          doneHoldRef.current = null;
        }
        const doneHold = doneHoldRef.current;
        const hands = [
          { side: "l" as const, ptr: lPointer, points: [joints.lIndex, joints.lWrist] },
          { side: "r" as const, ptr: rPointer, points: [joints.rIndex, joints.rWrist] },
        ];
        for (const { side, ptr, points } of hands) {
          if (!ptr || ptr.visibility <= 0.65) continue;
          if (doneHold?.hands.has(side)) {
            // Re-arm only when index AND wrist are outside the old "完" spot and
            // every shown button, so an index flicker (pointer falls back to
            // the wrist) doesn't count as letting go.
            const zones = [doneHold, ...buttonsConfig];
            const away = points.every((p) => !p || zones.every(
              (z) => Math.hypot(p.x - z.x, p.y - z.y) >= collisionRadius
            ));
            if (!away) continue;
            doneHold.hands.delete(side);
          }
          let nearest: { id: string; x: number; y: number } | null = null;
          let nearestDist = collisionRadius;
          for (const btn of buttonsConfig) {
            const d = Math.hypot(ptr.x - btn.x, ptr.y - btn.y);
            if (d < nearestDist) {
              nearestDist = d;
              nearest = btn;
            }
          }
          if (nearest) hoveredBy[nearest.id] = ptr;
        }

        // Update Button Progresses and Check Trigger Collisions.
        // During the post-trigger cooldown, drain all progress and ignore hovers
        // so a lingering hand doesn't immediately fire a freshly-shown button.
        const inBtnCooldown = Date.now() < btnCooldownUntilRef.current;
        buttonsConfig.forEach((btn) => {
          const hoverState = inBtnCooldown || !hoveredBy[btn.id]
            ? { hovered: false, pointer: null }
            : { hovered: true, pointer: hoveredBy[btn.id] };

          if (hoverState.hovered) {
            btnHoverProgressesRef.current[btn.id] = Math.min(100, btnHoverProgressesRef.current[btn.id] + 1.8);
            
            // Add sparkles feedback around the pointer
            const ptr = hoverState.pointer;
            if (ptr && Math.random() < 0.4) {
              particlesRef.current.push({
                x: ptr.x,
                y: ptr.y,
                vx: (Math.random() - 0.5) * 3,
                vy: (Math.random() - 0.5) * 3,
                color: "#ffb700",
                alpha: 0.9,
                size: Math.random() * 2.5 + 1.5,
                life: 0.04
              });
            }

            if (btnHoverProgressesRef.current[btn.id] >= 100) {
              audioSynth.playGoalAchieved();
              triggerFireworks(btn.x, btn.y, colors);
              btn.action();
              // Reset every button's progress and start a cooldown so the
              // changed layout doesn't re-fire under the still-hovering hand.
              Object.keys(btnHoverProgressesRef.current).forEach((k) => {
                btnHoverProgressesRef.current[k] = 0;
              });
              btnCooldownUntilRef.current = Date.now() + 1200;
            }
          } else {
            btnHoverProgressesRef.current[btn.id] = Math.max(0, btnHoverProgressesRef.current[btn.id] - 4);
          }
        });

        // Drawing helper for circular AR buttons
        const drawAirButton = (
          ctx: CanvasRenderingContext2D,
          bx: number,
          by: number,
          br: number,
          isActive: boolean,
          progress: number,
          kanji: string,
          reading: string,
          colors: ThemeColors
        ) => {
          ctx.save();

          const isHovered = progress > 0;
          const colorActive = "#ffb700";
          
          const ringColor = isHovered ? colorActive : (isActive ? colors.left : "rgba(255, 255, 255, 0.12)");
          const fillColor = isHovered ? "rgba(255, 183, 0, 0.12)" : (isActive ? "rgba(255, 0, 127, 0.22)" : "rgba(0, 0, 0, 0.2)");
          const textColor = isHovered ? colorActive : (isActive ? "#ffffff" : colors.right);
          
          // Outer ring
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, 2 * Math.PI);
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = isActive && !isHovered ? 4 : 2;
          if (!isActive && !isHovered) {
            ctx.setLineDash([4, 4]); // dashed ring for inactive buttons
          }
          ctx.shadowBlur = isHovered || isActive ? 12 : 0;
          ctx.shadowColor = isHovered ? "rgba(255, 183, 0, 0.5)" : (isActive ? colors.leftGlow : "transparent");
          ctx.stroke();
          ctx.setLineDash([]); // reset

          // Progress Arc
          if (progress > 0) {
            ctx.beginPath();
            ctx.arc(bx, by, br, -0.5 * Math.PI, (-0.5 + 2 * (progress / 100)) * Math.PI);
            ctx.strokeStyle = colorActive;
            ctx.lineWidth = 4.5;
            ctx.shadowBlur = 10;
            ctx.shadowColor = "rgba(255, 183, 0, 0.6)";
            ctx.stroke();
          }

          // Inner filled circle
          ctx.beginPath();
          ctx.arc(bx, by, br * 0.85, 0, 2 * Math.PI);
          ctx.fillStyle = fillColor;
          ctx.fill();

          // Labels rendering: a single large kanji with the hiragana
          // reading as small furigana underneath. 7-year-olds
          // can read the kanji, and the big glyph keeps visual load low.
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";

          // Dynamic responsive font sizes based on screen width
          let fSizeKanji = br * 0.7;
          let fSizeJa = br * 0.2;
          if (width < 768) {
            // Mobile: larger text ratio for small screens
            fSizeKanji = br * 0.78;
            fSizeJa = br * 0.24;
          } else if (width <= 1024) {
            // Tablet
            fSizeKanji = br * 0.74;
            fSizeJa = br * 0.22;
          }

          // Constrain label width so long readings (e.g. ポーズあそび)
          // can't spill outside the circle: maxWidth shrinks text only when needed.
          const labelMaxWidth = br * 1.5;

          ctx.font = `bold ${fSizeKanji}px ${CANVAS_FONT}`;
          ctx.fillStyle = textColor;
          ctx.fillText(kanji, bx, by - br * 0.12, labelMaxWidth);

          ctx.font = `bold ${fSizeJa}px ${CANVAS_FONT}`;
          ctx.fillStyle = isHovered ? colorActive : (isActive ? "#ffffff" : colors.textSecondary);
          ctx.fillText(reading, bx, by + br * 0.45, labelMaxWidth);

          ctx.restore();
        };

        // Draw the Air Buttons
        buttonsConfig.forEach((btn) => {
          drawAirButton(
            ctx,
            btn.x,
            btn.y,
            btnRadius,
            btn.isActive,
            btnHoverProgressesRef.current[btn.id],
            btn.kanji,
            btn.reading,
            colors
          );
        });

        // 1. Calculate Joint Angles
        const angles = {
          lElbow: calculateAngle(joints.lShoulder, joints.lElbow, joints.lWrist),
          rElbow: calculateAngle(joints.rShoulder, joints.rElbow, joints.rWrist),
          lKnee: calculateAngle(joints.lHip, joints.lKnee, joints.lAnkle),
          rKnee: calculateAngle(joints.rHip, joints.rKnee, joints.rAnkle),
        };

        // 2. Trigonometry Stretches Feedback (Ripples & Clicks)
        if (stretchHighlightsRef.current) {
          const checkStretch = (
            angle: number,
            jointPt: Landmark | null,
            sideKey: "lElbow" | "rElbow" | "lKnee" | "rKnee",
            color: string
          ) => {
            if (!jointPt || jointPt.visibility < 0.6) return;
            const isStraightNow = angle > 166;
            
            if (isStraightNow) {
              // Trigger ripple once on initial transition
              if (!prevStraightRef.current[sideKey]) {
                prevStraightRef.current[sideKey] = true;
                audioSynth.playJointClick(sideKey.startsWith("l") ? 680 : 880);
                
                // Spawn a neon ripple ring
                ripplesRef.current.push({
                  x: jointPt.x,
                  y: jointPt.y,
                  radius: jointRadius,
                  maxRadius: jointRadius * 4,
                  alpha: 0.8,
                  color: color,
                });
              }
            } else if (angle < 140) {
              // Add hysteresis window to prevent rapid clicking toggling
              prevStraightRef.current[sideKey] = false;
            }
          };

          checkStretch(angles.lElbow, joints.lElbow, "lElbow", colors.left);
          checkStretch(angles.rElbow, joints.rElbow, "rElbow", colors.right);
          
          if (autoCalibModeRef.current === "full") {
            checkStretch(angles.lKnee, joints.lKnee, "lKnee", colors.left);
            checkStretch(angles.rKnee, joints.rKnee, "rKnee", colors.right);
          }
        }

        // 3. Update Joint Trails (Speed Responsive)
        if (showTrailsRef.current) {
          updateTrailsWithSpeed(joints);
          drawTrails(ctx, colors, height);
        }

        // 4. Update and Render Ripples & Sparkle Particles
        updateAndDrawRipples(ctx, ripplesRef.current, height);
        updateAndDrawParticles(ctx, particlesRef.current);

        // Draw Kanji guide outline on the canvas background
        if (kanjiLayout) {
          const activeKanji = kanjiList.find(k => k.char === kanjiCharRef.current) || kanjiList[0];
          
          ctx.save();
          // The same box goes to the draw-trigger below, so the visible frame
          // and the hit-test stay in lock-step.
          const { cX, cY, boxSize, left, top } = kanjiLayout.box;

          // Draw school kanji-grid boundary
          ctx.fillStyle = "rgba(255, 255, 255, 0.02)";
          ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
          ctx.lineWidth = 2;
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.roundRect(left, top, boxSize, boxSize, 16);
          ctx.fill();
          ctx.stroke();

          // Draw grid crosshairs
          ctx.beginPath();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
          ctx.setLineDash([5, 5]);
          ctx.moveTo(cX - boxSize / 2, cY);
          ctx.lineTo(cX + boxSize / 2, cY);
          ctx.moveTo(cX, cY - boxSize / 2);
          ctx.lineTo(cX, cY + boxSize / 2);
          ctx.stroke();
          
          // Render character guide. Stroke it at the SAME width as the hit
          // mask (boxSize * KANJI_GUIDE_SLACK) so the visible line and the
          // drawable area are identical — drawing only ever happens where a
          // line is actually shown.
          ctx.font = `bold ${boxSize * KANJI_GUIDE_SCALE}px ${KANJI_GUIDE_FONT}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineJoin = "round";
          ctx.lineCap = "round";

          const brushColor = kanjiHandRef.current === "right" ? colors.right : colors.left;
          ctx.shadowBlur = 8;
          ctx.shadowColor = brushColor;
          ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
          ctx.lineWidth = boxSize * KANJI_GUIDE_SLACK;
          ctx.strokeText(activeKanji.char, cX, cY);

          // Thin bright core so the stroke center reads as the "ideal" path.
          ctx.shadowBlur = 0;
          ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
          ctx.fillText(activeKanji.char, cX, cY);
          ctx.restore();
        }

        // 5. Draw Skeleton Bones
        ctx.shadowBlur = 15;
        ctx.lineCap = "round";

        if (joints.lShoulder && joints.rShoulder && joints.lHip && joints.rHip) {
          const neckCenter = {
            x: (joints.lShoulder.x + joints.rShoulder.x) / 2,
            y: (joints.lShoulder.y + joints.rShoulder.y) / 2,
          };
          const pelvisCenter = {
            x: (joints.lHip.x + joints.rHip.x) / 2,
            y: (joints.lHip.y + joints.rHip.y) / 2,
          };

          // Draw center lines
          drawBone(ctx, neckCenter, pelvisCenter, colors.center, colors.centerGlow, boneWidth);
          drawBone(ctx, joints.lShoulder, joints.rShoulder, colors.center, colors.centerGlow, boneWidth);
          drawBone(ctx, joints.lHip, joints.rHip, colors.center, colors.centerGlow, boneWidth);
          if (joints.nose) {
            drawBone(ctx, joints.nose, neckCenter, colors.center, colors.centerGlow, boneWidth);
          }
        }

        // Draw Left Half (Magenta)
        const drawBoneWithHighlight = (p1: Landmark | null, p2: Landmark | null, angleCheck: boolean, color: string, glow: string) => {
          if (!p1 || !p2) return;
          const currentBoneWidth = angleCheck && stretchHighlightsRef.current ? boneWidth * 1.8 : boneWidth;
          const currentColor = angleCheck && stretchHighlightsRef.current ? "#ffffff" : color;
          const currentGlow = angleCheck && stretchHighlightsRef.current ? "rgba(255,255,255,0.8)" : glow;
          
          drawBone(ctx, p1, p2, currentColor, currentGlow, currentBoneWidth);
        };

        drawBoneWithHighlight(joints.lShoulder, joints.lElbow, angles.lElbow > 166, colors.left, colors.leftGlow);
        drawBoneWithHighlight(joints.lElbow, joints.lWrist, angles.lElbow > 166, colors.left, colors.leftGlow);
        if (joints.lShoulder && joints.lHip) drawBone(ctx, joints.lShoulder, joints.lHip, colors.left, colors.leftGlow, boneWidth * 0.7);
        drawBoneWithHighlight(joints.lHip, joints.lKnee, angles.lKnee > 166, colors.left, colors.leftGlow);
        drawBoneWithHighlight(joints.lKnee, joints.lAnkle, angles.lKnee > 166, colors.left, colors.leftGlow);

        // Draw Right Half (Cyan)
        drawBoneWithHighlight(joints.rShoulder, joints.rElbow, angles.rElbow > 166, colors.right, colors.rightGlow);
        drawBoneWithHighlight(joints.rElbow, joints.rWrist, angles.rElbow > 166, colors.right, colors.rightGlow);
        if (joints.rShoulder && joints.rHip) drawBone(ctx, joints.rShoulder, joints.rHip, colors.right, colors.rightGlow, boneWidth * 0.7);
        drawBoneWithHighlight(joints.rHip, joints.rKnee, angles.rKnee > 166, colors.right, colors.rightGlow);
        drawBoneWithHighlight(joints.rKnee, joints.rAnkle, angles.rKnee > 166, colors.right, colors.rightGlow);

        // Draw Joint Nodes
        if (joints.nose && joints.nose.visibility > 0.5) {
          drawJoint(ctx, joints.nose, colors.center, colors.centerGlow, jointRadius * 1.5);
        }

        // Draw left joints
        const leftJointItems = [
          { pt: joints.lShoulder, active: false },
          { pt: joints.lElbow, active: angles.lElbow > 166 },
          { pt: joints.lWrist, active: false },
          { pt: joints.lHip, active: false },
          { pt: joints.lKnee, active: angles.lKnee > 166 },
          { pt: joints.lAnkle, active: false },
        ];
        leftJointItems.forEach((item) => {
          if (item.pt && item.pt.visibility > 0.5) {
            const r = item.active && stretchHighlightsRef.current ? jointRadius * 1.5 : jointRadius;
            const col = item.active && stretchHighlightsRef.current ? "#ffffff" : colors.left;
            drawJoint(ctx, item.pt, col, colors.leftGlow, r);
          }
        });

        // Draw right joints
        const rightJointItems = [
          { pt: joints.rShoulder, active: false },
          { pt: joints.rElbow, active: angles.rElbow > 166 },
          { pt: joints.rWrist, active: false },
          { pt: joints.rHip, active: false },
          { pt: joints.rKnee, active: angles.rKnee > 166 },
          { pt: joints.rAnkle, active: false },
        ];
        rightJointItems.forEach((item) => {
          if (item.pt && item.pt.visibility > 0.5) {
            const r = item.active && stretchHighlightsRef.current ? jointRadius * 1.5 : jointRadius;
            const col = item.active && stretchHighlightsRef.current ? "#ffffff" : colors.right;
            drawJoint(ctx, item.pt, col, colors.rightGlow, r);
          }
        });

        // 6. Game Mode Overlay & Posture Checks
        if (gameModeRef.current) {
          if (gameTypeRef.current === "pose") {
            updateAndDrawPoseGameRef.current(ctx, joints, width, height, colors, jointRadius, triggerFireworks);
          } else if (gameTypeRef.current === "trace") {
            updateAndDrawTraceGameRef.current(ctx, joints, width, height, colors, particlesRef);
          } else if (kanjiLayout) {
            updateAndDrawKanjiGameRef.current(ctx, joints, width, height, colors, particlesRef, triggerFireworks, kanjiLayout);
          } else if (gameTypeRef.current === "balloon") {
            updateAndDrawBalloonGameRef.current(ctx, joints, width, height, colors, particlesRef, triggerFireworks);
          } else if (gameTypeRef.current === "catch") {
            updateAndDrawCatchGameRef.current(ctx, joints, width, height, colors, particlesRef, triggerFireworks);
          } else if (gameTypeRef.current === "balance") {
            updateAndDrawBalanceGameRef.current(ctx, joints, width, height, colors, particlesRef);
          } else if (gameTypeRef.current === "command") {
            updateAndDrawCommandGameRef.current(ctx, joints, width, height, colors, particlesRef, triggerFireworks);
          }
        }

        // Reset Gesture Ring
        if (isResettingRef.current && joints.nose) {
          drawResetRing(ctx, joints.nose, height, colors);
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      cancelCalibration();
      cancelReset();
    };
  }, []);



  // Update trail queues and calculate velocity values
  const updateTrailsWithSpeed = (joints: any) => {
    const now = Date.now();
    const updateJointTrail = (
      joint: any,
      trailRef: React.MutableRefObject<Point2D[]>,
      speedRef: React.MutableRefObject<number>
    ) => {
      if (joint && joint.visibility > 0.7) {
        const lastPt = trailRef.current[trailRef.current.length - 1];
        if (lastPt) {
          const dx = joint.x - lastPt.x;
          const dy = joint.y - lastPt.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          speedRef.current = distance; // pixels moved this frame
        } else {
          speedRef.current = 0;
        }

        trailRef.current.push({ x: joint.x, y: joint.y, time: now });
        if (trailRef.current.length > TRAIL_MAX_POINTS) {
          trailRef.current.shift();
        }
      } else {
        if (trailRef.current.length > 0) {
          trailRef.current.shift();
        }
        speedRef.current = 0;
      }
    };

    updateJointTrail(joints.lWrist, leftWristTrail, leftWristSpeed);
    updateJointTrail(joints.rWrist, rightWristTrail, rightWristSpeed);
    updateJointTrail(joints.lAnkle, leftAnkleTrail, leftAnkleSpeed);
    updateJointTrail(joints.rAnkle, rightAnkleTrail, rightAnkleSpeed);
  };

  // Draw extremity trails ribbons with velocity feedback
  const drawTrails = (ctx: CanvasRenderingContext2D, colors: ThemeColors, height: number) => {
    const drawSingleTrail = (trail: Point2D[], speed: number, color: string, glowColor: string) => {
      if (trail.length < 2) return;

      const isFast = speed > 10;
      // If moving quickly, blend the trail color with gold/white
      const ribbonColor = isFast ? "#ffffff" : color;
      const ribbonGlow = isFast ? "rgba(255, 255, 255, 0.7)" : glowColor;

      ctx.save();
      ctx.shadowBlur = isFast ? 18 : 10;
      ctx.shadowColor = ribbonGlow;

      // Draw trail particles
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const opacity = (i + 1) / trail.length;
        const size = (height * 0.007) * opacity * (isFast ? 1.4 : 1.0);

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, size, 0, 2 * Math.PI);
        ctx.fillStyle = ribbonColor;
        ctx.globalAlpha = opacity * 0.45;
        ctx.fill();

        // High speed sparks particles spawning along trails
        if (isFast && i === trail.length - 1) {
          triggerTrailSparkles(pt.x, pt.y, color, speed);
        }

        // Spiral secondary particle DNA tracer
        if (i > 0 && i % 3 === 0) {
          const angle = ((pt.time ?? 0) / 130) + (i * 0.5);
          const offset = size * (isFast ? 2.8 : 2.2);
          const spiralX = pt.x + Math.cos(angle) * offset;
          const spiralY = pt.y + Math.sin(angle) * offset;

          ctx.beginPath();
          ctx.arc(spiralX, spiralY, size * 0.35, 0, 2 * Math.PI);
          ctx.fillStyle = "#ffffff";
          ctx.globalAlpha = opacity * 0.6;
          ctx.fill();
        }
      }

      // Draw ribbon connecting line
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) {
        const xc = (trail[i].x + trail[i - 1].x) / 2;
        const yc = (trail[i].y + trail[i - 1].y) / 2;
        ctx.quadraticCurveTo(trail[i - 1].x, trail[i - 1].y, xc, yc);
      }
      ctx.lineWidth = height * (isFast ? 0.004 : 0.0025);
      ctx.strokeStyle = ribbonColor;
      ctx.globalAlpha = 0.5;
      ctx.stroke();

      ctx.restore();
    };

    drawSingleTrail(leftWristTrail.current, leftWristSpeed.current, colors.left, colors.leftGlow);
    drawSingleTrail(rightWristTrail.current, rightWristSpeed.current, colors.right, colors.rightGlow);
    drawSingleTrail(leftAnkleTrail.current, leftAnkleSpeed.current, colors.left, colors.leftGlow);
    drawSingleTrail(rightAnkleTrail.current, rightAnkleSpeed.current, colors.right, colors.rightGlow);
  };

  // Calibration state checkers
  const handleCalibrationCheck = (pose: any) => {
    if (calibratedRef.current) return;

    const requiredIndices = autoCalibModeRef.current === "full" 
      ? [11, 12, 23, 24, 25, 26, 27, 28] 
      : [11, 12, 23, 24];

    const allVisible = requiredIndices.every((idx) => {
      const pt = pose[idx];
      return pt && pt.visibility > 0.65;
    });

    if (allVisible) {
      if (!isCalibratingRef.current) {
        isCalibratingRef.current = true;
        calibStartTimeRef.current = Date.now();
        audioSynth.playCalibrationStart();
        
        if (calibrationTimerRef.current) clearInterval(calibrationTimerRef.current);
        
        calibrationTimerRef.current = window.setInterval(() => {
          const elapsed = Date.now() - calibStartTimeRef.current;
          const progress = Math.min(100, (elapsed / 3000) * 100);
          calibrationProgressRef.current = progress;

          if (elapsed >= 3000) {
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
  };

  const cancelCalibration = () => {
    if (isCalibratingRef.current) {
      isCalibratingRef.current = false;
      if (calibrationTimerRef.current) {
        clearInterval(calibrationTimerRef.current);
        calibrationTimerRef.current = null;
      }
      calibrationProgressRef.current = 0;
    }
  };

  // Reset Gesture checks
  const handleResetCheck = (pose: any) => {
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

    const isWristAboveHead = (wrist: any) => {
      return wrist && wrist.visibility > 0.65 && wrist.y < headTopY - 0.08;
    };

    const isResetGestureActive = isWristAboveHead(lWrist) && isWristAboveHead(rWrist);

    if (isResetGestureActive) {
      if (!isResettingRef.current) {
        isResettingRef.current = true;
        resetStartTimeRef.current = Date.now();

        if (resetTimerRef.current) clearInterval(resetTimerRef.current);
        
        resetTimerRef.current = window.setInterval(() => {
          const elapsed = Date.now() - resetStartTimeRef.current;
          const progress = Math.min(100, (elapsed / 1500) * 100);
          resetProgressRef.current = progress;

          if (elapsed >= 1500) {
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
  };

  const cancelReset = () => {
    if (isResettingRef.current) {
      isResettingRef.current = false;
      if (resetTimerRef.current) {
        clearInterval(resetTimerRef.current);
        resetTimerRef.current = null;
      }
      resetProgressRef.current = 0;
    }
  };

  // Outer calibration overlays
  const drawCalibrationOverlay = (ctx: CanvasRenderingContext2D, width: number, height: number, colors: ThemeColors) => {
    const isCalibActive = isCalibratingRef.current;
    
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isCalibActive ? "rgba(0, 240, 255, 0.2)" : "rgba(255, 255, 255, 0.08)";
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(30, 30, width - 60, height - 60);

    if (isCalibActive) {
      const centerX = width / 2;
      const centerY = height * 0.45;
      const radius = height * 0.12;

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
      ctx.strokeStyle = "rgba(0, 240, 255, 0.1)";
      ctx.lineWidth = height * 0.015;
      ctx.setLineDash([]);
      ctx.stroke();

      ctx.beginPath();
      const startAngle = -0.5 * Math.PI;
      const endAngle = startAngle + (2 * Math.PI * (calibrationProgressRef.current / 100));
      ctx.arc(centerX, centerY, radius, startAngle, endAngle);
      ctx.strokeStyle = colors.right;
      ctx.lineWidth = height * 0.01;
      ctx.shadowBlur = 15;
      ctx.shadowColor = colors.rightGlow;
      ctx.stroke();

      const countdownSec = Math.ceil(3 - (3 * (calibrationProgressRef.current / 100)));
      ctx.font = `bold ${height * 0.07}px ${CANVAS_FONT}`;
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowBlur = 8;
      ctx.shadowColor = "rgba(0, 240, 255, 0.4)";
      ctx.fillText(String(countdownSec), centerX, centerY);
    } else {
      const centerX = width / 2;
      const centerY = height * 0.45;
      const scale = height * 0.15;
      
      ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
      ctx.lineWidth = 3;
      ctx.setLineDash([]);
      
      ctx.beginPath();
      ctx.arc(centerX, centerY - scale * 0.35, scale * 0.2, 0, 2 * Math.PI);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(centerX - scale * 0.6, centerY + scale * 0.2);
      ctx.lineTo(centerX + scale * 0.6, centerY + scale * 0.2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(centerX - scale * 0.3, centerY + scale * 0.2);
      ctx.lineTo(centerX - scale * 0.3, centerY + scale * 0.8);
      ctx.moveTo(centerX + scale * 0.3, centerY + scale * 0.2);
      ctx.lineTo(centerX + scale * 0.3, centerY + scale * 0.8);
      ctx.stroke();
    }

    ctx.restore();
  };

  const drawResetRing = (ctx: CanvasRenderingContext2D, nose: Landmark, height: number, colors: ThemeColors) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(nose.x, nose.y, height * 0.05, 0, 2 * Math.PI);
    ctx.strokeStyle = "rgba(255, 0, 127, 0.15)";
    ctx.lineWidth = height * 0.008;
    ctx.stroke();

    ctx.beginPath();
    const startAngle = -0.5 * Math.PI;
    const endAngle = startAngle + (2 * Math.PI * (resetProgressRef.current / 100));
    ctx.arc(nose.x, nose.y, height * 0.05, startAngle, endAngle);
    ctx.strokeStyle = colors.left;
    ctx.lineWidth = height * 0.006;
    ctx.shadowBlur = 10;
    ctx.shadowColor = colors.leftGlow;
    ctx.stroke();

    ctx.font = `bold ${height * 0.015}px ${CANVAS_FONT}`;
    ctx.fillStyle = colors.left;
    ctx.textAlign = "center";
    ctx.fillText("RESETTING", nose.x, nose.y - height * 0.07);

    ctx.restore();
  };



  const kanjiLayout = calibrated && gameMode && gameType === "kanji"
    ? getKanjiLayout(viewport.width, viewport.height, kanjiTextHeight)
    : null;
  const kanjiBelow = kanjiLayout?.overlayBelow ?? false;

  return (
    <div
      className={kanjiLayout?.hideBanner ? "app-container hides-banner" : "app-container"}
      ref={containerRef}
    >
      {/* Dynamic Game Title Overlay inside Canvas viewport */}
      {calibrated && gameMode && gameType === "pose" && currentPose && (
        <div style={{
          position: "absolute",
          top: 76,
          left: "50%",
          transform: "translateX(-50%)",
          fontFamily: "var(--font-sans)",
          textAlign: "center",
          zIndex: 5,
          pointerEvents: "none"
        }}>
          <div style={{
            fontSize: 12,
            fontWeight: 700,
            color: "#ffb700",
            letterSpacing: 1.5,
            textTransform: "uppercase",
            marginBottom: 2
          }}>
            POSE MATCHING GAME
          </div>
          <div style={{
            fontSize: 22,
            fontWeight: 700,
            color: "#ffffff",
            textShadow: "0 0 10px rgba(255, 255, 255, 0.2)"
          }}>
            {currentPose.japaneseName}
          </div>
          <div style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            marginTop: 4
          }}>
            {currentPose.description}
          </div>
        </div>
      )}

      {/* Slow Trace Mode instruction overlay */}
      {calibrated && gameMode && gameType === "trace" && (
        <div style={{
          position: "absolute",
          top: 76,
          left: "50%",
          transform: "translateX(-50%)",
          fontFamily: "var(--font-sans)",
          textAlign: "center",
          zIndex: 5,
          pointerEvents: "none"
        }}>
          <div style={{
            fontSize: 12,
            fontWeight: 700,
            color: traceHand === "right" ? "var(--color-right)" : "var(--color-left)",
            letterSpacing: 1.5,
            textTransform: "uppercase",
            marginBottom: 2
          }}>
            SLOW TRACE GAME / イライラ棒
          </div>
          <div style={{
            fontSize: 22,
            fontWeight: 700,
            color: "#ffffff",
            textShadow: "0 0 10px rgba(255, 255, 255, 0.2)"
          }}>
            {tracePathType === "horizontal" && "まっすぐ線（よこ）"}
            {tracePathType === "vertical" && "まっすぐ線（たて）"}
            {tracePathType === "sine" && "なみの線"}
            {tracePathType === "circle" && "まるい線"}
          </div>
          <div style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            marginTop: 4
          }}>
            {traceHand === "right" ? "右手" : "左手"}で光の球をゆっくりおいかけてね！
          </div>
        </div>
      )}

      {/* AR Kanji Mode instruction and gesture status overlay */}
      {kanjiLayout && (
        <div ref={measureKanjiText} style={{
          position: "absolute",
          top: kanjiBelow ? kanjiLayout.overlayBelowTop : KANJI_OVERLAY_TOP,
          width: kanjiBelow ? "calc(100% - 16px)" : KANJI_OVERLAY_WIDTH,
          ...(kanjiBelow && {
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            alignItems: "center",
            columnGap: 10,
            rowGap: 2,
          }),
          left: "50%",
          transform: "translateX(-50%)",
          fontFamily: "var(--font-sans)",
          textAlign: "center",
          zIndex: 5,
          pointerEvents: "none"
        }}>
          <div style={{
            fontSize: 12,
            fontWeight: 700,
            color: kanjiHand === "right" ? "var(--color-right)" : "var(--color-left)",
            letterSpacing: 1.5,
            textTransform: "uppercase",
            marginBottom: 2,
            display: kanjiBelow ? "none" : undefined
          }}>
            AR KANJI WRITING / 空中漢字かきかた
          </div>
          <div style={{
            fontSize: kanjiBelow ? 26 : 40,
            fontWeight: 800,
            color: "#ffffff",
            textShadow: "0 0 14px rgba(255, 255, 255, 0.3)"
          }}>
            {(() => {
              const activeKanji = kanjiList.find(k => k.char === kanjiChar) || kanjiList[0];
              return `「${activeKanji.char}」 (${activeKanji.reading})`;
            })()}
          </div>
          <div style={{
            fontSize: 16,
            color: "var(--text-secondary)",
            marginTop: 6,
            // "contents" lets the three hints wrap alongside the kanji.
            display: kanjiBelow ? "contents" : "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 4
          }}>
            <div style={{ fontSize: kanjiBelow ? 14 : 18, fontWeight: 600 }}>
              {kanjiHand === "right" ? "右手" : "左手"}でなぞって描こう！
            </div>
            
            {/* Draw-trigger hint badge */}
            <div style={{
              marginTop: kanjiBelow ? 0 : 6,
              padding: "3px 10px",
              borderRadius: "12px",
              background: "rgba(255, 255, 255, 0.08)",
              border: "1px solid rgba(255, 255, 255, 0.1)",
              fontSize: 11,
              fontFamily: "var(--font-sans)",
              fontWeight: 600,
              color: "var(--text-secondary)",
              display: "flex",
              alignItems: "center",
              gap: 4
            }}>
              <span>✏️ お手本の線の上をなぞると描けるよ</span>
            </div>
            
            <div style={{ fontSize: 10, color: "rgba(255, 255, 255, 0.3)", marginTop: kanjiBelow ? 0 : 4 }}>
              両手を近づけて「パン！」とたたくと、かいた線を消せるよ（かきなおし） 👏
            </div>
          </div>
        </div>
      )}
      <canvas className="render-canvas" ref={canvasRef} />
    </div>
  );
};
export default BodyCanvas;
