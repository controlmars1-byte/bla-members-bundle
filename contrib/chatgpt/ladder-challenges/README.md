# COURT KINGZ Member Ladder Challenges plug-in

**Branch:** `chatgpt/ladder-challenges`  
**Mode:** virtual Coins only. No real-money betting, deposits, withdrawals or cash-out.

## Files
- `server.js` — directory, create/follow, daily selection/edit, official box-score settlement, entry pricing and virtual payout routes.
- `client.js` — create/browse/follow UI, personal ladder records, one-edit-per-day controls and collapsed official Rocket Ladder history.
- `styles.css` — responsive Member Ladder Challenge styling.
- `test.mjs` — pure helper and policy tests for Claude to run.

## Integration order and locations
This module depends on the preceding Leaderboard plug-in's `lbBuild()` and `lbPeriodInfo()` helpers for Top 3 publisher eligibility. Integrate Leaderboard first.

1. Paste `server.js` after the existing Coins / BLT helpers (`bltLegs`, `bltBox`, `bltLegResult`, `bltDecide`, `bltPost`, `bltUow`) and after Leaderboard's `lbBuild` / `lbPeriodInfo` helpers.
2. Add dispatcher:
   `if (route === "ladders" || route.startsWith("ladders/")) return lcRoute(req, route, m, user, admin, kv2, deps, now, url);`
3. Paste `client.js` into the member app component area.
4. In the existing Ladder tab, keep the existing Rocket Ladder rocket/progress component at the top. Replace the visible Day 1–10 directory/list below it with `a.jsx(blaLadderChallenges,{admin:!!isAdmin})`. This component renders the new directory, create/follow controls, personal entries and a collapsed **Official Rocket Ladder Record** at the bottom. Do not delete the underlying official Rocket Ladder record or alter its rules.
5. Append `styles.css` to the member app stylesheet.

## Routes
- `GET /api/ladders` — member, Top 3 and Tiffany_AI directories; currently listed selection options; entry price.
- `GET /api/ladders/mine` — only the signed-in member's entries plus their original official Rocket Ladder record.
- `POST /api/ladders/create` — create a private member ladder; Top 3 members may choose `sourceType:"top3"` to publish a Top 3 ladder.
- `POST /api/ladders/follow` — follow a public member/Top 3 template or an open Tiffany_AI slip.
- `POST /api/ladders/select` — choose the next level's one or two listed props.
- `POST /api/ladders/edit` — use the one free daily edit window.
- `GET/POST /api/ladders/admin/config` — admin-only entry price setting.

## Definitive gameplay rules implemented
- Entry defaults to 50 virtual Coins. Admin may raise it; server refuses any value below 50. Current maximum is the existing `BLT_MAX_START_C` cap (1,000,000 Coins).
- Every create/follow entry is a separate per-member record. The 50+ Coin entry fee is debited once through the existing `bltPost` / `bltUow` ledger. A request ID prevents a retry of the same request from charging twice; an already-active follow of the same template is rejected.
- One or two legs only. The server resolves each leg against a current `bltListed()` selection or an open `BK.markets` Tiffany_AI market. Member-entered odds are never trusted. `bltLegs()` verifies the NBA game and tip-off.
- The initial entry starts at Level 1. Each member's follower entry starts at their own Level 1 with their own 50+ Coin rollover; it copies the source template's currently active selections but never shares the creator's progress, results, edits or wallet.
- The ten level names follow the Launch Pad sequence: Starter, Ignition, Blue Flame, Reinforced Hull, Twin Engines, Orbit, Advanced Flight, Hyperdrive, Elite, Victory. One level can be completed per Melbourne day. Orbit is Level 6.
- A member-created template is private until its creator completes Level 6 and advances to Level 7. It then becomes public when the creator has a current future selection. Followers do not edit the creator's template.
- A member in the previous completed week's Top 3 can create a Top 3 template that is public immediately. Tiffany_AI ladders are derived only from its actual open BLT slips with one or two legs; the module does not invent AI picks.
- Each entry has a 12-calendar-day window (Melbourne date). At most two missed days are allowed; the third missed day expires the entry. The next level may be selected from the next Melbourne day after the previous level is resolved.
- Each member gets one free edit window per entry per Melbourne day. A single edit can change one or both not-yet-started legs. Every original and changed selection is stored in `originalLegs` and `editHistory`. A leg is locked individually at its game's tip-off; a started leg must remain unchanged.
- Settlement reuses the existing official NBA box-score helpers (`bltBox`, `bltLegResult`, `bltDecide`). A losing level ends the entry. A winning level multiplies the rollover by the winning leg odds; void legs drop out using the existing BLT settlement convention. An all-void level keeps the rollover unchanged, consumes one skip day and allows the same level to be selected again on a later day.
- The initial entry is held as a virtual stake. No intermediate balance credits are made. Only after all ten levels are won does the existing Coins ledger receive one `win` credit for entry stake × product of winning listed odds across all levels. If the entry loses/expires, the initial entry fee is not refunded.
- Settlement is checked when the Ladder directory or My Ladders is opened, with a 30-second server cache. It uses official box-score data and does not require a new feed. It is not a background cron; Claude should assess whether a scheduled worker is required for guaranteed unattended settlement.
- The official Rocket Ladder is untouched. Its original record is returned by the existing `blaRocketLevelsOf()` helper and displayed collapsed at the bottom of the new component.

## Important Tiffany decisions to confirm (defaults used to keep work moving)
1. A follower starts at their own Level 1, using the creator's current active selection as the initial template; they do not join the creator's current level.
2. Top 3 publishing eligibility is based on the previous completed **week**. Confirm whether Top 3 should instead be based on season/month or any completed leaderboard period.
3. If every leg in a level is void, that level consumes one of the two skip days and keeps the rollover unchanged. If one leg wins and another voids, only the winning leg's odds multiply the rollover (matches current BLT parlay settlement).
4. Picks may come from either `bltListed()` or an open Tiffany_AI market; each uses the exact odds stored by that source. Confirm if all payout odds must instead be sourced exclusively from Tiffany_AI market prices.
5. The server enforces one active entry per member per template; a member may follow different templates concurrently. Re-entry after loss/expiry is allowed for the configured entry fee. Confirm whether Tiffany wants a stricter one-active-follow limit across all templates.

## Safety / regression checks required from Claude
- Run `node --test contrib/chatgpt/ladder-challenges/test.mjs` and the full repository test/build suite.
- Verify `bltPost` and `bltUow` transaction references are idempotent under retry and failure injection. The existing BLT unit-of-work commits staged keys with `Promise.all`; test partial write/retry behaviour for both entry debit and final payout.
- Test create/follow with Coins disabled, missing/frozen/insufficient account, raised admin price, duplicate request ID, rapid double-click and duplicate active follow.
- Test exact `bltListed` and Tiffany market matching, forged odds rejection, max-two-legs, tip-off validation, per-leg lock and one edit per Melbourne day.
- Test all-WON, one-LOST, all-VOID, one-VOID/one-WON, delayed box scores, 2 skips, third skip, 12-day expiry, final payout once, and payout-review fallback.
- Test creator Orbit publication, Top 3 publishing, AI slip directory, follower isolation and cross-member access.
- Confirm no real-money functionality, no member settings changes, no existing Rocket Ladder rule changes, no changes to `server.mjs` or `site/assets/` in this contribution branch.

## Current status
Plug-in only. ChatGPT has not run the Node test runner or full app integration tests. Claude must inspect and test before integrating. No merge or deployment has been performed.
