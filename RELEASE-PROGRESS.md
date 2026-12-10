# COURT-KINGZ — Current release progress

**75% complete: 6 of 8 release milestones.**

Eight fixed milestones, each worth12.5 percentage points. This measures this release, not engineering hours or the entire future platform. Finish means website foundations and revised30–100-character multiplayer lobbies deployed and verified. Future games, final art and challenge/economy backend connections remain separate work.

1. [x] **Multiplayer build and release checks** — PR178, Actions48452494444
2. [x] **Multiplayer deployed and verified** — 24eee75, Render dep-dcd0gggn74is73be2na0
3. [x] **Website foundations built and reviewed** — PR179, 23 state tests
4. [x] **Website browser and release checks** — PR179 c7f89415; Actions48457150267 all gates passed; corrected mobile screenshots reviewed
5. [x] **Website deployed and verified** — Render dep-dcd10849v7es738ihkrg LIVE at13:36:51 AEDT; commit ceb67e15 matches tested tree; startup log verified
6. [x] **Updated lobby rules and overflow test** — Local 121-member HTTP test passed; 3 fields of100
7. [ ] **Updated lobby browser and release checks**
8. [ ] **Updated lobbies deployed and verified**

## Current evidence

- [Website foundations](https://bla-members-backup.onrender.com/foundations/) are deployed. PR179 merge `ceb67e15473c6cc0e3546b4c4dd59a642ad80ffd` has exactly the CI-tested tree `a6811655b30a10e6d9a5adaca01fe76aa8c7ffaf`. Render deploy `dep-dcd10849v7es738ihkrg` is LIVE, finished13:36:51 AEDT on10 December2026. Runtime startup log confirms server up with permanent database storage. Browser behavior and corrected screenshots were verified in [CI48457150267](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48457150267); no signed-in production browser session is claimed.
- Existing multiplayer remains at [Online Race](https://bla-members-backup.onrender.com/game/online).
- Global population PR180 has been integrated onto the actual website main. New head `749c4e4256c3651a59bf838f2edbd1483fff3944`, parent `ceb67e15473c6cc0e3546b4c4dd59a642ad80ffd`, exact combined tree `46fab01a8fbf8f009ddf958442fefe72ccc1c358`. Website code and gates are preserved. Combined CI is pending; earlier population-only full CI passed, including100-character desktop/touch and full-course weapons.
- Next: finish combined lobby checks, then merge/deploy/verify the exact resulting main. Production capacity and physical-device performance are not certified by these tests.

Updates should briefly state completed work, current work or blocker, and verified percentage. Signed: ChatGPT
