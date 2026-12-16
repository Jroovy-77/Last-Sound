// Apply one hit (damage + effects) to an enemy. Pure on plain objects.
// enemy fields used: hp, alive, position, stun, slow, slowTime, knockVel, knockTime, flash.

export const KNOCK_TIME = 0.2; // knockback distance is covered over this many seconds

/**
 * @param {object} enemy
 * @param {object} spec  attack row: damage, stun, knockback | pull, slow, slowTime
 * @param {{x:number,z:number}} origin  where the hit came from (for knockback direction)
 * @param {number} [mult=1]  extra damage multiplier (Muffler dome x0.5 in Phase 5)
 */
export function applyHit(enemy, spec, origin, mult = 1) {
  if (!enemy.alive) return null;
  // enemy.comboMult: the boss heart takes x3 from combo skills (spec.combo set by combat.fireCombo)
  const damage = spec.damage * mult * (spec.combo && enemy.comboMult ? enemy.comboMult : 1);
  enemy.hp -= damage;
  enemy.flash = 0.12;

  const cc = enemy.ccResist ?? 1; // mini-boss: stun and shoves mostly slide off
  if (spec.stun) enemy.stun = Math.max(enemy.stun || 0, spec.stun * cc);
  if (spec.slow) {
    enemy.slow = spec.slow;
    enemy.slowTime = Math.max(enemy.slowTime || 0, spec.slowTime || 0);
  }
  if (spec.pull) {
    // Drag toward origin by up to `pull` metres, stopping short of the exact center.
    const dx = origin.x - enemy.position.x;
    const dz = origin.z - enemy.position.z;
    const d = Math.hypot(dx, dz);
    const dist = Math.min(spec.pull * cc, Math.max(0, d - 0.4));
    if (dist > 0) {
      const v = dist / KNOCK_TIME;
      enemy.knockVel = { x: (dx / d) * v, z: (dz / d) * v };
      enemy.knockTime = KNOCK_TIME;
    }
  } else if (spec.knockback) {
    let dx = enemy.position.x - origin.x;
    let dz = enemy.position.z - origin.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    const v = (spec.knockback * cc) / KNOCK_TIME;
    enemy.knockVel = { x: dx * v, z: dz * v };
    enemy.knockTime = KNOCK_TIME;
  }

  const killed = enemy.hp <= 0;
  if (killed) enemy.alive = false;
  return { damage, killed };
}
