# Unified private Level 1 playtest

From the repository root run `node site/game/tournament/serve-pilot.mjs` and open `http://127.0.0.1:3071/` on that computer. The server binds loopback only. Open `/3d` on that same loopback port for the Three.js full-course view. If 3D cannot load, `/3d` falls back to the same room and token in its 2D view. Open a second profile for another human; the default fills the field with minions. Both views run the 3.84 km shared course on the same authoritative server. The 3D pilot uses the existing Arena art, with temporary karts and Minions. Neither changes the public game.

- Ten districts: one mystery rocket crate per district (ten finite one-shot pickups), six rotating-lane laser sites and fifty turtle sites. Laser and turtle pads return on a five-second server cooldown. Crates do not return. The laser slows a human or minion; a turtle bounces and can bench either; a leader rocket retains the target selected at launch. Players race without wallet or tournament reward effects.
- A/D or arrow keys steer, Space/JUMP jumps, Shift dives, Q fires a laser/turtle and E fires a rocket. The small purple pad gives an optional bank shot and one timed Jump attempt; no physics advantage from Perfect Release versus the ordinary scored shot. Mobile-sized touch buttons are available. Keyboard shortcuts and buttons in this QA pilot are not a claim of parity with production double-tap firing.
- Local tests use injected clock/finish/spawn settings where needed. Do not change the CLI defaults or expose it as a public deployment. Production 3D session routing, mobile gesture parity, load verification and real desktop/phone playtests remain unverified.

### Private 3D controls and authority

- Hold Down and double-click the course on desktop. On mobile, keep one thumb steering (hold a steering button or drag the canvas) and double-tap the course with a second thumb. A standalone tap jumps. Jump remains a separate button for the short purple-pad timing cue. These controls affect the private 3D pilot only.
- The rack reads server-owned item slots and indicates which item will fire; switch items if carrying two. Other racers see distinct held-item icons after collection, not before. A visible mystery crate does not reveal its rocket before collection. Shot visuals follow the same server snapshots, and clients cannot supply targets.
- This route intentionally never shows a public launch announcement. The production announcement belongs to the verifiable release of the full bundle. Existing public HTML, solo controls, Render service, reward wallet and matchmaking routing are untouched.

QA commands (run from the repository root):

- `node --test site/game/tests/pilot-3d.test.mjs` verifies static routing/CSP, strict origin, input classification and server-owned item inventory.
- `node site/game/tests/pilot-3d.browser.mjs` runs optional Chromium desktop and mobile-size graphics/gesture tests. This tests software WebGL and synthetic mobile pointer input, not physical-device performance. Playwright Chromium must be available; see the script header for offline assets and browser overrides.
