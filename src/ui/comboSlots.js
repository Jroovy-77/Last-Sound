// Which skills fill the 4 rows of the combo list (ui/hud.js). Pure: no DOM.
// status(id): 'try' | 'ready' | 'cooling' | 'locked' | null (not on this list: unowned / other instrument).
// A row keeps its skill until a better one is waiting: ready beats cooling beats locked.
export const COMBO_SLOTS = 4;
const RANK = { try: -1, ready: 0, cooling: 1, locked: 2 }; // try: just taken from a card (hud.js)

export function pickSlots(prev, ids, status, size = COMBO_SLOTS) {
  const rank = (id) => RANK[status(id)];
  const slots = Array.from({ length: size }, (_, i) => (prev[i] && status(prev[i]) ? prev[i] : null));
  const waiting = () => ids
    .filter((id) => status(id) && !slots.includes(id))
    .sort((a, b) => rank(a) - rank(b));
  // empty rows first
  slots.forEach((id, i) => { if (!id) slots[i] = waiting()[0] ?? null; });
  // then swap the worst row for the best waiting skill while that is an improvement
  for (let n = 0; n < size; n++) {
    const best = waiting()[0];
    if (!best) break;
    let worst = -1;
    slots.forEach((id, i) => { if (id && (worst < 0 || rank(id) > rank(slots[worst]))) worst = i; });
    if (worst < 0 || rank(slots[worst]) <= rank(best)) break;
    slots[worst] = best;
  }
  return slots;
}
