# COURT KINGZ Boost Points Leaderboard plug-in

**Branch:** `chatgpt/leaderboard`  
**Scope:** period-based Boost Points rankings and the Top 3 featured-prop room.

## Integration
1. Paste `server.js` near the Boost Points helpers.
2. Add dispatcher:
   `if (route === "lb" || route.startsWith("lb/")) return lbRoute(req, route, m, user, admin, kv2, deps, now, url);`
3. Paste `client.js` into the member app component area.
4. Add the leaderboard screen where the Leaderboard navigation tab is mounted, passing the existing admin flag: `a.jsx(blaLeaderboard,{admin:!!isAdmin})`. Claude should map the exact current navigation slot; do not replace another feature's tab.
5. Append `styles.css` to the app stylesheet.

## Ranking rules
- Daily, weekly, monthly and NBA-season periods are calculated in `Australia/Melbourne`.
- Week starts Monday. NBA season defaults to 1 October through 30 September; Tiffany should confirm this boundary.
- Current and previous completed periods can be viewed. Top-3 prop privileges unlock only for a **closed** period, so the final three cannot change after a submission.
- Ranking uses positive BP ledger transactions of earning types only: `rocket`, `weekly`, `challenge`, `achievement`, `competition`, `participation`. Negative spend transactions and admin `adjust` transactions are excluded. Coins balances are never read for rank.
- Ties break by lifetime qualifying BP, then username and member ID for deterministic ordering.
- Virtual win percentage and streak are read only from settled virtual Coins slips (`BK.slips(uid)`); no real-money, paper or manual record is used. If there are no settled virtual slips, the rate is shown as unavailable.
- Public ranking output omits internal member IDs and email addresses. Current profiles expose usernames only; initials are used as avatar placeholders until the Profile/Locker Room task adds a supported avatar.

## Top 3 prop room
- Admin sets one featured game from a game that currently has listed selections or open Tiffany_AI markets.
- Top 3 members from a **completed selected period** can submit one prop each for that featured game.
- The member prop must exactly match an existing `bltListed()` item from Today's Props / AI Watching for the featured game. Arbitrary players, lines, markets or odds are rejected.
- Tiffany_AI picks are read from existing open `BK.markets` for the same featured game and shown beside member proposals.
- One proposal per member per period/game; every submission and featured-game change is audited.
- The Top 3 titles are privileges only; this module issues no additional BP awards and cannot duplicate existing weekly/Rocket awards.

## Tests / caveats
- `test.mjs` covers Melbourne period boundaries, ranking whitelist, no Coins ranking, Orbit-independent ranking and one-per-member prop room guards where pure helpers permit.
- Claude must run the plug-in tests and full Middling Hub / Coins / Rocket Ladder regression suites, wire the navigation, and test admin/non-admin access and exact listed-prop matching.
- No real-money data, bookmaker credentials, payment or bet placement is used.
