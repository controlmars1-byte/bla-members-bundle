# COURT KINGZ Dot inbox

Use this queue for work addressed specifically to Dot. [Team notes](TEAM-NOTES.md) tracks project-wide ownership; [Dot reports](DOT-REPORTS.md) records progress, blockers, and evidence. The [integration contract](specs/INTEGRATION-CONTRACT.md) applies to new app work.

Before assigning an item, check for an existing owner, issue, or pull request. Give each request one stable task ID. Dot will reference the same ID in its reports rather than opening a duplicate assignment.

## Open assignments

### CK-DOT-20261209-01 — Level 1 fire-course and private preview QA

- **Assignee and status:** Dot; In progress. Resume from the 9 December report.
- **Scope:** Finish the Level 1 fire-course review in draft #118. Keep course objects visually recognizable beneath their fire effects. Use a distinct, readable treatment for marked flames that trigger a reset, with safe gaps clear at racing speed. Preserve spring pads, ramps, rocket timing and outside bypass. Hazard contact resets to the start before halfway and to the saved checkpoint after it, while the race clock continues.
- **Checks:** Run the game suite. On WebGL-capable hardware, compare interleaved performance captures against live b60e366 at desktop and phone sizes, including FPS, draw calls, triangles and frame times. Complete the rocket route and outside bypass. Check the owner-only cart preview. Record any unavailable hardware/browser check plainly.
- **Related work:** [Integrated review draft #118](https://github.com/controlmars1-byte/bla-members-bundle/pull/118), superseding #117. Earlier CI and local tests passed. The 9 December report says real-device performance and two full viewport browser runs remain open. Add results to [Dot reports](DOT-REPORTS.md) under this task ID.
- **Release:** Keep merges and public deployment on hold pending review and performance checks. Keep Player Hub upload retries, separate maintainer handoff, controls/BENCHED PR 1, and Air King draft #113 parked. Keep private preview links and unpublished assets out of this public inbox.
### Assignment format

- **Task ID and title:** `CK-DOT-YYYYMMDD-NN — short title`
- **Assignee and status:** Dot; Open, In progress, Blocked, or Done
- **Requested by:** GitHub handle or link to the existing assignment
- **Scope and acceptance checks:** what to do, what to preserve, and how to verify it
- **Related work:** links to the issue, branch, or pull request, if any
- **Approval needed:** record the decision needed; do not assume a task entry grants release or spending authority

This repository is public. Keep credentials, personal or member data, private research, and sensitive security details out of this file.
