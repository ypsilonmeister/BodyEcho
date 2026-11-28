import { getKanjiBox } from "../components/games/useKanjiWritingGame";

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

/**
 * Places the kanji-mode HTML text and the "完" / "戻" air buttons so that they
 * clear each other and the writing box. Wide screens: text above the box, one
 * button on each side. Otherwise the text moves below the box and, if the sides
 * are too narrow as well, the buttons sit together above the box.
 * The buttons' hit circles never reach into the box.
 */
export const getKanjiLayout = (width: number, height: number) => {
  const radius = getAirButtonRadius(width, height);
  const hitRadius = radius * AIR_BUTTON_HIT_SCALE;
  const box = getKanjiBox(width, height);

  const textFitsAbove = box.top >= KANJI_OVERLAY_TOP + OVERLAY_HEIGHT;
  const clearOfBox = box.boxSize / 2 + hitRadius;
  const sideOffset = textFitsAbove
    ? Math.max(clearOfBox, KANJI_OVERLAY_WIDTH / 2 + 16 + radius)
    : clearOfBox;
  const buttonsAtSides = sideOffset + radius + 8 <= width / 2;
  const overlayBelow = !textFitsAbove || !buttonsAtSides;
  // Room the bottom banner (.calib-instructions) needs below the writing box.
  // It is limited to half the width, so it wraps (and grows) on narrow screens.
  const bannerRoom = width < 940 ? 180 : 165;

  return {
    overlayBelow,
    overlayBelowTop: box.bottom + 4,
    hideBanner: overlayBelow || height - box.bottom < bannerRoom,
    // Distance of each button's center from the horizontal screen center.
    buttonOffsetX: buttonsAtSides ? sideOffset : radius * 1.2,
    // Adjusts the comfort-reach row for the buttons.
    clampButtonY: (y: number) => {
      const belowHud = Math.max(y, radius + HUD_BOTTOM);
      return buttonsAtSides ? belowHud : Math.min(belowHud, box.top - hitRadius);
    },
  };
};
