"""Layer A of docs/sfx-plan.md: combat, enemies, progression and stage one-shots.

Imported by build_project.py. Synthesis only. Every tonal sound sits in C major pentatonic
(C D E G A) so it never clashes with the chords the player presses.
"""


def hz(midi):
    return round(440.0 * 2 ** ((midi - 69) / 12), 3)


def decay(attack, length):
    return [[0, 0], [attack, 1, "db"], [length, 0]]


def noise(color, start, length, filt, env, gain):
    return {"source": {"type": "noise", "color": color}, "start": start, "length": length,
            "filter": filt, "env": env, "gain_db": gain}


def sine(pitch, start, length, env, gain, wave="sine", **extra):
    return {"source": {"type": "osc", "wave": wave}, "start": start, "length": length,
            "pitch": pitch, "env": env, "gain_db": gain, **extra}


def modal(pitch, start, length, gain, **src):
    return {"source": {"type": "modal", **src}, "start": start, "length": length, "pitch": pitch, "gain_db": gain}


def snd(id_, category, layers, trim, notes, variants=None, vary=None, chain=None, **extra):
    s = {"id": id_, "category": category, "layers": layers, "trim_db": trim, "notes": notes}
    if variants:
        s["variants"] = variants
    if vary:
        s["vary"] = vary
    if chain:
        s["chain"] = chain
    s.update(extra)
    return s


BELL = [1, 2.0, 2.4, 3.0, 4.5, 5.9]  # a church-bell-like set of partials


# ---------------------------------------------------------------- kill chain (round "alive", step 2)
BURST_STEPS = [72, 74, 76, 79, 81, 84, 86, 88]  # C5 D5 E5 G5 A5 C6 D6 E6


def burst_chain():
    """enemy_burst_1..8: the swallowed sound pops back out, one pentatonic step higher per kill in a chain."""
    out = []
    for i, m in enumerate(BURST_STEPS):
        layers = [
            noise("white", 0, 0.08, {"type": "highpass", "cutoff": 1500},
                  [[0, 0], [0.075, 1], [0.08, 0]], -10),                                   # sound sucked back
            modal(hz(m + 12), 0.08, 0.15, 0, material="glass", hardness=0.8, modes=4),    # glass pop an octave up
            sine([[0, hz(m - 5)], [0.12, hz(m)]], 0.085, 0.22, decay(0.004, 0.22), -5),   # a fourth below, rising to the step
        ]
        if i == len(BURST_STEPS) - 1:  # top of the chain: glitter
            layers += [sine(hz(m + 12 + k), 0.1 + 0.05 * j, 0.2, decay(0.001, 0.2), -14 - 2 * j)
                       for j, k in enumerate([0, 7, 12])]
        out.append(snd(f"enemy_burst_{i + 1}", "magic", layers, -11,
                       f"A Stalker breaks, chain step {i + 1} of 8 (kills within 1.2 s climb the steps).",
                       variants=3, vary={"pitch_cents": 8, "time_pct": 8, "gain_db": 1.5}))
    return out


