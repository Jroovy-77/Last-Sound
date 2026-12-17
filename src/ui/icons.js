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
