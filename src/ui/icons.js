// Skill icons (public/icons, 256px copies of "Image Skill/"). Skills without art yet
// (fog, pied, clear, the new-instrument card) are left out and show as text only.
const FILES = {
  wave: 'central_push_wave', shield: 'central_lullaby_shield', echo: 'central_echo', finale: 'central_finale',
  chain: 'guitar_chain_strum', sustain: 'guitar_sustain', snare: 'guitar_string_snare', power: 'guitar_power_chord',
  feedback: 'guitar_feedback_loop', serenade: 'guitar_serenade', encore: 'guitar_encore_riff',
  pound: 'drum_ground_pound', march: 'drum_marching_beat', tremor: 'drum_tremor_line', heartbeat: 'drum_heartbeat',
  totem: 'drum_war_drum_totem', thunder: 'drum_thunder_roll', crescendo: 'drum_crescendo_slam',
  gale: 'flute_gale_dash', frost: 'flute_frost_note', whirl: 'flute_whirlwind', trill: 'flute_piercing_trill',
};

/** <img> for a skill id (or 'louder'); '' when there is no art. */
export function skillIcon(id) {
  const file = id === 'louder' ? 'card_louder.webp' : FILES[id] && `${FILES[id]}.png`;
  // relative URL: the build also runs from an itch.io subfolder (vite base './')
  return file ? `<img class="skill-icon ${id === 'louder' ? 'framed' : ''}" src="./icons/${file}" alt="">` : '';
}
