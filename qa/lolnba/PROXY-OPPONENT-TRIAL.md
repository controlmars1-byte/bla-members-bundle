# Private LOLNBA rehearsal with proxy opponents

This is a QA script, not a feature or a deployment. It lives outside `site/` so it is not part of the public static build. Run from the repository root:

```sh
node qa/lolnba/proxy-opponent-trial.mjs --local-opt-in --seed 20261209
node qa/lolnba/proxy-opponent-trial.mjs --local-opt-in --seed 42017
```

The flag is required. The runner starts its own short-lived server on a random **loopback-only** port and stops it when done. Neither a remote host nor app credentials are accepted. It uses the existing pilot's join, input, state and weapon APIs; no new route, injected starting position, item grant, finish override, app login, Coin action, or public network transport is used. Only the monotonic test clock is accelerated.

Four clearly labeled `TEST BOT` peers join as **synthetic player-seat clients**. This is distinct from the 47 ordinary Minions created by the unmodified server. Seeded route styles vary steering and use only ordinary Jump and Dive commands to vary pace. They never impersonate members or alter any physics or normal Minion behavior. Different seeds vary names, steering targets and legal dive cadence, not the outcome assertions.

## Evidence

- Base QA: [#165](https://github.com/controlmars1-byte/bla-members-bundle/pull/165) `a4eb35f65e75646cac3e60869666118297b52ecd` on [#161](https://github.com/controlmars1-byte/bla-members-bundle/pull/161) `b6b2a2453e47d92fd90b522f6acd52ca99c4b2dd`. Separate in-memory staging of [#163](https://github.com/controlmars1-byte/bla-members-bundle/pull/163) `a89a414ffd2d06f5e7eaffe46d9547e5c9f2db9a` yielded the same primary-seed result. This draft does not merge that gameplay patch.
- Both seeds: actual 3.84 km server course through all ten districts; ten earned pickups from seven districts (two rockets, two lasers, six turtles); one laser, six turtles and one rocket fired. All three server effects appeared, and fired item icons cleared. Initial no-item attempts were refused.
- Seed 20261209: TEST BOT Echo 2:06.90, TEST BOT Jet 2:08.02, TEST BOT Comet 2:44.32. TEST BOT Drift deliberately stopped issuing requests and was marked DNF exactly 5.0 simulated seconds after its final accepted input. There is no pilot leave API; stopping its heartbeat is the tested path.
- Echo paused for 1.5 simulated seconds and resumed under the same identity, room and input sequence, progressing from 751.6 m to 797.8 m. After round 1 ends for four seats, the normal tournament state enters intermission; the rehearsal deliberately does not run the subsequent round.
- Seed 42017 repeated the coverage with different proxy labels and the sprinter finished at 2:08.13. All four proxies submitted steering, Jump and Dive input, and airborne movement was observed.

This tests authoritative multiplayer/controls on actual local HTTP transport, with no real-user accounts. It does not claim a manual browser playtest, a physical phone/GPU test, latency, real-world scale, a public matchmaking deployment, or a game release.
