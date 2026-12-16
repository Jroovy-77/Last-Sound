"""Monster voices from real recordings (docs/sfx-plan.md 4.8, "เสียงจริง").

Writes sfx/monsters.json: every id of src/audio/monsters.js, rebuilt on FSD50K's CC0 field recordings
(pig squeals, dog growls, a wild animal's roar, mud, bubbles, a metal barrel, steam) pitched, filtered
and layered with a little synthesis. No human voices. The organisers approved FSD50K for the game
(16 Dec); without the files the game plays the synthesized fallback.

    python sfx/monsters_real.py
    python <sfx.py> render sfx/monsters.json --output sfx/render_m1
    python <sfx.py> export sfx/render_m1 --target web --output public/sfx/monsters
"""
import json
import os

DEV, EVAL = "fsd50k-dev", "fsd50k-eval"


def take(file, offset=0.0, lib=None, gain=None):
    t = {"file": file, "offset": offset}
    if lib:
        t["library"] = lib
    if gain is not None:
        t["gain_db"] = gain
    return t


def rec(lib, takes, length, cents=0, start=0.0, gain=0, filt=None, env=None, reverse=False, **extra):
    src = {"type": "sample", "library": lib, "file": takes, "cents": cents}
    if reverse:
        src["reverse"] = True
    L = {"source": src, "start": start, "length": length, "gain_db": gain}
    if filt:
        L["filter"] = filt
    L["env"] = env or fade(length)
    L.update(extra)
    return L


def fade(length, attack=0.003, tail=None):
    tail = tail or min(0.12, length * 0.4)
    return [[0, 0], [attack, 1], [length - tail, 1], [length, 0, "cos"]]


def lp(hz, q=0.707):
    return {"type": "lowpass", "cutoff": hz, "q": q}


def hp(hz, q=0.707):
    return {"type": "highpass", "cutoff": hz, "q": q}


def bp(hz, q=1.0):
    return {"type": "bandpass", "cutoff": hz, "q": q}


def tone(pitch, length, start=0.0, gain=0, wave="sine", env=None, **extra):
    L = {"source": {"type": "osc", "wave": wave}, "pitch": pitch, "start": start, "length": length,
         "gain_db": gain, "env": env or [[0, 0], [0.003, 1], [length, 0, "db"]]}
    L.update(extra)
    return L


def snd(id_, layers, trim, notes, vary=None, chain=None, variants=4):
    s = {"id": id_, "category": "foley", "layers": layers, "trim_db": trim, "notes": notes, "variants": variants}
    if vary:
        s["vary"] = vary
    if chain:
        s["chain"] = chain
    return s


# ---- recordings (Freesound numbers inside FSD50K; `samples --events` gave the offsets)
PIG_SQUEAL = [take("233177", 0.154), take("233176", 0.131), take("233176", 1.18), take("233178", 0.49)]
PIG_SQUEAL_2 = [take("233178", 2.146), take("233176", 1.18), take("233177", 0.154)]
PIG_SNORT = [take("233183", 0.0), take("233181", 0.3)]
CHEW = [take("370297", 2.397), take("370297", 2.908), take("370297", 1.016), take("370297", 0.484)]
GASP = [take("422342", 0.0), take("386573", 0.5)]
GROWL = [take("372535", 0.05), take("372536", 1.192), take("372536", 0.868), take("372535", 2.18)]
ROAR = [take("53759", 1.589), take("53759", 0.419), take("53760", 1.0)]
HORSE_BREATH = [take("275388", 0.0), take("275388", 1.5)]
BURP_ROAR = [take("345731", 0.971)]
SPLAT = [take("360942"), take("361030"), take("148972", 0.182)]
BUBBLES = [take("139769", 1.0), take("139769", 4.0), take("139769", 7.0)]
SPLASH = [take("164594", 0.0)]
BARREL = [take("340533", 0.227), take("340533", 0.741), take("340533", 1.206), take("340533", 1.682)]
STEAM = [take("234782", 0.0)]
METAL_HISS = [take("50620", 1.0), take("50620", 3.0)]
DRIP = [take("166952", 0.0), take("166958", 0.0)]
CRACKLE = [take("348940", 0.208), take("348941", 0.0)]

