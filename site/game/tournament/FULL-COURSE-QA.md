# Full-course private 3D QA gate

Runtime under test: #161 `b6b2a2453e47d92fd90b522f6acd52ca99c4b2dd` (stacked on #150). The scripts below are tests only. The driver changes the reference clock and sends ordinary current-round movement and fire commands. It never seeds inventory, moves spawn points, overrides results, or writes racer positions.

## Reproduce

- `node --test site/game/tests/full-pilot.test.mjs`: authoritative finish and pickup regression.
- `node site/game/tests/full-pilot.browser.mjs`: runs the same driver via loopback HTTP with two Chromium clients viewing the 3D Arena. It samples ten districts and the finish, and fires one earned rocket through the real desktop Down + double-click control. Requires Playwright Chromium; optional `PILOT_CHROMIUM_PATH` and trusted local Three 0.170.0 `PILOT_THREE_MODULE` override browser and offline asset paths. The browser uses software WebGL and reduced render sampling rather than measuring frame rate.

## Observed authoritative trace

- Normal spawn: two human players plus 49 Minions, no held items and all three unearned fire attempts refused.
- Visited ten districts; earned ten pickups in seven districts (two rockets, two lasers and six turtles). Accepted shots: one laser, one leader rocket locked to a Minion, and six turtles. The state showed each of the three projectile effects and cleared held icons on spending.
- Both humans finished 3,840 m with no DNFs at ticks 7,614 and 9,859 (2:06.90 and 2:44.32). Reports agreed across sessions, and inputs/shots were refused after the round completed. The pickup route fell once; the outside route did not fall.
- Applied the item authority patch from #163 (`a89a414ffd2d06f5e7eaffe46d9547e5c9f2db9a`) in memory on the same #161 runtime: the full trace matched and all ten targeted item priority cases passed. This tests the combined source, not a production release; the gameplay patch remains owned by #163.

## What this does not clear

This is a loopback regression, not a public-access game or a live release. No available physical phone was connected, so touch/GPU performance and real mobile/full-route play remain unverified. Public readiness needs authenticated session routing and admission/room limits, reconnect/failure testing through its real hosted infrastructure, regional/mobile latency and hardware measurements, target-lobby load validation, and an exact combined release/rollback check. The current harness does not open the loopback service to the network or change live controls.
