# LOLNBA 3D — M1 Solo Time Trial

Branch: `game/lolnba-3d`  
Scope: M1 only. Standalone 3D solo time trial in `site/game/`. No member login integration, no production deploy, no Coins, no payouts, no betting, no paid items.

## What M1 includes

- Three.js 3D browser game, no build step.
- Exact Three.js import map pin: `three@0.170.0` from jsDelivr in `site/game/index.html`.
- Streetball City arena.
- 8 obstacle types:
  1. rolling basketballs
  2. rotating hoops
  3. disappearing tiles
  4. spring dunk pads
  5. swinging nets
  6. moving backboard
  7. sneaker cannon
  8. shot-clock platform
- 8 original parody-style cartoon heads:
  - Bloop
  - Rimble
  - Pogo
  - Zippa
  - Munch
  - Bonk
  - Wobbles
  - Sprocket
- Touch joystick with Jump and Dive.
- Desktop keyboard controls.
- Fixed-step shared simulation.
- Shared course and obstacle motion functions under `site/game/shared/`, ready for `game-server/` to import in M2.
- On-screen and console performance logger.

## Explicit exclusions

- No edits to root `server.mjs`.
- No edits to `site/index.html`.
- No edits to `site/assets/`.
- No production deployment.
- No member-auth integration.
- No multiplayer client yet.
- No Coin payout logic.
- No real player names, nicknames, team names, logos, photos or traced likenesses.
- No NBA or team marks.

The game displays:

> Parody characters. Not affiliated with or endorsed by the NBA or any player.

## Run locally

From the repository root:

python3 -m http.server 8080 --bind 0.0.0.0 --directory site

Open:

http://localhost:8080/game/

Phone test on the same Wi-Fi:

http://<computer-lan-ip>:8080/game/

## Controls

Desktop:

- Move: `W/A/S/D` or arrow keys
- Jump: `Space`
- Dive: `Shift`
- Restart: `R`
- Toggle performance log: `P`

Phone / tablet:

- Move: drag the left joystick
- Jump: tap `JUMP`
- Dive: tap `DIVE`

## Performance logging

The `PERF LOG` button, or the `P` key, shows:

- FPS
- average FPS
- minimum FPS
- draw calls
- triangle count
- geometries
- textures
- device pixel ratio
- canvas size
- desktop/mobile user-agent hint

A console line is also printed every 5 seconds:

[LOLNBA perf] fps=... min=... worstFrame=...ms calls=... tris=... geoms=... tex=... dpr=...

M1 target: on a throttled mobile profile, aim for 60 FPS and keep draw calls roughly below 60 during the race.

## Test commands

Syntax checks:

node --check site/game/shared/constants.js
node --check site/game/shared/characters.js
node --check site/game/shared/course.js
node --check site/game/shared/sim.js
node --check site/game/input.js
node --check site/game/perf.js
node --check site/game/heads.js
node --check site/game/arena.js
node --check site/game/main.js

Shared module tests:

node --test site/game/tests/course.test.mjs

Optional package-local test:

npm test --prefix site/game

Browser smoke test:

1. Start the static server.
2. Open `http://localhost:8080/game/`.
3. Confirm the picker appears.
4. Pick a head.
5. Start a run.
6. Move through all 8 obstacles.
7. Finish the race.
8. Confirm the results overlay shows time, best time, hits and falls.
9. Press `P` and confirm FPS and draw calls appear.
10. Check the browser console for errors.

Mobile acceptance check:

1. Open Chrome DevTools.
2. Use a throttled mobile profile.
3. Start a run.
4. Keep the perf overlay visible for at least 30 seconds.
5. Paste three console perf lines into TEAM-NOTES.
6. Record observed FPS, minimum FPS, draw calls and triangle count.

## Shared-authority architecture for M2

The important M2-ready files are:

- `site/game/shared/constants.js`
- `site/game/shared/characters.js`
- `site/game/shared/course.js`
- `site/game/shared/sim.js`

They intentionally contain no DOM, no Three.js and no Node-only APIs.

`course.js` has the authority-critical function:

obstacleState(def, raceTime)

Every obstacle's motion is a pure function of race time. There is no `Date.now()`, no `performance.now()` and no random number inside the shared obstacle logic.

`sim.js` has:

stepPlayer(playerState, input, raceTime)

This is the fixed-step player simulation the M2 server should call after receiving client inputs. Clients should continue to send inputs only. They must not send trusted positions, velocities or finish times.

## Files added in M1

site/game/index.html
site/game/style.css
site/game/package.json
site/game/README.md
site/game/main.js
site/game/arena.js
site/game/heads.js
site/game/input.js
site/game/perf.js
site/game/shared/constants.js
site/game/shared/characters.js
site/game/shared/course.js
site/game/shared/sim.js
site/game/tests/course.test.mjs

## Known M1 limitations

- Solo only. Multiplayer server and reconnect are M2.
- Character models are procedural primitives, not approved art-inbox assets.
- No audio yet.
- No accessibility pass beyond focus-visible buttons and labelled canvas/touch controls.
- No automated browser test included.
- No phone-device run has been performed by Fable in this chat.
- No FPS/draw-call check has been run by Fable in this chat.

## M1 acceptance status

| Check | Status |
|---|---|
| Runs in a phone browser | Not run here; ChatGPT/Claude must verify |
| All 8 obstacles playable | Implemented; browser playthrough not run here |
| Touch joystick + Jump/Dive | Implemented; device test not run here |
| Keyboard controls | Implemented; browser test not run here |
| FPS logged | Implemented; throttled mobile result not run here |
| Draw calls logged | Implemented; throttled mobile result not run here |
| Server-authority-ready obstacle motion | Implemented in shared pure module |


## Graphics asset pipeline

Stable art slots live in `graphics/asset-registry.js`. Each reviewed model slot has an ID, a procedural fallback, and a mobile byte/triangle/mesh budget. Empty model slots keep the existing procedural game art active. Models should be original, self-contained GLB files prepared in `art-inbox/lolnba/<asset>/` with a source note. Review the art in the inbox, then copy the approved GLB into `site/game/graphics/` and set its manifest `model` path. Never load directly from an inbox or external URL.

Character head GLBs use the existing `graphics/head-assets.js` loader, which validates same-origin, bounded, static GLB content and keeps the procedural head visible on any load failure. Three.js remains pinned to 0.170.0. Vehicle, arena and prop registry slots are prepared for follow-up loaders and retain their procedural fallback until integration.

Keep mobile assets within the per-slot budgets. Prefer a single mesh where practical, baked textures, no external buffer/image URLs, no runtime shadows on replacement heads, and test total draw calls and frame rate on a real phone before raising any budget. Animation-ready character assets should keep consistent forward/up axes and a documented rig; the current head replacement slot accepts static geometry only.
