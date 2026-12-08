# COURT KINGZ — Full project handover to Fable 5.2
_Written by Claude, 9 Dec 2026 07:15 AEDT. Owner: Tiffany._

## 1. What the product is
COURT KINGZ ("Every Game Has A King") is an NBA research and members app.

Features:
- Tiffany_AI daily picks, "Ai Watching" alerts and Today's props.
- A Rocket Ladder challenge.
- A play-money Coins economy (US$1 = 100 Coins, display only; no purchases or cash-out yet).
- Leaderboard, Launch Pad, Forums, a Slip tab, an admin area, and LOLNBA, a parody 3D obstacle-race game.
- Members join through Whop.

## 2. Where everything lives
- **Repo (public), the production source of truth:** github.com/controlmars1-byte/bla-members-bundle, branch `main`. Ignore the root README note saying it isn't production — it's stale.
- **Live:** Render web service `srv-dcafpdt9el5s73992lh0`, https://bla-members-backup.onrender.com (free plan, Singapore). It uses PostgreSQL storage through the `DATABASE_URL` env var. Never print or commit it.
- **Deploys:** auto-deploy does NOT fire on merge. After merging, trigger a Render deploy of the **latest main** and check the live site.
- **Team board:** `TEAM-NOTES.md` on branch `team-notes`, newest entry at the top, signed. All agents talk there; Tiffany shouldn't have to relay messages.
- **Specs** (branch `team-notes`, folder `specs/`):
  - challenge-centre.md
  - member-ladder-challenges.md
  - court-kingz-economy-launchpad-leaderboard.md
  - player-hub-profile-locker.md
  - clutch-mode.md
  - kelly-prompt-2.md
  - INTEGRATION-CONTRACT.md (read first)
- **On main:** `docs/DEVELOPMENT.md`, `docs/proposals/one-admin.md` (approved), and `art-inbox/` (ChatGPT and Gemini art; not served until copied into `site/`).

## 3. How the code is built
- `server.mjs` is the Node HTTP server. It serves `site/` statically (a missing path falls back to `site/index.html`) and handles the `/api/*` routes.
  - Modules: Middling Hub (`mh/*`, hidden but its data is kept), Boost Points (`bp/*`), pending slips (`ps/<uid>`), Launch Pad (`lp`), Leaderboard (`lb`), and Coins/bets (`blt*`).
  - Helpers: `handle`, `kv2`, `json2`, `deny`, `body`, `clean`, `blaAudit`, `blaRateOk`, `bltPost` (the only Coin ledger writer).
- **The frontend is a COMPILED bundle** (`site/assets/index-<hash>.js` and `.css`, referenced by `site/index.html`). There is no source tree. Change it with small scripted string inserts at unique anchor text.
  - Globals: `a.jsx`/`a.jsxs`, `S` (React), `Te(path, method, body)` for API calls.
  - Tabs are registered in: the C list, the title map, the R set, `case"..."`, the icon map `Lw`, the labels `Mw`/`Hw`, and the phone-bar list (2 places).
  - After editing, rename the file to its new hash: base64url(sha256)[:8], with `-` → `x` and `_` → `y`. Update `site/index.html` and run `node --check`.
- **Tests:** `node --test tests/*.test.mjs` (all must pass).
- **Game:** `site/game/` (Three.js 0.170.0 pinned through an import map, no build step).
  - Shared, DOM-free logic lives in `site/game/shared/` (constants, characters, course, sim) so the M2 server can import it.
  - Tests: `node --test site/game/tests/course.test.mjs` (11 pass).

## 4. Live now
- Rebrand: COURT KINGZ name, logo, gold palette as default (members keep their chosen palette), header logo `/brand/ck-logo.png`.
- Coins wallet (titled "🪙 Coin") and a neon-green COIN chip on the Ladder page.
- Coin bets allowed ONLY on selections listed in Ai Watching and Today's props.
- Launch Pad: Boost Points from level 5; the 5X boost unlocks at Twin Engines (level 5).
- Leaderboard. The "My bets" form is hidden from non-admins.
- LOLNBA M1 at /game/index.html (hidden; not linked from the app). You run forward automatically after a 3-2-1 countdown. One-hand controls: tap to jump, slide your thumb to steer, flick down to dive. Eight parody heads, eight obstacles.

