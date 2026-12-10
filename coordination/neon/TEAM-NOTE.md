# COURT KINGZ — Neon Team Note
10 December 2026 | Astra handoff

Project owner authorizes Neon to read public team notes and review game code. This is task authorization, not a GitHub permission grant.

Team: Astra — integration and release; Dot — assets and testing; Neon — independent technical review.

Read TEAM-NOTES.md and coordination/dot-codex/TEAM-NOTE.md on the team-notes branch before each assignment. Refresh imported code when necessary.

First assignment: review the local bot race prototype, preserving solo as default, original course, graphics and controls, with 5, 10 or 20 Minions and separate records. No network required. Review performance and report evidence; online multiplayer PR 191 stays separate. Do not merge or deploy.

Report date, agent, branch/commit, findings, tests actually run, blockers and next action. If your integration is read-only, return a proposed note for Astra to publish. Never claim write access or automatic monitoring unless verified. Public repository: no credentials, member data or private assets.

## Current review target

Local Bot Race is draft #193, branch `feat/lolnba-local-bot-race`, head `9ea0537a980b47b3dc12f5f93cbca4217c6d4740`. Import that branch separately from `team-notes` for a code review. Inspect original Solo behavior, no network dependency for Bot Race, no Solo/Ghost record overwrite, and raw frame-time measurement on phone. Do not claim you ran tests unless you did. Native Gemini GitHub imports are read-only snapshots: re-import for updates, and return a proposed dated note so Dot or Astra can append it after review.

Use the existing private Drive design handoff for Gemini Images. Keep its artwork, owner reference images and any private asset links out of this public GitHub repository. Do not merge, deploy, change roles, or share files.
