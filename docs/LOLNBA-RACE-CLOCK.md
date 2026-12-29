# LOL NBA race clock

The server module `lolnba-race.mjs` exports the frozen, read-only `raceClock` object. Use it in the same Node process as the lobby. The lobby owns the singleton race. Additional web instances would need shared coordination before activation. Keep the server module outside the static site.

Call `raceClock.forMember(uid)` with the authenticated server session member ID before a seat transfer or hand starts. Never take an ID, time or status from a browser. The snapshot contains `state`, `raceId`, `now`, `startsAt` and `msToRace`. Times use milliseconds. Start times use Unix time.

| State | Meaning | Admission |
| --- | --- | --- |
| idle | Unqueued, eliminated or finished | No race restriction |
| queued | Waiting for a race | Pause at 120000 ms or less. Unknown time means another race is still running, so play goes on |
| racing | Entered, including all 60-second interlevel breaks | Unavailable until elimination or final result |

Unknown timing is null. A queue estimate shown to a spectator can change as heats finish. Only the server clock determines admission. On a missing clock or invalid snapshot pause admission.

Subscribe once per service with `const unsubscribe = raceClock.onStart(({ uid, raceId, startsAt }) => { /* handle departure */ })`. The server calls the subscriber once per entrant per level. Each level has a distinct raceId. Make departure idempotent for the pair of uid and raceId and call `unsubscribe()` at shutdown. No peer sees these events. The lobby reserves `#lobby-poker` for the separately owned integration.

This is a proposed integration for review. No membership or payment action is part of the clock.

## Starting and joining (owner, 29 December 2026)

One member can start the race alone. The first person in starts the 15-second countdown and others can join during it. Until somebody has been knocked out, anyone who arrives mid-round comes in at the next round, up to round three. A knockout closes the field until the race ends, and nobody can walk straight into the final. Someone racing alone waits 20 seconds between rounds instead of 60. The game is for paid members only: a free trial, a free account and a visitor are refused at the page and at both sockets.

## Saving has to work (29 December 2026)

The server saves something for real when a member joins and again as each countdown ends. If that save fails, or takes longer than a few seconds, nobody starts. A new race sends everyone back to the lobby with a message. A race already under way waits 15 seconds and asks again, and stops after two minutes. Starts open again only after a save has worked. While the server waits for the answer `msToRace` is 0 and the state stays `queued` or `racing`.

## Paid members only (29 December 2026)

Paid means a Whop membership on a paid plan with the status `active` or `completed`, or an owner or admin account. Trials on any plan, a missing plan and a failed payment are refused at the page and both sockets. A page that is already open is closed the next time it does something, or at the next check.
