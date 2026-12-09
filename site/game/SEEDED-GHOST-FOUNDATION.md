# Seeded races and personal-best ghost foundation

The code in `shared/race-ghost.js` is isolated from rendering and other race changes. It accepts an explicit seed identity and emits a compact pose trace at 10 Hz from the existing 60 Hz simulation. A ghost is a **local, cosmetic** replay, never a leaderboard result, entitlement, or reward record.

Integration checklist (separate PR):
- Offer a seeded mode separate from the existing random casual start. Pass `seedForRace(course, label)` to `makePlayerState` as its existing pad seed. Use a fixed practice label or documented daily day boundary; never hash time inside the sim.
- Create a recorder after mode choice; record the initial pose at tick zero and tick after every completed simulation step, marking the existing respawn event as a snap. Only call finish for a non-DNF, verified local solo finish (the current DNF path also sets `p.finished`).
- Store after a faster compatible finish, using a scoped browser-storage key, catching quota/blocked storage errors. Bump the course or physics ID when relevant geometry, item delivery or movement changes. Validate saved data with `decodeGhost`; never use a replay to change authoritative state.
- Render one noninteractive, clearly marked ghost silhouette from `ghostPose`. Use the same round-relative clock, and measure physical phone rendering performance. Do not share or upload replay data by default.

This foundation does not modify the live starting mode, run loop, UI, account state, or standings.
