# lolNBA tournament room core (prototype)

This is a deterministic, transport-independent server domain module. The current
game does not import it. It does not add a live lobby, authoritative race
simulation, authentication, matchmaking service, network messages, or any
service infrastructure. The 80-slot tests prove logical rules, **not** that a
server or browser can run 80 synchronized players.

## Lifecycle

- **Queue and lobby:** the controller calls `join` with its already-verified
  player identity. Tickets are deduplicated. The controller explicitly calls
  `openNextLobby`; fill is FIFO up to the configured cap (default 80). An open
  lobby can admit late arrivals before lock while slots remain, without jumping
  the queue. The controller supplies a monotonic integer millisecond clock at
  construction; no call accepts a clock value from a remote player.
- **Lock and race:** at 13 seconds, avatar choices and roster changes stop,
  even if the scheduler starts race simulation late. The server explicitly
  calls `startRound` after the deadline. Avatar IDs are checked against the
  current game roster exported by `shared/characters.js`.
- **Results and cuts:** in a full room with no DNFs, the five races leave
  80 → 60 → 40 → 20 → 10 finalists; the round of 10 determines the top
  three on the podium. For smaller rooms, each pre-final cut scales by the
  ratio of its two nominal field sizes, rounded up, with at least one
  elimination if more than three start. Cut sizes cannot exceed available
  finishers. A field of at most three skips remaining cuts and races a final.
  Each round ends only when all racers finish/declare DNF or the server timer
  expires. A finish counts only if the trusted simulation reports its actual
  fixed 60 Hz finish tick before the race deadline. Sort by earliest tick,
  then original seat for exact ties. DNFs never advance or win by default; a
  timed-out race can yield fewer podium places or none.
- **Spectators and next lobby:** eliminated contestants are read-only
  spectators except for one vote per round during a bounded voting window
  (default 10 seconds). Allowed choices are configured server-side. A closed
  tally picks the highest vote count, breaking ties using the order of the
  allowlist; no votes means no hazard. This module returns an advisory tally,
  never spawns a hazard. Eliminated people may queue for another lobby while
  spectating; being admitted elsewhere closes that old voting right. Another
  lobby can open at or after two minutes from the prior lobby's opening,
  using only waiting tickets and without mutating the earlier room.
- **Resource cleanup:** FIFO overflow is bounded (default 800 waiting tickets).
  The controller may remove a waiting ticket and retire a completed room after
  the reconnect/spectator window. Already-admitted duplicate joins return the
  same room; handling reconnection tokens, inactivity and deadlines belongs to
  the transport/controller, not a new ticket.

## Adapter contract

Only the server process should instantiate the module. A future connection
adapter must derive trusted player IDs from the session; expose allowlisted
client intents (join, select avatar, gameplay input, vote), not the class
methods as RPC. The race simulation/controller owns
`startRound`, `recordVerifiedFinish`, `recordDNF`, `closeRound`,
`hazardTally`, `openNextLobby` and `retireCompletedRoom`. It should call
finish after authoritative crossing, not accept a claimed client finish,
elapsed time, tick, cut, hazard activation, arbitrary payload, or player ID.
Broadcast audience-filtered snapshots (the raw module snapshot includes
internal IDs, so it isn't a wire payload). Publish only sanctioned hazard
effects at a safe, telegraphed server tick; treat emulated votes and logical
room tests as development only. Capacity/load testing, scheduling, moderation,
network reconnect and production configuration are separate later work.

Run the prototype tests:

```sh
node --test site/game/tests/tournament.test.mjs
```

## Local browser pilot

This separate development process is deliberately not imported by the site,
standalone game, or production server. It binds only to `127.0.0.1`,
requires no dependencies to run, and never signs in to COURT KINGZ:

```sh
node site/game/tournament/serve-pilot.mjs
```

Open `http://127.0.0.1:3071/` independently in two tabs or browser profiles
on that computer; don't duplicate a tab after joining, because a duplicate
may share the same session token. Join under two short racer names. The
second racer starts the 13-second avatar window, both browsers see the same
server start, and the lobby supports up to eight experimental seats.
Use the left/right keys or on-screen buttons, Space to jump and Shift to dive.
The original shared physics runs on the server at fixed 60 Hz; browsers only
display snapshots and send control inputs. This is a short 104 m warm-up
sprint on the start of the current course, **not** the 3D solo game.
Spectator votes are counted but do not create gameplay hazards in this
pilot.

A short disconnect/reload keeps the seat, avatar, position and shared clock
via an opaque per-tab session token. The default reconnect grace is five
seconds. Missing that deadline records one DNF; returning after it does not
restart a race or create a second place. A new lobby is eligible two minutes
after the prior one opened, once two connected pilots are queued. Closing this
local server discards queues, results and session tokens. There are no
cross-device connections, public accounts, payouts, or persistence.

```sh
node --test site/game/tests/tournament*.test.mjs
# Optional actual two-context Chromium smoke; playwright must already be present:
node site/game/tournament/smoke-browser.mjs
```

If Playwright lives outside the repo, set `PILOT_PLAYWRIGHT_MODULE` to its
absolute `index.mjs`; if relying on an existing Chromium binary, optionally
set `PILOT_CHROMIUM`. The smoke checks same-start timestamp, visible
avatar lock, actual independent avatar movement, one browser's network
interruption and mid-race reconnection without resetting state, and the
same unique authoritative placements on both browsers.

This is a local HTTP/JSON pilot, not a public network protocol or an
80-concurrent-player capacity test. The separate core tests still cover the
80 **logical** slots and full tournament cuts. Finishing a pilot race gives
no reward and never changes production.
