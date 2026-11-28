// Particle spawners shared by the render loop, air buttons and game hooks.
// Each pushes new particles into the given array; updateAndDrawParticles
// (utils/canvasDraw) animates and removes them.

import type { Particle, ThemeColors } from "../types";

/** Burst of fireworks, e.g. when a button fires or a game round is cleared. */
export const spawnFireworks = (
  particles: Particle[],
  centerX: number,
  centerY: number,
  colors: ThemeColors
) => {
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

/** Sparkles at the head of a fast-moving joint trail. */
export const spawnTrailSparkles = (
  particles: Particle[],
  x: number,
  y: number,
  color: string,
  speed: number
) => {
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

/** Occasional sparkle around a hand pointer hovering an air button. */
export const spawnHoverSparkle = (particles: Particle[], x: number, y: number) => {
  if (Math.random() < 0.4) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 3,
      vy: (Math.random() - 0.5) * 3,
      color: "#ffb700",
      alpha: 0.9,
      size: Math.random() * 2.5 + 1.5,
      life: 0.04
    });
  }
};
