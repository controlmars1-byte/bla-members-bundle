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
