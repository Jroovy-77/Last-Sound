import { CHARGE } from '../config.js';

// Heavy attack (docs/superpowers/plans/keepdetail-4-8/01-charge-attack.md): hold Space to charge,
// release to fire the held instrument's heavy move. Like Hades' bow Power Shot: once full the kid
// flashes for a short window, and a release inside it is PERFECT. Pure, time passed in.

const lerp = (a, b, u) => a + (b - a) * u;

/** Charge level 0..1 after holding `held` s. */
export const chargeLevel = (held, cfg = CHARGE) => Math.min(1, Math.max(0, held / cfg.time));

/** Release inside the flash window that opens when the charge is full. */
export const isPerfect = (held, cfg = CHARGE) => held >= cfg.time && held < cfg.time + cfg.flash;

/** Damage of a release: min..max by level, x perfect bonus. */
export const chargeDamage = (p, perfect, cfg = CHARGE) =>
  lerp(cfg.minDamage, cfg.maxDamage, p) * (perfect ? cfg.perfectMult : 1);

/** The attack row a release fires for `instrument` at level p (shapes from combat.js fire()). */
export function heavySpec(instrument, p, perfect, cfg = CHARGE) {
  const h = cfg[instrument];
  const damage = chargeDamage(p, perfect, cfg) * h.damageMul;
  const s = { ...h.spec, damage, heavy: true };
  for (const [key, [lo, hi]] of Object.entries(h.grow)) s[key] = lerp(lo, hi, p);
  return s;
}

/** Hold/release state machine. update() returns a release { p, perfect } on the frame Space lets go. */
export function createCharge(cfg = CHARGE) {
  let held = -1; // s Space has been held (-1 = not charging)
  let cooldown = 0;
  let wasFull = false;
  let buffered = false; // pressed during the cooldown and still held: starts when it ends

  return {
    get active() { return held >= 0; },
    get level() { return held < 0 ? 0 : chargeLevel(held, cfg); },
    /** Full and inside the PERFECT window (the kid flashes). */
    get flashing() { return held >= 0 && isPerfect(held, cfg); },
    get cooldown() { return cooldown; },

    /**
     * down: Space is held this step; blocked: something else owns the kid (a special charging);
     * pressed: Space went down this step (a charge only starts on a fresh press, so the Space that
     * skipped a camera shot does not start one).
     * Returns { p, perfect } when a charge is released, 'full' the step it fills, else null.
     */
    update(dt, down, blocked = false, pressed = down) {
      cooldown = Math.max(0, cooldown - dt);
      if (held < 0) {
        if (!down) buffered = false;
        else if (pressed && cooldown > 0) buffered = true;
        if (down && (pressed || buffered) && !blocked && cooldown <= 0) { held = 0; wasFull = false; buffered = false; }
        return null;
      }
      if (down && !blocked) {
        held += dt;
        if (!wasFull && held >= cfg.time) { wasFull = true; return 'full'; }
        return null;
      }
      const out = { p: chargeLevel(held, cfg), perfect: isPerfect(held, cfg) };
      held = -1;
      cooldown = cfg.cooldown;
      return out;
    },

    cancel() { held = -1; },
  };
}