def alive():
    """Multi-kill, combo glint and the dead city's far-off events (docs/sfx-plan.md, round 2-5)."""
    return [
        snd("multi_kill", "magic", [
            sine(hz(m), 0.045 * i, 0.35, decay(0.002, 0.35), -2 * i) for i, m in enumerate([72, 76, 79, 84])
        ] + [noise("white", 0, 0.5, {"type": "highpass", "cutoff": 6000}, {"attack": 0.01, "decay": 0.49}, -18)],
            -8, "One attack breaks 3 or more: a quick C arpeggio and air.", variants=2, vary={"time_pct": 5}),
        snd("combo_glint", "magic", [
            sine(hz(m), t, 0.25, decay(0.001, 0.25), -6 - i)
            for i, (m, t) in enumerate([(96, 0), (91, 0.07), (100, 0.13), (96, 0.22), (103, 0.3), (98, 0.41)])
        ], -14, "Over a combo of Lv2+: glitter, louder with each level (runtime gain).", variants=2,
            vary={"time_pct": 10, "gain_db": 2}),
        snd("dist_creak", "foley", [
            sine([[0, 70], [0.8, 85], [1.4, 62]], 0, 1.5, [[0, 0], [0.3, 1, "cos"], [1.1, 0.8, "cos"], [1.42, 0]], 0, wave="saw",
                 filter={"type": "bandpass", "cutoff": 500, "q": 4}, tremolo={"rate_hz": 18, "depth": 0.6}),
        ], -20, "Far off in the dead city: steel groans.", variants=3, vary={"pitch_cents": 300, "time_pct": 15}),
        snd("dist_debris", "foley", [
            dict(modal(f, t, 0.08, -2 * i, t_d=2, hardness=0.8), filter={"type": "highpass", "cutoff": 300})
            for i, (f, t) in enumerate([(900, 0), (1300, 0.09), (700, 0.17), (1600, 0.31), (1100, 0.45)])
        ] + [noise("pink", 0, 0.6, {"type": "bandpass", "cutoff": 2500, "q": 1}, {"attack": 0.02, "decay": 0.58}, -16)],
            -22, "Far off: rubble trickles down.", variants=3, vary={"pitch_cents": 200, "time_pct": 15}),
        snd("dist_bang", "foley", [
            sine([[0, 70], [0.2, 40]], 0, 0.5, decay(0.003, 0.5), 0),
            noise("brown", 0, 0.4, {"type": "lowpass", "cutoff": 400}, {"attack": 0.003, "decay": 0.397}, 4),
            modal(180, 0, 0.8, -8, t_d=25, ratios=[1, 2.3, 3.9], hardness=0.6),
        ], -20, "Far off: a metal door slams.", variants=2, vary={"pitch_cents": 200}),
        snd("dist_gust", "ambience", [
            noise("pink", 0, 2.5, {"type": "bandpass", "cutoff": [[0, 250], [1.2, 700], [2.5, 300]], "q": 1.2},
                  [[0, 0], [1.0, 1, "cos"], [2.5, 0]], 0),
        ], -22, "A gust between the buildings.", variants=2, vary={"cutoff_cents": 200, "time_pct": 15}),
    ]


