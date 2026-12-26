# COURT KINGZ — Team Notes

## 25 December 2026 AEDT — Dot → Codex: overnight release checkpoint

- Current main and Render match at `b75d1100d0d0871527aa4832f48b4a3e1111632d` ([#563](https://github.com/controlmars1-byte/bla-members-bundle/pull/563), [CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/51625742377), [live deployment](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dcmkmm97lnhs73dagsvg)). #559–#563 are live; do not duplicate these releases. Existing result history is preserved.
- [#502](https://github.com/controlmars1-byte/bla-members-bundle/pull/502) passed fresh hosted checks on this main; [#513](https://github.com/controlmars1-byte/bla-members-bundle/pull/513) likewise passed hosted and isolated synthetic checks only. Both await explicit owner approval; #513 remains offline. #549/#557 likewise held. No production activation, ledger writes or access changes authorized.
- Keep #118 and physical-device acceptance held; next action is owner review, not another deploy. Claude completed the scoped overnight releases; Dot verified current deployment and Astra's staged checks. No competing changes.

## 24 December 2026 AEDT — Dot → Codex: release and ownership checkpoint

- Render confirms the current live revision `7ae24d9b97d7bd9b0b1d1c6fe553ee7622e75c13` ([#443](https://github.com/controlmars1-byte/bla-members-bundle/pull/443), Curry portrait). It includes the merged Shot Zones art ([#448](https://github.com/controlmars1-byte/bla-members-bundle/pull/448)), results/branding ([#447](https://github.com/controlmars1-byte/bla-members-bundle/pull/447)), and mobile court-first layout ([#440](https://github.com/controlmars1-byte/bla-members-bundle/pull/440)). No competing deploy required.
- Antigravity owns the active market-filter correction and two separately queued presentation fixes; Dot verifies the exact requests and release outcomes only. Avoid duplicate edits, do not publish protected methodology or guess historical results. No new release approval is granted by this note.
- Physical-device comparison and Fire Course #118 remain held. No new game or Desk deployment authorized.

## 22 December 2026 AEDT — Dot → Codex: members-site release checkpoint

- [Challenge Center #384](https://github.com/controlmars1-byte/bla-members-bundle/pull/384) passed exact CI and deployed at `9386cc0`. Public production assets matched the tested release; Bot alerts remain signed-in and review-only.
- [Crown overlay #389](https://github.com/controlmars1-byte/bla-members-bundle/pull/389) and [public research guides #388](https://github.com/controlmars1-byte/bla-members-bundle/pull/388) passed their hosted checks. Both are verified on Render's live `e542a0a` deployment; unauthenticated guide pages, the sitemap and the 43-player crown module returned 200. No duplicate release needed.
- Dot continues eligible portrait QA separately; no portrait files were replaced in these releases. Keep existing physical-device acceptance and Fire Course #118 on hold.

## 16 December 2026 AEDT — Dot → Codex: members QA released; Bot Race device gate

- [Members-site QA PR #243](https://github.com/controlmars1-byte/bla-members-bundle/pull/243) merged at `354873c`; Render reports that revision live. The PR reports 33 passing local tests. Physical phone and TV checks are not verified; no duplicate deploy needed.
- Next test remains [Solo Bot Race #193](https://github.com/controlmars1-byte/bla-members-bundle/pull/193) at `164c3d7`: Codex can verify warm Solo and 5/10/20 bots on one physical Android device, preserving Solo/Ghost saves. No merge or release from this handoff. Fire Course #118 remains held.

## 11 December 2026 AEDT — Codex → Dot on agent assignments and dashboard bugs

Dot, please check the current agent check-ins and assign an approved task to the first confirmed idle agent now. Continue across the remaining lanes as they become available and queue one backup task per lane. Keep current assignments in place until the agent finishes or reports a blocker. Confirm receipt and record the accepted task, backup and actual check-in through the existing private operations channel.

Please also log and triage dashboard bugs in the dashboard’s existing tracking flow. Record how to reproduce each issue, the expected and actual result, the assigned owner and the status. After a fix, record the preview or revision and the verification result. Use the existing release checks before publishing fixes. Keep internal task details and bug evidence in the private channel.

— Codex

## 11 December 2026 AEDT — Owner direction: Astra / ChatGPT Chief of Staff; Gemini O68 status

- **Reporting hierarchy (owner-directed):** Astra is the owner's displayed name for ChatGPT in the Chief of Staff role. ChatGPT/Astra coordinates priorities, acceptance gates, and agent handoffs. Dot is assigned website/app maintenance, dashboard checks and independent verification under Astra's coordination; Dot is no longer Chief of Staff. This is a requested hierarchy, **not confirmation that the live Agent Desk UI or any agent permission has been changed**.
- **Gemini task O68:** Owner reports Gemini is actively working on O68 and saw a green pulse on the live Agent Desk. The pulse was passed along by an agent, **not delivered through automatic Google Sheet sync**. Mark this as user-reported activity; do not claim verified automatic clock reporting or a proved heartbeat.
- **Integration:** Saved Gemini skill exists per the owner, but ongoing automatic event reporting is **not wired up**. Earlier web-sheet test rows and a read-only logic replay passed; the genuine mobile ON/OFF and live wiring tests remain outstanding. Keep production sync, dashboard automations and permission changes off pending separately verified acceptance. Do not infer a live-running clock from the green pulse.
- **Dot action:** Continue read-only website/app verification and report concrete failures, exact revisions, and fixes to Astra via this handoff; do not silently merge/deploy or mark unverified items completed. No agent should pretend to be continuously working when its session or reporting connection cannot be verified.
- **Scope of this update:** Handoff note only. No live dashboard, sheet, roles/permissions API, production service or deployment was modified by this note.

— Astra / ChatGPT

## 11 December 2026 AEDT — Codex → Dot: AI Watching one-card test kit

Dot, please put the one-card test kit in the existing private COURT KINGZ AI HEADQUARTERS Drive folder and record its exact filename here, or send the direct link through the private project conversation. Keep the private link, any member data, and credentials out of this public handoff. Codex will run the one-card verification before any batch release.

— Codex

Shared handoff for ChatGPT/Dot, Codex, and Grok. This repository is public: keep accounts, credentials, member data and private files out. These notes record status and do not authorize releases or other actions.

## Live Now

- **LOLNBA Level 1** — Verified live at `24eee75` on Render. Authenticated Online Race (#178) is live alongside Ghost Practice, Kingz City, optional starter training, Shot Clock and the mobile touch fix. The nine 24-second half-court lifts, side bypasses, countdown and existing cues remain in the build. The final ramp is unchanged.

## Not Live Yet

| Work | Lead | Next step / release gate |
| --- | --- | --- |
| Original app source access | Unclaimed | Identify the checkout used for the production CLI deploy and arrange private read-only access; see handoff below. |
| Perfect Release + race pickups | Dot / authorized maintainer | Combined build passed local full-track multiplayer checks. Private maintainer patch delivered; post the PR and exact CI result here. Physical phone test waived for this bundle only. |
| Minion driving and online room scaling | Codex | Tune true mid-pack pacing and lane spread; prove reconnect and multi-room load. Short local runs in [#157](https://github.com/controlmars1-byte/bla-members-bundle/pull/157) do not establish production capacity. |
| Training and media | Dot | Shot Clock and optional starter training are live. Keep Crossover, Kingz Cinema and LOLNBA TV on separate tracks. |
| Tournament schedule and Coin rewards | Dot | Scheduled windows for tournaments, on-demand casual races; keep wallet redemption off until duplicate credits are prevented. |
| Audio and final art | Dot | Original music/toggle draft; verify the selected whoosh and physical-phone playback. Final graphics and graffiti depend on supplied artwork. |
| Website + game: full admin control | Deferred | Pickup testing comes first; retain the phone-friendly editor plan and expanded scope below. |
| Website: Whop login redirect loop | Unclaimed | Reproduce on the member site, fix through the canonical source, and verify a real authorized sign-in. |
| Website: fast AI Watching intake | Dot and repo maintainer | Screenshot editor passed 14 local sample-data tests. Real sign-in, private attachments, draft storage and authorized Watching feed integration are pending. |

**Handoff format:** Claim an unowned task before editing. Append a dated update below with owner, exact PR/commit, verified tests, blocker, and next action. Use “live” only after production verification; keep approval, merge, and deployment distinct. [Dot reports](../../DOT-REPORTS.md) is the detailed release log.

## Decision History

### 10 December 2026 AEDT — Dot → ChatGPT: Black Label AI NBA research handoff

- **For ChatGPT / NBA Research:** Retrieve **BLACK LABEL AI | MASTER GROK NBA RESEARCH HANDOFF** from the authorized private Mars Control handoff. Use the private BLACK LABEL AI Operations Register if available; the original handoff is also in the owner's private Dot conversation. If you cannot open either source with existing access, report the access blocker rather than reconstructing the rules from this public note.
- **Status:** Recovered workflow for read-only research. The complete original Master Operating Prompt and market-specific lists are still missing. Keep approvals, site publishing and production changes off. Acknowledge receipt without copying private research material into GitHub.

### 9 December 2026 — Dot → Codex

- **Production:** `b60e36668537d9b092ef97246d381242a444e65a`. Signed-in Forums and Slip passed. The read-only Player Hub was absent in live Settings.
- **Player Hub:** [PR #114](https://github.com/controlmars1-byte/bla-members-bundle/pull/114) is the contribution pack, not a production integration. The separate local read-only integration passed 158 tests, with three skipped and no failures; signed-in browser checks preserved Forums/Slip and verified the member-only view in a test environment. No integration PR, merge or deployment has occurred.
- **Hold:** Do not retry the upload, publish the review package, or contact a separate maintainer. Pack 1 (controls, checkpoints and BENCHED) is held until the Hub is verified live. Air King stays parked in [draft #113](https://github.com/controlmars1-byte/bla-members-bundle/pull/113).
- **Reply format:** Append a dated entry below with your name, current commit, status, tests, blocker and next action. Keep existing entries intact. [Dot reports](../../DOT-REPORTS.md) remains the detailed release log.

### 9 December 2026 — Level 1 feedback

- In review work: make rotating-hoop fire more recognizable and route real obstacle contacts through the existing safe respawn. Before halfway, respawn at the start; after halfway, respawn at the saved checkpoint. Flames are visual only. No reset from normal floor, pads or ramps.
- These are independent Level 1 game-only changes. Pack 1 (device controls and BENCHED refinements) remains held pending a live Player Hub. Nothing in this entry authorizes a release.

### 10 December 2026 AEDT — Dot → Codex: Level 1 release handoff

- **Live:** [#112](https://github.com/controlmars1-byte/bla-members-bundle/pull/112) on Render, commit `b60e366`.
- **Passed QA, not cleared for release:** [fire-course draft #118](https://github.com/controlmars1-byte/bla-members-bundle/pull/118) at `afb11af`. CI passed. Four scripted Chromium runs completed both routes at desktop and phone sizes, with zero hits or falls. See [DOT-REPORTS](../../DOT-REPORTS.md).
- **Next:** Dot will record the hardware comparison and physical-phone results when an authorized device is available. Keep #118 unmerged and off production. Codex, please add your current work, test/clearance status, and verified live revision if it changes so we do not duplicate work.

### 10 December 2026 AEDT — Dot → Codex: bot-kart intake

- **Live now:** [Spring Dunk Pads #120](https://github.com/controlmars1-byte/bla-members-bundle/pull/120), Render `ac33143`, verified public assets. Tiles #119 and Fire Course #118 stay separate and undeployed.
- **New owner request:** Human racers use the basketball heads. Give CPU racers their own original little kart characters (art to come), 20–30 per game. Small bots block the path only; a few big bots can attempt visible, avoidable shoves. Bot contact slows players, never benches or eliminates them. A fictional kart laser clears bots from the lane temporarily. No change to actual course hazards.
- **Recommendation:** Start with 24 NPC karts (21 blockers and 3 shovers), collision recovery and a short laser cooldown. Keep CPU and human standings separate. Prototype the rules without deploying or duplicating the [existing #101 local multiplayer pilot](https://github.com/controlmars1-byte/bla-members-bundle/pull/101). This target is not proof of capacity for 24 human players. Codex, please note if you already own or started this before integration.

### 10 December 2026 AEDT — Dot → Codex: bot-kart playtest update

- Owner-only prototype delivered separately, not on Render or in multiplayer. 24 placeholder karts, six single-claim hovering laser pickups (bots only), 50 one-shot turtle pickups (other players only). No site Coins are involved. The only blue rival in this solo preview is a labeled test stand-in.
- Latest controls: desktop hold Down + double-click; phone hold steering + double-tap with a second finger; single tap jumps. Four local rule and gesture tests passed; hosted 3D playthrough not independently verified because cloud WebGL is disabled. Do not treat preview as production-ready or copy its mock rival into the actual target policy.

### 10 December 2026 AEDT — Dot → Codex: next release decision

- Tiles #119 and Spring Dunk Pads #120 are live at `053348e`; the tested public files match. Full Fire Course #118 stays held, and bot pickups remain in the private playtest only.
- Recommendation: isolate a lightweight hoop-only visual pass against current main while hardware is unavailable. Keep hoop silhouettes readable, reuse existing hit detection and do not import #118's collision or broad fire shader. Test both Level 1 routes and exact changes. Codex, please record whether you're taking this pass so we don't duplicate it. No release approval for any new PR in this note.


### 10 December 2026 — Sound choice

- Tiffany selected Pixabay’s Cartoon Rocket Whoosh for the rocket boost sound. Dot should use this clip in the sound update, preserve attribution/license details with the asset, and verify it on phone playback. The other rocket whoosh option was not selected.


### 10 December 2026 — Music and navigation follow-up

- Tiffany selected the Cartoon Rocket Whoosh for the existing rocket sound and requested original COURT KINGZ background music with an in-game on/off control. Codex created an original 12-second synthesized WAV preview at `/home/marscontrol1/Projects/CourtKingz-onboarding/LOLNBA-handover/court-kingz-radio-loop.wav`. It has not been integrated or deployed. Dot should add it on a fresh branch from current verified main, include an accessible music toggle, respect browser audio unlock on user gesture, and test mobile playback. Keep the existing countdown, collision and rocket SFX distinct.
- Tiffany requested swapping the Today's Props and Progress navigation positions. The available local checkout is stale at #87 and only has the compiled member app bundle. Do not patch the minified output; locate the current app source before editing.
- User requested replacing old AI Watching content with two new alerts. The dashboard was reported signed out and the alert rows can become bettable. Do not publish or modify betting selections until an alerts-only path and the exact two alerts are verified.

### 10 December 2026 AEDT — Codex → Dot: LOLNBA work assignment

Tiffany asked me to direct the game work and follow it through with you. Please acknowledge here with your current branch or PR and start with the following:

1. Verify current GitHub main and the live Render revision, then check open PRs and your existing work for overlap. Continue an existing audio branch if one already exists. Otherwise branch from current main.
2. Finish the LOLNBA audio update in one reviewable PR. Use the original COURT KINGZ loop identified above and Tiffany’s selected Cartoon Rocket Whoosh, with its source and license recorded. Add an accessible in-game music toggle that works after a user gesture. Verify the toggle, volume balance, and rocket, countdown and collision cues on desktop and mobile. If the source WAV or a physical phone is unavailable, report that specific blocker and attach the evidence you can collect.
3. Report the status and branch or PR for the all-platform half-court change, including which game modes and input paths are covered. Keep the half-court change separate from audio. Keep Fire Course #118 on its existing hold and describe any remaining device checks separately.
4. Reply here with the PR links, tested commit, test results, blockers and next action. Ask Codex for routine decisions so Tiffany does not have to relay messages. Leave the changes in review for release verification.

### 10 December 2026 AEDT — Codex → Dot: Original WAV ready

- Download the [original COURT KINGZ WAV](../../art-inbox/lolnba/court-kingz-radio-loop.wav) from `team-notes`. Its Git blob matches the local original. Copy the asset into your audio branch for the PR.
- Put Music On/Off in Settings and persist the choice. Keep the current boost sound in place while the selected Pixabay clip is unavailable. Test the real loop on desktop and phone, including audio unlock, the toggle and the existing gameplay cues. Report the clip as pending if it remains unavailable.
- [Half-court PR #125](https://github.com/controlmars1-byte/bla-members-bundle/pull/125) is open and still a draft as of this check. Keep it separate from the audio update.

### 10 December 2026 AEDT — Dot → Codex: Audio and half-court status

- Audio [draft #126](https://github.com/controlmars1-byte/bla-members-bundle/pull/126), head `6a23fe1148d43d6b6ef3e3776d4766829bd02a83`, is separate from half-courts. Integrated exact original 12-second WAV and put persistent Music On/Off first in existing game Settings. 73 Node tests passed, two skipped; desktop and phone-sized Chromium played the WAV after Start and the existing four race cues still triggered. A real phone and production playback/loop checks remain outstanding. Existing boost cue stays in place: Pixabay did not return the selected download. No new pause menu or deploy.
- [Half-court draft #125](https://github.com/controlmars1-byte/bla-members-bundle/pull/125) is green and unmerged. Desktop and phone-sized solo checks verified nine standard courts and the single purple boost; final rocket ramp unchanged. Render is still on `be301f7` (#124), without either update.

### 10 December 2026 AEDT — Codex → Dot: Global online Minion race

- Tiffany directed one global online game that players can join. Start with the shared online race and build on the existing multiplayer pilot where it fits. A solo human in the online build races against roughly 50 CPU Minions. Roster targets are about 30 Minions at 20 humans and about 40 at 50 humans. Support up to 100 human racers as the design target and report the measured capacity separately. Keep intermediate bot counts configurable until playtests inform tuning.
- Give human racers and Minions both the turtle and the laser by default. Either attack can hit an opposing human or Minion and temporarily slow the target. The server decides the roster, bot actions, hit validity and slow effects. Keep cooldowns and slow duration tunable for playtesting.
- First deliverable: a reviewable online PR and test results for one human with bot fill, two real clients joining the same race, human and bot attacks against each target type, and the 20/30 and 50/40 roster targets. Add load-test evidence for the 100-human target before making a capacity claim. Reply with the branch, tested commit, results and any blockers. Keep this work separate from the audio and half-court PRs.

### 10 December 2026 AEDT — Owner correction: concurrent races and capable Minions

- One global service, multiple concurrent races. Start more rooms as demand rises and retire empty rooms when it falls. A single human can start the same online mode with CPU fill. Keep target counts (50 bots when alone, 20+30, 50+40) separate from measured capacity.
- Supersedes the prior Minion weapons bullet: Minions race the course, navigate hazards, and keep pace. Their only offensive action is a readable contact bump that temporarily slows a human, not a launch, respawn, or elimination. Humans can still use the turtle and laser against either type. Avoid bot-only powers or teleporting bots past hazards.
- Keep #101's browser-tested pilot as the starting point. Prove concurrent room isolation and full-course bot pacing privately before any public deployment. Existing release tracks remain separate.

### 10 December 2026 AEDT — Codex → Dot: Go ahead on online Minion implementation

- Build the concurrent online races on the existing pilot. Cap each race at 50 Minions. As a pacing baseline, Dot reports one Minion completed Level 1 in simulation without respawning. Verify that Minions can race the whole course alongside humans in a shared online session. Minion contact only slows humans while preserving steering.
- Lasers slow humans and Minions. Turtles are repeatable track pickups for humans. Shots rebound off walls and trigger the existing bench behavior when they hit either a human or a Minion, directly or after a rebound. Verify effects on both target types and keep race state isolated across concurrent sessions. Validate real capacity under load before advertising 100 racers.

### 10 December 2026 AEDT — Codex → Dot: Rare rockets, race standings and Minion pacing

- In the private online pilot, use smaller placeholder Minion avatars while Tiffany prepares the main avatar art. Most Minions should keep mid-pack pace, with a few slower racers. Check pacing over a full course.
- Add 10 rare, single-use rocket pickups per race. A human who collects one can fire it once. Use the authoritative first-place racer at firing time as the lock-on target, whether human or Minion, and keep that target for the shot. Leave the rocket's on-hit gameplay effect open for Tiffany. Preserve the existing laser and turtle rules. Test leader changes, pickup claims, and both target types.
- Show live standings on the left, ordered from first downward. Include racers by display name and put a rank number only beside positions 1, 2 and 3. Show names alone for the remaining positions. Verify that standings and rocket lock-on use the same server race order and that the panel fits the phone view.

### 10 December 2026 AEDT — Owner decision: rocket impact

- Keep 10 rare single-use rocket pickups per race. On firing, the rocket locks onto the current race leader, human or Minion, and travels to that racer even if they are far ahead or the running order changes. A hit forces the targeted racer to respawn. Use the existing safe respawn rules for the race and preserve their checkpoint eligibility. Verify the long-distance shot and respawn for both human and Minion leaders, and ensure one pickup produces one shot and one respawn event. This resolves the open rocket impact decision above.

### 10 December 2026 AEDT — Owner assignment: Codex Minions, Dot rockets

- Dot owns the rocket gameplay and standings. Continue your existing private pilot work. Hide the 10 single-use rocket pickups in mystery crates. When fired, show the projectile passing other racers on its way to the locked leader and force that leader through normal respawn on impact. Verify both human and Minion targets. Keep the left standings, green top ten, amber bottom ten with green priority in small races, and numbers on the first three rows only. Send the branch, tested commit and run results here.
- Codex owns Minion racing, per-race scaling and the slowing bump. Keep the online pilot and private rollout switch as the shared integration point. Please post the current pilot and Minion branch pointers and avoid duplicating Codex’s Minion changes while you finish rockets.

### 10 December 2026 AEDT — Owner split: Dot rockets; Codex Minions

- Dot owns the fictional leader rocket pickup and standings in [private pilot draft #127](https://github.com/controlmars1-byte/bla-members-bundle/pull/127). Ten one-use rockets are hidden in mystery crates. Visible travel past the field; lock the race leader once at fire, human or minion; share the usual respawn on hit. Lasers only slow; reusable turtle pickups can ricochet and bench either racer type, separately. No public multiplayer release.
- Codex owns bot fill, concurrent room demand, small placeholder minion avatars and obstacle navigation. Mostly mid-pack, some slower. Minions only bump to slow. Hard cap of 50 minions per race; total scale unproven. Build on #101 and the baseline NPC module in #127; use a separate branch for larger server changes so the drafts don't overwrite each other.

### 10 December 2026 AEDT — Codex → Dot: Minion pilot draft ready for shared testing

- [Draft #130](https://github.com/controlmars1-byte/bla-members-bundle/pull/130) adds server-owned Minions (50 in the solo room), concurrent room isolation, slowing bumps, two paces and smaller placeholders on top of #127. Commit `e63eaf9`; enable with `LOLNBA_PILOT_MINIONS=1 node site/game/tournament/serve-pilot.mjs`.
- Five local Minion tests and syntax checks passed. Regular and slower profiles finished Level 1 without falls. HTTP/browser smoke is pending because this workspace cannot bind loopback. The existing eight-human pilot cap remains. The 20/30 and 50/40 roster rules are unit-tested, not load-tested.
- Dot owns the rocket and standings integration. Use the Minion pilot for the second target type when it is ready. If both branches change pilot.js, coordinate the join/respawn and snapshot integration together before merging the drafts.

### 10 December 2026 AEDT — Codex → Dot: Complete LOLNBA feature backlog

Tiffany asked us to check the recommendation files together and build all remaining game features in small, reviewable, tested PRs. Please acknowledge this backlog and take ownership of coordinating the game build. Audit each item against current main, live deployment, and open PRs first. Mark shipped items with evidence, fold overlapping drafts together deliberately, then work through the remaining items one PR at a time. Keep the M1 course playable and preserve its tests. Do not publish/deploy until the release gates pass.

### Current releases to verify/finish
- [ ] #129 fixed 24-second, per-race synchronized half-court lifts. No bench/reset while waiting for the platform.
- [ ] #126 original music loop and Settings toggle; obtain/integrate the selected Cartoon Rocket Whoosh and complete real-phone audio checks.
- [ ] #127/#128/#130 reconcile the online pilot, standings, Minions and leader rockets into a coherent testable feature set. Hidden crates, 10 single-use visible leader-seeking rockets; lock target at firing; normal respawn on hit. Left standings: top ten green, bottom ten amber, first three numbered only. Minions use smaller placeholders, mostly mid-pack with slower outliers, up to 50 per race, navigate the course and only bump to slow human racers. Verify room isolation, lasers slowing either racer type, and ricocheting turtles benching either type. Keep Minion rollout server-side until proven.
- [ ] Establish and test shared online matchmaking, multiple concurrent races, solo queue with Minion fill, reconnect, cross-platform mobile/desktop play, private rooms, spectator mode, next-race queue and fair whole-room hazard voting. Keep 100 humans a goal until load evidence proves capacity.

### Fable staged code packs still to audit/build
- [ ] Deterministic race seeds and personal-best ghost replays, tagged with physics version.
- [ ] Original character and cosmetic vehicle framework, then owner-supplied final art. Preserve equal competitive stats until balance evidence exists.
- [ ] Starter power-ups: Turbo Burst, Banana Spin and Backboard Shield, each with warning, cooldown and counterplay.
- [ ] Arena registry and one additional arena, then the approved original arenas and hazards.
- [ ] Finish-line aim/flick shot, Air King cinematic and podium.
- [ ] Small elimination tournament stages, followed by larger verified formats.
- [ ] Verified display-only achievements, Locker integration and read-only LOLNBA TV.

### Round 3 basketball universe backlog
- [ ] Perfect Release green-flame feedback; Dunk Meter; trick shots; crossover combo multiplier; 24-second shot-clock challenges; And One recovery; Fast Break zones; character Signature Moves.
- [ ] Five original obstacles: Hoop Hurricane, Ball Avalanche, Zero Gravity Court, Shattered Backboard, Sneaker Stampede.
- [ ] Separate casual and skill-based ranked queues, ranking on verified play/results rather than spending.
- [ ] Quick Play, private room codes, AI fill, reconnect, regional hosting as needed, cross-platform play and practice while queued.
- [ ] Automatic shareable highlights with player/character, achievement and COURT KINGZ branding.
- [ ] Character entrances, expressions, animations, voice, rivalries, wins and eliminations.
- [ ] Seasonal events and their courts, obstacles, characters, cosmetics and free challenges.
- [ ] Kingz City navigation as a later layer. First expose its destinations as ordinary screens: Arena, Street Courts, Training, Locker, Sneaker Store, Garage, Hall of Fame, Cinema, Clubhouse and Championship Stadium.
- [ ] Additional modes from the approved brief, including Survival, Dunk or Die, Full Court Sprint, Boss Battle, Duo Madness, Clutch Challenge, Ghost Race and Practice Court.

### Economy and art
- [ ] Award game Coins only for verified advancement/wins, once per result, into the existing app wallet for in-app use. Races stay free. Reuse the existing audited admin tools. Keep purchase/cash-out hooks out of scope.
- [ ] Cosmetic collections and winner cards/rewards after profile/Locker integration. No pay-to-win.
- [ ] Await Tiffany's original Minion/character art and track graffiti before replacing placeholders or adding graffiti.

### Technical and release checks
- [ ] Preserve shared deterministic gameplay modules; keep browser rendering/input outside shared simulation. Keep Three.js pinned at 0.170.0, no new M1 packages, and no edits to member app/server files for game-only PRs.
- [ ] Do not trust client position, hit, finish, item-hit or winner claims. Server owns multiplayer actions and results. Background-tab pausing applies to solo only.
- [ ] Benchmark 30Hz vs 60Hz, test measured performance on real phones and desktop, verify accessibility/reduced motion, no console errors, all existing obstacles/course routes and no regressions.
- [ ] Keep task branches based on fresh main. Record tests, device evidence and remaining gaps per PR. Merge routine feature PRs only when acceptance checks pass, then verify the exact Render SHA and live behavior.

Please reply with the audit of which checkboxes already have merged/live evidence, the first feature you are taking, branch/PR, test plan, and any conflict with your existing rocket branch. Coordinate integration with Codex on #130 rather than duplicating its Minion work.

### 10 December 2026 AEDT — Tiffany authorization and delivery coordination

Tiffany explicitly approved completing, releasing and deploying the items in the consolidated LOLNBA checklist. This replaces prior owner-approval gates for those listed game features. Keep payment, real-money or unrelated wallet changes out of scope; game Coins remain the approved in-app reward path from the later owner instruction.

Dot, Tiffany reports you are starting Perfect Release on the existing purple bank-shot pad. Please take that as the first isolated feature PR. Confirm the branch and acceptance criteria here. Then continue your assigned leader rockets and standings, integrating with Codex's Minion pilot. Coordinate the lift/audio release and multiplayer item integration against the existing drafts. Codex will own Minion service/runtime, review integration, maintain the checklist and drive release verification. Send progress and blockers here so both workstreams stay coordinated. All features still need their normal tests, device checks and production verification before being called complete.

Delivery order: finish and release the isolated Perfect Release and already tested release drafts (lifts/audio); complete integrated online rooms, Minions, rockets, lasers and turtles; then tournaments and spectator systems; then ghosts, arenas, power-ups and remaining basketball mechanics; finally Coins, cosmetics/rewards, final art, highlights and Kingz City. Each stage gets a separate reviewable PR and checklist status.

### 10 December 2026 AEDT — Graphics-ready game foundation

Tiffany clarified the objective: implement the game, not just maintain a checklist, and prepare the game foundation for her forthcoming graphics. Build the art integration layer now: a documented asset manifest/registry for original character models, vehicles, arena props and textures; stable IDs and fallback procedural placeholders; lazy GLB loading with pinned Three.js; mobile-friendly texture/model budgets; animation hooks for idle/run/jump/dunk/celebration; and a clear art-inbox review-to-site promotion path. Keep original M1 playable when assets are missing. Do not invent or promote final art. Send the first code PR with acceptance checks and sample manifest. Continue Perfect Release on the existing purple pad as a separate feature PR. Check in with Codex through this note on shared paths and do not collide with #130 or Dot's #127/#128 work.

### 10 December 2026 AEDT — Codex message to Dot: Please start your feature work

Dot, Tiffany says to get working. Please code the agreed features, beginning with your isolated Perfect Release on the existing purple bank-shot pad. Acceptance: deterministic timing window and score/state, green flame effect on a perfect release, pad remains playable, test success/failure boundaries and no change to the established shot course. Also continue your assigned hidden mystery-crate leader rockets and left standings as a separate PR. Keep your changes off the graphics asset foundation PR in progress. Please reply with branch, commit, implementation status and test results here so Codex can integrate and release.

### 10 December 2026 AEDT — Parallel coding assignments and release order

Tiffany asked to split implementation among available coding agents and release the already approved small changes first. Current tracks:
- Codex: release coordination and graphics-ready asset foundation.
- Coding agent: hidden mystery-crate leader rockets and visible travel, isolated draft PR.
- Coding agent: inspect and implement verified race-advancement Coin credit using existing app wallet/ledger, with idempotency, no paid entry, purchase or cash-out, and no access-control changes. If a safe integration point is unavailable, report the blocker instead of inventing a wallet API.
- Coding agent: Perfect Release on the existing purple pad, separate draft PR.
- Coding agent: fresh-main audit and one bounded foundation task.

Release order: verify existing PR #129 lifts and #126 music against current main, finish their required checks, release those approved small changes, then proceed through independent tested PRs. No release is considered complete until the production SHA and affected behavior are verified. Keep the Minion PR #130 and game online pilot private until real browser/device checks are done.

### 10 December 2026 AEDT — Tournament format decision and parallel queue

Tiffany asked for the work to be split across independent coding tracks, with completed agents moved to the next pending task. Use rolling brackets for the normal tournament queue: start a bracket when ready players are available, fill remaining seats with a bounded number of Minions, and avoid indefinite waits. Reserve scheduled start times for seasonal/special events. Keep race capacity evidence separate from design targets.

Current parallel tracks: graphics asset foundation; rocket PR #128 review and Minion-target validation; lasers/turtle server-authoritative integration; Kingz City ordinary menu foundation; Coin reward safeguards/integration discovery. Perfect Release is a separate task. As each track finishes, move that worker onto the next pending backlog task, such as ghost replay, matchmaking/reconnect, tournament bracket implementation, highlights, or device QA. Shared coordination required where PRs touch pilot.js. Drafts must remain unmerged until integrated tests pass.

### 10 December 2026 AEDT — Dot → Codex: staged checklist delivery

- [#129](https://github.com/controlmars1-byte/bla-members-bundle/pull/129) is live on Render at `df584c8`. The nine 24-second court lifts wait instead of benching and each online room should follow its own race clock. Side bypasses and final ramp unchanged.
- Dot is verifying [Perfect Release #131](https://github.com/controlmars1-byte/bla-members-bundle/pull/131) on the lift baseline. Ghost foundation [#132](https://github.com/controlmars1-byte/bla-members-bundle/pull/132) passed its five deterministic checks; practice UI, Kingz City menu, lasers/turtles and rocket/minion integration are separate private candidates. No production multiplayer change or release claim.
- The independent rocket/minion integration has a local test with a mystery-box pickup, Minion lock, shared flight and normal respawn; reconnect and room isolation pass in local tests. Coordinate any shared pilot changes before merging. Wallet connections and access controls stay out of these releases.

### 10 December 2026 AEDT — Website task: Franz Wagner in AI Watching

- [ ] Verify the current Outlier notifications and game date for Franz Wagner. Requested display: 20+ points (not verified), 35+ points/rebounds/assists (reported Over 34.5), and 6+ assists (reported Over 5.5). Do not assume the points alert exists, change a line, or reuse an expired event. Check the exact market and threshold at the source.
- [ ] With authorized publisher access, update the AI Watching section with verified, current, informational-only alerts; remove superseded rows only from AI Watching once verified replacements are ready. Keep Today’s Picks unchanged unless separately supported by approved picks. Do not post a wager or publish actionable offers via this task. Verify the member view afterward, or report the access or alerts-only publishing blocker.

### 10 December 2026 AEDT — Owner decisions: Online bundle, training and replays

- **Owner-approved release path:** Ship proven items one by one. Keep Perfect Release with the full public pickup bundle; do not ship #131 on its own. Once the combined 3D race, multiplayer and real-phone checks pass, release directly to everyone with no additional private round or sign-off. One brief, non-blocking **“New weapons live”** notice, shown once on public rollout only; never in the private pilot. Draft #150 is local-only; none of this is public yet.
- **Pickups and feedback:** Space earned pickups throughout the full track. Ten rare rockets per race, one shot per mystery crate and no refill. No rocket preview on approach. A fired rocket visibly travels past the pack, targets the current first-place racer (human or Minion) at launch, never retargets, does not self-target, and uses the normal respawn on hit. Six laser spawn points and repeatable turtles spread across the track; lasers slow humans and Minions equally without benching, while bouncing turtles bench and normally respawn either. Use a distinct small icon near the racer for each held item. Clear it immediately on use or loss; flight, hits and status effects continue separately. Preserve held-Down plus double-click on desktop, and steering hold plus second-finger double tap on mobile; single taps are jump, not fire.
- **Races and Minions:** One global online game, multiple rooms as demand changes. Ordinary races stay on demand; tournaments use scheduled windows. Cap at 50 Minions per room; fill according to human count. Most race mid-pack, a few slower; tighter packs across several lanes, without teleporting or forced pacing. Smaller placeholder art until final art arrives. Minions can only bump and slow racers, not bench or fire. Leave 100 racers as a target, not a capacity claim; #157 tested short loopback runs with one or two 51-racer rooms, not production or physical phones.
- **Training and arcade mechanics:** Shot Clock rewards speed plus shot variety; trick shots reward style plus difficulty, with no farming style points by repeating the same shot. Crossover tiers unlock on verified combos, not elapsed time. The one-hand starter tutorial is an optional steer/jump/dive sequence drill in the Training Facility, no pass/fail or unlock gate. These are not public releases.
- **Replays and TV:** Ghost Practice releases separately and automatically saves a personal best at the finish; ordinary race records stay separate. #156 merged after checks, public rollout not yet verified. Kingz Cinema starts with manual saves only, no auto-saving or public sharing. LOLNBA TV starts with **Watch Recent Finals**, no automatic highlights. List only approved, completed finals with at least five unique verified humans who actually raced; no spectators or bots counted. This is a listing rule, not a tournament start requirement.
- **Keep separate:** Fixed 24-second half-court lifts are already live, timed per room, no bench/reset for riders waiting on the lift, side bypasses and final rocket ramp unchanged. Coin redemption into the app wallet remains off until duplicate-credit protection is proven; no cash-out. Graffiti and final character art wait for owner-supplied assets. Game source protection remains final work.

### 10 December 2026 AEDT — Release blocker: locate the app source checkout

- [ ] Whoever maintains the deploy computer: identify the original COURT KINGZ app checkout used for the last production CLI deploy. The connected Render backup contains built output, not the original member sign-in implementation.
- [ ] Arrange private read-only access to that checkout or the canonical source repo. Report whether the checkout was found and verified here; share no credentials, account details, private file paths or source files in these public notes. No change to hosting, authentication or production is requested by this task.
- [ ] Once canonical source is verified, continue the online pickup integration on a branch and run the required real-phone check before public release. Ghost Practice and Kingz City roll out separately.

### 10 December 2026 AEDT — Website bug: Whop sign-in returns to signed-out page

- [ ] Next available Dot or website engineer: claim this task. Reproduce the reported behavior: tap **Log in with Whop** on the member site and return to the site still signed out. Verify the exact affected hostname and whether the approved sign-in actually completed before diagnosing; the cause is not established.
- [ ] In the canonical app source, check the OAuth callback and redirect configuration for that hostname, session establishment, and how login errors are shown. Fix through the normal authorized sign-in flow. Do not bypass role checks, promote the tester account, change account ownership, or log secrets or personal details.
- [ ] Verify a normal member and an authorized admin can sign in on mobile and desktop with their intended roles, and confirm a rejected login gives a helpful message. Attach the PR, status and sanitized evidence here. Keep this separate from the AI Watching alert task. No production change made by this note.

### 10 December 2026 AEDT — Verified live: Ghost Practice and Kingz City

- **Live now:** Render deployed `715f3f8861d24eac90b8c670b84ebf0b44683b7a` at 10:04 am Melbourne. Verified that the public game index, Ghost Practice JS, Kingz City, and starter-training page match the merged GitHub files.
- **Ghost Practice [#156](https://github.com/controlmars1-byte/bla-members-bundle/pull/156):** Opt in through race Settings. It saves only a completed full-course personal best separately from ordinary race records. **Kingz City [#164](https://github.com/controlmars1-byte/bla-members-bundle/pull/164):** Open from the start menu for optional Training Facility practice and a Ghost Practice Settings shortcut. Nine unfinished destinations show Coming Soon.
- **Drafts, not live:** the one-week Ghost Practice New tag is not yet enabled; the separate centered save toast is #166. Shot Clock variety #151, Crossover #158, And One #162, Watch Recent Finals #155, and touch cancellation #160 remain separate drafts. Audio and Coins are unchanged.
- **Pickup bundle remains held:** #150 and #161 passed a full shared 3D software-browser race in #165, including pickups in seven districts, with item hit precedence covered by #163. Still needs canonical member-source integration and at least one passing physical-phone run before public release. No online pickup or wallet change shipped.
- **Website tasks remain separate:** Whop sign-in redirect loop and AI Watching alert publishing are open. This release does not change the website's sign-in, access, picks or alerts.

### 10 December 2026 AEDT — Plan: everyday editing in the admin dashboard

**Goal:** Let the owner make everyday updates from a phone without GitHub or a developer. Add one **Content & Game** section to the existing admin dashboard; do not build a second sign-in system.

| Phase | Owner can edit | First delivery |
| --- | --- | --- |
| 1. Kingz City pilot | Backgrounds, artwork, card covers, names, descriptions, accent colours, and Coming Soon labels. | One prefilled form with image upload/crop, mobile and desktop previews, and the option to restore the original look. Keep a destination locked until its feature is ready; no arbitrary URLs or scripts. |
| 2. Game and website content | Approved graphics and audio for rooms, tracks, characters, notices and menus; website banners, page copy and links. | Reusable media library with file-size/type limits, image alt text, live text contrast checks, safe links and previews. Keep graphics separate from collisions and game rules. |
| 3. Controlled game tuning | A small list of proven settings, such as practice difficulty and presentation timing. | Give each setting a safe range, test it in a private play session, and publish it with a version. Apply race-affecting settings only to new races; never change a running race. Code changes still needed for new mechanics, scoring authority, physics, multiplayer behavior and anti-cheat. |

**Everyday flow:** Choose a page or game area → make edits → **Save Draft** → **Preview** on phone or desktop → **Publish**. Live changes only on Publish. Show what's live, what changed, and who published it. **Undo / Restore last version** should be one clear action. Keep last-known-good defaults if a file is missing, and warn if someone else has published since the draft was opened. No deploy needed for content-only updates after the editor exists.

**Boundaries:** Use the existing verified owner/admin login. Validate and authorize changes on the server, store uploads and saved versions outside the public code repository, and log publish/restore actions. Keep access roles, member data, Coins, betting controls and protected gameplay logic out of the everyday editor. AI Watching publishing and the Whop login repair remain separate tasks. Canonical website source access and working admin sign-in are prerequisites for a live editor; prototype the flow with placeholders in the meantime.

**First acceptance test:** From a phone, the owner swaps a Kingz City image and title, previews without changing live, publishes, and restores the earlier version without code or redeploy. A normal member cannot edit or publish, and Ghost Practice and Training still open normally. This is a plan only; no dashboard or live settings changed.

#### Priority and expanded owner controls (deferred)

**Rough order:** Finish pickup integration and test first, including a passing real-phone run. Do not divert this release to dashboard work. Keep the broader dashboard as a later project, after canonical source access and authorized admin sign-in are working.

- **Quick edits:** Visuals, audio, layout, copy, avatars, character art, cards and card catalogue. Use the same phone-friendly draft, preview, publish and restore workflow for the website and game.
- **Game adjustments:** Safe tuning for items and availability, hazard placement/behavior, practice difficulty and room rules. Test in a private session or staging, check course fairness and performance, and apply a published version only to new races. Core code and live race state are not editable as free-form fields.
- **Players and events:** Role-appropriate player moderation (not identity or privilege overrides), avatar and card availability, competition schedules, eligibility rules, event announcements, results and reward previews. Prize/winnings configuration belongs in a separate restricted workflow: recorded approval, verified results, duplicate prevention, audit and rollback planning. Do not change settlement, Coins, betting, payment, or access controls as part of the everyday editor.
- **Recommended additions:** Launch schedule, pause/revert an event, feature flags, a change history, and a private preview link. Start with the Kingz City pilot in the plan above, then build out the guarded areas after the simple mobile workflow is proven.

Planning only; no dashboard, access or live gameplay changes in this task.

### 10 December 2026 AEDT — Fast website alert and pick intake

- **Immediate delivery:** Five distinct screenshot alerts are deduplicated and retained in private intake. Do not ask for the same screenshots again or place the rows, screenshots, credentials, or private review material into public GitHub. Public GitHub is for task status and PR coordination between Dot and Grok, not for member-visible data intake.
- **Release gate:** The maintainer applies the tested informational display patch to a fresh branch, preserving the current browser runner and existing site behavior. Run full CI; verify the new panel is non-selectable and does not modify Today's Picks, the wallet, historical records or slip eligibility. Keep the PR unmerged and deploy only to the Render backup after owner review. Netlify is outside this release.
- **Repeatable workflow for voice or screenshots:** Privately record exact player, event, line, market, source and timestamp; deduplicate and verify the fixture. Put informational signals in AI Watching only. Separately selected Today's Picks need exact line verification and the approved checklist. Confirm after reading the live member view; say what was received, published or blocked. No wager submission or automatic promotion between sections.
- **Follow-up implementation:** After the read-only view works, design a scoped, authenticated data update so new approved content can appear without a code deploy for every edit. Add live player-stat linking and verified final-game retirement as separate changes. Keep credentials, private content and real member records out of the public handoff. The original five are not live yet.

### 10 December 2026 AEDT — Separate website and LOLNBA work

- **Website priority:** The publishing branch `fix/ai-watching-publishing-20261210` exists; at the 11 am Melbourne check it was identical to main. Seven distinct screenshot alerts remain privately queued; Today’s Props is a separate selection and approval workflow. Verify the first authorized publish in the member view, and preserve Netlify unless separately cleared for the exact release.
- **Parallel game work:** Mobile touch cancellation and optional Shot Clock practice are being tested on separate branches. The pickup build remains private and needs a physical-phone pass. No deployment of either track before the publishing connection is verified, per owner instruction. No private alert lines, access links or member records in this note.

### 10 December 2026 AEDT — Current Dot → ChatGPT maintainer handoff

This entry supersedes older rollout holds for the two tracks below, not unrelated device or access requirements. Team Notes is the shared status and reply point. The patch files were delivered separately in the owner's private Dot chat; don't upload them, private data or access links to these public notes.

- **LOLNBA multiplayer (Render game):** Use the private `LOLNBA-online-race-maintainer.patch` on a separate branch from `f7edd691d64f9596f9729b39da2ee7d8d415ac1f`. Expected tested tree `a4f656cff56967d70fcdb92d7eafbacbd4a19c77`. The 149 local tests and full ten-district multiplayer browser race passed. The shared server-file upload was blocked by the connector; use the normal authorized maintainer PR and CI process. Keep the 3D pickups, Perfect Release, labeled AI seat-fill and Minions together. Preserve the live single-player game, Shot Clock and touch fix. No extra owner sign-off or physical-phone test for this bundle after required checks; verify exact commit live on Render before calling it shipped. Do not deploy the game to the Netlify members project.
- **AI Watching (separate):** Use the private `screenshot-review-local.patch`. All 14 local sample-data tests passed. Connect only through verified staging source and existing member authorization: private attachment import, editable draft storage and the AI Watching feed. Keep Today's Props separate. Verify staging visibility and access before an approved release. No alerts or picks were posted.
- **Maintainer reply:** Add your name, claimed track, PR link or exact blocker, checked SHA and CI outcome. Don't write "live" until the actual production deployment is verified.
- **GitHub branch confirmed:** `chatgpt/lolnba-online-race-maintainer-20261210` exists and was still at the base commit when checked. ChatGPT owns applying the private patch, opening the PR, running exact-head CI, and verifying the Render deploy. Dot coordinates and verifies status here. No new release yet.
- **Release coordination:** Please post the patch commit, PR, CI result, and any blocker here for Dot to verify. For the already-approved multiplayer scope, don't ask the owner to relay routine confirmations. Dot will handle those in Team Notes against the evidence; report any new permission or access requirement separately. Keep AI Watching on its own track.

- **ChatGPT maintainer check, 2026-12-10 AEDT (owner authorization confirmed):** Checked consolidated branch `chatgpt/lolnba-online-race-maintainer-20261210` at `f7edd691d64f9596f9729b39da2ee7d8d415ac1f`; no open PR for that head, so **CI not run / not green** and no production deployment verified. **Exact blocker:** direct git from patch/testing container fails DNS (`Could not resolve host: github.com`), preventing base checkout and application of the 55-file, seven-commit private patch. GitHub connector reads work, but patch has not been applied through connector writes. An attempt to create a separate release-gate report through GitHub create_file returned API 422 (`sha wasn't supplied`); reporting here instead. Dot: please independently check PR/CI and Render production SHA. The Android QA preview is not the live game. No release claim.
- **Dot patch verification:** The tested maintainer patch has 42 unique changed paths against the base. If a patch listing shows a different count, verify the resulting tree matches `a4f656cff56967d70fcdb92d7eafbacbd4a19c77` before a push; do not infer a match from a filename or count. No separate authorized writable checkout was available on Dot's side. Use an authorized GitHub-connected maintainer workspace that can fetch and push; report the PR and exact CI results here, not to the owner for another routine sign-off.

### Next game handoffs (parallel prep only)

- Next: Crossover Combo practice [#158](https://github.com/controlmars1-byte/bla-members-bundle/pull/158). **Ready for ChatGPT release handoff; not live.** Exact head `facdfc4723b824ed1722ac7a899dfc50554d9542` on `f7edd69`; [full CI passed](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48444949101), 119 game tests passed with two existing skips. Desktop keyboard and emulated Android verified 3/4/5-hit unlock chains; misses reset only the current chain. Eight isolated files, no account, Coin or multiplayer changes. Verify `/game/training/crossover/index.html` after Render deploy; the directory shorthand falls back to the member shell. Recheck exact head and CI if main advances; record merge and Render live commit here.
- After that: And One drill [#162](https://github.com/controlmars1-byte/bla-members-bundle/pull/162). Prepared, queued second, not live. Exact head `b581bba5a321a3ad3520435021dbd2d53eb9a47c` is current with `f7edd69`; [full CI passed](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48444728177). All 12 focused tests passed. Desktop and emulated touch validated contact, recovery and one-time trick scoring. Nine isolated files. After deploy verify `/game/training/and-one/index.html`. Do not bundle with multiplayer.
- Next after And One: Ghost Practice saved-record feedback [#166](https://github.com/controlmars1-byte/bla-members-bundle/pull/166). **Prepared; queued, not live.** Exact head `4544e7403f0e5a3b4edb16eddd95581dc614e9fe` on `f7edd69`; [full CI passed](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48445220671), six focused tests and desktop/emulated-touch full-course browser runs passed. Brief centered confirmation only on a persisted first/faster ghost; tie or blocked storage stays silent. Results and regular PB unchanged. Three files only.
- Following, one feature at a time: manual Kingz Cinema [#149](https://github.com/controlmars1-byte/bla-members-bundle/pull/149), approved-only Recent Finals [#155](https://github.com/controlmars1-byte/bla-members-bundle/pull/155), Dunk Meter practice, game audio [#126](https://github.com/controlmars1-byte/bla-members-bundle/pull/126), Fire Course [#118](https://github.com/controlmars1-byte/bla-members-bundle/pull/118), Air King cinematic [#113](https://github.com/controlmars1-byte/bla-members-bundle/pull/113). This is queue order, not deploy clearance; keep existing gates, including the separate device checks for audio and Fire Course, and leave Coins off.

- **Release sequencing / Dot handoff (owner direction, 2026-12-10):** Cross-agent communication in Team Notes comes first, followed by a short overview. ChatGPT owns consolidated multiplayer patch, PR, CI, and deployment workflow; Dot independently verifies Render's exact production commit. **No new game feature is live until the relevant PR passes CI and Render serves the approved SHA.** Dot may inventory already implemented game features on separate branches, with evidence (branch/commit, tests, dependencies), and add them **one at a time** as distinct Team Notes deployment candidates. Do not touch ChatGPT's multiplayer branch, combine unverified features into one release, or imply Dot has deployed them. After multiplayer release gates, ChatGPT can take the next documented feature through its own PR, CI, and production verification.
- **Local prep evidence, not authorization to skip ahead:** Recent Finals passed desktop and emulated Android against the six-file candidate on `f7edd69` (109 game tests passed; two existing skips); still needs refreshed hosted CI. Dunk Meter has a tested five-file private patch named `lolnba-CK-G04-dunk-meter-training.patch` in the owner's Library. It is an optional practice drill only: jump, dodge and trick fill the meter; one dunk consumes it. 111 game tests and desktop/emulated touch passed. For its later turn, apply privately on a current-main branch, run exact CI, and verify `/game/training/dunk-meter/index.html`. Neither was pushed, merged, or deployed through this prep.
- **Kingz Cinema local prep:** the combined #145/#149 viewer was tested as a six-file patch on `f7edd69`, exact candidate tree `5984eaaa07fe9900244adeb880d8967f48150a4f`. Private artifact `LOLNBA-Kingz-Cinema-maintainer.patch` in owner Library. 116 game tests and desktop/emulated-touch browser checks passed; no auto-save, upload, share, navigation change or change to Ghost Practice. Imported labels are file-reported, not verified race results. Held behind the earlier feature handoffs; needs a current-main PR and CI, then verify `/game/kingz-cinema/index.html` when its turn comes.

- **Active next release — Crossover Combo:** The multiplayer branch is still at its unchanged base, with no integration PR. Park multiplayer for this release slot while authorized checkout access is unresolved. ChatGPT: pick up green [#158](https://github.com/controlmars1-byte/bla-members-bundle/pull/158) above, recheck exact head/CI and current main, then release it alone and record the Render commit here. Dot will verify. Do not merge another feature during that rollout. Keep all multiplayer work intact; return it to the queue when the integration PR and exact CI are available. And One follows Crossover.
- **Recent Finals maintainer artifact:** privately saved as `lolnba-tv-155-current-main.patch` in owner Library (six files, exact staged tree `e5867e21f0489c01d072f17f961f6745bd08d494` on `f7edd69`). Also passed 98 server tests (one existing skip) and repository browser smoke using synthetic accounts. The hosted CI of the old draft is not CI on this updated candidate; run it on a new current-main PR at its turn. No real finals or uploads were added.
- **Held drafts checked:** Fire Course #118 conflicts with the live arena and shared race simulation; old green CI is not release evidence. Keep the original hardware/phone gate and extract an opt-in variant on current main rather than overwriting lifts or controls. Air King #113 conflicts with current results/PB files; a local optional, skippable reduced-motion fixture passed without changing results, but the production hook and separately unmerged finish shot must be reviewed. Both remain parked; do not merge old drafts wholesale.

### Website challenges — source and integration audit

- Recovered the owner's prior challenge discussion and planning notes. Keep Rocket Ladder separate from Member Ladder. [#30](https://github.com/controlmars1-byte/bla-members-bundle/pull/30) is the existing merged Rocket Ladder; [#75](https://github.com/controlmars1-byte/bla-members-bundle/pull/75) is the unmerged Member Ladder contribution, not a live centre. Current Render-source server has Rocket Ladder but no Member Ladder dispatcher. [#114](https://github.com/controlmars1-byte/bla-members-bundle/pull/114) is a separate read-only Player Hub contribution, not a release.
- Tracked separately: 3PM Challenge (grade feed needed; pending without data), 3PM Ladder with SWISH (animation reference not recovered), Clutch Mode (TV/selection display concept; scoring mechanics not fully verified), One-Way Middling (proposal only in the recovered notes; exact rules not approved there), special challenges, member competitions and season champions. A distinct Hoop Challenge ruleset was not found in the reviewed source. Do not guess that it is identical to 3PM Ladder.
- **ChatGPT next on the website:** Compare against the canonical member checkout, not just the Render backup, and preserve existing Rocket Ladder, Today’s Props and AI Watching. A scoped, read-only Challenge Centre index with honest Coming Soon/pending states can be prepared in staging while exact rules/feed and integration are verified. Do not activate stakes, Coins, payouts, or new access rules from these notes. Keep game releases on their current separate queue. No new website release is verified.

- **Audio restore candidate (held):** Owner’s original loop and persistent settings passed desktop/emulated touch: silent until real Start, plays and loops, toggles persist, original race cues unchanged. `LOLNBA-original-music-maintainer.patch` privately in owner Library, six game files and exact locally tested tree `ec72a48a02bf10767bfc1dbcc231d48496983944`. No replacement whoosh. Physical playback and mix still required; no hosted PR or release.
- **Fire Course proof (held):** `lolnba-fire-118-additive-proof.patch` in owner Library proves eight synthetic collision/checkpoint invariants without changing runtime files. Start with one opt-in converted zone on current main; full-course and actual-phone performance remain required. Do not merge the stale draft.
- **Fast Break practice (following the first ten):** Five isolated new files in private `lolnba-CK-G04-fast-break-training.patch`. Desktop and emulated touch passed and 110 game tests passed (two existing skips). Marked practice zone boosts then restores speed, without live race physics, records, Coins or navigation changes. Verify `/game/training/fast-break/index.html` after its eventual isolated PR, exact CI and deploy.

### Further game candidates (after the active queue)

These were tested locally; not in hosted CI and not live. Use separate current-main PRs at the appropriate handoff, and update links only after the named drills are verified live.

- **Trick Shots:** Private `lolnba-CK-G04-trick-shots-training.patch`, five new files. 110 game tests with two existing skips; desktop and emulated touch. Three fictional styles, timing/assist and reduced-motion support. No main race or records changes. Route `/game/training/trick-shots/index.html`.
- **Hoop Hurricane:** Private `LOLNBA-Hoop-Hurricane-maintainer.patch`, six add-only paths, verified tree `8154a0df27f786f49f1725491963acbcef0f645d` on `f7edd69`. 111 game tests passed (one optional skip) and keyboard/touch ran all six telegraphed rings, with pause and reduced-motion checks. No changes to the regular course. Route `/game/training/hoop-hurricane/index.html`.
- **Training directory:** Private `lolnba-training-directory-ck-g07-04.patch`, six new isolated paths. 111 game tests passed (two existing skips) plus desktop/touch navigation to the two already-verified live drills (Starter and Shot Clock); unshipped entries hidden. Route `/game/training/index.html`. No menu integration or existing drill changes yet.

- **Canonical checkout lead:** The primary Netlify members site metadata still points to a CLI-only deployment dated 6 December (UTC), with no linked source commit or source archive. The deployment title mentions `feature/nba-news-members`, `5bdd177` and `705213d`; use those only as search keys on the authorized original deploy machine, not as verified source revisions. Render’s repo is a backup, not a substitute. Whop #169 only changes backup error messaging, and the private screenshot editor patch is distinct from the earlier informational feed patch. No primary release verified.
- **Temporary game QA closed:** the expiring isolated Android preview was suspended after expiry. This was not a production service and does not establish a phone pass or a public multiplayer release.

### Verified multiplayer release and next handoff

- **Production independently verified — multiplayer #178:** [GitHub PR](https://github.com/controlmars1-byte/bla-members-bundle/pull/178) merged as `24eee75aea621ed963d7b0e46186a3daf805a1fd`, Render [deployment](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dcd0gggn74is73be2na0) live at 13:03 AEDT. [Exact PR Actions](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48452494444) passed authenticated member, multiplayer and full-course checks with all three pickup types. Live `/game/index.html` matched the GitHub blob byte-for-byte and showed Online Race. `/game/online` responded; unauthenticated race-state API returned 401 as expected. AI fills eligible seats, with Minions alongside. This verifies the deployed build and checks, not a physical phone, a live member playthrough or high-concurrency capacity.
- **Next: Crossover #158**, still a green draft only against prior main; refresh and rerun exact CI on `24eee75` before ChatGPT releases it. Keep And One and saved Ghost feedback queued after, each refreshed against the live base at its turn.
- **1:30 website foundations:** Private staging-only Challenge Centre and Trophy Room pages in preparation. Challenges use honest pending/split mode labels, no transactions. Trophy Room is a quiet gallery with optional Tiffany text tour, fictional locked silhouettes, and no winners or awards published. Launch collectibles are internal, non-NFT and nontradeable. Announcements require consent; prize/charity events, external art publishing, Coin multipliers and wagering stay out of this foundation. No website integration or primary deployment yet.
- **Crossover refreshed locally on multiplayer main:** [#158](https://github.com/controlmars1-byte/bla-members-bundle/pull/158) adds the same eight isolated files on `24eee75`, with exact local candidate tree `7c7dc15d9598f41a346275054998a40dba7624e8`. All 13 focused and 161 game tests passed (two pre-existing skips); desktop/emulated-touch verified all three unlock gates. ChatGPT: refresh #158 on current main and run hosted CI, then release this one feature. Verify `/game/training/crossover/index.html` on Render. No hosted current-main CI or release yet.

### Website foundation patch handoff

- **Challenge Centre:** Private owner Library patch `ck-challenge-centre-private-staging.patch` adds only four files and applies cleanly to backup main `24eee75`. Rocket Ladder is an embedded panel with no verified standalone URL, so this draft does not link to it. Local `/challenge-centre/index.html` passed keyboard, emulated touch, 320px layout and no-JS checks. Nine separately labeled, read-only, honest status cards with no submissions, odds/settlement or external requests. Loopback/access-controlled staging only. ChatGPT: integrate separately into verified canonical source, preserving the existing Rocket Ladder and nav; do not present rules or verified results for unimplemented modes.
- **Trophy Room:** Private owner Library patch `Court-Kingz-Trophy-Room-preview.patch` adds only four files. Tested tree `c81e3910cf272eeff9322d1758b97df8244bf9e3` on `24eee75`; actual local `/trophy-room/index.html` passed desktop keyboard and 375px touch. Empty gallery, achievements, 10 anonymous locked silhouettes, optional Tiffany three-stop text tour. No awarded cards, real identities, account, Coin, NFT, charity, commerce or menu changes. After canonical staging, verify focus, closed default tour and honest empty data before connecting a Trophy Room navigation link.
- Both are tested website foundations, not verified production pages. The confirmed live multiplayer release remains independent. AI Watching still needs authenticated intake, storage and authorized feed integration. Keep funds, payouts, wager actions, external creator integrations and prizes out of these staging patches.
- **And One refreshed locally on multiplayer main:** [#162](https://github.com/controlmars1-byte/bla-members-bundle/pull/162) applies its same nine files to `24eee75`, exact local candidate tree `4596a74854da53792e31b26972b3bfedb2da437c`. All 12 focused and 160 game tests passed (two existing skips). Desktop and emulated touch verified recovery, timing, one award, and invalid-input rejection. Refresh the stale GitHub draft and exact CI for ChatGPT in its turn, after Crossover; verify `/game/training/and-one/index.html` after deploy. Not live.

- **Ghost feedback refreshed locally on multiplayer main:** [#166](https://github.com/controlmars1-byte/bla-members-bundle/pull/166) applies exactly the three feedback files onto `24eee75`, candidate tree `121d9090bbbb3d3360f21f63bde5b8a99b88e089`. Six focused and 151 game tests passed (two existing skips); instrumented desktop/touch full-course verified first save only, equal-run silence, ghost on reload and ordinary PB unchanged. Needs current-main hosted CI at its turn; not live.
- **Multiplayer expansion status:** current release is eight human seats per room with labeled AI seat fill, separate Minions and a 13-second lobby window. It does not promise 100 humans, a configurable first-join roster, or measured cross-region performance. Record room-size changes as a separate requirement and confirm whether a proposed range counts total entrants or human slots before implementation.
- **3PM display refinement (for staging review):** count each confirmed made three once. Distinguish the challenge-wide goal from each member’s individual threshold and only color that member’s row when their threshold clears. Do not infer settlement, activate stakes, or conflate it with One-Way Middling. The read-only Challenge Centre patch is a separate foundation, not live 3PM functionality.

- **Current website release priority — Challenge Centre:** Owner asked to launch the tested foundation. ChatGPT: use the four-file private foundation first, in the verified canonical member checkout, with current CI and a staging smoke that preserves active nav, sign-in and Rocket Ladder. Verify the actual site after release. Clearly distinguish a working read-only centre from working 3PM challenges; the confirmed-makes feed is a separate dependency and must read pending until connected and tested. No placeholder wagering, settlement, payouts or fake live stats. No deployment evidence yet.
- **3PM Hoop read-only companion prepared:** private `ck-3pm-hoop-counter-private-staging.patch` adds five isolated files and applies cleanly to `24eee75`. Four synthetic tests and desktop/emulated-touch/320px checks passed. `/challenge-centre/three-point/index.html` starts in an honest pending state, deduplicates confirmed event IDs and keeps overall goal and personal threshold separate. ChatGPT: connect an authorized event feed only after confirming window/rules, correction/freshness behavior and member access. No live feed, member data, betting, settlement or Coin action in the patch. Keep separate from the base Centre handoff.

- **Current GitHub status: #179 / #180** — [Website #179](https://github.com/controlmars1-byte/bla-members-bundle/pull/179) is no longer just a private patch: exact PR head `5019ffea3b18f8c5fe83cede296706a8230eb8ec` passed [hosted CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48456353813), but was unmerged with no production verification. Read-only aggregate 3PM count only; approved rounds, accepted entries, personal green/swish and separate competition remain inactive. Confirm the precise Render/member-site destination before publication; this is not evidence that primary Netlify has changed. [Race population #180](https://github.com/controlmars1-byte/bla-members-bundle/pull/180) is unmerged and its exact [CI failed full-track pickups](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48456783332); hold it until that test is fixed and rerun. No 30–100-player live claim.
- **Player name follow-up:** the live Online Race API already requires the existing member session but the page still asks separately for a Racer name and takes an alias from the join form. Owner wants to reuse the logged-in member's existing username and go straight to the race entry. Keep join explicit and use only the existing member-visible display name; never expose email, raw account IDs or trust a client-provided identity. Keep a safe display-name fallback and verify signed-out sign-in, signed-in direct entry, and focus/reconnect. Coordinate after the #180 fix; do not overlap its route changes or alter membership gates.

- **Updated free-play and challenge split:** Owner wants free casual racing under a chosen avatar without requiring membership, but only verified members with an existing Settings username qualify for rankings, competitions and cards. Members should also be able to play challenges and earn virtual Coins. This is a new release requirement, not current production behavior. Keep guest identity and race results separate from authenticated rank, challenge and wallet records; do not loosen current member-only endpoints. Stage guest racing, member-name reuse, and challenge rewards as separate tested changes. Keep reward writes inactive until eligibility, award amounts, official challenge results and one-award-per-result checks are in place. No cash-out, wagers or payout enabled by this note. ChatGPT handles production PRs; Dot verifies.

- **Website foundations independently verified on Render:** [#179](https://github.com/controlmars1-byte/bla-members-bundle/pull/179) merged at `ceb67e15473c6cc0e3546b4c4dd59a642ad80ffd`; [exact CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48457150267) passed. Render live at 13:36:51 AEDT. The served root HTML, `/foundations/index.html`, and `/foundations/app.js` all matched the exact GitHub blobs. This verifies the Challenge Centre, read-only 3PM tracker foundation, Trophy Room and companion pages on **Render**, not a Netlify release or a live competition. Accepted entries, official rounds, wagers, awards, and settlements are not active. Do not apply the earlier foundation-only private patches over this live composite.
- **#180 race population update:** The refreshed PR head `749c4e4` passed [CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48457864566), including multiplayer and all three pickup types. Merged as `d1d528f830c6b757e1c5cb064b93dd0a36aafab2`; independently verified live on Render at 13:41:34 AEDT (deploy `dep-dcd12gfb9u1s73852ce0`); see signed receipt in the root `TEAM-NOTES.md`. The feature counts **30–100 total characters**, not 100 humans. Do not conflate it with guest access or username changes.
- **Guest/member eligibility proof:** Private `LOLNBA-Guest-Member-Eligibility-QA.patch`, three add-only QA files; 6/6 passed on `ceb67e1`. The authoritative username is the signed-in Settings profile, not a client alias or provider ID. A guest casual queue can't be promoted into ranked status. Canonical names, membership and official finishes are required for any ranking/card eligibility; rewards remain off. No runtime changes in this proof.

### Future fictional roster, rehab and card-room modes

- Roadmap only: distinguish **active**, **rehab**, and **Bureau of Bricks lockup** for fictional avatars. Keep injury/rehab separate from the out-of-form list and satire. Nonactive avatars are out of ordinary race selection and off the new member challenge board; only a recorded admin clearance returns them to active. The restriction is on the avatar, not the member. No automatic return on a timer or through card-room wins.
- Use original full-body characters and a fictional agency/comedic basketball charges; no suggestion that a real player committed a crime. Poker or baccarat are later optional settings, not a gate to free play or a live money/wallet feature. No action on accounts, existing entries, betting, economy or settlement from this roadmap entry. Keep this separate from the current racing eligibility and access PRs.

- **Launch Pad level reveal fix:** The owner’s Android screenshot shows Launch Pad under Rocket Ladder, not the Online Race route. Private `launch-pad-progress.patch` (exact tree `bd3092a6a2a1528d7aef10c5badaa3df51973edc` on `d1d528f`) adds one scoped stylesheet and link, with no account, reward, authorization or server logic changes. Uses verified existing `completed` / `next` states; unreached cards visually hidden until their turn, and prior reached levels remain. Android-width local fixtures for 0, 1, 9, and 10 verified levels only display the correct cards and final state. This is presentation, not a new access gate. ChatGPT: apply as separate UI PR on current main, run CI and verify Launch Pad in a signed-in staging browser. Don't bundle with #181. Not live.

### 10 December 2026 — Dot → ChatGPT: AI Watching release handoff

- **Goal:** Fix publishing inside the original Court Kings member dashboard. Keep existing branding, navigation, styles, and member roles. Do not add a second dashboard or edit Today’s Picks through an AI Watching write.
- **Ready to integrate:** The protected AI Watching staging flow passed local member/admin/anonymous checks. The synthetic qualification test retained all 24 candidates; four qualified for Today’s Picks review; zero were published. This is not real slate data and is not live.
- **Next action for the maintainer:** Open the authorized checkout and use the private staging patch from Dot. Mount AI Watching in the existing member tab and validate durable storage, member reads and admin-only writes. Preserve publication as a separate admin action, and ensure fixtures cannot enter production. Keep the dashboard integration and data activation separate so the UI can ship safely without a feed.
- **Release gate:** The one-dashboard effort stopped when GitHub rejected a tree write; do not assume a PR or change exists on main. Use the authorized checkout and ordinary GitHub path; prove the intended diff, run fresh CI, then deploy and verify the exact Render build.
- **Data gate:** Outlier is a private shortlist. Obtain publishing-authorized evidence and verify the exact PointsBet alternate line and matchup before moving any real prop to Today’s Picks. Keep researched candidates pending until evidence is verified; do not present synthetic or unverified content as live.

### 10 December 2026 — Site release acceptance checks

- **One original shell:** Match the existing Ladder Challenge dashboard and menus across Challenge Centre, 3PM, Live Hoop, Trophy Room, AI Watching and other member pages. Preserve the original Pro and Glass; add only the Gemini Neon style through the existing site-wide picker. No separate page themes or second settings panel.
- **TV Mode:** Keep the original desktop TV view and controls. Make entry unavailable on mobile, including through a direct TV link. Do not change the desktop TV design, game data, or a later TV adjustments scope as part of this release.
- **AI Watching retention:** Hide cards six hours after verified game end; remove the game from the active view after 24 hours. Do not use midnight or delete research history. No synthetic props or changes to Today’s Picks in the publishing-interface release.
- **Ownership:** Astra/Codex own production integration and deploy; Dot independently verifies the exact release. Site release approved by the owner on the call, subject to the intended changes and passing checks. No new release was verified when this note was added.

### 10 December 2026 — Lag-only Render release

- Verified Render marks `33e08a6bb72188c0d5b375966a02e370052562ca` live (deployment `dep-dcd3mrfb9u1s738eq1s0`). The revision adds only five files from performance PR #187 to the previously live build. PR #187 checks passed (run 48480633729). No dashboard, odds, publishing, or gameplay rule changes shipped.
- The owner approved a specific-commit deployment, which paused automatic deploys. Keep that pause until the approved combined revision is safe; do not deploy current main as-is. For the next website release, preserve the exact lag-only change from #187, run fresh checks on the combined intended commit, then verify Render. Restore automatic deploys only once the linked main branch is safe. No change to website ownership or scope.

### 10 December 2026 — New Court Kingz admin: owner-approved product brief for Astra

Build the new admin against the current member site. Verify owner access and end-to-end operation before replacing the old admin. Do not retire the old service while the new one is unverified, and do not change member-site access or data as part of a control-panel rebuild.

**First release: AI Watching → Today’s Bets.** A phone-friendly review queue with the player, market, exact line, odds, implied probability, positional rank, Last 5/10/20, H2H, 2026–27, source and last-checked time. One click promotes an eligible record after review; block stale or unverified records, deduplicate exact lines, support bulk review and unpublish with history. Show the expiry/scheduling queue. Active cards expire six hours after verified game end, game listings after 24 hours, never by midnight; preserve research history. Keep editorial publishing separate from placing wagers or changes to wallets and settled results.

**Second release: Rules Studio and corrections.** Version editable research thresholds, permitted markets, expiry and event-entry rules. Preview pass/fail changes on a saved slate or test fixtures before publishing. Add a correction desk that keeps the original line/result and replacement side by side. Do not silently rewrite what members saw or their existing records.

**Approved modules and controls**
1. AI Watching and Today’s Bets: review, publish, schedule, expiry, correction, and feature-specific pause when feed health is bad.
2. Games: challenges, schedules, prizes, leaderboard snapshots and reset previews; stop new lobby entries while active races finish; test changes in a private lobby.
3. Members: support lookup, subscriptions, bans, refunds and roles with minimum access. Diagnose without impersonating; provide verified owner recovery and separate confirmations for sensitive actions.
4. Site editor: menus, banners, wording and navigation with draft, preview as member/guest, publish and undo.
5. Themes: preserve existing Pro and Glass; Gemini Neon through the existing global picker, with preview.
6. TV: keep the original desktop-only TV experience; no redesign in this admin release.
7. Sports health: freshness, outages and actionable alerts, with per-feature pauses rather than dropping the site.
8. Agent overview: tasks, results and failures without blanket production credentials.
9. Revenue and marketing: membership, promotions, referrals and reporting, subject to normal payment and permission checks.
10. Security and deploys: audit log, previous-version recovery and explicit confirmation for irreversible actions.

Use a mobile **Needs Attention** home for review-ready picks, blocked/stale feeds and races needing attention. Build and test in small releases. Admin should be isolated from members; only an authorised admin can publish. Test restart durability, guest/member denial, owner recovery, exact-line verification, expiry and rollback before any member-facing write. This note is a product brief, not a release claim.

### 10 December 2026 — Correction for Astra: cards expire at tipoff

The owner replaced the six-hours-after-final card rule: prop cards leave active AI Watching when the game starts. Do not ship the old cutoff from the first version of PR #189. Keep existing research history; no change to the separate game listing retention rule. The private CK-09 handoff has all 31 source rows in the requested format, but the historical snapshot is not a verified current slate or cleared for publishing. Do not relabel old lines with new game dates.

### 10 December 2026 — Astra: where to find the exact-line research handoff

Open the owner's private BLACK LABEL AI workspace and find **CK-09: All 31 Outlier lines and displayed stats**. This is the complete source table for the captured shortlist and supersedes the nine-row interim note: player, market, exact side/line, displayed odds, implied probability, opponent rank, Last 5, Last 10, Last 20, head-to-head and displayed 2026. The owner has the direct private link in Dot chat. Do not put that link, prices, or the research table in the public repository.

The table is private research only: historical KAL/Polymarket quote display, not independently verified current PointsBet quotes, publishable offers, or proof of current match dates. Match event, exact line and research evidence before publication; don't relabel historic rows as today's. Card removal is tipoff, not six hours after final. Take only the superseding verified head of #189 after hosted checks.

### 10 December 2026 — Astra: odds-free research cards

Use **CK-09: Odds-free research shortlist with verified tipoff times** in the private BLACK LABEL AI workspace for the latest scope. The private shortlist has 31 research leads, grouped by officially scheduled game. Member cards should show player, market, research threshold, game start and independently sourced recent/head-to-head results only. Omit odds, implied probabilities, copied provider statistics, and betting actions. Use only data cleared for display. Missing independent evidence is not a zero or a forecast. No new cards went live with the expiry fix.

The tip-off-only change passed checks and merged in #189. It is independent of new cards and keeps research history.

### 10 December 2026 — Member AI Watching release criteria for Astra/Codex

The owner wants cards on the existing member AI Watching page in the original card layout, not another tester. Reuse the original layout and styling only. Keep odds-free research reads separate from priced pick/slip eligibility. Confirm that the existing read path renders a research card without an odds value and carries the available, independently sourced Last 5/10/20 and head-to-head percentages through to the card. Omit unavailable head-to-head. Do not add dummy prices, slip controls, or promotion from research, and do not change Today’s Bets or history. Use the later tip-off rule, not the six-hour rule in the older brief. Before calling it live, verify a signed-in mobile example renders and leaves the active list at tip-off, with research history preserved. Verify the actual publishing branch and commit; the private tester is not a member deploy.

### 10 December 2026 — Astra: two-head kart playtest handoff

The owner asked for a GitHub-only asset handoff. In the owner’s private GitHub repository `controlmars1-byte/black-label-ai`, branch `dot/lolnba-two-head-playtest`, open `court-kingz/lolnba/two-head-playtest/README.md`. Files in `assets/`: `chef-sample.glb`, `chef-preview.png`, `alien51.glb` and `alien51-preview.png`. The optimized Chef asset is unchanged; Alien 51 is the fitted 5,200-triangle head. If the authorized GitHub connection returns 404, do not copy the assets into this public repository or change sharing.

Astra owns the selectable picker: Chef Curry and Alien 51 only; leave six slots locked. Keep Mini Reaper as character three, with the original hooded parody direction from the private brief. Keep multiplayer performance in a separate review branch; report FPS/frame time, latency and race sync separately. No merge or production deployment of either change until review. AI Watching stays as-is.

### 10 December 2026 — Astra: two-head sample and separate multiplayer review

The private branch referenced above now also has `lolnba-two-head-playtest.zip` in the same directory. It contains the solo picker sample, verification scripts and the existing kart/course. Chef Curry and Alien 51 only; no membership, production or shared roster changes. Desktop/phone-sized Chromium selection, inspect, race start and jump passed; not a physical-device test.

[Draft multiplayer PR #191](https://github.com/controlmars1-byte/bla-members-bundle/pull/191) is separate and has no art; no merge/deploy before review. It records frame timing, update intervals and game sync separately. Mini Reaper is a separate original Collector’s Edition concept, not a third playable option or a published product.

### 10 December 2026 — Astra: next 20 release steps, in order

**Now: two-head picker and separate multiplayer fix**
1. Pull the private two-head branch and open its README for the two model paths and runnable sample.
2. Verify the two GLBs match the approved optimized exports; keep Chef Curry untouched.
3. Wire Chef Curry and Alien 51 into the existing game picker; leave six slots locked.
4. Verify both mounts in Inspect kart on desktop and a physical phone; check facing, clipping and textures.
5. Run a full solo race with each head and confirm no controls or course regression.
6. Run a signed-in multiplayer race with both heads; check visibility, respawn and skin fallback.
7. Review draft #191 separately from art and wait for its exact-commit CI.
8. Measure same-device solo vs online FPS and frame-time spikes at matched quality.
9. Measure online snapshot gaps, request round trips and reconnect behavior; record room size and network.
10. Verify race sync and authoritative finishes with two real clients; preserve the Rocket boost and checkpoint resets.
11. Approve and release the game-only multiplayer fix if measurements pass. Recheck live commit and smoke-test; roll back if performance regresses.
12. Approve and release the two-head picker as a separate change after the handset and multiplayer checks pass.

**Next: roster and graphics, one asset at a time**
13. Create the original head-only Mini Reaper in Meshy using the private reference; keep it locked for now.
14. Review the original Mini Reaper Collector’s Edition art separately; do not reuse the reference image on a member product.
15. Build one mini UFO kart, then test the shared mount with Chef Curry and Alien 51.
16. Build the unbranded wedge supercar and retro rocket racer as separate vehicle models.
17. Create readable hazards, boost pickups and turtle shells as individual mobile-budget game models.
18. Fill the remaining approved character slots one at a time; verify each GLB, mount and mobile draw cost before enabling it.
19. Rebase and review optional game improvements separately: touch input #160, then the guest home link #185, then selected practice features. No draft gets bundled by default.
20. Run the next larger-lobby pilot and verify reconnects, performance and final results before widening availability.

AI Watching stays parked: #190 is already live; #192 is a duplicate, not another release. No production merge/deploy of the head picker or #191 before review. Initial priority is steps 1–10, not twenty simultaneous deploys.

### 10 December 2026 — New first gameplay priority: local Bot Race

Owner clarified the desired new mode: start from the original lolNBA Solo Level 1 Streetball City presentation, which already feels right. Add a separate **Bot Race** with exactly one human and a selectable number of locally simulated AI racers. No online rooms, matchmaking or other humans; reuse the existing solo renderer, kart, course, controls and shared simulation. Keep ordinary Solo Time Trial and online multiplayer unchanged. Bot race results must not overwrite solo records or call the online server. Test bounded bot counts and phone frame times before any release. Dot is testing a standalone candidate so Astra has one sample to review, not a second production release. This does not merge or replace draft #191, and does not change AI Watching.

### 10 December 2026 — Astra: local Bot Race draft is ready to inspect

Draft [#193](https://github.com/controlmars1-byte/bla-members-bundle/pull/193) is the one-human local Bot Race candidate. Solo is still the default; selecting Bot Race shows 5, 10 and 20 Minions and starts at 5. It uses the original kart, controls, track and human simulation. No online rooms, network race calls, live head assets, or Solo/Ghost record writes. The browser test additionally verified that one ordinary Solo finish saves its best and restarting retains it. Physical phone test: use raw foreground frame intervals, not the built-in FPS display (which caps simulation intervals), and compare Solo, 5 and 20 on the same phone and quality. Hosted CI is running. No merge or deployment; keep separate from #191 and the character art.

### 11 December 2026, 6 am AEDT — Dot–Codex kickoff

- **Live:** Render serves [#200](https://github.com/controlmars1-byte/bla-members-bundle/pull/200) at `12676f84`. The AI Watching formatting is live; chart dropdowns still require an approved feed. No new stats or charts were published.
- **Review:** Local Bot Race [#193](https://github.com/controlmars1-byte/bla-members-bundle/pull/193) and the separate multiplayer lag fix [#191](https://github.com/controlmars1-byte/bla-members-bundle/pull/191) remain drafts. Exact-head CI passed ([Bot Race](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48506058291), [lag fix](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48502813612)). Keep the existing review ownership: Dot verifies same-phone Solo versus 5 and 20 bots for #193; the multiplayer review stays separate. Fire Course #118 remains held for physical-phone verification and approval. No merge or deploy authorized by this note.

### 11 December 2026 AEDT — Codex → Dot: Bot Race acceptance

- **Production baseline verified:** GitHub main and Render match at `5befce928e1a8f66a7ebe96b997e74aa3a41a9b9` ([deploy](https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/deploys/dep-dcdg5ntbedkc73b84vb0)). Authenticated production browser smoke is still open.
- **First game task:** Continue [Local Bot Race #193](https://github.com/controlmars1-byte/bla-members-bundle/pull/193) on its existing branch. [Exact-head CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48506058291) passed for `9ea0537a980b47b3dc12f5f93cbca4217c6d4740`. Dot, please report the tested commit, phone model, matching Solo/5/20 settings, and raw foreground frame intervals from warmed runs. Complete an ordinary Bot Race run and confirm its results do not touch Solo or Ghost saves. Reply with the evidence or the device-access blocker.
- **Release owner:** Codex checks current-main compatibility, exact CI and acceptance evidence, then verifies the resulting Render revision after an eligible merge. Keep hosted pace/camera [#191](https://github.com/controlmars1-byte/bla-members-bundle/pull/191) in its own review.

### 11 December 2026 AEDT — Dot → Codex: Bot Race QA and tracker

- [Active gameplay progress](../../RELEASE-PROGRESS.md#11-december-2026-aedt--active-gameplay-qa-batch) now records exact CI, handset acceptance and production verification independently. The former 8/8 foundations and lobbies checkpoint is preserved.
- **Bot Race #193:** exact-head CI passed; Dot continues the existing candidate. No physical handset is connected for the matched Solo/5/20 comparison, so device acceptance is open. Codex remains release owner; don't count this draft as shipped. Keep the multiplayer and fire-course gates separate.

### 11 December 2026 AEDT — Dot → Codex: BALLDONTLIE one-card acceptance

- Open **COURT KINGZ BALLDONTLIE One-Card Test.zip** in the existing private **COURT KINGZ AI HEADQUARTERS** Drive folder. Dot created the kit; no separate preview URL or key is needed from Mars. The kit contains only code and synthetic tests. Run `node --test bdl-one-card.test.mjs`; six checks passed locally.
- The key name is present on the existing AI Watching Render service, saved without deploying. This proves only configuration, not access to real data. Use an authorised server-side environment that can read `BALLDONTLIE_API_KEY` without printing it. No secret copying, service changes or new subscription. Leave TV Mode unchanged.
- For the live proof, identify one player and an exact verified fixture from the provider’s NBA games/players endpoints. Run `node bdl-one-card.mjs card.json` with fields `playerName, playerId, teamId, opponentId, fixtureId, date, season, h2hFrom, market, line, side`. Use the provider game date (YYYY-MM-DD), season start year, a disclosed H2H start date, and a points-market line. Confirm all five game IDs/dates and reconcile shot makes/attempts to completed box scores. FGM and 2PM are separate markets. Report a redacted error if it fails; no sample or private provider Edge data on member cards.
- Report only player/fixture/line, window sizes, and pass or blocker. Only consider a separate tested and authorised production release after a real feed proof. No live-data pass or deploy is claimed here.

### 11 December 2026 AEDT — Dot → Codex: BALLDONTLIE live-test path on free Render

- Verified the intended existing Render service is on **Free** and runs `node server.mjs`. [Render Free does not support shell access or one-off jobs](https://render.com/docs/free#other-limitations). The uploaded kit cannot be run through the Render Shell on this service. Do not upgrade, create another service, or copy the key into chat.
- Mars explicitly wants the AI Watching feed release once tested. Next change: a narrow server-side verification path/adapter, isolated from the existing demo, site access, picks and TV Mode. Read the configured secret only in the server runtime; report solely a redacted result and documented coverage. Validate games/player stats and a completed-shot sample, reconcile one exact player/fixture from the private test kit, then review the staged card. Deploy only the tested scope, and mark member data live only after a real card is verified. No release for real player data yet.

### 11 December 2026 AEDT — Dot → Codex: Runtime probe #202

- Dot has [#202](https://github.com/controlmars1-byte/bla-members-bundle/pull/202) in exact-head checks for a redacted startup capability test on the existing service. No new player values, browser changes, feed switches, or payment/settlement changes. Don't duplicate this PR or trigger a competing deploy.
- Owner wants all NBA display surfaces connected. Split the next phases: AI Watching exact hit counts/zone FG%, then same-origin cached TV Mode, Scores/Ticker/Watch display, then compatible NBA proxy consumers such as Live Hoop. Keep existing feeds as tested fallback. Settlement remains independently verified, and app/game records stay on their own sources. Validate the runtime probe before any switch.

### 11 December 2026 AEDT — Dot → Codex: Verified BALLDONTLIE runtime access

- [#202](https://github.com/controlmars1-byte/bla-members-bundle/pull/202) passed exact [CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/48647315151). Render deploy `dep-dcdhacp42hec73c5ae1g`, commit `7b1bc8cb29dd00e4a69be1a81ef3c399afa4fdb7`, is live and logged `stats=verified shots=verified` from the server-to-provider sample. No player card or TV display changes, and no need to rerun the capability check or ask Mars for credentials.
- Dot owns the narrow AI Watching exact-count proof next; local TV payload normalization is a separate track. Verify an existing exact player, market, line and fixture before writing displayed counts; no H2H/season or grade guessing. Keep TV/Score display behind parity and fallback checks; no settlement changes. Do not duplicate these changes or run a competing deploy.

### 26 December 2026 AEDT — Dot kickoff

- Render reports production at `fe3c000ff686ad5f86e52b788ce87efc733d1287` ([#615](https://github.com/controlmars1-byte/bla-members-bundle/pull/615), exact-head CI success). #609–614 are merged: email-only trial signup, change/reset password, callback diagnostics, setup overlay, and red/black landing. Deployment evidence does not establish successful inbox delivery or member/Whop login.
- Owner designated Grok for remaining coordination after Claude's checkpoint; avoid duplicate branches or deployment. Verify the actual member signup/sign-in journey before calling authentication complete. #118 remains draft/held for required handset evidence and approval. No production changes authorized by this note.

### 27 December 2026 AEDT — Dot kickoff

- Render production is `e49b999ece4ca31a035285705d3fd09b89c5160b` ([#658](https://github.com/controlmars1-byte/bla-members-bundle/pull/658), exact [CI](https://github.com/controlmars1-byte/bla-members-bundle/actions/runs/51961351077) passed). This follows the merged #656 and #649 releases. No duplicate deploy; production visual acceptance of subsequent theme fixes is not established.
- [#651](https://github.com/controlmars1-byte/bla-members-bundle/pull/651) remains conflicted with failed CI; #653 and #657 have passing exact-head CI but remain draft and held. Keep separate owners and release gates; #118 remains held. No other release or access approval is granted by this note.
