# Custom avatar heads

Send one **binary glTF 2.0 (`.glb`) head-only model per character**, named for its slot: **bloop, rimble, pogo, zippa, munch, bonk, wobbles, sprocket**. Use original designs and art you have rights to use. Leave out real-player likenesses, team/league marks, text, vehicles, bodies and floating accessories.

- Export with **+Y up, face toward +Z**. Center the base of the neck on X/Z, with the bottom of the neck as the lowest point. The game centers the mesh's bounds in X/Z, seats the bottom at its existing neck height, and scales it uniformly to the slot while preserving proportions. This does not change collision or movement.
- Export a static, triangulated mesh with embedded PNG/JPEG textures. No external files, animation, armatures, camera, lights, compression or glTF extensions. Keep to **2 MiB, 6 mesh primitives and 6,000 triangles max**; aim for one mesh/material and one 512px texture for mobile.
- A transparent PNG is a useful design reference, **not a swappable 3D head**. Front, side and back views are useful for an artist to make a model. This game does not turn images into 3D models or use them as flat head replacements.

## Install and verify

Put reviewed files in `site/game/graphics/head-models/`. Set the corresponding `null` in [head-slots.js](head-slots.js) to the lower-case filename (for example, `bloop: "bloop-v1.glb"`). Leave unfilled or disabled slots set to `null`. Use a new filename for updated models. Test from the picker and chase camera on desktop and a phone, including jump, dive, and swapping back and forth between models. Visual sign-off on each real model is still needed. Changes follow normal review and deployment; this is not an in-game upload feature.

If a slot is empty, requests are not made for a model or the Three.js addon loader. A missing or invalid model, or a failed load, leaves that slot's procedural head intact. Successful and failed requests are remembered for the page session; reload to retry. The current head is the only one eligible for replacement as a load finishes.

`npm --prefix site/game test` verifies config, input rejection and fallback. For the full geometry/real-loader integration tests, also set `LOLNBA_THREE_DIR` to the unpacked official Three.js 0.170.0 package directory (the directory containing `build/` and `examples/`). No test-only package needs to be added to the project.
