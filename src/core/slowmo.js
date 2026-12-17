// Sim slow motion (keepDetail 3.1: the first beat). Scales the world's dt only: the beat clock runs on
// AudioContext time, so the music and the beat grid never slow down. Ramps back in real time.

export function createSlowmo() {
  let scale = 1;
  let from = 1;
  let ramp = 0; // s of the release ramp (0 = no ramp running)
  let t = 0;

  return {
    get scale() { return scale; },
    /** Hold the world at this speed until release(). */
    hold(s) {
      scale = s;
      ramp = 0;
    },
    /** Back to 1 over rampTime real s. */
    release(rampTime) {
      if (rampTime <= 0) { scale = 1; ramp = 0; return; }
      from = scale;
      ramp = rampTime;
      t = 0;
    },
    /** Per frame with the real dt; returns the scale for this frame. */
    update(realDt) {
      if (ramp > 0) {
        t += realDt;
        const k = Math.min(1, t / ramp);
        scale = from + (1 - from) * k;
        if (k >= 1) ramp = 0;
      }
      return scale;
    },
  };
}
