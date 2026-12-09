# COURT KINGZ Dot reports

Use this log for Dot’s work on COURT KINGZ. Put the latest dated update first and reference the existing task ID, issue, or pull request. Keep verified results distinct from pending checks and blockers.

For a release, record the tested revision, tests passed or failed, pull request, deployed commit and deployment reference, and what was observed in production. A merged pull request alone is not proof that the release is live.

## 9 December 2026 — lolNBA court and hazards

- [PR #103](https://github.com/controlmars1-byte/bla-members-bundle/pull/103) and [PR #108](https://github.com/controlmars1-byte/bla-members-bundle/pull/108) were deployed together on `1b3677f`. The night court and visual-only hoop flames went live along with two grounded-contact lava tiles on screen-left. Both CI runs passed, 48 combined local checks passed, and six production files matched the tested release.
- [PR #109](https://github.com/controlmars1-byte/bla-members-bundle/pull/109) doubled the playable width from 12 m to 24 m and widened the crossings. All 52 local checks and [GitHub CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48266242008) passed. Keyboard and emulated phone touch entered the new outer lanes. The [live Render deployment](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dcchi1mc6qcc73dp7n0g) is on `c050036`; six public files matched the tested build. This did not enable multiplayer or ship Rocket Mode.

## 9 December 2026 — LOLNBA checkpoint and visuals

- [PR #99](https://github.com/controlmars1-byte/bla-members-bundle/pull/99) is [live](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dcch3fm8bjmc73fj4ob0) on `55914d9`. It adds a breakable red halfway checkpoint, collision-safe respawns, a BENCHED transition and a checkered finish. [CI passed](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48260827801); 30 local checks passed and five live game files matched the tested revision. Physical-phone playthrough remains open.
- [PR #102](https://github.com/controlmars1-byte/bla-members-bundle/pull/102) and [PR #104](https://github.com/controlmars1-byte/bla-members-bundle/pull/104) are [live as one release](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dcch976c6qcc73dof4p0) on `431e20d`. The original karts and eight optional GLB head slots passed 39 local checks and desktop/emulated touch before release; five live game files matched the approved source. All real slots are empty and existing heads remain until submitted artwork is integrated.
- [PR #106](https://github.com/controlmars1-byte/bla-members-bundle/pull/106) is the optional Black & Gold Slip/Coins style, now [live on Render](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dcchb0eq1p3s7386l01g) at `931cda9`. CI and local desktop, mobile, wallet, settlement, and existing-style checks passed. Live assets matched the approved revision and the signed-out wallet API returned 401. No production wallet edits. Court art and hoop work are separate.

## 9 December 2026 — LOLNBA steering and member entry

- [PR #98](https://github.com/controlmars1-byte/bla-members-bundle/pull/98) is [live](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dccgvstbedkc73e69h00) on `cadbf2e`. Verified deployed steering files against the tested revision; rendered direction, preference storage and gesture tests passed locally. Real-phone gameplay not independently checked.
- [PR #100](https://github.com/controlmars1-byte/bla-members-bundle/pull/100) is [live](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dcch0ts0916s73foftd0) on `c3d40d3`, adding the flaming-basketball `lolNBA` tab between Bot and Slip. Tested signed-in desktop and mobile layouts, navigation/back, notifications, admin, community and guest locally; tested bundle bytes and game route verified in production. No signed-in production tab recheck.
- [PR #101](https://github.com/controlmars1-byte/bla-members-bundle/pull/101) is a draft tournament rules prototype. Passing an 80-slot simulation is not playable multiplayer or capacity verification.

## 9 December 2026 — LOLNBA gameplay preview

- [PR #97](https://github.com/controlmars1-byte/bla-members-bundle/pull/97) is live on [Render](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dccgskgae00c739moecg), merge `bc7ed3c`. [CI passed](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48258571394); 16 game tests, desktop and emulated touch passed before release. [Live preview](https://bla-members-backup.onrender.com/game/index.html) served the tested game files byte-for-byte. Running pace increased 14%, jump height tapers through the course, and the first hurdle has a safe sideline. Physical-phone test remains pending. Steering preferences, checkpoint and site navigation work are separate.

## 9 December 2026 — Member notification preferences

- [PR #96](https://github.com/controlmars1-byte/bla-members-bundle/pull/96) adds independent Settings opt-ins for AI Watching, Today’s Bets and Rocket Ladder updates. Syntax, 98 Node tests and desktop/mobile browser checks passed; one optional database test skipped. Owner approved the release. [CI passed](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48257094464); merge `5cf5381` is [live on Render](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dccgnaec6qcc73dmtdp0). Production served byte-identical tested assets and refused signed-out API access. Signed-in controls passed locally; the production member session expired before a signed-in recheck. Alerts use the existing site bell and optional device delivery while the site is open; no closed-site push.

## 9 December 2026 — Rocket Ladder Day 3 result

- ESPN’s final stats confirmed Wembanyama 50 PRA and Castle 4 assists. The [result post](https://x.com/BlackLabel_AI/status/2130548910381035804) is live on X.
- [PR #93](https://github.com/controlmars1-byte/bla-members-bundle/pull/93) shipped the Rocket Ladder result. [PR #95](https://github.com/controlmars1-byte/bla-members-bundle/pull/95) supersedes #94 and adds the green level, tick and rocket and persistent Tiffany AI Results. [GitHub CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48244875132), postgame desktop/mobile checks and next-level colour transition checks passed. [Render deploy](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dccfe9lbedkc73e192ug) is live on `e7ca773`. Signed-in production verified both views; no changes to bankroll, payout or next-level unlock. Automatic future stat verification is not deployed.

## 9 December 2026 — Coordination setup and TV Mode

- **Complete:** Established the [Dot inbox](DOT-INBOX.md) and this report log on `team-notes` alongside [team notes](TEAM-NOTES.md) and the [integration contract](specs/INTEGRATION-CONTRACT.md).
- **Coordination:** Hourly Dot inbox checks are scheduled. General team-notes reporting is separate.
- **TV Mode released:** [PR #92](https://github.com/controlmars1-byte/bla-members-bundle/pull/92), merge `fce506abb974b326f806b69fb471d366271c4cf7`, [Render deploy `dep-dccdgfgae00c739c58cg`](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dccdgfgae00c739c58cg) live at 3:26 pm AEDT. The obsolete admin setting could hide TV Mode from members. The release ignores that flag and removes only the TV switch, both in the UI and at the visibility endpoint.
- **Files:** `server.mjs`, `site/index.html`, `site/assets/index-26758be78c.js`, `tests/free-accounts.test.mjs`.
- **Verification:** [GitHub CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48227976010) green. Local Node suites: 105 passed, 0 failed, 1 PostgreSQL integration test skipped for lack of a throwaway database. Local browser tests passed for member (desktop and mobile), admin, free account and signed-out access. Snyk not available.
- **Production:** Signed-in member entry and TV Mode link verified, with the scoreboard, player trackers and shot chart visible. No-cookie session and member APIs returned HTTP 401, and production served the tested bundle byte-for-byte. Refresh latency is separate and unmeasured.

This repository is public. Do not include credentials, personal or member data, private research, or sensitive security findings.
