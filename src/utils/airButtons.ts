// AR air-button layout, hover resolution and drawing (pure helpers; the
// per-frame state lives in hooks/useAirButtons).

import type { BodyJoints } from "./bodyJoints";
import type { getKanjiLayout } from "./kanjiLayout";
import { CANVAS_FONT } from "./overlayDraw";
import type { GameType, ThemeColors } from "../types";

export type KanjiLayout = ReturnType<typeof getKanjiLayout>;

export type AirButtonId = GameType | "quit" | "done";

export interface AirButton {
  id: AirButtonId;
  x: number;
  y: number;
  kanji: string;
  reading: string;
  isActive: boolean;
  action: () => void;
}

interface PointerPoint {
  x: number;
  y: number;
}

// Menu buttons, left to right along the arc around the face.
export const MENU_BUTTONS: ReadonlyArray<{ id: GameType; kanji: string; reading: string }> = [
  { id: "pose", kanji: "形", reading: "ポーズあそび" },
  { id: "trace", kanji: "道", reading: "イライラぼう" },
  { id: "kanji", kanji: "書", reading: "かんじかき" },
  { id: "balloon", kanji: "風", reading: "ふうせんわり" },
  { id: "catch", kanji: "心", reading: "キャッチ" },
  { id: "balance", kanji: "止", reading: "だるまさん" },
  { id: "command", kanji: "令", reading: "しれいゲーム" },
];

// Hover progress gained per hovered frame / lost per frame otherwise (of 100).
export const AIR_BUTTON_FILL_STEP = 1.8;
export const AIR_BUTTON_DRAIN_STEP = 4;
// Hovering is ignored for this long after any button fires (ms).
export const AIR_BUTTON_COOLDOWN_MS = 1200;