BLOWN = {"saturation": {"drive": 0.85, "mix": 0.75}}
SOFT_SAT = {"saturation": {"drive": 0.35, "mix": 0.35}}


def stalker():
    return [
        snd("stk_hurt", [
            rec(DEV, PIG_SQUEAL, 0.34, cents=500, filt=hp(350)),
            rec(DEV, [take("146963", 1.309)], 0.12, cents=300, gain=-10, filt=hp(2000)),
        ], -8, "Small eyeless biter hurt: a pig's squeal pushed up 5 semitones, so it reads as small, with a hiss.",
            vary={"pitch_cents": 150}, chain=SOFT_SAT),
        snd("stk_call", [
            rec(EVAL, CHEW, 0.42, cents=-300, filt=bp(1800, 0.8)),
            rec(DEV, PIG_SNORT, 0.45, cents=400, start=0.05, gain=-5, filt=hp(400)),
            tone(392, 0.36, start=0.1, gain=-20, wave="triangle", vibrato={"rate_hz": 9, "depth_cents": 70},
                 env=[[0, 0], [0.1, 1], [0.36, 0]]),
        ], -13, "Idle chitter: a wet mouth (chewing) and a snort, with a stolen G4 warbling inside it.",
            vary={"pitch_cents": 200, "time_pct": 10}),
        snd("stk_spawn", [
            rec(DEV, GASP, 0.4, cents=600, filt=bp(1500, 0.9)),
            tone([[0, 240], [0.08, 90, "exp"]], 0.09, start=0.33, gain=-6),
        ], -15, "Crawling out of the ground: a gasp, then a gulp.", vary={"pitch_cents": 150}),
        snd("stk_die", [
            rec(DEV, PIG_SQUEAL_2, 0.26, cents=500, filt=hp(400), env=fade(0.26, tail=0.15)),
        ], -12, "Death: the squeal cut short as the stolen notes spill out (enemy_burst plays over it).",
            vary={"pitch_cents": 150}),
    ]


def muffler():
    felt = lp(900)
    return [
        snd("muf_hurt", [
            rec(DEV, GROWL, 0.6, cents=-1000, filt=felt),
            tone([[0, 70], [0.3, 48, "exp"]], 0.32, gain=-6, filter=lp(200)),
        ], -6, "Giant felt cocoon hurt: a dog's growl 10 semitones down, heard through felt, chest thump under it.",
            vary={"pitch_cents": 100}, chain=SOFT_SAT),
        snd("muf_call", [
            rec(DEV, ROAR, 1.6, cents=-700, filt=lp(1100), env=[[0, 0], [0.25, 1, "cos"], [1.2, 0.8], [1.6, 0, "cos"]]),
            rec(DEV, HORSE_BREATH, 1.5, cents=-500, gain=-9, filt=lp(600)),
        ], -10, "Groan with a closed mouth: a wild animal's roar slowed and muffled, a horse's breath under it.",
            vary={"pitch_cents": 120}),
        snd("muf_spawn", [
            rec(DEV, HORSE_BREATH, 1.0, cents=-800, filt=lp(600), env=[[0, 0], [0.8, 1, "cos"], [1.0, 0]]),
        ], -10, "Rising: a deep breath swelling.", vary={"pitch_cents": 100}),
        snd("muf_die", [
            rec(DEV, BURP_ROAR, 1.4, cents=-900, filt=lp(1000), env=fade(1.4, tail=0.6)),
            rec(DEV, GROWL, 1.0, cents=-1400, start=0.1, gain=-6, filt=lp(500), env=fade(1.0, tail=0.6)),
        ], -7, "Collapse: a deep roar slowed to a long sag, a growl dying under it.", vary={"pitch_cents": 80}),
    ]


