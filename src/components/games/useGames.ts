import { useCallback, useEffect, useRef } from "react";
import usePoseMatchingGame from "./usePoseMatchingGame";
import useSlowTraceGame from "./useSlowTraceGame";
import useKanjiWritingGame from "./useKanjiWritingGame";
import useBalloonPopGame from "./useBalloonPopGame";
import useCatchDodgeGame from "./useCatchDodgeGame";
import useBalanceGame from "./useBalanceGame";
import useCommandGame from "./useCommandGame";
import type { BodyJoints } from "../../utils/bodyJoints";
import type { KanjiLayout } from "../../utils/airButtons";
import type { GameType, Particle, ThemeColors } from "../../types";

interface UseGamesOptions {
  calibrated: boolean;
  gameMode: boolean;
  setGameMode: (val: boolean) => void;
  gameType: GameType;
  autoCalibMode: "full" | "upper";
  traceHand: "left" | "right";
  tracePathType: "horizontal" | "vertical" | "sine" | "circle";
  setTracePathType: (val: "horizontal" | "vertical" | "sine" | "circle") => void;
  traceSpeed: "slow" | "medium" | "fast";
  kanjiHand: "left" | "right";
  kanjiChar: string;
  setKanjiChar: (val: string) => void;
  kanjiBrushStyle: "neon" | "flame" | "rainbow";
}

export type TriggerFireworks = (centerX: number, centerY: number, colors: ThemeColors) => void;

export interface GameFrame {
  ctx: CanvasRenderingContext2D;
  joints: BodyJoints;
  width: number;
  height: number;
  colors: ThemeColors;
  jointRadius: number;
  particlesRef: React.RefObject<Particle[]>;
  triggerFireworks: TriggerFireworks;
  // Non-null only in kanji mode.
  kanjiLayout: KanjiLayout | null;
}

/**
 * Runs all seven game hooks for BodyCanvas and dispatches the render loop to
 * the active one.
 *
 * The render loop is created once, so it would keep the FIRST closure of each
 * hook's return. The loop-facing callbacks returned here are stable and read
 * latest-ref mirrors, which are refreshed after every render.
 */
export const useGames = ({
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
}: UseGamesOptions) => {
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
  // 60fps render loop.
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

  /** Resets every game (uses this render's closures, like a direct call). */
  const resetAllGames = () => {
    resetPoseGame();
    resetTraceGame();
    clearKanjiCanvas();
    resetBalloonGame();
    resetCatchGame();
    resetBalanceGame();
    resetCommandGame();
  };

  /** True while the kanji game is in its "writing" state (shows 完). */
  const isKanjiWriting = useCallback(() => kanjiStateMirrorRef.current === "writing", []);

  /** Completes the current kanji (the 完 air button). */
  const completeKanji = useCallback((
    width: number,
    height: number,
    colors: ThemeColors,
    triggerFireworks: TriggerFireworks
  ) => {
    triggerKanjiSuccessRef.current(width, height, colors, triggerFireworks);
  }, []);

  /** Game Mode Overlay & Posture Checks: draws the active game. */
  const updateAndDrawActiveGame = useCallback((
    activeGameType: GameType,
    { ctx, joints, width, height, colors, jointRadius, particlesRef, triggerFireworks, kanjiLayout }: GameFrame
  ) => {
    if (activeGameType === "pose") {
      updateAndDrawPoseGameRef.current(ctx, joints, width, height, colors, jointRadius, triggerFireworks);
    } else if (activeGameType === "trace") {
      updateAndDrawTraceGameRef.current(ctx, joints, width, height, colors, particlesRef);
    } else if (kanjiLayout) {
      updateAndDrawKanjiGameRef.current(ctx, joints, width, height, colors, particlesRef, triggerFireworks, kanjiLayout);
    } else if (activeGameType === "balloon") {
      updateAndDrawBalloonGameRef.current(ctx, joints, width, height, colors, particlesRef, triggerFireworks);
    } else if (activeGameType === "catch") {
      updateAndDrawCatchGameRef.current(ctx, joints, width, height, colors, particlesRef, triggerFireworks);
    } else if (activeGameType === "balance") {
      updateAndDrawBalanceGameRef.current(ctx, joints, width, height, colors, particlesRef);
    } else if (activeGameType === "command") {
      updateAndDrawCommandGameRef.current(ctx, joints, width, height, colors, particlesRef, triggerFireworks);
    }
  }, []);

  return {
    currentPose,
    resetAllGames,
    isKanjiWriting,
    completeKanji,
    updateAndDrawActiveGame,
  };
};

export default useGames;
