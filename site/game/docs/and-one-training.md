# And One training rule

In optional practice, a recoverable opponent bump or item hit opens a 2.5-second opportunity. Restore control, then land a verified trick before the window closes to get one cosmetic “AND ONE” acknowledgement. A fall, bench or finish cancels the opportunity. A new legitimate hit replaces the old opportunity, never credits it. No effect on pickups, kart movement, respawns, Coins, ranked play or competitive scoring.

## Host contract

- Instantiate one state per practice run, step it once per fixed tick with the simulation’s ordered event batch. Simulation-issued IDs increase throughout that run, survive reconnects and are not given to the client to assign.
- `contact` comes from a validated, recoverable opponent hit (not a wall or course contact). Send `control-restored` with its real `contactId` only when the player's control state exits the hit/recovery state. Send `trick-landed` only from approved trick scoring, not a jump button, activation or miss. The phases require separate ticks; a fall, bench or finish overrides an award in the same tick.
- Feed `phase` (“recover”, “trick”, “idle”) and `awards` to optional practice UI or accessibility cues. Use award IDs for rendering only. Existing fall/bench/finish handling remains authoritative and unchanged.

`node --test tests/and-one-training.test.mjs` from `site/game`. For manual QA, serve `site/` with any local static server and open `/game/tests/fixtures/and-one-training.html`. The fixture replays labeled synthetic inputs; it is not a full physics playtest and is not linked to the game.
