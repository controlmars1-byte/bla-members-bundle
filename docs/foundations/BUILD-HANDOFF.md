# COURT-KINGZ website foundations — build handoff

**Owner direction: 10 December 2026, Australia/Sydney.** Start the website and challenge foundations alongside the game. A minimal working layout is acceptable. The owner will provide and revise graphics, card artwork and GLB avatar heads later. This document records scope; it does not certify testing or deployment.

## Existing project and canonical specifications

Use the existing [members-site repository](https://github.com/controlmars1-byte/bla-members-bundle), whose documented production site is [bla-members-backup.onrender.com](https://bla-members-backup.onrender.com). Render auto-deploys `main`. Every code change belongs on a feature branch and PR; a merge is a release action. Do not rebuild or replace the existing compiled members app with a mockup.

Read the current `docs/DEVELOPMENT.md` and these source documents before integration:

- [TEAM-NOTES.md](https://github.com/controlmars1-byte/bla-members-bundle/blob/team-notes/TEAM-NOTES.md): latest dated decisions and handoffs; never merge or deploy this branch.
- [Integration contract](https://github.com/controlmars1-byte/bla-members-bundle/blob/team-notes/specs/INTEGRATION-CONTRACT.md): contribution boundaries and application helpers.
- [Challenge Centre](https://github.com/controlmars1-byte/bla-members-bundle/blob/team-notes/specs/challenge-centre.md): mode inventory and administration requirements.
- [Clutch Mode](https://github.com/controlmars1-byte/bla-members-bundle/blob/team-notes/specs/clutch-mode.md): exact mode rules.
- [Consolidated handoff #177](https://github.com/controlmars1-byte/bla-members-bundle/issues/177): cards, creators, charity, progression and unresolved economy decisions.

## Confirmed foundation scope

- Mobile-first shared HTML/CSS/JavaScript layout and navigation for challenges and collections.
- Three-Point Made hoop for 3PM Milestones; the separate 3PM Challenge catalogue card has been removed. Reusable structures remain for the other documented Challenge Centre modes.
- Reusable challenge cards, detail views, selection summaries, progress, results and empty states.
- Member collection views for cards, achievements, weekly awards and legendary history.
- Replaceable artwork slots with simple placeholders until owner-approved assets arrive.

Keep prototype state separate from authenticated balances, entries, results and awards. Label example data. A prototype interaction must not debit Coins, settle a challenge, award a collectible or issue a real prize entitlement.

## Trophy Room direction

The navigation label is **Trophy Room**. Style it as a futuristic basketball museum with card displays, achievement areas and a Legendary Vault. The gallery is quiet and self-guided by default. An optional button starts Tiffany's tour.

A legendary celebration may play once after member consent and remains available for replay. Track playback consent separately from public Hall of Fame consent. Missing legendary art can remain silhouettes or placeholders; do not imply unreleased cards have been won or have financial value. Cards remain internal collectibles at launch; NFT conversion and external charity events remain separate releases under #177.

## Latest challenge visual and entry rules

The owner's later clarification supersedes the earlier three-point ladder mockup:

| Challenge | Visual progression |
| --- | --- |
| Three-Point Made / 3PM | One large circular counter below the hoop always updates. Newly observed qualifying makes produce a basketball swish and green splash; sound is optional. |
| One-Way Middling | The fictional character climbs one rung for each confirmed completed challenge leg. A made three by itself is not a completed middling leg. |
| Rocket Challenge | Preserve the existing rocket theme. |

The round goal and a member's accepted entry line are independent. A goal of seven made threes remains seven even if a member's accepted over-4.5 entry first qualifies at five. Over 3.5 first qualifies at four; inclusive 2+ first qualifies at two. The large counter updates below the member's threshold while staying neutral, and may turn green with a fresh, verified qualifying count. This one-counter direction supersedes the earlier row of small circles. The user's player and line examples are illustrative, not current markets.

`live-three-point-state.js` is a display-only state reducer. `live-hoop.js` reads the existing authenticated `/api/nba` scoreboard and box-score routes. Those feeds provide aggregate counts, not individual shot event identifiers: initial loads and reconnects sync without replay, repeated polls do not animate twice, and corrections retract progress. This code does not accept, debit, settle or pay entries.

The shell has no approved-round or accepted-entry endpoint to connect yet. Its default is a real read-only game/player tracker with entry and goal shown as pending. The optional component adapter must receive a server-verified accepted entry for the matching authenticated member, game and player. Query strings and browser storage cannot supply it. Integrating that adapter remains separate work; a fixture in a browser test does not establish a production integration.

The One-Way Middling screen is a visual foundation awaiting an approved round and confirmed-leg source. It does not simulate completed legs. The existing Rocket Challenge remains in the members app; this foundation does not replace its rules or settlement.

## Foundation paths and checks

- `/foundations/index.html#challenges`: the remaining challenge modes, filters and details. The removed 3PM Challenge card is not listed; `#three-pm` opens this list.
- `#three-point-made`: live hoop tracker and member-specific entry display adapter.
- `#one-way-middling`: ladder layout awaiting an approved round.
- `#trophy-room`: quiet museum, ten locked legendary slots, optional tour and local announcement preference.
- `#creator-studio`: local text draft and local image preview; nothing is uploaded.
- `#avatar-garage`: ten replaceable artwork slots; the existing game's GLB loader remains authoritative.
- `#settings`: three-step in-app challenge guide, virtual-unit planning calculator and a copyable explanation prompt. This does not automate external bookmaker access or place bets.

`tests/three-point-foundation.test.mjs` covers count freshness, deduplication, corrections, reconnects and entry threshold semantics. `scripts/foundations-browser-smoke.mjs` runs through the existing authenticated browser gate and checks the desktop and phone layouts against an isolated server. All fixture data stays in tests. Required regression results and deployment status are recorded on the PR and shared board, not assumed here.

## Integration priorities

1. Inventory actual application routes, helpers and member gates, then write a small explicit adapter for member identity, wallet display, challenge definitions, entries, results and collections. Do not invent production endpoints.
2. Implement each mode from its complete canonical rules, including eligible selections, entry limits, tip-off locks and settlement states. Validate authoritative changes on the server and preserve existing mathematics.
3. Connect authenticated read-only views with honest empty/unavailable states. Preserve private data and access controls.
4. Add stable collectible identifiers, award history and consent without making display refreshes issue duplicate awards.
5. Use the existing GLB loader and fallback. See `site/game/graphics/HEAD_ASSETS.md`, `head-slots.js` and `head-assets.js`. Reviewed website card images and game models may share an asset ID while using separate files and renderers.
6. Follow required Node and browser regression checks before release. After an authorized merge, verify the deployed SHA and live feature on Render.

## Open decisions

- **3PM staking option A/B:** preserve the source specification's unresolved choice; do not silently activate one.
- **Weekly ranking:** the latest discussion requests points plus Coins, while older specs may prescribe other metrics. Define the applicable competition and formula before enabling the new calculation.
- **Paid-avatar multiplier:** the owner requested increased challenge Coins, including a proposed 10× Alien 51 reward. Do not rewrite this as an approved cosmetic-only or XP-only multiplier. #177 records the unresolved launch gate; foundation work does not activate it.
- **100-Coin transfer:** this proposed threshold is an internal transfer, not cash withdrawal. Check the wallet contract and approved rules before enabling a balance change.
- **Lifetime prizes, creators and charities:** exact service terms, fulfilment, licenses, creator payments and donation events remain separate from the visual interface. A charity label is not evidence of an actual donation.

These decisions do not block layout, navigation, art slots or reusable components.

## Future games — queued only

The owner explicitly deferred new games until LOLNBA Level 1 is finished. Record **LOL Poker: Texas Hold'em**, multiplayer at launch with the shared avatar collection and Tiffany as host/dealer and intended AI opponent, followed by **Baccarat versus Tiffany AI**. Do not start either game in this foundation release. For future poker design, distinguish hosting/dealing from an opponent seat and keep the opponent's information restricted to its own seat.

## Team handoff

The owner confirmed `TEAM-NOTES.md` on `team-notes` as the route to Dot and the development team. Prepend a dated AEDT entry signed by the implementing agent. Include branch/PR, changed paths, checks actually run, unfinished work and specific decisions needed. Link #177 for the consolidated requirements.

Report delivery through that shared board accurately. Posting the handoff does not by itself prove a recipient has read it or started execution. Distinguish foundations prepared, integration completed, checks passed and production verified; claim each stage only when supported by actual results.