def sludge():
    return [
        snd("slg_hurt", [
            rec(DEV, SPLAT, 0.32, cents=-300),
            rec(EVAL, BUBBLES, 0.25, cents=-500, start=0.03, gain=-6, filt=lp(2500)),
        ], -8, "Sewer mud hurt: a splat and bubbles out of the wound.", vary={"pitch_cents": 200}),
        snd("slg_call", [
            rec(EVAL, BUBBLES, 0.85, cents=-700, filt=lp(1500)),
            rec(DEV, BURP_ROAR, 0.7, cents=-500, gain=-7, filt=lp(700)),
        ], -12, "Gurgle: bubbles slowed down and a throat drowning in mud.", vary={"pitch_cents": 180}),
        snd("slg_spawn", [
            rec(EVAL, BUBBLES, 0.7, cents=-900, filt=lp(1200), env=[[0, 0], [0.4, 1, "cos"], [0.7, 0]]),
            rec(DEV, SPLAT, 0.3, cents=-500, start=0.35, gain=-4),
        ], -12, "Crawling out of a drain.", vary={"pitch_cents": 150}),
        snd("slg_die", [
            rec(DEV, SPLASH, 0.8, cents=-400, filt=lp(3000)),
            rec(DEV, SPLAT, 0.35, cents=-700, gain=-3),
        ], -9, "The blob gives way: a wet slump.", vary={"pitch_cents": 150}),
        snd("slg_spit", [
            rec(DEV, SPLAT, 0.25, cents=300, filt=hp(300)),
        ], -10, "A wad of mud thrown (Sludge's ranged attack).", vary={"pitch_cents": 150}),
    ]


def leaker():
    return [
        snd("lkr_hurt", [
            rec(DEV, BARREL, 0.5, cents=-300),
            rec(DEV, STEAM, 0.4, start=0.01, gain=-8, filt=hp(2000)),
        ], -8, "Toxic barrel hurt: a metal barrel dented, chemical hissing out.", vary={"pitch_cents": 120}),
        snd("lkr_call", [
            rec(DEV, METAL_HISS, 0.9, filt=bp(4000, 0.8), env=[[0, 0], [0.1, 1], [0.7, 0.7], [0.9, 0]]),
            rec(DEV, DRIP, 0.4, start=0.45, gain=-6),
        ], -14, "Idle: a hissing leak and a drip.", vary={"pitch_cents": 150}),
        snd("lkr_spawn", [
            rec(DEV, BARREL, 0.6, cents=-600),
            rec(DEV, STEAM, 0.5, start=0.05, gain=-10, filt=hp(3000)),
        ], -12, "The barrel set down.", vary={"pitch_cents": 100}),
        snd("lkr_die", [
            rec(DEV, [take("340533", 2.567), take("340533", 2.118)], 0.8, cents=-500),
            rec(DEV, METAL_HISS, 1.2, start=0.05, gain=-5, filt=hp(1500), env=fade(1.2, tail=0.5)),
            rec(DEV, [take("415668", 0.0)], 1.0, start=0.1, gain=-8, filt=lp(3000), env=fade(1.0, tail=0.5)),
        ], -8, "The barrel bursts and empties.", vary={"pitch_cents": 100}),
    ]


def woofer():
    return [
        snd("wfr_hurt", [
            rec(DEV, BURP_ROAR, 0.3, cents=-600, filt=lp(1500)),
            rec(DEV, CRACKLE, 0.25, gain=-5, filt=bp(1800, 1)),
        ], -8, "Stage speaker hurt: the cone bottoms out with a crackle.", vary={"pitch_cents": 120}, chain=BLOWN),
        snd("wfr_call", [
            rec(DEV, ROAR, 0.9, cents=-500, filt=bp(500, 0.9), tremolo={"rate_hz": 9, "depth": 0.5}),
        ], -12, "The city's last radio voice: a roar through a blown speaker.", vary={"pitch_cents": 140}, chain=BLOWN),
        snd("wfr_spawn", [
            tone(50, 0.5, wave="square", filter=lp(400), env=[[0, 0], [0.02, 1], [0.5, 0]]),
            rec(DEV, CRACKLE, 0.4, gain=-4),
        ], -12, "Switched on: hum and crackle.", chain=BLOWN),
        snd("wfr_die", [
            rec(DEV, BURP_ROAR, 1.0, cents=-1200, filt=lp(1200), env=fade(1.0, tail=0.5)),
            rec(DEV, CRACKLE, 0.5, gain=-4),
        ], -8, "Switched off for good: a voice sliding down and a last crackle.", chain=BLOWN),
    ]


