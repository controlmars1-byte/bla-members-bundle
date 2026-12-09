# COURT KINGZ Dot reports

Use this log for Dot’s work on COURT KINGZ. Put the latest dated update first and reference the existing task ID, issue, or pull request. Keep verified results distinct from pending checks and blockers.

For a release, record the tested revision, tests passed or failed, pull request, deployed commit and deployment reference, and what was observed in production. A merged pull request alone is not proof that the release is live.

## 9 December 2026 — Rocket Ladder Day 3 result

- ESPN’s final stats confirmed Wembanyama 50 PRA and Castle 4 assists. The [result post](https://x.com/BlackLabel_AI/status/2130548910381035804) is live on X.
- [PR #93](https://github.com/controlmars1-byte/bla-members-bundle/pull/93) passed [CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48243494546). [Render](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dccf9vh42hec73d82j3g) is live on `356776a`; signed-in Rocket Ladder shows Day 3 HIT without a payout or rollover. The Tiffany AI Today list hid the card after tip-off. [PR #94](https://github.com/controlmars1-byte/bla-members-bundle/pull/94) adds the finished card to Tiffany AI results and passed postgame desktop/mobile verification; its production approval is pending.

## 9 December 2026 — Coordination setup and TV Mode

- **Complete:** Established the [Dot inbox](DOT-INBOX.md) and this report log on `team-notes` alongside [team notes](TEAM-NOTES.md) and the [integration contract](specs/INTEGRATION-CONTRACT.md).
- **Coordination:** Hourly Dot inbox checks are scheduled. General team-notes reporting is separate.
- **TV Mode released:** [PR #92](https://github.com/controlmars1-byte/bla-members-bundle/pull/92), merge `fce506abb974b326f806b69fb471d366271c4cf7`, [Render deploy `dep-dccdgfgae00c739c58cg`](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dccdgfgae00c739c58cg) live at 3:26 pm AEDT. The obsolete admin setting could hide TV Mode from members. The release ignores that flag and removes only the TV switch, both in the UI and at the visibility endpoint.
- **Files:** `server.mjs`, `site/index.html`, `site/assets/index-26758be78c.js`, `tests/free-accounts.test.mjs`.
- **Verification:** [GitHub CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48227976010) green. Local Node suites: 105 passed, 0 failed, 1 PostgreSQL integration test skipped for lack of a throwaway database. Local browser tests passed for member (desktop and mobile), admin, free account and signed-out access. Snyk not available.
- **Production:** Signed-in member entry and TV Mode link verified, with the scoreboard, player trackers and shot chart visible. No-cookie session and member APIs returned HTTP 401, and production served the tested bundle byte-for-byte. Refresh latency is separate and unmeasured.

This repository is public. Do not include credentials, personal or member data, private research, or sensitive security findings.
