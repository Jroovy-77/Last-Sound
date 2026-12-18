# SPEC: Last Sound gameplay showcase

GOAL:    a stranger understands how to play (every control) and wants to play to the end.
OUTPUT:  HyperFrames, 1920x1080, 30 fps, ~189 s (5,662 frames).
SOURCE:  8 captures of one full playthrough (assets/video/foot1-8.mp4). Every frame shown is the real game.
CROP:    every shot scaled 1.04 from bottom centre: hides the FPS/GPU/CPU perf overlay at the top right.
LOOK:    the footage is the ground. Overlays use the game's "Silent Dust" palette: ash #14130f, smoke #cfc8ba,
         lamp #d9a35b (keys only), EB Garamond (close to the game's serif). Callouts lower left, 150 px in,
         main 54 px, sub 32 px, keycaps 76 px; a soft ash shade behind, no boxes or frames.
MOTION:  callout in: keys scale 0.82 -> 1 back.out(1.7) 0.42 s, text blur 8 -> 0 in 0.18 s power4.out;
         key press = lamp fill decaying in 0.45 s at the real press time; out: blur 6 px + fade 0.2 s.
         Card screens slowed (0.5-0.75x) and pushed in 1.4x so the cards read.
TRANSITIONS (each has a cause on screen):
         swallow (hook: push in + black, sound sucked out) | the game's own paper reveal and fades |
         dissolve from The Hush name card into the first gameplay (no pause menu shown) |
         whip pans 0.3 s power3.inOut | flash cuts on the brightest frame of an explosion |
         white bloom through the exit light | iris from the exit portal into Plaza |
         velvet curtains into the Theater | continuous take through the final QTE, burst and outro.
SOUND:   the game's own audio only (BG track, Hits song, SFX, VO). One audio clip per shot, every seam
         crossfaded (0.35-0.7 s), each chain levelled to its scene target (hook -14, story/tutorial -16,
         stages -15, boss -14.5, ending -16 LUFS), gain capped so peaks stay under -1.5 dBTP.
         Effects: impact on the swallow and the boss name, whooshes on whips, cloth swish on the curtain,
         a riser into the final burst.
BANNED:  invented UI or claims; hard cuts between worlds; glow/particle decoration; text moving while read.
QA:      0.2 hook frame, 4.6 title, 26.9-49.6 every tutorial callout, 60.95 Hush -> gameplay dissolve,
         68-75 system callouts, 107.2 iris, 126.3 curtain, 130.8 boss name, 157.0 QTE, 182.4 thanks, 187.4 end title.
