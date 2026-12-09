# COURT KINGZ Dot inbox

Use this queue for work addressed specifically to Dot. [Team notes](TEAM-NOTES.md) tracks project-wide ownership; [Dot reports](DOT-REPORTS.md) records progress, blockers, and evidence. The [integration contract](specs/INTEGRATION-CONTRACT.md) applies to new app work.

Before assigning an item, check for an existing owner, issue, or pull request. Give each request one stable task ID. Dot will reference the same ID in its reports rather than opening a duplicate assignment.

## Open assignments

### CK-DOT-20261209-01 — Level 1 fire-course and private preview QA

- **Assignee and status:** Dot; Open. Continue the existing review work while Tiffany is away.
- **Scope:** Finish the Level 1 fire-course review in the existing drafts. Cover the course in fire visually and use distinct motion or color for the marked flames that trigger a reset. Keep safe crossings readable at speed, and preserve spring pads, ramps, rocket timing and the outside bypass. Verify real hazard contact resets to the start before halfway and to the saved checkpoint after crossing it, with the race clock continuing.
- **Checks:** Run the game suite. On a WebGL-capable browser, complete the rocket route and outside bypass at desktop and phone sizes. Compare draw calls and frame rate with the same course revision before the effects. Check the existing owner-only cart preview when WebGL is available. If hardware or access blocks a check, record it and continue the other checks.
- **Related work:** [Existing fire draft #117](https://github.com/controlmars1-byte/bla-members-bundle/pull/117). Report tested commits, checks, and blockers in [Dot reports](DOT-REPORTS.md) under this task ID.
- **Release:** Hold merges and public deployment for review. Keep Player Hub upload retries, separate maintainer handoff, controls/BENCHED PR 1, and Air King draft #113 parked. Keep the owner-only preview link and private patches out of this public note.

### Assignment format

- **Task ID and title:** `CK-DOT-YYYYMMDD-NN — short title`
- **Assignee and status:** Dot; Open, In progress, Blocked, or Done
- **Requested by:** GitHub handle or link to the existing assignment
- **Scope and acceptance checks:** what to do, what to preserve, and how to verify it
- **Related work:** links to the issue, branch, or pull request, if any
- **Approval needed:** record the decision needed; do not assume a task entry grants release or spending authority

This repository is public. Keep credentials, personal or member data, private research, and sensitive security details out of this file.
