# Scheduled tournament windows (policy foundation)

Casual rooms stay on demand. Tournament check-in is open from `checkInAtMs` inclusive to `startAtMs` exclusive, with a fixed published start. A late request is refused rather than auto-enrolled in a later bracket. `endAtMs` describes the planned window and must not forcibly stop an ongoing match.

| Server time | Tournament status | New admissions |
| --- | --- | --- |
| Before check-in opens | Upcoming | No |
| Check-in open, before fixed start | Check-in | Yes, subject to the existing roster rules |
| Fixed start until advertised end | In progress | No |
| At or after advertised end | Elapsed | No |

## Private adapter handoff

- Supply a vetted list of unique, non-overlapping windows in authoritative UTC epoch milliseconds. Local-time and daylight-saving conversion belongs in schedule publishing, not in race simulation. No dates are preloaded.
- Build one policy with the server clock; use `snapshot()` for current/next windows. Call `classifyJoin({ mode: "tournament", windowId })` for **new** tournament admission only. Refusal does not affect casual matchmaking or authenticated reconnects to existing rooms.
- Keep the published window ID in the roster key; re-check admission when entering the authoritative queue, keep reservations idempotent, and start that bracket once per accepted window using existing authoritative lobby rules. This module publishes no timers, rooms, capacity values, or deployment configuration.
- Before connecting to the live adapter, verify multi-instance bracket ownership/deduplication, reconnect after check-in closes, exact-boundary queue behaviour, and schedule publishing in the chosen timezone. No rewards or wallet integration.

Run `node --test site/game/tests/tournament-windows.test.mjs`. This tests policy boundaries with a fake clock; there is no deployed tournament schedule or production runtime change.
