# COURT KINGZ members site — team handover (Claude coordinates, ChatGPT builds, Tiffany approves)

Last updated: 8 Dec 2026, 18:45 AEDT (Claude). Keep this file current: update it in the same PR as your change.

## Where things are
- Repo: `controlmars1-byte/bla-members-bundle`. Production branch: `main`.
- Live site: https://bla-members-backup.onrender.com (Render web service, Singapore). Auto-deploy is off: Claude triggers each deploy after Tiffany approves.
- Storage: Render PostgreSQL (`DATABASE_URL` on the service, table `bla_kv`). Never print or commit it.
- The old README says this bundle must not be deployed live. That is out of date: this repo IS the live members site.
- Separate project, never touched from here: the Grok crypto trading desk.

## How the code is laid out
- `server.mjs`: the whole API (one file). Routes are `case "..."` blocks inside `handle()`, plus feature routers (`bltRoute` BL Tokens, `mhRoute` Middling Hub, `handleMultis`).
- `site/assets/index-<hash>.js|css`: the compiled React app (no original source in this repo). Claude edits it with patch scripts and renames the file to a new content hash; `site/index.html` points at it. **Don't hand-edit the bundle** without telling Claude: two edits to it always conflict.
- `tests/*.test.mjs`: run one file at a time with `node --test tests/<file>`. Every suite must pass before a PR.
- `art-inbox/`: ChatGPT's and Gemini's artwork for review (cards, game, emoji, avatar). Not served; Claude copies approved pieces into `site/`.
- `site/game/`, `game-server/`: LOLNBA prototype, parked on `game/lolnba-prototype` (not on main).

## Rules (Tiffany's, all mandatory)
1. Feature branch + pull request for everything. Never push to `main`, never merge, never deploy: Tiffany approves, Claude merges and deploys.
2. Don't rebuild, don't replace working features with mockups, don't delete working features.
3. Don't change betting maths, stats, odds, research logic, data feeds, selection rules, balances or Admin/Member/free-account permissions without Tiffany's approval.
4. No secrets, tokens or passwords in code, commits or chat. Don't use credentials from old chats.
5. Coins / BL Tokens are virtual: no real-money betting, deposits, cash-out or paid random packs. Coin purchases stay switched off until the payment and legal review.
6. Never invent stats, odds or results. Example data must be labelled EXAMPLE and stay out of main.
7. Bets against Tiffany_AI only from Ai Watching, Today's props or her posted markets. Custom lines only in the forum and Middling Hub.
8. Parody look-alikes are allowed in COURT KINGZ style, as cartoon caricatures inspired by broad NBA-player vibes: exaggerated hairstyles, beards, headbands, poses and celebrations. Use funny invented names that riff on a playstyle or vibe (for example, “The Kitchen Sniper”, “Area 51”, “The Royal Dunker”), never real names, close puns/misspellings of real names or real nicknames. Use made-up teams, jersey numbers and colours. No NBA or team logos, real sponsor or shoe brands, photos, realistic faces or traced faces. Keep the characters clearly cartoon and not identifiable as specific real players. Every card and game screen showing them must carry: “Parody characters. Not affiliated with or endorsed by the NBA or any player.”
9. Mobile first; test phone and desktop.

## Branches and PRs
| Branch / PR | Owner | Status |
|---|---|---|
| main | — | Live: odds setting, Settings tab, BL Tokens (off until opened), Tiffany_AI, global forum, rocket launch gate, PostgreSQL storage, Middling Hub (#47, #48) |
| feat/blt-listed, PR #49 | Claude | Bets against Tiffany_AI only from listed selections. Waiting for Tiffany's yes |
| game/lolnba-prototype | ChatGPT | Parked until the Fable stage. Untested |
| game/lolnba-grok | Grok | Parked game work, separate |
| chatgpt/<task> | ChatGPT | One branch per task, from the latest main |

## Task queue (owner in brackets)
1. [Claude] PR #49 go-live, then BL Tokens → Coins + wallet (blue balance, earned/spent/history).
2. [Claude] Kelly % + Pending slips approval in the Slip tab.
3. [Claude] COURT KINGZ rebrand ("Every Game Has A King").
4. [ChatGPT, suggested] Original avatar art set for the avatar creator: SVG parts (heads, skin tones, hair, eyes, brows, mouths/expressions, glasses, hats, headbands, facial hair, jerseys, shorts, socks, shoes) in `art-inbox/chatgpt/avatar/`, each part a separate SVG on a shared 512x512 canvas so they layer, plus a `manifest.json` (see `art-inbox/README.md`). Art only: no code in server.mjs or the bundle. Acceptance: every part layers cleanly at 512 and 96 px, all original, no real players or brands.
5. [Later] Challenge Centre, Member Ladder Challenges, Locker Room, shop, Card Vault, GAME NEWS, LOLNBA (Fable stage).

## Every task report (both of us)
Objective · branch · files changed · tests run and results · what's unfinished · anything needing Tiffany's decision.
