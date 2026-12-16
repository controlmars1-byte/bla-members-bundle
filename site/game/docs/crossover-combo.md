# Crossover Combo (training rules foundation)

A completed dodge starts a chain. Alternate left and right within 1.1 seconds to build it. Dodges closer than 0.22 seconds do not count. Repeated directions and already-processed inputs neither increase nor extend the combo. A fall or crash clears it, including when it happens on the same tick as a dodge. The chain stops at five with a 2× cosmetic multiplier. This is training and HUD feedback only: it never affects kart physics, standings, rewards, Coins, prizes, or elimination.

## Next integration

- Each racer gets new rule state at the beginning of each run. Reset and reconnect within the same run must not recycle completed-dodge IDs. Have gameplay generate exactly one event with a monotonically increasing sequence ID when a deliberate lateral dodge actually completes (displacement and eligible control phase verified in the simulation); don't derive it from key-downs, tap counts, axis sign flips or messages from the client. Batch simulation contacts and step once using the fixed race tick. Send an interrupt from the existing fall or crash event; this rules module never causes a crash.
- Wire the training HUD to `view()` or the returned snapshot. Suggested text: “Crossover ×1.5” alongside the current chain after the second move. Reset the badge on expiry/fall and support reduced motion. Check it with keyboard steering and on a real phone before attaching it to a live game. Add a follow-up integration test for verified left/right movement, wall impacts and touch jitter; the isolated tests here don't claim that gameplay wiring exists.
- Existing face, handling, physics, wallet, replay and pilot files are untouched. Tuning is a first pass.

Run `node --test tests/crossover-combo.test.mjs` from `site/game`.
