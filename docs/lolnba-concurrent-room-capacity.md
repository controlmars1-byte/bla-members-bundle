# Private pilot: one vs two concurrent rooms

`node site/game/tournament/bench/capacity-rooms.mjs` runs four cases sequentially using one Node process and ephemeral 127.0.0.1 servers only. Each runs one or two 51-racer rooms (2 human clients + 49 Minions or 8 human clients + 43 Minions per room). The largest run is 16 synthetic HTTP clients plus 86 simulated Minions split across two rooms. This is not a 102-person lobby.

The clock walks normal lobby windows (13 s each) and keeps humans connected during staged startup. It verifies each room starts exactly at its simulated roster lock and that the same humans and bots stay in that room. For both one- and two-room cases, the first room is 13 simulated seconds old at measurement start; the second room, when present, is just starting. That matches the relative first-room race age and preserves a genuine, separately admitted second lobby rather than injecting a room. The setup time is not real-world matchmaking latency.

- **Synchronous server timing:** 90 warm-up ticks then 360 measured `advance()` calls at 60 Hz; table p95 excludes input, serialization and assertions. Clock is fixed within each snapshot group, verifying clients in the same room saw exactly the same physics. Across sessions: room and round IDs, finite coordinates, no DNF, distinct human and minion IDs.
- **Real wall-clock loopback:** 250 scheduled 100 ms bursts after startup (~25 s per scenario), each with input then state and authorized item fire only when held. One identity per room stops all calls for 1.2 s, then resumes with the same token, room, identity and sequence. This tests short in-session inactivity recovery, not transport reconnection after timeout, server restart or cross-region migration.
- **Lag and items:** Input/state round-trip includes parsing. Client batch lag is start time against the scheduled deadline, not server replication lag. Fired items use ordinary grounded pickup and `/api/fire-item` / `/api/fire-rocket`; no injected charges, test cheats, or external traffic. Projectiles actually visible to synthetic clients are sampled; zero observed beams does not prove laser correctness or load coverage.

## Observed: first sequential run

Exact unchanged gameplay/HTTP runtime from unified candidate `6915159d673995c7df7cbb67e42c32acac732850` (also the server bytes at `c5f52b7d5e62204aa923ff1493aa814e2cf7c548`). Node v24.22.3 on the Xeon Platinum 8573C cloud VM, 9 logical cores visible. Times in ms unless noted.

| Room composition × count | Tick p95 / max | HTTP input / state p95 | Batch lag p95 / max | Accepted turtles / rockets | Real elapsed | Same-session resume idle |
|---|---:|---:|---:|---:|---:|---:|
| 2 + 49 × 1 | 0.998 / 7.780 | 14.267 / 7.437 | 5.133 / 159.714 | 6 / 0 | 24902 | 1294 |
| 2 + 49 × 2 | 2.096 / 4.656 | 9.478 / 5.539 | 1.405 / 61.819 | 11 / 0 | 24905 | 1296–1297 |
| 8 + 43 × 1 | 0.457 / 0.944 | 10.542 / 9.561 | 13.429 / 328.681 | 12 / 2 | 24908 | 1298 |
| 8 + 43 × 2 | 1.095 / 1.420 | 6.778 / 10.636 | 0.607 / 4.652 | 20 / 4 | 24920 | 1296–1298 |

`advance()` exceeded the 16.67 ms frame budget in 0/360 measured calls for each configuration. The HTTP runs accepted 49 turtle shots and 6 leader-rocket shots in total, with no sampled laser activity. Client batch lag was lower in both two-room samples, but the outlier timing and run-order warmup make that an observation, not evidence that more rooms improve responsiveness.

Each active client’s input acknowledgments matched its sequence. Each room’s membership and ids stayed isolated and both players and Minions advanced. Room-local item counts are reported separately in CLI JSON. HTTP traffic was all local and from synthetic identities; p95 is one short sample, affected by JIT warm-up and shared VM scheduling. Fixed-tick budget excludes snapshot serialization and network. Worst batch gaps, not just p95, warrant more work.

**Unproven:** longer soak and entire races under this load, heavy laser/rocket bursts, post-timeout rejoin, host restarts, remote clients or real phones, production data/hosts, and the 80/100-per-room targets. Do not increase the current per-room human cap or enable production from this run.

Correctness smoke: `node --test site/game/tournament/bench/capacity-rooms.test.mjs`. The focused test checks both synthetic room sizes and does not gate on unstable timing numbers. The 25 s loopback cases run through the CLI.
