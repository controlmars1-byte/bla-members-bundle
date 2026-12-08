# LOLNBA — Streetball City prototype handover

**Repository:** `controlmars1-byte/bla-members-bundle`  
**Branch:** `game/lolnba-prototype`  
**Prototype scope:** Stage 1 only. No production deployment, member integration, Coins, payments, NFT minting or rewards.

## Repository warning

The root `README.md` identifies this repository as a compiled members-site bundle, not the original source project. It says hand edits can be overwritten by the build automation and that this bundle must not be deployed to the separate live site. This prototype is isolated in the two requested new directories and must remain a handover artifact until Claude decides how to port it into the correct source repository.

## What is included

- `site/game/index.html` — standalone prototype page and interface.
- `site/game/style.css` — responsive dark-court styling and mobile controls.
- `site/game/game.js` — canvas renderer, six original head characters, course hazards, solo practice, keyboard/touch input, WebSocket client and downloadable JSON practice result.
- `game-server/package.json` — isolated Node package with pinned `ws` dependency.
- `game-server/server.mjs` — standalone WebSocket lobby and authoritative prototype race simulation. Writes multiplayer race records to `game-server/data/results.json` at runtime.

## Run locally

Requires Node.js 20 or newer and Python 3.

Terminal 1 — start the WebSocket server:

```bash
npm install --prefix game-server
npm start --prefix game-server
```

The WebSocket server listens on port `8787`. Health check:

```text
http://localhost:8787/health
```

Terminal 2 — serve the existing `site` folder without changing the existing site files:

```bash
python3 -m http.server 8080 --bind 0.0.0.0 --directory site
```

Open:

```text
http://localhost:8080/game/
```

Solo practice does not require the WebSocket server. Multiplayer requires both terminals to be running. On a phone connected to the same local network, open the computer's LAN IP on port 8080; the browser client will connect to port 8787 on the same hostname. Firewall rules may need to allow these local ports.

Stop both processes with Ctrl+C.

## Controls

- Desktop: W/A/S/D or arrow keys to move; Space to jump; Shift to dive.
- Mobile: drag the virtual joystick; use the JUMP and DIVE buttons.
- Solo practice: hold forward on the joystick or press W/Up to advance.
- Multiplayer: choose Multiplayer lobby and join. The server starts an 8-second countdown after the first player joins. Up to eight real connections can join before the race begins.

## File and architecture notes

### Browser

The front end is plain JavaScript ES modules and Canvas 2D; it has no build step and no third-party frontend dependency. It draws a scrolling, top-down court view with perspective-like depth cues rather than a full 3D scene. This keeps the starter build small and avoids introducing a bundler into the existing compiled bundle.

The six original characters are Bloop, Rimble, Pogo, Zippa, Munch and Bonk. They are stylised head-only cartoon avatars with made-up names. There are no real player likenesses, NBA names, team marks or NBA branding.

The Streetball City course has rolling basketballs, rotating hoops, disappearing court tiles, spring dunk pads and swinging nets. Solo practice uses local prototype physics and shows a finish time. The result screen can export a JSON file.

### Multiplayer

The separate server uses the `ws` package. It has one in-memory lobby, capped at eight connections. The browser sends only bounded movement inputs. The server simulates lateral position, course progress, jump/dive windows and simple obstacle penalties, then determines finishing order and elapsed times using its own clock. It does not accept a client-supplied finish time or position.

The server exposes a simple `/health` HTTP endpoint and writes completed race results as JSON. It does not connect to the existing member system or database.

This is a prototype simulation, not production anti-cheat. It has no account authentication, persistent lobby recovery, matchmaking across regions, TLS termination, rate limiting or abuse controls. Do not expose it publicly without a separate security review.

## Feature status

| Feature | Status |
|---|---|
| Standalone responsive game page | Built but not fully tested |
| Six original head-only characters | Built but not fully tested |
| Streetball City visual course | Prototype |
| Five requested obstacle types | Prototype |
| Solo practice timer and finish screen | Built but not fully tested |
| Keyboard controls | Built but not fully tested |
| Touch joystick, Jump and Dive | Built but not fully tested |
| WebSocket lobby, maximum eight players | Prototype |
| Server countdown and input-driven simulation | Prototype |
| Server-determined finish order and timing | Prototype |
| JSON multiplayer result persistence | Built but not fully tested |
| Downloadable solo JSON result | Built but not fully tested |
| Member login, Coins, payments, rewards, NFTs | Planned — deliberately excluded |
| Production deployment | Planned only after separate approval; not part of this handover |

**Testing note:** No browser/device test, Node runtime test or multiplayer integration test has been executed as part of this GitHub-only handover. Do not mark the above items “Complete and tested” until Claude runs the exact commands and verifies them.

## Known limitations and next work for Claude

1. Run the local commands above and fix any syntax/runtime issues before extending the prototype.
2. Verify the mobile joystick, jump/dive buttons, viewport resizing and landscape layout on real Android and iOS devices.
3. Run two or more browser clients and confirm lobby countdown, synchronized snapshots, server-side collision handling, finishing order and JSON persistence.
4. The browser solo simulation and multiplayer server simulation are intentionally separate prototype paths; tune them to feel consistent.
5. The current renderer is 2D Canvas, not 3D. Decide whether to retain it for a lightweight prototype or replace it with a 3D engine in a later, separately scoped phase.
6. Improve hazard timing and visual feedback. Current hazards use simple proximity penalties rather than full rigid-body collision.
7. Add automated unit and integration tests in a future isolated game test directory. Do not edit the existing `tests/` directory under this brief.
8. Add robust lobby lifecycle, reconnect support, disconnect handling, server-side input throttling, origin policy, TLS/reverse-proxy configuration and production anti-cheat before any public multiplayer release.
9. Review accessibility, audio, character animation, performance and asset licensing.
10. Confirm the correct source repository before porting this prototype; this repository's root README warns that bundle edits can be overwritten.

## Explicit exclusions

No changes were made to `server.mjs`, `site/index.html`, `site/assets/`, `tests/`, member authentication, member data, Coins, payment flows, the live Render service or any production deployment configuration. No secrets or credentials are required.