/** Hover progress (0–100) per button id, all zero. */
export const createButtonProgress = (): Record<AirButtonId, number> => ({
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

/**
 * Y of the in-game button row / fallback, from the comfort reach: 0.75 arm
 * lengths above the shoulders, clamped to height * 0.08–0.22. In game mode the
 * row is pushed below the HTML title overlay.
 */
export const getAirButtonRowY = (
  joints: BodyJoints,
  height: number,
  btnRadius: number,
  gameMode: boolean
) => {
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

  // In game mode the centered HTML title overlay (~top 76px, up to ~3 lines)
  // can collide with the air buttons when the comfort-reach Y pushes them to
  // the top. Keep the button top edge below ~150px while playing.
  if (gameMode) {
    const gameMinBtnY = btnRadius + 150;
    btnY = Math.min(Math.max(btnY, gameMinBtnY), height * 0.32);
  }

  return btnY;
};

export interface AirButtonLayoutInput {
  joints: BodyJoints;
  width: number;
  height: number;
  btnRadius: number;
  btnY: number;
  gameMode: boolean;
  // Non-null only in kanji mode.
  kanjiLayout: KanjiLayout | null;
  // Kanji mode is in its "writing" state (shows 完).
  kanjiWriting: boolean;
  onSelectGame: (type: GameType) => void;
  onQuit: () => void;
  onDone: (x: number, y: number) => void;
}

/**
 * Buttons shown this frame. Menu: the game buttons fan out on an arc around
 * the face. In a game: 戻 (quit), plus 完 (done) while writing a kanji.
 */
export const buildAirButtons = ({
  joints,
  width,
  height,
  btnRadius,
  btnY,
  gameMode,
  kanjiLayout,
  kanjiWriting,
  onSelectGame,
  onQuit,
  onDone,
}: AirButtonLayoutInput): AirButton[] => {
  // Horizontal layout for air buttons: derive x positions from the button
  // radius (not a fixed width fraction) so buttons never overlap on narrow
  // or portrait screens. Positions are clamped to stay on-screen with a
  // one-radius margin on each edge.
  const btnCenterX = width / 2;
  const clampBtnX = (x: number) =>
    Math.max(btnRadius + 8, Math.min(width - btnRadius - 8, x));
  const clampBtnY = (y: number) =>
    Math.max(btnRadius + 8, Math.min(height - btnRadius - 8, y));

  const buttons: AirButton[] = [];
  if (!gameMode) {
    // Mode buttons arranged on an arc centered on the face (nose), so they
    // surround the child within easy reach and never run off the sides as
    // more games are added. Falls back to screen-center if no face yet.
    const n = MENU_BUTTONS.length;
    const faceX = joints.nose && joints.nose.visibility > 0.5 ? joints.nose.x : btnCenterX;
    const faceY = joints.nose && joints.nose.visibility > 0.5 ? joints.nose.y : height * 0.3;
    // Arc radius: comfortably outside the head, scaled to the screen.
    const ringR = Math.min(width, height) * 0.3;
    // Spread across the upper arc (above shoulder line) so buttons sit
    // around the head, left→right. -174°..-6° measured from +x axis
    // (28° between neighbors with 7 buttons).
    const a0 = (-174 * Math.PI) / 180;
    const a1 = (-6 * Math.PI) / 180;
    MENU_BUTTONS.forEach((b, i) => {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const ang = a0 + (a1 - a0) * t;
      buttons.push({
        id: b.id,
        x: clampBtnX(faceX + Math.cos(ang) * ringR),
        y: clampBtnY(faceY + Math.sin(ang) * ringR),
        kanji: b.kanji,
        reading: b.reading,
        isActive: false,
        action: () => onSelectGame(b.id),
      });
    });
  } else {
    // In-game: a single centered Quit button. Kanji mode instead places
    // Quit and Done around its writing box and text (see getKanjiLayout);
    // Quit keeps that spot while the success message is shown.
    const rowY = kanjiLayout ? kanjiLayout.clampButtonY(btnY) : btnY;
    buttons.push({
      id: "quit",
      x: kanjiLayout ? clampBtnX(btnCenterX + kanjiLayout.buttonOffsetX) : btnCenterX,
      y: rowY,
      kanji: "戻",
      reading: "やめる",
      isActive: false,
      action: onQuit,
    });

    // In Kanji game: also show Done button on the opposite side of center
    if (kanjiLayout && kanjiWriting) {
      const doneX = clampBtnX(btnCenterX - kanjiLayout.buttonOffsetX);
      buttons.push({
        id: "done",
        x: doneX,
        y: rowY,
        kanji: "完",
        reading: "できた！",
        isActive: false,
        action: () => onDone(doneX, rowY),
      });
    }
  }
  return buttons;
};

/** Set when "完" fires: hands listed here are ignored until they move away. */
export interface DoneHold {
  x: number;
  y: number;
  hands: Set<"l" | "r">;
}

export interface HandPointer {
  side: "l" | "r";
  // Pointer used for hovering (index finger or wrist fallback).
  ptr: { x: number; y: number; visibility: number } | null;
  // Points that must all leave the buttons to re-arm a held hand.
  points: Array<PointerPoint | null>;
}

/**
 * Resolves hovers so each pointer activates only its single NEAREST button
 * within range. With the radial menu, neighboring hit-circles can overlap;
 * without this, one hand could sit inside two buttons and drive both
 * ("複数選択"). Returns button id -> the pointer hovering it.
 *
 * Re-arms hands in `doneHold` (mutating it) once they have moved away.
 */
export const resolveHoveredButtons = (
  buttons: AirButton[],
  hands: HandPointer[],
  doneHold: DoneHold | null,
  collisionRadius: number
) => {
  const hoveredBy: Partial<Record<AirButtonId, PointerPoint>> = {};
  for (const { side, ptr, points } of hands) {
    if (!ptr || ptr.visibility <= 0.65) continue;
    if (doneHold?.hands.has(side)) {
      // Re-arm only when index AND wrist are outside the old "完" spot and
      // every shown button, so an index flicker (pointer falls back to
      // the wrist) doesn't count as letting go.
      const zones: PointerPoint[] = [doneHold, ...buttons];
      const away = points.every((p) => !p || zones.every(
        (z) => Math.hypot(p.x - z.x, p.y - z.y) >= collisionRadius
      ));
      if (!away) continue;
      doneHold.hands.delete(side);
    }
    let nearest: AirButton | null = null;
    let nearestDist = collisionRadius;
    for (const btn of buttons) {
      const d = Math.hypot(ptr.x - btn.x, ptr.y - btn.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = btn;
      }
    }
    if (nearest) hoveredBy[nearest.id] = ptr;
  }
  return hoveredBy;
};

/**
 * Draws one circular AR button: ring, hover progress arc, a large kanji and
 * its reading as small furigana. `width` (the canvas width) picks the label
 * size for mobile / tablet / PC.
 */
export const drawAirButton = (
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  br: number,
  isActive: boolean,
  progress: number,
  kanji: string,
  reading: string,
  colors: ThemeColors,
  width: number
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
