"""Builds sfx/project.json for Last Sound (sfx-skill schema sound-effects/1).

Layer B of docs/sfx-plan.md — 12 instrument beats (3 instruments x 4 chords),
3 instrument combo layers, 4 combo effect layers and the band bonus.
Every sound is synthesis only (no recordings, no sample banks).

Run:  python sfx/build_project.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import layer_a  # noqa: E402  combat, enemies, progression, stage (docs/sfx-plan.md 4.2-4.5)


def hz(midi):
    return round(440.0 * 2 ** ((midi - 69) / 12), 3)


def decay(attack, length, peak=1.0):
    """Gain curve: fast rise, then a dB fall to silence at `length`."""
    return [[0, 0], [attack, peak, "db"], [length, 0]]


# ---------------------------------------------------------------- guitar
# Open-position voicings, low string first (MIDI).
GTR_VOICING = {
    "C": [48, 52, 55, 60, 64],
    "G": [43, 47, 50, 55, 59, 67],
    "Am": [45, 52, 57, 60, 64],
    "F": [41, 48, 53, 57, 60, 65],
}
STRUM_GAP = 0.012
GTR_LEN = 1.4


def guitar(chord):
    layers = []
    notes = GTR_VOICING[chord]
    for i, m in enumerate(notes):
        t = i * STRUM_GAP
        f = hz(m)
        # string: bright saw that darkens as it rings (Karplus-Strong-like)
        layers.append({
            "source": {"type": "osc", "wave": "saw"},
            "start": t, "length": GTR_LEN, "pitch": f,
            "filter": {"type": "lowpass", "cutoff": [[0, min(f * 24, 9000)], [0.15, min(f * 10, 5000)], [GTR_LEN, f * 3.5]], "q": 0.9},
            "env": decay(0.002, GTR_LEN),
            "gain_db": -9 - (1.5 if m < 50 else 0),
        })
        # fundamental reinforcement, soft and round
        layers.append({
            "source": {"type": "osc", "wave": "triangle"},
            "start": t, "length": GTR_LEN, "pitch": f,
            "env": decay(0.003, GTR_LEN),
            "gain_db": -20,
        })
        # pick click per string
        layers.append({
            "source": {"type": "noise", "color": "white"},
            "start": t, "length": 0.006,
            "filter": {"type": "highpass", "cutoff": 2500},
            "env": {"attack": 0.0005, "decay": 0.0055},
            "gain_db": -16,
        })
    # wooden body knock under the strum
    layers.append({
        "source": {"type": "modal", "material": "wood", "ratios": [1, 2.07, 3.3, 4.6], "hardness": 0.35},
        "start": 0, "length": 0.25, "pitch": 108,
        "gain_db": -14,
    })
    return {
        "id": f"gtr_{chord.lower()}", "category": "magic", "trim_db": -3,
        "layers": layers,
        "vary": {"pitch_cents": 6, "time_pct": 6, "cutoff_cents": 80, "gain_db": 1.2},
        "notes": f"Guitar beat, chord {chord}: down-strum, dry (zone reverb is added at runtime).",
    }


# ---------------------------------------------------------------- drum
DRUM_ROOT = {"C": 48, "G": 43, "Am": 45, "F": 41}  # C3 G2 A2 F2
DRUM_LEN = 0.6


def drum(chord):
    f = hz(DRUM_ROOT[chord])
    layers = [
        # stick on rim
        {"source": {"type": "noise", "color": "white"}, "start": 0, "length": 0.004,
         "filter": {"type": "highpass", "cutoff": 3000},
         "env": {"attack": 0.0003, "decay": 0.0037}, "gain_db": -8},
        # tuned tom skin, a semitone drop as the head settles
        {"source": {"type": "modal", "t_d": 40, "shape": "membrane", "modes": 8, "hardness": 0.7},
         "start": 0, "length": DRUM_LEN, "pitch": f,
         "gain_db": 0},
        # snare wires
        {"source": {"type": "noise", "color": "white"}, "start": 0.001, "length": 0.16,
         "filter": {"type": "bandpass", "cutoff": 4200, "q": 0.8},
         "env": {"attack": 0.001, "decay": 0.159}, "gain_db": 2},
        # shell crack in the mids, so it reads on small speakers
        {"source": {"type": "noise", "color": "pink"}, "start": 0, "length": 0.05,
         "filter": {"type": "bandpass", "cutoff": 900, "q": 1.2},
         "env": {"attack": 0.0005, "decay": 0.0495}, "gain_db": 4},
        # low thump
        {"source": {"type": "osc", "wave": "sine"}, "start": 0, "length": 0.28,
         "pitch": [[0, f * 1.5], [0.09, f * 0.7]],
         "env": decay(0.002, 0.28), "gain_db": -4},
    ]
    return {
        "id": f"drm_{chord.lower()}", "category": "impact", "trim_db": -3,
        "layers": layers,
        "chain": {"saturation": {"drive": 0.55, "mix": 0.55}},
        "vary": {"pitch_cents": 8, "time_pct": 5, "cutoff_cents": 120, "gain_db": 1.5},
        "notes": f"Drum beat, chord {chord}: tom tuned to {chord[0]}, snare wires, thump; saturation for small speakers.",
    }


# ---------------------------------------------------------------- flute
FLUTE_LINE = {  # two notes inside each chord, second one held
    "C": [76, 79],   # E5 G5
    "G": [71, 74],   # B4 D5
    "Am": [69, 76],  # A4 E5
    "F": [72, 77],   # C5 F5
}


def flute(chord):
    a, b = (hz(m) for m in FLUTE_LINE[chord])
    n1, n2_start, n2_len = 0.17, 0.15, 0.55
    layers = []
    for (f, st, ln, g) in [(a, 0.03, n1, 0), (b, 0.03 + n2_start, n2_len, -1)]:
        layers.append({"source": {"type": "osc", "wave": "sine"}, "start": st, "length": ln, "pitch": f,
                       "vibrato": {"rate_hz": 5, "depth_cents": 10},
                       "env": [[0, 0], [0.035, 1], [ln * 0.7, 0.8], [ln, 0]], "gain_db": g})
        layers.append({"source": {"type": "osc", "wave": "triangle"}, "start": st, "length": ln, "pitch": f * 2,
                       "env": [[0, 0], [0.04, 1], [ln * 0.7, 0.6], [ln, 0]], "gain_db": g - 20})
        # breath riding on the note
        layers.append({"source": {"type": "noise", "color": "pink"}, "start": st, "length": ln,
                       "filter": {"type": "bandpass", "cutoff": f * 2, "q": 2},
                       "env": [[0, 0], [0.03, 1], [ln, 0]], "gain_db": g - 8})
    # chiff: a puff of air before the first note
    layers.append({"source": {"type": "noise", "color": "white"}, "start": 0, "length": 0.05,
                   "filter": {"type": "bandpass", "cutoff": 3200, "q": 1.2},
                   "env": [[0, 0], [0.025, 1], [0.05, 0]], "gain_db": -6})
    return {
        "id": f"flt_{chord.lower()}", "category": "magic", "trim_db": -3, "variants": 3,
        "layers": layers,
        "vary": {"pitch_cents": 5, "time_pct": 6, "cutoff_cents": 60, "gain_db": 1},
        "notes": f"Flute beat, chord {chord}: two notes of the chord with breath and chiff.",
    }


# ---------------------------------------------------------------- combo layers (instrument)
def gtr_combo():
    layers = []
    # fast down-up-down of muted strings over the 3rd beat
    for i, t in enumerate([0.0, 0.06, 0.12]):
        layers.append({"source": {"type": "noise", "color": "pink"}, "start": t, "length": 0.07,
                       "filter": {"type": "bandpass", "cutoff": 1800 + 400 * i, "q": 1.5},
                       "env": {"attack": 0.002, "decay": 0.068}, "gain_db": 10 - 2 * i})
    layers.append({"source": {"type": "osc", "wave": "sine"}, "start": 0, "length": 0.9,
                   "pitch": [[0, 65.41], [0.9, 61.0]],
                   "env": [[0, 0], [0.12, 1], [0.9, 0, "db"]], "gain_db": -8})
    return {"id": "gtr_combo", "category": "magic", "variants": 2, "layers": layers,
            "chain": {"saturation": {"drive": 0.3, "mix": 0.35}},
            "vary": {"time_pct": 6, "gain_db": 1},
            "notes": "Plays on top of the 3rd beat when a combo fires with guitar: muted rake + sub swell."}


def drm_combo():
    layers = []
    for i, t in enumerate([0.0, 0.035, 0.07, 0.105]):  # flam roll
        layers.append({"source": {"type": "noise", "color": "white"}, "start": t, "length": 0.12,
                       "filter": {"type": "bandpass", "cutoff": 3800, "q": 0.9},
                       "env": {"attack": 0.001, "decay": 0.119}, "gain_db": -4 + i})
    layers.append({"source": {"type": "osc", "wave": "sine"}, "start": 0.105, "length": 0.5,
                   "pitch": [[0, 110], [0.18, 45]], "env": decay(0.002, 0.5), "gain_db": 0})
    return {"id": "drm_combo", "category": "impact", "variants": 2, "layers": layers,
            "chain": {"saturation": {"drive": 0.45, "mix": 0.5}},
            "vary": {"time_pct": 5, "gain_db": 1},
            "notes": "Plays on top of the 3rd beat when a combo fires with drum: snare roll into a boom."}


def flt_combo():
    layers = [
        {"source": {"type": "noise", "color": "pink"}, "start": 0, "length": 0.7,
         "filter": {"type": "bandpass", "cutoff": [[0, 500], [0.35, 3500], [0.7, 1500]], "q": 2.5},
         "env": [[0, 0], [0.3, 1, "cos"], [0.7, 0]], "gain_db": 4},
        {"source": {"type": "osc", "wave": "sine"}, "start": 0.05, "length": 0.65,
         "pitch": [[0, 523.25], [0.3, 1046.5]], "vibrato": {"rate_hz": 6, "depth_cents": 15},
         "env": [[0, 0], [0.3, 1], [0.65, 0, "db"]], "gain_db": -10},
    ]
    return {"id": "flt_combo", "category": "magic", "variants": 2, "layers": layers,
            "vary": {"time_pct": 6, "cutoff_cents": 80, "gain_db": 1},
            "notes": "Plays on top of the 3rd beat when a combo fires with flute: rising gust + whistle C5 to C6."}


# ---------------------------------------------------------------- combo effect layers
def combo_wave():
    return {"id": "combo_wave", "category": "magic", "variants": 2,
            "layers": [
                {"source": {"type": "noise", "color": "pink"}, "start": 0, "length": 0.65,
                 "filter": {"type": "bandpass", "cutoff": [[0, 300], [0.22, 2200], [0.65, 700]], "q": 1.8},
                 "env": [[0, 0], [0.18, 1, "cos"], [0.65, 0]], "gain_db": 6},
                {"source": {"type": "osc", "wave": "sine"}, "start": 0.15, "length": 0.6,
                 "pitch": [[0, 98], [0.6, 55]], "env": decay(0.01, 0.6), "gain_db": -4},
            ],
            "vary": {"time_pct": 6, "cutoff_cents": 100, "gain_db": 1},
            "notes": "คลื่นผลัก (C-G-C): a wide push of air with weight under it."}


def combo_shield():
    return {"id": "combo_shield", "category": "magic", "variants": 2,
            "recipe": "magic.heal", "params": {"base_hz": 523.25, "note_spacing": 0.08},
            "vary": {"base_hz": 0},
            "notes": "โล่เพลงกล่อม (Am-F-Am): warm rising major figure on C5."}


def combo_echo():
    layers = []
    for i, (m, t) in enumerate([(72, 0.0), (69, 0.16), (65, 0.32)]):  # C5 A4 F4, descending like an echo
        layers.append({"source": {"type": "fm", "ratio": 3.5, "index": [[0, 2.2], [0.5, 0.2]]},
                       "start": t, "length": 0.7, "pitch": hz(m),
                       "env": decay(0.002, 0.7), "gain_db": -3 * i})
    return {"id": "combo_echo", "category": "magic", "variants": 2, "layers": layers,
            "chain": {"delay": {"time": 0.16, "feedback": 0.35, "mix": 0.3, "damping_hz": 3500}},
            "vary": {"pitch_cents": 0, "time_pct": 4, "gain_db": 1},
            "notes": "เสียงสะท้อน (C-Am-F): bell notes C5 A4 F4 falling, each echoing."}


def combo_finale():
    layers = []
    for t, notes in [(0.0, [53, 57, 60]), (0.18, [55, 59, 62]), (0.36, [48, 60, 64, 67, 72])]:  # F, G, C
        ln = 0.3 if t < 0.36 else 1.6
        for m in notes:
            layers.append({"source": {"type": "fm", "ratio": 1, "index": [[0, 3.0], [0.25, 1.4], [ln, 0.8]]},
                           "start": t, "length": ln, "pitch": hz(m),
                           "env": [[0, 0], [0.02, 1], [ln * 0.6, 0.7], [ln, 0, "db"]],
                           "gain_db": -8 if t < 0.36 else -6})
    layers.append({"source": {"type": "osc", "wave": "sine"}, "start": 0.36, "length": 1.2,
                   "pitch": [[0, 65.41], [1.2, 40]], "env": decay(0.004, 1.2), "gain_db": 0})
    layers.append({"source": {"type": "noise", "color": "white"}, "start": 0.36, "length": 1.5,
                   "filter": {"type": "highpass", "cutoff": 6000},
                   "env": [[0, 0], [0.01, 1], [1.5, 0, "db"]], "gain_db": -14})
    for i, (m, t) in enumerate([(84, 0.45), (88, 0.55), (91, 0.62), (96, 0.75), (91, 0.9), (100, 1.05)]):
        layers.append({"source": {"type": "osc", "wave": "sine"}, "start": t, "length": 0.35, "pitch": hz(m),
                       "env": decay(0.001, 0.35), "gain_db": -16 - i})
    return {"id": "combo_finale", "category": "magic", "variants": 2, "layers": layers, "peak_at": 0.41,
            "chain": {"saturation": {"drive": 0.25, "mix": 0.3}},
            "vary": {"time_pct": 3, "gain_db": 1},
            "notes": "ท่าไม้ตาย (F-G-C): brassy FM cadence F G C, boom and glitter on the C."}


def band_bonus():
    return {"id": "band_bonus", "category": "magic", "variants": 1,
            "recipe": "magic.sparkle", "params": {"centre_hz": 2093, "length": 1.0, "density": 18, "air_db": -20},
            "notes": "Band bonus (3 instruments in one combo): bright glitter over the combo."}


# ---------------------------------------------------------------- project
def build():
    chords = ["C", "G", "Am", "F"]
    sounds = [guitar(c) for c in chords] + [drum(c) for c in chords] + [flute(c) for c in chords]
    sounds += [gtr_combo(), drm_combo(), flt_combo(),
               combo_wave(), combo_shield(), combo_echo(), combo_finale(), band_bonus()]
    sounds += layer_a.combat() + layer_a.progression() + layer_a.alive()
    flows = [
        {"name": "guitar C G Am F", "sounds": ["gtr_c", "gtr_g", "gtr_am", "gtr_f"], "gap": -1.0},
        {"name": "drum C G Am F", "sounds": ["drm_c", "drm_g", "drm_am", "drm_f"], "gap": -0.2},
        {"name": "flute C G Am F", "sounds": ["flt_c", "flt_g", "flt_am", "flt_f"], "gap": -0.35},
        {"name": "คลื่นผลัก guitar", "sounds": ["gtr_c", "gtr_g", "gtr_c", "gtr_combo", "combo_wave"], "gap": -1.0},
        {"name": "ท่าไม้ตาย drum", "sounds": ["drm_f", "drm_g", "drm_c", "drm_combo", "combo_finale"], "gap": -0.2},
        {"name": "เสียงสะท้อน flute", "sounds": ["flt_c", "flt_am", "flt_f", "flt_combo", "combo_echo"], "gap": -0.35},
    ] + layer_a.flows()
    return {
        "schema": "sound-effects/1",
        "title": "Last Sound",
        "seed": 1216,
        "variants": 4,
        "channels": 1,
        "style": {"tilt_db": -1.5},
        "sounds": sounds,
        "flows": flows,
        "notes": "Synthesis only. Dry masters: zone reverb, Muffler low-pass and ducking are runtime (src/audio). See docs/sfx-plan.md.",
    }


if __name__ == "__main__":
    out = Path(__file__).with_name("project.json")
    out.write_text(json.dumps(build(), ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote sfx/{out.name}")
