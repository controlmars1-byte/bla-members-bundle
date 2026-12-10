# COURT-KINGZ — Current release progress

**87.5% complete: 7 of 8 release milestones.**

Eight fixed milestones, each worth 12.5 percentage points. This measures this release, not engineering hours or the whole future platform. Finish means website foundations and revised 30–100-character multiplayer lobbies deployed and verified. Future games, final art and challenge/economy backend integrations are separate work.

1. [x] **Multiplayer build and release checks** — PR178, Actions48452494444
2. [x] **Multiplayer deployed and verified** — 24eee75, Render dep-dcd0gggn74is73be2na0
3. [x] **Website foundations built and reviewed** — PR179, 23 state tests
4. [x] **Website browser and release checks** — PR179 c7f89415; Actions48457150267 all gates passed; corrected mobile screenshots reviewed
5. [x] **Website deployed and verified** — Render dep-dcd10849v7es738ihkrg LIVE at13:36:51 AEDT; commit ceb67e15 matches tested tree; startup log verified
6. [x] **Updated lobby rules and overflow test** — Local 121-member HTTP test passed; 3 fields of100
7. [x] **Updated lobby browser and release checks** — Combined Actions48457864566 passed on749c4e42; 100-character desktop/touch and full-track weapons gates passed
8. [ ] **Updated lobbies deployed and verified**

## Current evidence

- Website foundations are live on `ceb67e15473c6cc0e3546b4c4dd59a642ad80ffd`, Render `dep-dcd10849v7es738ihkrg`, finished 13:36:51 AEDT. Exact tested tree and runtime startup were verified; desktop/mobile behavior was tested in CI.
- Combined lobby and website checks passed in [Actions run 48457864566](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48457864566). Head `749c4e4256c3651a59bf838f2edbd1483fff3944` passed every required server, website/foundation, 100-character multiplayer, full-track weapons and game gate.
- [PR #180](https://github.com/controlmars1-byte/bla-members-bundle/pull/180) merged as `d1d528f830c6b757e1c5cb064b93dd0a36aafab2`. Its exact tree `46fab01a8fbf8f009ddf958442fefe72ccc1c358` matches the combined tested head and preserves the website release.
- Only the final Render rollout and deployment verification remain. No claim of the new lobby rules being live until that exact deployment reports LIVE.
- Runtime bounds remain three active rooms, a 48-member waiting queue and 256 sessions. No physical-device or production-capacity certification is implied.

Updates should briefly state completed work, current work or blocker, and verified percentage. Signed: ChatGPT
