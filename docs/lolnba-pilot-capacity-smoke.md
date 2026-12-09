# LOLNBA private pilot capacity smoke

Run `node site/game/tournament/bench/capacity.mjs` from this stacked checkout. It starts an ephemeral loopback HTTP server only, makes no external fetches, uses no real accounts, and stops the server even on failure. It supports exactly two cases: 2 synthetic human clients + 49 minions, and 8 clients + 43. Both are **one 51-racer room**, not 51 real network connections.

## Method

- **Authoritative tick cost:** A fixed server clock selects exactly one 60 Hz step per call. Timing wraps the synchronous `pilot.advance()` only, excluding verification and input/snapshot serialization. Runs 90 warmup plus 360 measured ticks, 15 inputs and 10 snapshots per second per client. All snapshots taken at the same simulation time agree exactly.
- **Loopback protocol:** One 6-second run per configuration, 10 input bursts followed by 10 state bursts each second per synthetic client, the shipped HTTP handlers and automatic pilot ticker. Input and state round trips include response JSON parsing; batch lag is client batch start delay versus its 100 ms schedule. It is not the exact server simulation lag or the internet experience. Event-loop delay is Node's 10 ms resolution monitor.
- **Correctness:** Acknowledged input sequence, same room and round, correct roster, no disconnect/DNF, finite positions and observable human/minion progress. Script steers straight; timing covers the start section only and does not stress sustained item use, finish order, or match completion. Do not read client RTT as synchronization or interpolation accuracy.

## Observed on unified commit `6915159d673995c7df7cbb67e42c32acac732850`

One cloud run, Node v24.22.3, Intel Xeon Platinum 8573C VM, 9 logical cores visible. Milliseconds (p95 unless noted). Actual server and complete source graph loaded from that commit; loopback exercised API routes only, not static UI assets.

| Synthetic clients + minions | Tick p95 / max | Ticks >16.67ms | HTTP input p95 / max | HTTP state p95 / max | Batch start lag p95 / max | Node loop delay p95 |
|---|---:|---:|---:|---:|---:|---:|
| 2 + 49 | 1.240 / 2.106 | 0 / 360 | 15.153 / 135.209 | 12.111 / 31.149 | 7.820 / 95.694 | 12.755 |
| 8 + 43 | 0.664 / 2.542 | 0 / 360 | 12.083 / 26.821 | 23.346 / 36.463 | 15.112 / 98.442 | 14.672 |

The synchronous simulation tick was consistently below the 60 Hz frame budget in this sample, but the loopback path showed occasional 96–98 ms client schedule stalls and one 135 ms input RTT. Single-run differences between rows may reflect JIT warmup and VM scheduling; they are not a measured scaling relationship.

## What this does not authorize

No production/network load, 80/100-player claim, real-phone test, region spread, long-run/item-heavy or multi-room test. Before increasing the current eight-human pilot cap, use an isolated staging target, multiple concurrent rooms and independent clients, sustained full-course traffic, reconnects, and mobile profiling. Benchmark 30 Hz versus 60 Hz with the same workload before choosing a production tick rate.

Quick correctness tests: `node --test site/game/tests/capacity-benchmark.test.mjs`. They intentionally do not impose timing assertions.
