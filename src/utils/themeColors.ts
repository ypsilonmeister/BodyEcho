import type { ThemeColors } from "../types";

/**
 * Reads the theme color CSS variables from document.body. BodyCanvas caches
 * the result and calls this only when the theme changes (and lazily if the
 * cache is still empty), never every frame of the render loop.
 */
export const readThemeColors = (): ThemeColors => {
  const style = getComputedStyle(document.body);
  return {
    right: style.getPropertyValue("--color-right").trim() || "#00f0ff",
    left: style.getPropertyValue("--color-left").trim() || "#ff007f",
    center: style.getPropertyValue("--color-center").trim() || "#ffffff",
    rightGlow: style.getPropertyValue("--color-right-glow").trim() || "rgba(0, 240, 255, 0.4)",
    leftGlow: style.getPropertyValue("--color-left-glow").trim() || "rgba(255, 0, 127, 0.4)",
    centerGlow: style.getPropertyValue("--color-center-glow").trim() || "rgba(255, 255, 255, 0.3)",
    textSecondary: style.getPropertyValue("--text-secondary").trim() || "#9aa0c0",
  };
};