# ---------------------------------------------------------------- combat
def combat():
    return [
        snd("hit_spark", "impact", [
            modal(hz(98), 0, 0.12, 0, material="glass", hardness=0.6, modes=4),       # D7 tink
            noise("pink", 0, 0.04, {"type": "bandpass", "cutoff": 1500, "q": 0.9},
                  {"attack": 0.0005, "decay": 0.0395}, -6),
        ], -12, "Every hit: a glassy tink and a puff, not flesh (the demons have no sound of their own).",
            variants=6, vary={"pitch_cents": 40, "cutoff_cents": 150, "gain_db": 1.5}),
        snd("hit_spark_heavy", "impact", [
            modal(hz(91), 0, 0.18, 0, material="glass", hardness=0.7, modes=5),       # G6
            sine([[0, 160], [0.08, 60]], 0, 0.2, decay(0.002, 0.2), -2),
            noise("pink", 0, 0.06, {"type": "bandpass", "cutoff": 1100, "q": 0.8},
                  {"attack": 0.0005, "decay": 0.0595}, -4),
        ], -9, "A hit of damage 2 or more: lower tink with a thump under it.",
            variants=4, vary={"pitch_cents": 30, "gain_db": 1.5}),
        snd("stun_ring", "magic", [
            sine(hz(88), 0, 0.3, decay(0.002, 0.3), 0, tremolo={"rate_hz": 9, "depth": 0.5}),     # E6
            sine(hz(88), 0.07, 0.3, decay(0.002, 0.3), -3, tremolo={"rate_hz": 9, "depth": 0.5}),
        ], -14, "An enemy is stunned: a small wobbling bell, twice.", variants=3, vary={"pitch_cents": 20}),
        *burst_chain(),
        snd("enemy_burst_big", "magic", [
            noise("pink", 0, 0.25, {"type": "bandpass", "cutoff": 600, "q": 1.5},
                  {"attack": 0.005, "decay": 0.245}, 4),                                    # felt tearing
        ] + [sine(hz(m), 0.12 + i * 0.06, 0.45, decay(0.003, 0.45), -4 - i)
             for i, m in enumerate([60, 64, 67, 72, 76])],                                  # C4 E4 G4 C5 E5
            -6, "A Muffler breaks: felt tears, then the sound it held spills out, rising.",
            variants=3, vary={"time_pct": 6, "gain_db": 1}),
        snd("shield_block", "impact", [
            modal(hz(72), 0, 0.6, 0, t_d=60, ratios=[1, 2.76, 5.4], hardness=0.5),          # C5 warm metal
            sine([[0, 120], [0.1, 60]], 0, 0.2, decay(0.002, 0.2), -3),
        ], -7, "The lullaby shield takes a hit.", variants=3, vary={"pitch_cents": 15, "gain_db": 1}),
        snd("shield_break", "magic", [
            modal(hz(79), 0, 0.4, 0, t_d=60, ratios=[1, 2.76, 5.4], hardness=0.5),          # G5
            modal(hz(72), 0.09, 0.5, -2, t_d=60, ratios=[1, 2.76, 5.4], hardness=0.5),      # C5: down a fourth
            noise("white", 0.09, 0.2, {"type": "highpass", "cutoff": 4000},
                  {"attack": 0.002, "decay": 0.198}, -18),
        ], -9, "The shield ends: its bell falls a fourth.", variants=1),
        snd("player_hurt", "impact", [
            sine([[0, 140], [0.12, 55]], 0, 0.3, decay(0.002, 0.3), 0),
            noise("pink", 0, 0.08, {"type": "lowpass", "cutoff": 800}, {"attack": 0.001, "decay": 0.079}, -4),
            sine([[0, 330], [0.25, 196]], 0, 0.3, decay(0.001, 0.3), -3, wave="saw",
                 filter={"type": "lowpass", "cutoff": [[0, 2500], [0.3, 600]], "q": 1.2}),   # a string snaps
        ], -3, "The kid loses a heart: a thump and a string snapping flat. The runtime also ducks the mix.",
            variants=3, vary={"pitch_cents": 30, "gain_db": 1}, chain={"saturation": {"drive": 0.3, "mix": 0.4}}),
        snd("dash", "foley", [
            noise("pink", 0, 0.22, {"type": "bandpass", "cutoff": [[0, 400], [0.09, 1100], [0.22, 500]], "q": 2},
                  [[0, 0], [0.08, 1, "cos"], [0.22, 0]], 6),
            noise("white", 0.03, 0.2, {"type": "highpass", "cutoff": 5000},
                  {"attack": 0.01, "decay": 0.19}, -14),                                    # ash dust
        ], -12, "Shift dash: a short whoosh and dust.", variants=4,
            vary={"time_pct": 8, "cutoff_cents": 100, "gain_db": 1.5}),
        snd("dash_ready", "ui", [modal(hz(74), 0, 0.12, 0, t_d=15, hardness=0.6)],  # D5
            -20, "Dash cooldown over: a faint wooden tick.", variants=2, vary={"pitch_cents": 10}, style=False),
        snd("ui_deny", "ui", [
            sine([[0, 330], [0.08, 262]], 0, 0.09, {"attack": 0.002, "decay": 0.085}, 0, wave="triangle"),
        ], -16, "A combo that is locked or on cooldown: a small falling tick.", variants=1, style=False),
        snd("switch_gtr", "foley", [
            sine(hz(52), 0, 0.5, decay(0.002, 0.5), -2, wave="saw",
                 filter={"type": "lowpass", "cutoff": [[0, 3000], [0.5, 500]], "q": 0.9}),   # open E3 string
            sine(hz(52), 0, 0.5, decay(0.003, 0.5), -10, wave="triangle"),
        ], -8, "Q/E to guitar: one open string.", variants=2, vary={"pitch_cents": 5}),
        snd("switch_drm", "foley", [
            dict(modal(880, 0, 0.06, 0, t_d=8, hardness=0.7), filter={"type": "highpass", "cutoff": 400}),
            dict(modal(830, 0.07, 0.06, -2, t_d=8, hardness=0.7), filter={"type": "highpass", "cutoff": 400}),
        ], -11, "Q/E to drum: two sticks clack.", variants=2, vary={"pitch_cents": 30}),
        snd("switch_flt", "foley", [
            noise("white", 0, 0.04, {"type": "bandpass", "cutoff": 3200, "q": 1.2}, [[0, 0], [0.02, 1], [0.04, 0]], -6),
            sine(hz(79), 0.02, 0.25, [[0, 0], [0.03, 1], [0.18, 0.7], [0.25, 0]], 0,
                 vibrato={"rate_hz": 5, "depth_cents": 8}),                                 # G5
        ], -9, "Q/E to flute: one breathy note.", variants=2, vary={"pitch_cents": 5}),
        snd("muffler_slam", "impact", [
            sine([[0, 90], [0.15, 42]], 0, 0.35, decay(0.003, 0.35), 0),
            noise("brown", 0, 0.25, {"type": "lowpass", "cutoff": 300}, {"attack": 0.003, "decay": 0.247}, 6),
            noise("pink", 0, 0.12, {"type": "bandpass", "cutoff": 450, "q": 1.2}, {"attack": 0.002, "decay": 0.118}, 8),
        ], -6, "A Muffler strikes: dull felt weight, no metal, no ring.", variants=3,
            vary={"pitch_cents": 30, "gain_db": 1}, chain={"saturation": {"drive": 0.6, "mix": 0.55}}),
        snd("telegraph_stalker", "magic", [
            noise("white", 0, 0.46, {"type": "bandpass", "cutoff": [[0, 6000], [0.45, 1500]], "q": 1.5},
                  [[0, 0], [0.4, 0.3], [0.45, 1], [0.46, 0]], -8),
        ], -16, "A Stalker opens its mouth (0.5 s): sound drawn inward, then cut to nothing.", variants=3,
            vary={"cutoff_cents": 100}),
        snd("telegraph_muffler", "magic", [
            noise("pink", 0, 0.9, {"type": "lowpass", "cutoff": [[0, 200], [0.9, 900]]},
                  [[0, 0], [0.85, 1], [0.9, 0]], 4),
        ], -10, "A Muffler raises its arms (1 s): a long low breath in, then cut.", variants=2),
    ]


