// Stage registry: index 0 = stage 1. Used by main.js (loadStage) and tests/maps.test.js.
import stage1 from './stage1Street.js';
import stage2 from './stage2Subway.js';
import stage3 from './stage3Plaza.js';
import theaterBoss from './theaterBoss.js';

export const STAGES = [stage1, stage2, stage3];
/** Boss zone map (inside the theater). Not a timed stage: no exits. */
export const BOSS_MAP = theaterBoss;
