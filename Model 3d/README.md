# Model 3d

GLB files exported from Tripo Studio. Every model has a 10k quad retopology, Smart UV, a 2K texture and a Humanoid (Mixamo) rig. Animations were exported with "stay in place" on.

Tripo names each AI clip after its prompt, so the names are long. In code, match each clip by the start of its name (`clip.name.startsWith(...)`).

| File | In-game move | Clip name starts with |
|---|---|---|
| kid.glb | idle | `idle` |
| kid.glb | run | `run` |
| kid.glb | roll / dash | `The character does a quick forward dodge roll` |
| guitar.glb | power release | `Power attack: the character leans back` |
| drum.glb | power release | `Power attack: the drum character` |
| flute.glb | power release | `Power attack: the character sways` |
| muffler.glb | strike left | `Heavy brute swings its left arm` |
| muffler.glb | strike right | `Heavy brute swings its right arm` |
| muffler.glb | slam (arms up 1 s, then pound) | `Heavy brute raises both arms` |
| stalker.glb | run | `Creepy small monster runs` |
| stalker.glb | bite (mouth open 0.5 s, then lunge) | `Creepy monster stops, opens its huge round mouth` |
| stalker.glb | spawn (crawl up from the ground) | `Monster emerges from the ground` |
