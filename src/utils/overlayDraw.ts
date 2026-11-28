// Canvas overlays drawn by the render loop: the calibration frame, the reset
// gesture ring and the kanji-mode お手本 guide.

import {
  KANJI_GUIDE_FONT,
  KANJI_GUIDE_SCALE,
  KANJI_GUIDE_SLACK,
  type KanjiBox,
} from "../components/games/useKanjiWritingGame";
import type { Landmark, ThemeColors } from "../types";

// Canvas's ctx.font does NOT resolve CSS variables like var(--font-sans);
// an unparseable font string silently falls back to ~10px sans-serif. Use the
// literal stack shared with the kanji guide/mask for all canvas text.
export const CANVAS_FONT = KANJI_GUIDE_FONT;

/**
 * Frame shown until calibration completes. While calibrating (`isActive`) it
 * draws the progress ring and countdown; otherwise a faint body outline.
 */
export const drawCalibrationOverlay = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  colors: ThemeColors,
  isActive: boolean,
  progress: number
) => {
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = isActive ? "rgba(0, 240, 255, 0.2)" : "rgba(255, 255, 255, 0.08)";
  ctx.setLineDash([8, 8]);
  ctx.strokeRect(30, 30, width - 60, height - 60);

  if (isActive) {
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
    const endAngle = startAngle + (2 * Math.PI * (progress / 100));
    ctx.arc(centerX, centerY, radius, startAngle, endAngle);
    ctx.strokeStyle = colors.right;
    ctx.lineWidth = height * 0.01;
    ctx.shadowBlur = 15;
    ctx.shadowColor = colors.rightGlow;
    ctx.stroke();

    const countdownSec = Math.ceil(3 - (3 * (progress / 100)));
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

/** Progress ring around the nose while the reset gesture is held. */
export const drawResetRing = (
  ctx: CanvasRenderingContext2D,
  nose: Landmark,
  height: number,
  colors: ThemeColors,
  progress: number
) => {
  ctx.save();
  ctx.beginPath();
  ctx.arc(nose.x, nose.y, height * 0.05, 0, 2 * Math.PI);
  ctx.strokeStyle = "rgba(255, 0, 127, 0.15)";
  ctx.lineWidth = height * 0.008;
  ctx.stroke();

  ctx.beginPath();
  const startAngle = -0.5 * Math.PI;
  const endAngle = startAngle + (2 * Math.PI * (progress / 100));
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

/**
 * Kanji-mode writing grid and お手本 glyph. `box` must be the same box the
 * kanji hook hit-tests (getKanjiLayout().box), so the visible frame and the
 * hit-test stay in lock-step.
 */
export const drawKanjiGuide = (
  ctx: CanvasRenderingContext2D,
  box: KanjiBox,
  char: string,
  brushColor: string
) => {
  ctx.save();
  const { cX, cY, boxSize, left, top } = box;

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

  ctx.shadowBlur = 8;
  ctx.shadowColor = brushColor;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = boxSize * KANJI_GUIDE_SLACK;
  ctx.strokeText(char, cX, cY);

  // Thin bright core so the stroke center reads as the "ideal" path.
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  ctx.fillText(char, cX, cY);
  ctx.restore();
};
