// Speed-responsive extremity trails (wrists and ankles).

import type { Landmark, Point2D, ThemeColors } from "../types";

// Queue size for trails
const TRAIL_MAX_POINTS = 16;

export interface JointTrail {
  points: Point2D[];
  // Pixels the joint moved in the last frame.
  speed: number;
}

export interface JointTrails {
  lWrist: JointTrail;
  rWrist: JointTrail;
  lAnkle: JointTrail;
  rAnkle: JointTrail;
}

export const createJointTrails = (): JointTrails => ({
  lWrist: { points: [], speed: 0 },
  rWrist: { points: [], speed: 0 },
  lAnkle: { points: [], speed: 0 },
  rAnkle: { points: [], speed: 0 },
});

/** Appends the joint (if well tracked) and updates the trail's speed. */
export const updateJointTrail = (trail: JointTrail, joint: Landmark | null, now: number) => {
  if (joint && joint.visibility > 0.7) {
    const lastPt = trail.points[trail.points.length - 1];
    if (lastPt) {
      const dx = joint.x - lastPt.x;
      const dy = joint.y - lastPt.y;
      trail.speed = Math.sqrt(dx * dx + dy * dy); // pixels moved this frame
    } else {
      trail.speed = 0;
    }

    trail.points.push({ x: joint.x, y: joint.y, time: now });
    if (trail.points.length > TRAIL_MAX_POINTS) {
      trail.points.shift();
    }
  } else {
    if (trail.points.length > 0) {
      trail.points.shift();
    }
    trail.speed = 0;
  }
};

export const updateJointTrails = (
  trails: JointTrails,
  joints: { lWrist: Landmark | null; rWrist: Landmark | null; lAnkle: Landmark | null; rAnkle: Landmark | null }
) => {
  const now = Date.now();
  updateJointTrail(trails.lWrist, joints.lWrist, now);
  updateJointTrail(trails.rWrist, joints.rWrist, now);
  updateJointTrail(trails.lAnkle, joints.lAnkle, now);
  updateJointTrail(trails.rAnkle, joints.rAnkle, now);
};

/**
 * Draws one trail ribbon with velocity feedback. `onFastHead` is called at the
 * newest point while the joint moves fast (used to spawn sparkles).
 */
export const drawJointTrail = (
  ctx: CanvasRenderingContext2D,
  trail: JointTrail,
  color: string,
  glowColor: string,
  height: number,
  onFastHead: (x: number, y: number, color: string, speed: number) => void
) => {
  const { points, speed } = trail;
  if (points.length < 2) return;

  const isFast = speed > 10;
  // If moving quickly, blend the trail color with gold/white
  const ribbonColor = isFast ? "#ffffff" : color;
  const ribbonGlow = isFast ? "rgba(255, 255, 255, 0.7)" : glowColor;

  ctx.save();
  ctx.shadowBlur = isFast ? 18 : 10;
  ctx.shadowColor = ribbonGlow;

  // Draw trail particles
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const opacity = (i + 1) / points.length;
    const size = (height * 0.007) * opacity * (isFast ? 1.4 : 1.0);

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, size, 0, 2 * Math.PI);
    ctx.fillStyle = ribbonColor;
    ctx.globalAlpha = opacity * 0.45;
    ctx.fill();

    // High speed sparks particles spawning along trails
    if (isFast && i === points.length - 1) {
      onFastHead(pt.x, pt.y, color, speed);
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
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    const xc = (points[i].x + points[i - 1].x) / 2;
    const yc = (points[i].y + points[i - 1].y) / 2;
    ctx.quadraticCurveTo(points[i - 1].x, points[i - 1].y, xc, yc);
  }
  ctx.lineWidth = height * (isFast ? 0.004 : 0.0025);
  ctx.strokeStyle = ribbonColor;
  ctx.globalAlpha = 0.5;
  ctx.stroke();

  ctx.restore();
};

export const drawJointTrails = (
  ctx: CanvasRenderingContext2D,
  trails: JointTrails,
  colors: ThemeColors,
  height: number,
  onFastHead: (x: number, y: number, color: string, speed: number) => void
) => {
  drawJointTrail(ctx, trails.lWrist, colors.left, colors.leftGlow, height, onFastHead);
  drawJointTrail(ctx, trails.rWrist, colors.right, colors.rightGlow, height, onFastHead);
  drawJointTrail(ctx, trails.lAnkle, colors.left, colors.leftGlow, height, onFastHead);
  drawJointTrail(ctx, trails.rAnkle, colors.right, colors.rightGlow, height, onFastHead);
};