# ---------------------------------------------------------------- progression and stage
PICKUP_STEPS = [72, 74, 76, 79, 81, 84]  # C5 D5 E5 G5 A5 C6


def progression():
    out = []
    for i, m in enumerate(PICKUP_STEPS):
        out.append({"id": f"song_pickup_{i + 1}", "category": "magic", "variants": 2, "trim_db": -12,
                    "recipe": "magic.pickup_chime",
                    "params": {"base_hz": hz(m), "gap": 0.06, "warmth_db": -8, "glint_db": -20},
                    "vary": {"base_hz": 0},
                    "notes": f"Song pickup, step {i + 1} of 6: steps rise while pickups chain within 0.6 s."})
    out += [
        {"id": "levelup", "category": "magic", "variants": 1, "trim_db": -3,
         "recipe": "magic.cast", "params": {"base_hz": hz(60), "length": 1.0},
         "notes": "Song bar full: a rising C chord that bursts (the game is paused, so it may be long)."},
        snd("card_hover", "ui", [modal(hz(86), 0, 0.1, 0, t_d=20, hardness=0.5)],  # D6
            -18, "Level-up card moves.", variants=3, vary={"pitch_cents": 10}, style=False),
        snd("card_pick", "ui", [
            sine(hz(72), 0, 0.25, decay(0.002, 0.25), 0),
            sine(hz(79), 0.07, 0.3, decay(0.002, 0.3), -1),
            sine(hz(84), 0.07, 0.3, decay(0.002, 0.3), -14, wave="triangle"),
        ], -10, "Level-up card chosen: C5 up to G5.", variants=1, style=False),
        snd("timer_warn", "impact", [modal(hz(48), 0, 2.5, 0, t_d=200, ratios=BELL, hardness=0.75)],  # C3 bell
            -6, "30 seconds left: one low bell.", variants=1),
        snd("timer_tick", "ui", [modal(hz(57), 0, 0.12, 0, t_d=10, hardness=0.5)],  # A3
            -16, "Every 5 s in the last 30: a low tick.", variants=2, vary={"pitch_cents": 8}),
        snd("exit_reveal", "magic", [
            {"source": {"type": "fm", "ratio": 3.5, "index": [[0, 1.5], [1.9, 0.3]]}, "start": 0, "length": 1.9,
             "pitch": hz(84), "env": [[0, 0], [0.4, 1, "cos"], [1.9, 0, "db"]], "gain_db": 0,
             "filter": {"type": "lowpass", "cutoff": 3000}},
        ], -10, "Within 25 m of the exit: a far bell swells once.", variants=1),
        snd("stage_fail", "magic", [
            noise("pink", 0, 0.6, {"type": "lowpass", "cutoff": [[0, 4000], [0.6, 200]]},
                  [[0, 0], [0.58, 1], [0.6, 0]], 2),                                        # everything drawn away
            sine([[0, 196], [0.5, 131]], 1.6, 0.6, {"attack": 0.01, "decay": 0.59}, -4, wave="triangle"),
        ], -4, "Time or hearts run out: sound drawn away, a second of silence, a low falling tone.", variants=1),
        snd("door_practice", "foley", [
            sine([[0, 300], [0.4, 420]], 0, 0.4, [[0, 0], [0.05, 1], [0.35, 0.8], [0.4, 0]], -14, wave="saw",
                 filter={"type": "bandpass", "cutoff": 1200, "q": 3}, tremolo={"rate_hz": 25, "depth": 0.5}),
            modal(140, 0.45, 0.3, 0, material="wood", ratios=[1, 2.07, 3.3, 4.6], hardness=0.6),
        ], -6, "The practice-room door: a hinge creaks, the door knocks open.", variants=1),
    ]
    return out


def flows():
    return [
        {"name": "hits then break", "sounds": ["hit_spark", "hit_spark", "hit_spark_heavy", "enemy_burst_1"], "gap": 0.12},
        {"name": "kill chain 1-8", "sounds": [f"enemy_burst_{i}" for i in range(1, 9)] + ["multi_kill"], "gap": -0.08},
        {"name": "far-off city", "sounds": ["dist_creak", "dist_debris", "dist_bang", "dist_gust"], "gap": 1.0},
        {"name": "Song pickups chained", "sounds": [f"song_pickup_{i}" for i in range(1, 7)], "gap": -0.25},
        {"name": "hurt then dash away", "sounds": ["player_hurt", "dash", "dash_ready"], "gap": 0.3},
        {"name": "card pick", "sounds": ["levelup", "card_hover", "card_hover", "card_pick"], "gap": 0.3},
        {"name": "shield", "sounds": ["combo_shield", "shield_block", "shield_break"], "gap": 0.4},
        {"name": "switch instruments", "sounds": ["switch_drm", "switch_flt", "switch_gtr"], "gap": 0.3},
        {"name": "Muffler", "sounds": ["telegraph_muffler", "muffler_slam", "enemy_burst_big"], "gap": 0.2},
    ]