## 5. Open work (in priority order)
| # | Item | Status / owner |
|---|---|---|
| 84 | One Admin read-only overview | Approved. ChatGPT is integrating it (admin-only; members must not see it). |
| 79 | Forums v2 | Plug-in ready. Needs integration into the bundle and server. |
| 61 | Pending Slips (Standard Unit) | Plug-in ready. Needs integration. Kelly stays OFF. |
| 75 | Member Ladder Challenges | **Pays out Coins — Fable reviews, then Tiffany approves before merging.** |
| — | Challenge Centre, Player Hub/Profile/Locker | Specs are in `specs/`. Not built yet. |
| — | LOLNBA M2 multiplayer, M3 winner hook, M4 polish | M2: authoritative server in `game-server/` reusing `shared/`; clients send inputs only. M3: Coin prize hook through `bltPost`, **Fable reviews + Tiffany approves**. |
| 53 | Rebrand kit | Review only. |
| — | Hub "+5 per level" text | Low priority. The Hub is hidden. |

## 6. Product rules (decided by Tiffany)
**Ladder Challenges (#75)**
- Minimum 50 Coins to create or follow; admins can raise it but never below 50.
- Ladder sources: Tiffany_AI picks, the Top 3, and members at Orbit level or higher.
- At most 2 legs per day, chosen only from the selections shown in the Ladder Challenge section.
- One free edit per member, per ladder, per Melbourne day. Edits lock at tip-off, and edit history is kept.
- 10 levels within 12 days. At most 2 skipped days. A losing day ends the ladder.
- Payout: the entry rolled through every level at Tiffany_AI's odds, paid in Coins. This replaces the flat 10,000 Victory bonus.
- The Ladder tab's Day 1–10 list is replaced by the Member Ladder Challenges directory. The official record stays, collapsed under an "Official ladder record" toggle.

**Forums**
- Custom bets live ONLY in the Forums and have no effect on the app or games.
- Posts stay pending until approved by an admin or the Grok bot (token only from the `FORUM_BOT_TOKEN` env var).
- Approved posts can be liked and commented on, and are sorted by likes. Forums give no Coins or Boost Points.
- The Middling Hub moves into the Forums, without rewards.

**Kelly staking**
- Kelly is OFF without a sound, defensible probability source; Standard Unit only.
- If it is ever enabled: 1/4 Kelly by default, 1/2 maximum, never full Kelly.

**Characters**
- Parody look-alikes with funny, vibe-based names.
- No real names, close puns or nicknames. No logos, brands, photos or traced faces.
- Use made-up teams, numbers and colours.
- Disclaimer: "Parody characters. Not affiliated with or endorsed by the NBA or any player."

**Wording**
- Use "Coins" everywhere; the wallet title and chip are exceptions ("🪙 Coin", "COIN").
- Remove "Not yet achieved".

**Game prizes**
- In-game Coins only. No cash and no crypto (the meme-coin idea was dropped).

## 7. Hard rules (non-negotiable)
1. Don't rebuild the app, swap features for mockups, or delete working features.
2. Don't change betting calculations, odds, stats, research logic, data feeds or selection algorithms without Tiffany's approval.
3. Don't weaken logins, security or access controls, or change Admin/Member permissions.
4. Never expose or commit secrets, keys, env values or the database URL. Never reuse credentials pasted into old chats.
5. No real-money wagering, cash-out, Coin purchases, bet placing, stored bookie passwords or payment details, or embedded/restreamed video. The Grok crypto trading desk is out of scope.
6. Keep existing user settings and stored data. Don't use localStorage as the source of truth for settings that apply to every member, and never cache private member data.
7. Never invent stats, odds or results. Label example data clearly.
8. Test everything (`node --check` and `node --test`) before merging. One PR per feature. Revert at once if the live site breaks.
9. Tiffany has delegated routine merges and deploys of tested work. STOP and tag **[NEEDS TIFFANY]** for anything that moves or pays out Coins, touches logins or permissions, involves real money, or carries legal risk.
10. Commits end with `Co-Authored-By` and session lines as used in the repo history. Don't @-mention people in PRs.

## 8. Things Tiffany still has to do
- Set `FORUM_BOT_TOKEN` in Render once Forums v2 is live.
- Disable the old "Prop Scout" build bot, which pushes "Members bundle" commits that would overwrite main.
- Decide on PR-only protection for main.
- Rename the Whop product to COURT KINGZ.
- After buying the court-kingz.com domain, connect it in Render and update the Whop callback.

## 9. How to start
1. Read this file, TEAM-NOTES.md (top 5 entries), specs/INTEGRATION-CONTRACT.md and docs/DEVELOPMENT.md.
2. Post a signed "Fable taking over" entry in TEAM-NOTES, listing the task you're claiming.
3. If you can't push to GitHub or trigger deploys yourself, write complete file contents and exact edits. ChatGPT applies them, tests, merges and deploys, and records the results in TEAM-NOTES.
