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

The server saves something for real when a member joins and again as each countdown ends. A save from a moment earlier is never reused, so each admission has its own. If that save fails, or takes longer than a few seconds, nobody starts. A new race sends everyone back to the lobby with a message. A race already under way waits 15 seconds and asks again, and stops after two minutes. Starts open again only after a save has worked. While the server waits for the answer `msToRace` is 0 and the state stays `queued` or `racing`.

## Paid members only (29 December 2026)

Paid means a Whop membership on a paid plan with the status `active` or `completed`, or an owner or admin account. Trials on any plan, a missing plan and a failed payment are refused at the page and both sockets. A page that is already open is closed the next time it does something, or at the next check.

## Online movement (29 December 2026)

Each phone runs its own race from the shared rules. Every control is sent with the number of the step it starts from, and the server drives that racer with it from exactly that step, so the phone and the server reach the same place however long the message took. A racer may run up to half a second (30 steps) behind the server's clock while messages are on the way. After that the server drives on without them. Nobody can run ahead of the server or change an earlier step. Finish times count each racer's own steps, so a slow connection does not cost a place. The phone only corrects itself for things it could not know, such as being hit. Other racers are drawn from their latest news and moved forward by its age, so level looks level.

## Racers bump into each other (owner, 29 December 2026)

Two karts that touch are pushed apart sideways, one to each side. A racer who comes from behind loses speed and goes round the one in front, and nobody is ever pushed forward. A bump never pushes anybody into the wall, or off a piece of track they would have stayed on. Jumping over somebody is fine. A racer who has just come back after a fall blinks for a second and a half and cannot be bumped.

The rule is in `site/game/shared/race-step.js`, and the server and every phone use that same file. Racers on the server run on their own step counts, so the server only ever compares two of them at the same step. When one of them is already further on, the server goes back to that step, bumps them there, and drives them forward again with the controls it already has. Phones do the same: each one drives the others on to the step it is showing, bumps its own racer at once, and goes over the last few steps again whenever there is news. The server's word is last. Racers who cannot be touching are ruled out with a small table of who is where at each step, so a hundred racers cost little more than a few. In a field of up to twenty the news goes out every 50 ms, and a bump or a rocket hit is sent at once.

Everybody starts side by side on one line, up to eleven racers. A bigger field has more rows.

## Rockets, turtles and tokens (owner, 29 December 2026)

- Three rockets a race. One appears at each minute (60, 120 and 180 seconds) on the next rocket spot ahead of the racer in the middle, so whoever is behind has the better chance. If the middle racer is too near the finish it appears ahead of the last one. This replaces the ten rockets there used to be.
- A fired rocket flies, with flames, to whoever is in first when it is fired. They are thrown up and come back at the start line, even if they had passed halfway. The racer in first cannot fire one until somebody is in front of them.
- A turtle goes straight ahead, or to the side its racer is steering. It only slows: one flip and two seconds.
- A token or any other pick-up goes the moment the kart reaches it, with a coin sound for a token. The phone shows it at once and the server confirms it a moment later.

## Loose balls (owner, 29 December 2026)

The loose balls all look like basketballs, in different sizes. Nothing happens to whoever touches one first. In a race with others the ball flies off, mostly ahead and a little towards the closest racer in front, and can hit the others. A hit is the same flip and two seconds of slowing down as from a turtle. Nobody goes back to the start and there are no tokens for it. One ball can hit each of the others once, never whoever knocked it away, and not in the first eighth of a second after a touch. It cannot hit somebody who is flipping already or has just come back after a fall. Three seconds after the first touch the ball is back in its place.

The rule is in `site/game/shared/loose-balls.js`, used by the server and every phone. The server sends a knocked ball as one short row, and everybody works out the same path from it. A phone shows its own touch at once, and a hit on its racer at the same step as the server. Practice keeps the balls just for fun.

## Falling, and running out of time (owner, 29 December 2026)

In a race with others a fall brings a racer back at the start of the last of the ten sections they reached, each 384 metres long. A rocket still sends them to the very start. Practice keeps the start line and the halfway line. When the four minutes run out, finishers come first and everybody else is placed by how far along they are at that moment, the same place their screen was showing. The cuts of 50, 30 and 20 and the podium use those places. Somebody who has left the race has no place.
