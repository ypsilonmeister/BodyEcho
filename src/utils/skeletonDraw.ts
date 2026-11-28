// Skeleton rendering and stretch feedback for the render loop.

import { audioSynth } from "./audioSynth";
import { calculateAngle, drawBone, drawJoint } from "./canvasDraw";
import type { BodyJoints } from "./bodyJoints";
import type { Landmark, Ripple, ThemeColors } from "../types";

// A limb counts as straight above this angle (degrees).
const STRAIGHT_ANGLE = 166;
// ...and bent again below this one (hysteresis for the click sound).
const BENT_ANGLE = 140;

export interface JointAngles {
  lElbow: number;
  rElbow: number;
  lKnee: number;
  rKnee: number;
}

export type StraightState = Record<keyof JointAngles, boolean>;

export const createStraightState = (): StraightState => ({
  lElbow: false,
  rElbow: false,
  lKnee: false,
  rKnee: false,
});

export const getJointAngles = (joints: BodyJoints): JointAngles => ({
  lElbow: calculateAngle(joints.lShoulder, joints.lElbow, joints.lWrist),
  rElbow: calculateAngle(joints.rShoulder, joints.rElbow, joints.rWrist),
  lKnee: calculateAngle(joints.lHip, joints.lKnee, joints.lAnkle),
  rKnee: calculateAngle(joints.rHip, joints.rKnee, joints.rAnkle),
});

/**
 * Plays a click and spawns a ripple when an elbow (or, with `includeKnees`, a
 * knee) becomes straight. `prevStraight` remembers the state per joint so the
 * effect fires once per stretch.
 */
export const updateStretchFeedback = (
  prevStraight: StraightState,
  ripples: Ripple[],
  angles: JointAngles,
  joints: BodyJoints,
  colors: ThemeColors,
  jointRadius: number,
  includeKnees: boolean
) => {
  const checkStretch = (
    angle: number,
    jointPt: Landmark | null,
    sideKey: keyof JointAngles,
    color: string
  ) => {
    if (!jointPt || jointPt.visibility < 0.6) return;
    const isStraightNow = angle > STRAIGHT_ANGLE;

    if (isStraightNow) {
      // Trigger ripple once on initial transition
      if (!prevStraight[sideKey]) {
        prevStraight[sideKey] = true;
        audioSynth.playJointClick(sideKey.startsWith("l") ? 680 : 880);

        // Spawn a neon ripple ring
        ripples.push({
          x: jointPt.x,
          y: jointPt.y,
          radius: jointRadius,
          maxRadius: jointRadius * 4,
          alpha: 0.8,
          color: color,
        });
      }
    } else if (angle < BENT_ANGLE) {
      // Add hysteresis window to prevent rapid clicking toggling
      prevStraight[sideKey] = false;
    }
  };

  checkStretch(angles.lElbow, joints.lElbow, "lElbow", colors.left);
  checkStretch(angles.rElbow, joints.rElbow, "rElbow", colors.right);

  if (includeKnees) {
    checkStretch(angles.lKnee, joints.lKnee, "lKnee", colors.left);
    checkStretch(angles.rKnee, joints.rKnee, "rKnee", colors.right);
  }
};

/**
 * Draws bones and joint nodes. Straight limbs are highlighted when
 * `stretchHighlights` is on.
 *
 * Leaves ctx.shadowBlur = 15 and ctx.lineCap = "round" set (no save/restore),
 * as the game overlays drawn afterwards have always inherited them.
 */
export const drawSkeleton = (
  ctx: CanvasRenderingContext2D,
  joints: BodyJoints,
  angles: JointAngles,
  colors: ThemeColors,
  boneWidth: number,
  jointRadius: number,
  stretchHighlights: boolean
) => {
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

  const drawBoneWithHighlight = (p1: Landmark | null, p2: Landmark | null, angleCheck: boolean, color: string, glow: string) => {
    if (!p1 || !p2) return;
    const currentBoneWidth = angleCheck && stretchHighlights ? boneWidth * 1.8 : boneWidth;
    const currentColor = angleCheck && stretchHighlights ? "#ffffff" : color;
    const currentGlow = angleCheck && stretchHighlights ? "rgba(255,255,255,0.8)" : glow;

    drawBone(ctx, p1, p2, currentColor, currentGlow, currentBoneWidth);
  };

  const lElbowStraight = angles.lElbow > STRAIGHT_ANGLE;
  const rElbowStraight = angles.rElbow > STRAIGHT_ANGLE;
  const lKneeStraight = angles.lKnee > STRAIGHT_ANGLE;
  const rKneeStraight = angles.rKnee > STRAIGHT_ANGLE;

  // Draw Left Half (Magenta)
  drawBoneWithHighlight(joints.lShoulder, joints.lElbow, lElbowStraight, colors.left, colors.leftGlow);
  drawBoneWithHighlight(joints.lElbow, joints.lWrist, lElbowStraight, colors.left, colors.leftGlow);
  if (joints.lShoulder && joints.lHip) drawBone(ctx, joints.lShoulder, joints.lHip, colors.left, colors.leftGlow, boneWidth * 0.7);
  drawBoneWithHighlight(joints.lHip, joints.lKnee, lKneeStraight, colors.left, colors.leftGlow);
  drawBoneWithHighlight(joints.lKnee, joints.lAnkle, lKneeStraight, colors.left, colors.leftGlow);

  // Draw Right Half (Cyan)
  drawBoneWithHighlight(joints.rShoulder, joints.rElbow, rElbowStraight, colors.right, colors.rightGlow);
  drawBoneWithHighlight(joints.rElbow, joints.rWrist, rElbowStraight, colors.right, colors.rightGlow);
  if (joints.rShoulder && joints.rHip) drawBone(ctx, joints.rShoulder, joints.rHip, colors.right, colors.rightGlow, boneWidth * 0.7);
  drawBoneWithHighlight(joints.rHip, joints.rKnee, rKneeStraight, colors.right, colors.rightGlow);
  drawBoneWithHighlight(joints.rKnee, joints.rAnkle, rKneeStraight, colors.right, colors.rightGlow);

  // Draw Joint Nodes
  if (joints.nose && joints.nose.visibility > 0.5) {
    drawJoint(ctx, joints.nose, colors.center, colors.centerGlow, jointRadius * 1.5);
  }

  const drawJointItems = (items: Array<{ pt: Landmark | null; active: boolean }>, color: string, glow: string) => {
    items.forEach((item) => {
      if (item.pt && item.pt.visibility > 0.5) {
        const r = item.active && stretchHighlights ? jointRadius * 1.5 : jointRadius;
        const col = item.active && stretchHighlights ? "#ffffff" : color;
        drawJoint(ctx, item.pt, col, glow, r);
      }
    });
  };

  // Draw left joints
  drawJointItems([
    { pt: joints.lShoulder, active: false },
    { pt: joints.lElbow, active: lElbowStraight },
    { pt: joints.lWrist, active: false },
    { pt: joints.lHip, active: false },
    { pt: joints.lKnee, active: lKneeStraight },
    { pt: joints.lAnkle, active: false },
  ], colors.left, colors.leftGlow);

  // Draw right joints
  drawJointItems([
    { pt: joints.rShoulder, active: false },
    { pt: joints.rElbow, active: rElbowStraight },
    { pt: joints.rWrist, active: false },
    { pt: joints.rHip, active: false },
    { pt: joints.rKnee, active: rKneeStraight },
    { pt: joints.rAnkle, active: false },
  ], colors.right, colors.rightGlow);
};
