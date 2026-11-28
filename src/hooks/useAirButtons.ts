import { useCallback, useRef } from "react";
import { audioSynth } from "../utils/audioSynth";
import {
  AIR_BUTTON_COOLDOWN_MS,
  AIR_BUTTON_DRAIN_STEP,
  AIR_BUTTON_FILL_STEP,
  buildAirButtons,
  createButtonProgress,
  drawAirButton,
  getAirButtonRowY,
  resolveHoveredButtons,
  type DoneHold,
  type KanjiLayout,
} from "../utils/airButtons";
import { getHandPointer, type BodyJoints } from "../utils/bodyJoints";
import { AIR_BUTTON_HIT_SCALE } from "../utils/kanjiLayout";
import { spawnHoverSparkle } from "../utils/particleEffects";
import type { GameType, Particle, ThemeColors } from "../types";

interface UseAirButtonsOptions {
  gameModeRef: React.RefObject<boolean>;
  gameTypeRef: React.RefObject<GameType>;
  setGameModeRef: React.RefObject<(val: boolean) => void>;
  setGameTypeRef: React.RefObject<(val: GameType) => void>;
  particlesRef: React.RefObject<Particle[]>;
}

export interface AirButtonFrame {
  ctx: CanvasRenderingContext2D;
  joints: BodyJoints;
  width: number;
  height: number;
  colors: ThemeColors;
  btnRadius: number;
  // Non-null only in kanji mode.
  kanjiLayout: KanjiLayout | null;
  kanjiWriting: boolean;
  triggerFireworks: (x: number, y: number, colors: ThemeColors) => void;
  // Called when 完 fires.
  onKanjiDone: () => void;
}

/**
 * Hands-free AR air buttons: per-frame layout, hover progress, trigger
 * (with a cooldown and the 完 hold) and drawing. All state lives in refs, and
 * the returned callbacks are stable so the once-created render loop can use
 * them directly.
 */
export const useAirButtons = ({
  gameModeRef,
  gameTypeRef,
  setGameModeRef,
  setGameTypeRef,
  particlesRef,
}: UseAirButtonsOptions) => {
  const btnHoverProgressesRef = useRef(createButtonProgress());
  // Timestamp until which air-button hovering is ignored. Set when any button
  // fires, so a hand still lingering over the (now-changed) button layout can't
  // instantly re-trigger a different button — e.g. quitting a game and having
  // the centered menu button fire immediately. (ms epoch)
  const btnCooldownUntilRef = useRef<number>(0);
  // Set when "完" fires. Each hand listed here is ignored by the air buttons
  // until it has moved away, so a hand held there can't fire the next button.
  const doneHoldRef = useRef<DoneHold | null>(null);

  const resetAirButtons = useCallback(() => {
    btnHoverProgressesRef.current = createButtonProgress();
    doneHoldRef.current = null;
  }, []);

  const updateAndDrawAirButtons = useCallback(({
    ctx,
    joints,
    width,
    height,
    colors,
    btnRadius,
    kanjiLayout,
    kanjiWriting,
    triggerFireworks,
    onKanjiDone,
  }: AirButtonFrame) => {
    const gameMode = gameModeRef.current;
    const collisionRadius = btnRadius * AIR_BUTTON_HIT_SCALE;

    const buttons = buildAirButtons({
      joints,
      width,
      height,
      btnRadius,
      btnY: getAirButtonRowY(joints, height, btnRadius, gameMode),
      gameMode,
      kanjiLayout,
      kanjiWriting,
      onSelectGame: (type) => {
        setGameModeRef.current(true);
        setGameTypeRef.current(type);
      },
      onQuit: () => {
        setGameModeRef.current(false);
      },
      onDone: (x, y) => {
        doneHoldRef.current = { x, y, hands: new Set(["l", "r"]) };
        onKanjiDone();
      },
    });

    if (!(gameMode && gameTypeRef.current === "kanji")) {
      doneHoldRef.current = null;
    }
    const hoveredBy = resolveHoveredButtons(
      buttons,
      [
        { side: "l", ptr: getHandPointer(joints, "l"), points: [joints.lIndex, joints.lWrist] },
        { side: "r", ptr: getHandPointer(joints, "r"), points: [joints.rIndex, joints.rWrist] },
      ],
      doneHoldRef.current,
      collisionRadius
    );

    // Update Button Progresses and Check Trigger Collisions.
    // During the post-trigger cooldown, drain all progress and ignore hovers
    // so a lingering hand doesn't immediately fire a freshly-shown button.
    const progresses = btnHoverProgressesRef.current;
    const inBtnCooldown = Date.now() < btnCooldownUntilRef.current;
    buttons.forEach((btn) => {
      const pointer = inBtnCooldown ? undefined : hoveredBy[btn.id];

      if (pointer) {
        progresses[btn.id] = Math.min(100, progresses[btn.id] + AIR_BUTTON_FILL_STEP);

        // Add sparkles feedback around the pointer
        spawnHoverSparkle(particlesRef.current, pointer.x, pointer.y);

        if (progresses[btn.id] >= 100) {
          audioSynth.playGoalAchieved();
          triggerFireworks(btn.x, btn.y, colors);
          btn.action();
          // Reset every button's progress and start a cooldown so the
          // changed layout doesn't re-fire under the still-hovering hand.
          (Object.keys(progresses) as Array<keyof typeof progresses>).forEach((k) => {
            progresses[k] = 0;
          });
          btnCooldownUntilRef.current = Date.now() + AIR_BUTTON_COOLDOWN_MS;
        }
      } else {
        progresses[btn.id] = Math.max(0, progresses[btn.id] - AIR_BUTTON_DRAIN_STEP);
      }
    });

    // Draw the Air Buttons
    buttons.forEach((btn) => {
      drawAirButton(
        ctx,
        btn.x,
        btn.y,
        btnRadius,
        btn.isActive,
        progresses[btn.id],
        btn.kanji,
        btn.reading,
        colors,
        width
      );
    });
  }, [gameModeRef, gameTypeRef, setGameModeRef, setGameTypeRef, particlesRef]);

  return { resetAirButtons, updateAndDrawAirButtons };
};

export default useAirButtons;
