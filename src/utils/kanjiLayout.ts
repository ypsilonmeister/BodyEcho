import { getKanjiBox, toKanjiBox } from "../components/games/useKanjiWritingGame";

export const getAirButtonRadius = (width: number, height: number) => {
  if (width < 768) return Math.max(48, height * 0.075); // mobile
  if (width <= 1024) return Math.max(62, height * 0.065); // tablet
  return Math.max(72, height * 0.06); // PC
};

// An air button fires within this multiple of its drawn radius.
export const AIR_BUTTON_HIT_SCALE = 1.5;

export const KANJI_OVERLAY_TOP = 76;
export const KANJI_OVERLAY_WIDTH = 440;
// Room the full-size instruction text needs between its top and the writing box.
const OVERLAY_HEIGHT = 170;
// The status indicator and settings button sit above this line.
const HUD_BOTTOM = 76;
// Mobile settings end at 60px, so leave 4px between the HUD and the game.
const MOBILE_HUD_BOTTOM = 64;
const OVERLAY_GAP = 4;
const EDGE_MARGIN = 8;
// Prefer the upper row if it leaves at least as much writing space as
// side buttons of this radius.
const PREFERRED_SIDE_RADIUS = 36;
// Width beside the box for two side buttons, per unit of radius: each side holds
// the hit circle's reach toward the box plus the drawn radius toward the edge.
const SIDE_WIDTH_PER_RADIUS = 2 * (AIR_BUTTON_HIT_SCALE + 1);

/**
 * Places the kanji-mode writing box, HTML text and "完" / "戻" air buttons so
 * that they clear each other. Wide screens: text above the box, one button on
 * each side. Otherwise the text moves below the box and, if the sides are too
 * narrow as well, the buttons sit together above the box.
 * Where the text below the box (textHeight, as rendered) or the buttons above it
 * would not fit, the box moves up or shrinks; narrow screens may then use
 * smaller buttons at its sides.
 * The buttons' hit circles never reach into the box.
 */
export const getKanjiLayout = (width: number, height: number, textHeight = 0) => {
  let radius = getAirButtonRadius(width, height);
  let box = getKanjiBox(width, height);

  const textFitsAbove = box.top >= KANJI_OVERLAY_TOP + OVERLAY_HEIGHT;
  const clearOfBox = box.boxSize / 2 + radius * AIR_BUTTON_HIT_SCALE;
  const wideOffset = textFitsAbove
    ? Math.max(clearOfBox, KANJI_OVERLAY_WIDTH / 2 + 16 + radius)
    : clearOfBox;
  let buttonsAtSides = wideOffset + radius + 8 <= width / 2;
  const overlayBelow = !textFitsAbove || !buttonsAtSides;
  let hudBottom = HUD_BOTTOM;
  let adjusted = false;

  if (overlayBelow) {
    const compactHudBottom = width < 768 ? MOBILE_HUD_BOTTOM : HUD_BOTTOM;
    const maxBottom = height - textHeight - OVERLAY_GAP - EDGE_MARGIN;
    const minTopAbove = compactHudBottom + radius * (1 + AIR_BUTTON_HIT_SCALE);
    const minTop = buttonsAtSides ? compactHudBottom : minTopAbove;
    const boxWidthLimit = Math.max(0, width - 2 * EDGE_MARGIN);

    if (box.bottom > maxBottom || box.top < minTop || box.boxSize > boxWidthLimit) {
      const fitSize = (top: number, maxWidth: number) =>
        Math.max(0, Math.min(box.boxSize, maxWidth, maxBottom - top));

      let topLimit = minTop;
      let size = fitSize(topLimit, boxWidthLimit);
      if (!buttonsAtSides) {
        const sideSize = fitSize(
          compactHudBottom,
          boxWidthLimit - PREFERRED_SIDE_RADIUS * SIDE_WIDTH_PER_RADIUS
        );

        if (sideSize > size) {
          buttonsAtSides = true;
          topLimit = compactHudBottom;
          size = sideSize;
          radius = Math.min(radius, (boxWidthLimit - size) / SIDE_WIDTH_PER_RADIUS);
        }
      }

      const top = Math.max(topLimit, Math.min(box.top, maxBottom - size));
      box = toKanjiBox(width, top, size);
      adjusted = true;
    }
    if (adjusted || !buttonsAtSides) hudBottom = compactHudBottom;
  }

  const hitRadius = radius * AIR_BUTTON_HIT_SCALE;
  const sideOffset = overlayBelow ? box.boxSize / 2 + hitRadius : wideOffset;
  // Room the bottom banner (.calib-instructions) needs below the writing box.
  // It is limited to half the width, so it wraps (and grows) on narrow screens.
  const bannerRoom = width < 940 ? 180 : 165;

  return {
    box,
    buttonRadius: radius,
    // Center line of the success message: low in an adjusted box when the
    // buttons are beside it, because they then reach down past its middle.
    successY: adjusted && buttonsAtSides ? box.bottom - height * 0.048 : box.cY,
    overlayBelow,
    overlayBelowTop: box.bottom + OVERLAY_GAP,
    hideBanner: overlayBelow || height - box.bottom < bannerRoom,
    // Distance of each button's center from the horizontal screen center.
    buttonOffsetX: buttonsAtSides ? sideOffset : radius * 1.2,
    // Adjusts the comfort-reach row for the buttons.
    clampButtonY: (y: number) => {
      const belowHud = Math.max(y, radius + hudBottom);
      return buttonsAtSides ? belowHud : Math.min(belowHud, box.top - hitRadius);
    },
  };
};