def project():
    return {
        "schema": "sound-effects/1",
        "title": "Last Sound - monsters (recorded)",
        "seed": 1216,
        "variants": 4,
        "channels": 1,
        "style": {"tilt_db": -1.5},
        "notes": "FSD50K CC0 recordings layered with synthesis. Approved by the organisers (16 Dec). Fallback: src/audio/monsters.js.",
        "sounds": stalker() + muffler() + sludge() + leaker() + woofer(),
    }


# ---- choices for the team (render with --alts): A is the shipped design, B and C each move one way
CAT_HISS = [take("146961", 0.0), take("146962", 0.0)]


def stalker_alts():
    """A: pig squeal +5 st (small, animal). B: thin and insect-like, a screech that rattles.
    C: heavier and meaner, less pitched up, a growl under it."""
    b = [
        snd("stk_hurt_b", [
            rec(DEV, PIG_SQUEAL, 0.28, cents=900, filt=bp(3200, 1.2), tremolo={"rate_hz": 42, "depth": 0.7}),
            rec(DEV, CAT_HISS, 0.2, cents=500, gain=-4, filt=hp(2500)),
        ], -9, "B insect: the squeal thin and high (+9 st, band 3.2 kHz), rattling at 42 Hz, a hiss on top.",
            vary={"pitch_cents": 150}),
        snd("stk_call_b", [
            rec(EVAL, CHEW, 0.42, cents=200, filt=bp(2200, 0.7), tremolo={"rate_hz": 30, "depth": 0.9}),
            rec(DEV, CAT_HISS, 0.4, cents=300, start=0.05, gain=-6, filt=hp(3000)),
        ], -13, "B insect: clicking chitter (chewing sped up, gated at 30 Hz) and a hiss.", vary={"pitch_cents": 200}),
        snd("stk_die_b", [
            rec(DEV, PIG_SQUEAL_2, 0.2, cents=1000, filt=bp(3500, 1.2), env=fade(0.2, tail=0.14)),
            rec(DEV, CAT_HISS, 0.25, gain=-6, filt=hp(3000)),
        ], -12, "B insect: a thin screech cut off, a last hiss.", vary={"pitch_cents": 150}),
    ]
    c = [
        snd("stk_hurt_c", [
            rec(DEV, PIG_SQUEAL, 0.36, cents=200, filt=hp(250)),
            rec(DEV, GROWL, 0.3, cents=300, gain=-5, filt=lp(2500)),
        ], -7, "C meaner: squeal only +2 st, a dog's growl under it, more drive.",
            vary={"pitch_cents": 120}, chain={"saturation": {"drive": 0.6, "mix": 0.5}}),
        snd("stk_call_c", [
            rec(DEV, GROWL, 0.55, cents=500, filt=bp(1200, 0.8)),
            rec(EVAL, CHEW, 0.35, cents=-500, start=0.08, gain=-6, filt=bp(1500, 0.8)),
        ], -12, "C meaner: a small growl (+5 st) with a wet mouth.", vary={"pitch_cents": 150}),
        snd("stk_die_c", [
            rec(DEV, PIG_SQUEAL_2, 0.3, cents=200, filt=hp(300), env=fade(0.3, tail=0.18)),
            rec(DEV, GROWL, 0.3, cents=0, gain=-6, filt=lp(1500), env=fade(0.3, tail=0.2)),
        ], -11, "C meaner: a lower squeal and a growl dying.", vary={"pitch_cents": 120},
            chain={"saturation": {"drive": 0.6, "mix": 0.5}}),
    ]
    return b + c


