# COURT KINGZ Launch Pad plug-in

**Branch:** `chatgpt/launch-pad`  
**Mode:** achievement display and virtual rewards only. Existing Rocket Ladder remains the source of truth for level completion.

## Files
- `server.js`: Launch Pad read route, optional virtual $50 classification opt-in, Victory bonus claim, and reward multiplier helper.
- `client.js`: achievement cards and Victory/Orbit display.
- `styles.css`: responsive Launch Pad styling.
- `test.mjs`: pure helper tests; Claude runs this with the repository suite.

## Integration
1. Paste `server.js` into `server.mjs` near the Rocket Ladder / Boost Points helpers.
2. Add dispatcher:
   `if (route === "lp" || route.startsWith("lp/")) return lpRoute(req, route, m, user, admin, kv2, deps, now, url);`
3. Paste `client.js` into the compiled member app component area.
4. In the existing `ladder` tab render, append `a.jsx(blaLaunchPad,{})` after the existing `blaRocket({})` component. The existing Rocket Ladder component and its launch rules are not replaced.
5. Append `styles.css` to the app stylesheet.

## Existing Rocket Ladder / Boost Points integration
- Completion data comes only from `blaRocketLevelsOf(await kv2.get(K.rocket(uid)))`.
- The ten existing names and order are preserved: Starter, Ignition, Blue Flame, Reinforced Hull, Twin Engines, Orbit, Advanced Flight, Hyperdrive, Elite, Victory.
- Each level displays a 5 BP reward, which is the existing `MH_ROCKET_BP` award already posted by `mhRocketAward()` / `mhBackfill()`. This plug-in does **not** post a second BP award.
- Achievement date comes from the existing level record's `at` timestamp, with its original winning-slip date as fallback.
- No change to the existing verified-win, one-level-per-day, permanent-storage, or Rocket Ladder reset rules.

## Orbit 5X rule
- Orbit is unlocked when the member has completed level 6.
- `lpRewardPlan(baseAmount, rewardKind, levels)` is the server helper for future reward integrations.
- Only server-calculated `challenge` and `achievement` rewards are eligible. A pre-capped integer reward of 10 BP becomes 50 BP after Orbit.
- Not eligible: stakes, bet winnings/payouts, Coin slip settlement, Rocket Ladder's existing 5 BP award, leaderboard prizes, member-supplied values or any real-money amount.
- The helper never accepts a client-supplied reward amount through a route. Challenge Centre should call it with a server-validated reward when that module is integrated.

## Victory and the optional $50 virtual classification
- Victory badge is earned by completing all ten existing Rocket Ladder levels, regardless of classification.
- A separate Launch Pad opt-in flag is stored under `launchpad/<memberId>`; it does not modify MY SETTINGS.
- Opting in is only a game classification. It takes no payment, deposit, stake or Coins.
- Once level 10 is complete and the member has opted in, `POST lp/claim-victory` can credit 10,000 virtual Coins through the existing `bltPost` ledger as a promo transaction.
- Claim is protected by a per-member lock and persistent claim timestamp/reference. No second wallet or ledger is created. Coins must be enabled and the member must already have a Coins account.
- Coins remain play money with no cash value; no real-money action exists.

## Routes
- `GET /api/lp`: achievement state, Orbit status and Victory eligibility.
- `POST /api/lp/opt-in`: explicit opt-in to the virtual $50 classification.
- `POST /api/lp/claim-victory`: one-time 10,000 virtual Coin bonus after all conditions pass.

## Safety / validation
- No modifications to existing Rocket Ladder code or rules.
- No betting, stake, odds, settlement, authentication or permission changes.
- No new database schema; uses existing Rocket Ladder, Boost Points and Coins ledgers plus a Launch Pad member-state key.
- No production files, `server.mjs`, or `site/assets/` changed in this contribution branch.
- Claude must run the plug-in tests, existing Rocket Ladder and Boost Points regression suites, Middling Hub tests and full build; also test non-admin member isolation, opt-in, one-time claim, insufficient/closed Coins account, and mobile layout.
