// Apply one hit (damage + effects) to an enemy. Pure on plain objects.
// enemy fields used: hp, alive, position, stun, slow, slowTime, knockVel, knockTime, flash.

export const KNOCK_TIME = 0.2; // knockback distance is covered over this many seconds

/**
 * @param {object} enemy
 * @param {object} spec  attack row: damage, stun, knockback, slow, slowTime
 * @param {{x:number,z:number}} origin  where the hit came from (for knockback direction)
 * @param {number} [mult=1]  extra damage multiplier (Muffler dome x0.5 in Phase 5)
 */
export function applyHit(enemy, spec, origin, mult = 1) {
  if (!enemy.alive) return null;
  const damage = spec.damage * mult;
  enemy.hp -= damage;
  enemy.flash = 0.12;

  if (spec.stun) enemy.stun = Math.max(enemy.stun || 0, spec.stun);
  if (spec.slow) {
    enemy.slow = spec.slow;
    enemy.slowTime = Math.max(enemy.slowTime || 0, spec.slowTime || 0);
  }
  if (spec.knockback) {
    let dx = enemy.position.x - origin.x;
    let dz = enemy.position.z - origin.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    const v = spec.knockback / KNOCK_TIME;
    enemy.knockVel = { x: dx * v, z: dz * v };
    enemy.knockTime = KNOCK_TIME;
  }

  const killed = enemy.hp <= 0;
  if (killed) enemy.alive = false;
  return { damage, killed };
}
