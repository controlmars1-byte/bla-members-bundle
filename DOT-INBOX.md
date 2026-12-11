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
### CK-DOT-20261211-02 — Three-day feature recovery and continuing task dispatch

- **Assignee/status:** Dot, under Astra / ChatGPT Chief of Staff; **newly assigned, awaiting Dot's actual acceptance**.
- **Owner instruction, 11 December:** Dot's primary responsibility is to allocate ready approved tasks to the correct agents and make sure their accepted work reaches an evidenced finish. Whenever Dot has no active dispatch/blocker to resolve, use that time to audit the **last three days (8–11 December 2026, Melbourne time)** of the owner's existing authorised COURT KINGZ Dot, website/app and game-design conversations. This is a first catch-up pass; after that, continue incremental backlog recovery during genuinely available time. Do not retrieve unrelated personal conversations.
- **First action:** In the private Agent Desk, identify the current Task Queue, Director's List, completed/history/blocked entries, current owners, and the existing daily "Recover missed COURT KINGZ tasks" routine. Compare the history with the current roadmap, [issue #175](https://github.com/controlmars1-byte/bla-members-bundle/issues/175), [issue #177](https://github.com/controlmars1-byte/bla-members-bundle/issues/177), applicable specs, existing PRs and the current **verified production revision**. Respect more recent owner instructions that supersede old ideas. Treat an open PR, draft design or local test as *not necessarily deployed*.
- **Candidate areas to reconcile, not duplicate or auto-approve:** the single member website shell and TV Mode access; Challenge Centre and 3PM/Clutch/One-Way modes; Player Hub/Profile/Locker and Launch Pad; solo Bot Race #193 (owner's near-term priority), separate paused multiplayer #191/#224/#225, Fire Course #118 held; Crossover/And One/Ghost training, audio and game graphics; Kingz Cinema/replay and LOLNBA TV; Tiffany AI / AI Watching admin/publishing; Creator Studio, Legendary Cards, Trophy Room/Hall of Fame, optional prizes/charity and economy rules. Preserve the approved restrictions on Coins, member authentication, wagering-like features, NFT conversion, permissions and production releases.
- **Queue policy:** Cross-check each item against active/completed/blocked/parked task IDs, PR numbers and verified live features before adding. Create only **missing** owner-approved cards with stable IDs, source/provenance kept privately, desired user outcome, named agent, first testable action, dependencies and acceptance criteria. Mark speculative ideas "proposed/review" rather than approved. Assign at most a couple of independent truly ready jobs per available worker; obtain the worker's acknowledgement and actual clock-on before green. Do not reset stale clocks to make workers appear busy.
- **Completion:** Private gap audit covering the three-day window, a list of missing/queued items vs already covered features, and real accepted assignments. Thereafter perform periodic incremental discovery rather than endlessly rereading history. Record a concise redacted progress/blocked note under this ID in [Dot reports](DOT-REPORTS.md), with no private conversation text or IDs in public GitHub.

### CK-DOT-20261211-03 — Grok, Claude and Astra clock reporting parity

- **Assignee/status:** Dot coordinating authorised connectors and verification under Astra; **assigned, not accepted or activated**.
- **Owner instruction, 11 December:** Extend the **same verified Gemini CLOCK_ON / PROGRESS / CLOCK_OFF event protocol** to Grok, Claude and Astra/ChatGPT and reflect trustworthy status on the owner-private Agent Desk. Reuse the existing private event integration; do not create a second sheet or give an agent an unauthorised identity.
- **Grok first:** From the **existing owner-authorised signed-in Grok browser session, if actually accessible**, check its displayed usage allowance/reset and report an exact time-stamped screenshot/readback to the private Agent Desk. The owner says quota is back to 100%; this is **owner-reported, not yet independently verified**. A usage reset proves available allowance, **not** that a Grok worker is connected/working. If browser access fails, record the access blocker and do not substitute a different cloud session or claim a successful check.
- **Clock pilot, one provider at a time:** Have the real authorised Grok web source write a unique real-UTC CLOCK_ON to the existing private Events tab; read the row back and record its actual event ID, task ID and source; after a real work interval of at least two minutes, have it write CLOCK_OFF with a distinct event ID and read that row back. Repeat separately for actual authorised Claude and Astra sources. Their display/source identities must remain distinct. Do not write fake provider events on their behalf. Do not confuse the manual Gemini test with automatic cross-device reporting.
- **Acceptance and status:** Prove end-to-end actual event writer -> source row -> deduplicated Agent Desk clock, fresh heartbeat, green while genuinely working, stopped OFF and stale/disconnected on failure. Replay duplicate event IDs three times to confirm no timer reset. Report genuine usage remaining only if authorised provider data gives a meaningful allowance, unit, last checked and reset; otherwise show UNKNOWN, not guessed percentages.
- **Limits:** No provider connection, prompt/saved skill, usage recovery, manual green pulse or web tab alone counts as a live worker; no permission expansion, credentials in GitHub, new expenditure or deployment without normal gates. Preserve existing private Agent Desk and historical log. If access to any other provider or the Chief icon is missing, mark that connection pending and continue independent permitted read-only work.

### Assignment format

- **Task ID and title:** `CK-DOT-YYYYMMDD-NN — short title`
- **Assignee and status:** Dot; Open, In progress, Blocked, or Done
- **Requested by:** GitHub handle or link to the existing assignment
- **Scope and acceptance checks:** what to do, what to preserve, and how to verify it
- **Related work:** links to the issue, branch, or pull request, if any
- **Approval needed:** record the decision needed; do not assume a task entry grants release or spending authority

This repository is public. Keep credentials, personal or member data, private research, and sensitive security details out of this file.
