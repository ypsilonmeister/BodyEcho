// Caps the render loop at 60 fps. Hover progress, joint smoothing and particles
// advance once per frame, so a 90 or 120 Hz screen would otherwise draw more
// often and run them faster than designed.

const FRAME_MS = 1000 / 60;
// rAF timestamps jitter a little around the display interval.
const TOLERANCE_MS = 2;

/** Returns a function that says whether the frame at `now` (ms) should draw. */
export const createFrameLimiter = () => {
  let due = 0;
  return (now: number) => {
    if (now < due - TOLERANCE_MS) return false;
    // On time: follow the display's phase. Late: keep the 60 fps cadence.
    due = now - due > TOLERANCE_MS ? due + FRAME_MS : now + FRAME_MS;
    if (due < now) due = now + FRAME_MS;
    return true;
  };
};
