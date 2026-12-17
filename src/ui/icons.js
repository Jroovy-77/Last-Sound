// Skill and card icons (public/icons, 256px copies of "Image Skill/").
const FILES = {
  wave: 'central_push_wave', shield: 'central_lullaby_shield', echo: 'central_echo', finale: 'central_finale',
  chain: 'guitar_chain_strum', sustain: 'guitar_sustain', snare: 'guitar_string_snare', power: 'guitar_power_chord',
  feedback: 'guitar_feedback_loop', serenade: 'guitar_serenade', encore: 'guitar_encore_riff',
  pound: 'drum_ground_pound', march: 'drum_marching_beat', tremor: 'drum_tremor_line', heartbeat: 'drum_heartbeat',
  totem: 'drum_war_drum_totem', thunder: 'drum_thunder_roll', crescendo: 'drum_crescendo_slam',
  gale: 'flute_gale_dash', frost: 'flute_frost_note', whirl: 'flute_whirlwind', trill: 'flute_piercing_trill',
  fog: 'flute_fog_veil', pied: 'flute_pied_melody', clear: 'flute_clear_air',
  louder: 'card_louder',
  // "New instrument" cards, keyed by instrument id
  guitar: 'instrument_guitar', drum: 'instrument_drum', flute: 'instrument_flute',
};

/** <img> for a skill or card id; '' when there is no art. */
export function skillIcon(id) {
  // relative URL: the build also runs from an itch.io subfolder (vite base './')
  return FILES[id] ? `<img class="skill-icon" src="./icons/${FILES[id]}.png" alt="">` : '';
}

// Attack pattern glyphs (ui/cardInfo.js patternOf): the kid is the dot, the stroke is where it hits.
const KID = '<circle cx="12" cy="17" r="1.8" fill="currentColor" stroke="none"/>';
const PATTERN_SVG = {
  fan: `${KID}<path d="M12 17 L4 6 A11 11 0 0 1 20 6 Z"/>`,
  ring: '<circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="8"/>',
  line: `${KID}<path d="M12 14 V2"/><path d="M9 5 L12 2 L15 5"/>`,
  spread: `${KID}<path d="M12 14 V3 M10 14 L4 5 M14 14 L20 5"/>`,
  missile: `${KID}<path d="M12 14 C 8 10, 6 7, 7 3 M12 14 C 16 10, 18 7, 17 3"/><circle cx="7" cy="3" r="1"/><circle cx="17" cy="3" r="1"/>`,
  slam: '<path d="M4 18 H20"/><path d="M12 4 V12 M8 9 L12 13 L16 9"/><path d="M6 21 L8 18 M18 21 L16 18"/>',
  shield: '<path d="M12 3 L19 6 V11 C19 16 15.5 19.5 12 21 C8.5 19.5 5 16 5 11 V6 Z"/>',
  chain: `${KID}<path d="M12 15 L6 9 L13 6 L18 2"/><circle cx="6" cy="9" r="1.4"/><circle cx="13" cy="6" r="1.4"/><circle cx="18" cy="2.5" r="1.2"/>`,
  zone: '<circle cx="12" cy="11" r="7" stroke-dasharray="2.5 2"/><circle cx="12" cy="11" r="2.5"/>',
  buff: '<path d="M12 20 V6 M7 11 L12 6 L17 11"/><path d="M7 4 H17"/>',
};

/** Small line glyph of an attack pattern ('fan', 'ring', ...); '' if unknown. */
export function patternIcon(p) {
  const d = PATTERN_SVG[p];
  return d ? `<svg class="pattern-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>` : '';
}
