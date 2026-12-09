# Starter power-up rules (isolated prototype)

| Pickup | First tuning pass |
| --- | --- |
| Turbo Burst | After activation, +28% baseline speed for 1.25 seconds. Does not refresh an active Turbo. |
| Banana Spin | Drop on validated drivable ground behind your kart. The first other racer to hit it gets a cosmetic spin and one second at 55% baseline speed, but still steers. It disappears on a hit or after 12 seconds. |
| Backboard Shield | Lasts up to eight seconds and absorbs a single rival item hit: banana, laser, turtle, or leader rocket. It does not protect against course hazards, lifts, or kart bumps. |

`createStarterPowerRound` has no network, rendering, pickup placements, steering, wallet or reset code. It uses the race’s fixed-step server tick; create new state per race or round, never per connection. All values above are first-pass tuning, not approved shipping balance.

## Adapter contract (not enabled yet)

1. The server owns kart eligibility, map placements, input validation and contact detection. It calls `advance(tick)` first, calls `collect` only on authoritative pickup overlap, and calls `use` only on an accepted player action. For a banana, pass a validated server-derived drop point. One starter item can be held; the product inventory adapter must arbitrate ownership with the separate competitive item slot before enabling both. Resolve ties in the host’s stable kart order.
2. Apply the modifiers on the normal powered-ground velocity path before collision/boost caps; they must not revive a stopped, benched or finished kart, change steering, or override forced/scripted movement. Use the lower of a hostile slowdown and any temporary speed bonus instead of multiplying or canceling slowdowns. Keep the current race/track behavior when no modifier applies.
3. After a committed rival item collision, call `contact` once for that contact before its usual effect. Apply the existing laser/bench behavior only if `applyOriginal` is true. For a banana, the module has already applied slowdown and the adapter only needs the visual spin. A shield blocks the confirmed victim hit; it does not reroute a shot. Normal resets stay authoritative and can then call `clearKart`; keep remaining pickups and dropped bananas round-local. Handle inactive/invalid participants in the adapter before calling collision hooks.
4. Real phone, accessibility cues, rendering and integrated match balance remain open; no game imports this module in this draft.

From `site/game`: `node --test tests/starter-powerups.test.mjs`.