def muffler_alts():
    """A: growl -10 st through felt. B: deeper and heavier, more sub, darker.
    C: scarier and more open, less felt, a breath sucked in before the groan."""
    b = [
        snd("muf_hurt_b", [
            rec(DEV, GROWL, 0.75, cents=-1600, filt=lp(600)),
            tone([[0, 60], [0.4, 38, "exp"]], 0.42, gain=-2, filter=lp(160)),
        ], -5, "B heavier: growl -16 st, darker felt (600 Hz), a big sub thump.",
            vary={"pitch_cents": 80}, chain={"saturation": {"drive": 0.5, "mix": 0.5}}),
        snd("muf_call_b", [
            rec(DEV, ROAR, 2.0, cents=-1100, filt=lp(700), env=[[0, 0], [0.4, 1, "cos"], [1.5, 0.8], [2.0, 0, "cos"]]),
            tone([[0, 41], [1.0, 46, "exp"], [2.0, 38, "exp"]], 2.0, gain=-8, env=[[0, 0], [0.5, 1, "cos"], [2.0, 0, "cos"]]),
        ], -10, "B heavier: the roar -11 st and slower (2 s), with a sub groan under it.", vary={"pitch_cents": 100}),
        snd("muf_die_b", [
            rec(DEV, BURP_ROAR, 1.8, cents=-1400, filt=lp(700), env=fade(1.8, tail=0.8)),
            tone([[0, 55], [1.6, 28, "exp"]], 1.7, gain=-6, env=fade(1.7, tail=0.8)),
        ], -7, "B heavier: a long sinking roar and the sub falling with it.", vary={"pitch_cents": 80}),
    ]
    c = [
        snd("muf_hurt_c", [
            rec(DEV, GROWL, 0.6, cents=-700, filt=lp(2200)),
            rec(DEV, ROAR, 0.4, cents=-500, gain=-6, filt=lp(2000)),
        ], -6, "C scarier: less felt (2.2 kHz), growl -7 st with a roar inside it.",
            vary={"pitch_cents": 100}, chain={"saturation": {"drive": 0.45, "mix": 0.4}}),
        snd("muf_call_c", [
            rec(DEV, HORSE_BREATH, 0.6, cents=-500, filt=lp(1500), reverse=True,
                env=[[0, 0], [0.55, 1, "cos"], [0.6, 0]]),
            rec(DEV, ROAR, 1.5, cents=-400, start=0.55, filt=lp(2500), env=[[0, 0], [0.05, 1], [1.0, 0.8], [1.5, 0, "cos"]]),
        ], -10, "C scarier: a breath sucked in backwards, then the roar opens (-4 st, brighter).", vary={"pitch_cents": 100}),
        snd("muf_die_c", [
            rec(DEV, BURP_ROAR, 1.2, cents=-600, filt=lp(2500), env=fade(1.2, tail=0.5)),
            rec(DEV, HORSE_BREATH, 1.2, cents=-700, start=0.3, gain=-6, filt=lp(1200), env=fade(1.2, tail=0.6)),
        ], -7, "C scarier: an open roar, then a long last breath.", vary={"pitch_cents": 80}),
    ]
    return b + c


def alts_project():
    keep = {"stk_hurt", "stk_call", "stk_die", "muf_hurt", "muf_call", "muf_die"}
    a = [dict(s, id=s["id"] + "_a", notes="A (now in the game): " + s["notes"]) for s in stalker() + muffler() if s["id"] in keep]
    p = project()
    p["title"] = "Last Sound - Stalker / Muffler choices"
    p["sounds"] = a + stalker_alts() + muffler_alts()
    p["sounds"].sort(key=lambda s: s["id"])
    return p


if __name__ == "__main__":
    import sys
    alts = "--alts" in sys.argv
    name = "monsters_alts.json" if alts else "monsters.json"
    data = alts_project() if alts else project()
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), name), "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    print(f"wrote sfx/{name},", len(data["sounds"]), "sounds")
