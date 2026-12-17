// Story beats (docs/superpowers/plans/keepdetail-4-8/05-story-beats.md). Told with the game camera
// (judges' feedback: "like Hades, no video"): entering a stage the camera flies to each mini-boss and
// a narrator names it ("The one who..."); the boss intro gets its own line; a new instrument tells
// where it came from in a small box while the game keeps running. English, like the rest of the UI.
// DRAFT lines written by AI for a person to rewrite [ต้องให้คนเติม]. Pure data, no DOM.

/** Narrator, while the camera sets off on a stage's first shot. */
export const STAGE_LINES = {
  stage1: 'Every sound left in the city drifts one way: to the Theater, and the one who swallows it.',
  stage2: 'Closer now. Even down here the last echoes are pulled toward the Theater.',
  stage3: 'The square before the Theater, where the whole city once came to listen.',
};

/** Mini-boss epithets, under the name while the camera holds on it. */
export const MINIBOSS_LINES = {
  muffler: 'The one who wraps every song in felt and never gives it back.',
  rammer: "The one born from the jam's last horn. It knows only one note: crash.",
};

/** Stage 3 ends on the Theater doors: the boss is behind them. */
export const THEATER_SHOT = {
  title: 'The Theater',
  sub: 'Behind these doors',
  say: 'The Theater... where something lies asleep.',
};

/** Said when the last mini-boss falls and the camera shows the open exit (no word repeats across stages). */
export const EXIT_LINES = {
  stage1: { title: 'The way is open', say: 'The way is open.' },
  stage2: { title: 'A path breaks free', say: 'A path breaks free. Follow it down.' },
  stage3: { title: 'The doors stand wide', say: "The doors stand wide. It's waiting." },
};

/** Narrator over the boss intro (camera on the stage). */
export const BOSS_LINE = 'The Sound Swallower. Once king of every stage, he swallowed every other sound to be the only one left.';

/** A new instrument: where it came from (small box, the game keeps running). */
export const INSTRUMENT_LINES = {
  guitar: [
    'Found in the rehearsal room under the tower, still in tune.',
    'Its first chord was the first sound the world had heard in a long time.',
  ],
  drum: [
    'The street drummer at the crossing kept the whole city on the beat.',
    'They swallowed his sound. His drum was still waiting.',
  ],
  flute: [
    'A girl played it on the platform for the last train every night.',
    'Her song was the last thing the tunnels heard.',
  ],
};

/**
 * Narrator voice (ElevenLabs, public/vo/game/, prompts in docs/voiceover-ingame.md): file and its
 * length in s (measured with ffmpeg), so shots can be timed before the audio is decoded.
 */
export const VOICE = {
  muffler: ['vo_name_hush', 4.01], rammer: ['vo_name_bellow', 3.95], // name + short epithet (trimmed)
  doors: ['vo_theater', 4.32], boss: ['vo_boss', 8.4],
  open_stage1: ['vo_open1', 1.6], open_stage2: ['vo_open2', 3.28], open_stage3: ['vo_open3', 4.0], // exit opened
  guitar: ['vo_guitar', 8.8], drum: ['vo_drum', 8.24], flute: ['vo_flute', 7.68],
};

/** Seconds a beat stays up: long enough to read, never past 6 s (design: 3–6 s). */
export function beatLength(lines, { perChar = 0.055, min = 3.5, max = 6 } = {}) {
  const chars = lines.join(' ').length;
  return Math.min(max, Math.max(min, chars * perChar));
}
