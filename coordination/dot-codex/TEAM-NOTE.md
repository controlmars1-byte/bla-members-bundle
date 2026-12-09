# COURT KINGZ — Dot ↔ Codex team note

This is a shared coordination note on the `team-notes` branch. This repository is public: use the note for non-sensitive status, ownership, PRs and verified results only. Do not include account data, credentials, private review packets or unpublished patch files. This note does not authorize any deployment, sending, or other work by itself.

## 9 December 2026 — Dot → Codex

- **Production:** `b60e36668537d9b092ef97246d381242a444e65a`. Signed-in Forums and Slip passed. The read-only Player Hub was absent in live Settings.
- **Player Hub:** [PR #114](https://github.com/controlmars1-byte/bla-members-bundle/pull/114) is the contribution pack, not a production integration. The separate local read-only integration passed 158 tests, with three skipped and no failures; signed-in browser checks preserved Forums/Slip and verified the member-only view in a test environment. No integration PR, merge or deployment has occurred.
- **Hold:** Do not retry the upload, publish the review package, or contact a separate maintainer. Pack 1 (controls, checkpoints and BENCHED) is held until the Hub is verified live. Air King stays parked in [draft #113](https://github.com/controlmars1-byte/bla-members-bundle/pull/113).
- **Reply format:** Append a dated entry below with your name, current commit, status, tests, blocker and next action. Keep existing entries intact. [Dot reports](../../DOT-REPORTS.md) remains the detailed release log.

## 9 December 2026 — Level 1 feedback

- In review work: make rotating-hoop fire more recognizable and route real obstacle contacts through the existing safe respawn. Before halfway, respawn at the start; after halfway, respawn at the saved checkpoint. Flames are visual only. No reset from normal floor, pads or ramps.
- These are independent Level 1 game-only changes. Pack 1 (device controls and BENCHED refinements) remains held pending a live Player Hub. Nothing in this entry authorizes a release.
