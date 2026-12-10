# COURT-KINGZ admin — approved scope and first publishing release

**Owner direction:** 10 December 2026, Australia/Sydney.  
**Recorded by:** Astra / ChatGPT.  
**Status:** Requirements recorded. This document is not evidence of implementation, testing, publication of picks or deployment.

The owner approved all ten admin areas discussed in the voice conversation, then relayed Dot's recommendation: start with one-click publishing from AI Watching to Today's Bets, a review showing the line, source and last successful check, member preview, a test lobby, and a change log with undo. The owner has already authorized implementation and deployment after validation; do not ask again for routine permission.

## First priority: review and publish an AI pick

The owner should be able to select an existing AI Watching pick and publish it to Today's Bets from the admin panel, without asking an assistant to do it.

### Intended workflow

1. Open AI Watching in the admin area and choose a candidate.
2. Review the exact game, player, market, selection/side, line, source and last successful check; display odds if actually supplied.
3. Optionally preview the card as the intended member audience will see it.
4. Select **Add to Today's Bets**.
5. Show success only after the server confirms a durable publication. Members see one copy of the approved pick in the existing members area.
6. Offer explicit edit, reject, retract and history actions with clear pending, published and expired states.

The review and optional preview must not publish by themselves. Once reviewed, the publish action should not introduce redundant approval screens.

### Publishing requirements

- Preserve the source pick and research history. Publication is a tracked state/action referencing the original candidate, not a destructive move.
- The source label and last-check timestamp represent actual provenance and the last successful data check. Opening or refreshing the page must not make old data appear newly checked.
- Revalidate the candidate and its version before publication. If the line, availability or game status changed since review, show what changed and return to review.
- Missing provenance or an unsuccessful refresh must be visible. Do not invent a line, odds, successful check or current status.
- Define a source-appropriate freshness policy before enabling the freshness gate. Do not silently invent a universal age threshold.
- Use a stable pick identity and an idempotent publication operation. Double clicks, retries and concurrent admins must not publish duplicates.
- Mark an already published pick as Published. A later change of line must use an explicit revision rather than silently creating a conflicting duplicate.
- Authorize every write on the server using existing administrator identity. Ordinary members, signed-out users and free accounts must not gain admin access through this change.
- Keep the existing member-facing feed, access rules and research-selection semantics. Publishing here is site content approval; it does not place a bookmaker bet.

## Dot's additions, as relayed by the owner

### Member preview

- Reuse the real member-card rendering path so preview and publication stay consistent.
- Preview the selected audience and phone/desktop layout, using the site's existing selected theme.
- Label the preview as a draft. It must remain admin-only and must not leak draft data through member APIs, caches, public URLs or notifications.
- Preview does not impersonate a real member account, change subscriptions or publish content.

### Separate test lobby

- Provide a clearly labelled test environment with isolated test identities, records and write destinations.
- Publishing, editing, resetting competitions and trying game settings in the test lobby must not change production picks, members, results, scores, prizes or balances.
- Use synthetic test data. Real payments and outgoing member notifications stay disabled in the test environment.
- Promote reviewed configuration/content deliberately; never copy test users, test scores or example picks into production as a side effect.
- A test badge over production data is insufficient isolation.

### Change log with undo

- Show actor, time, action, target, before/after values and result.
- Store sufficient structured revisions for supported edits to be reversed reliably.
- An undo creates a new compensating change and its own audit event; it does not erase the original change.
- Check the current revision before undo. If a newer change exists, show the conflict instead of overwriting it.
- Retracting a published pick removes its live visibility while retaining source research and publication history.
- Explain action-specific limits: a sent notification, a completed refund or an issued prize cannot be made unsent by a generic Undo button. Such actions require an explicit corrective workflow.
- History must survive service restarts/deployments. The current short recent-activity array alone is not a complete revision history.

## All ten approved admin areas remain in scope

| Area | Required owner controls |
| --- | --- |
| 1. AI Watching and Today's Bets | Review, approve/reject, edit, publish, retract, inspect source/check time and publication/expiry state. This is the first implementation priority. |
| 2. Game Control Centre | Manage existing challenges, competition schedules, leaderboards, published rules, prizes and controlled resets while preserving result history. Use authoritative game rules; do not invent unresolved scoring or rewards. |
| 3. Members and permissions | Manage member accounts, access levels, subscriptions, moderation, administrator roles and supported refund workflows with appropriate permissions and activity history. Adding a control is not authorization to alter a particular user's account or payment. |
| 4. Website editor | Edit approved menus, banners, announcements, wording, images and page sections through draft/preview/publish with supported undo. Preserve the existing member shell and deep links. |
| 5. Theme manager | Preserve original Pro and Glass; add Gemini's approved Neon to the existing picker and apply the selected theme across all relevant member pages. No separate theme pickers for Trophy Room, 3PM or Live Hoop. |
| 6. TV Mode | Preserve the original Grok TV design and behaviour. Desktop-only availability; no duplicate TV experience or redesign. |
| 7. Live Sports Centre | Show score/stat/box-score feed health, source, last successful update, delay and failures. Missing telemetry must display unavailable, not a fabricated green health indicator. |
| 8. AI agent monitoring | Show tasks, errors, activity and usage only for genuinely connected agents. Expose supported controls with scoped permissions; separate voice sessions are not assumed to have a dashboard-control API. |
| 9. Revenue and marketing | Membership reports, supported promotions/referrals, approved ad placements and conversion/sales reporting, connected to the existing authoritative systems. Do not invent integrations or financial data. |
| 10. Security and deployment | Site health, errors, activity/audit history, actual GitHub/Render release status and supported rollback/recovery actions. Separate draft, tested and verified-live status. |

Use the existing integrations and authoritative records instead of creating a parallel wallet, membership database, research engine or admin permission system.

## Previously approved timing and replacement rules

- AI Watching cards leave the live list **six hours after the match ends**.
- The game listing leaves **24 hours after the same match-end time**. This is not 24 hours after card removal.
- Do not use midnight as the expiry boundary. Use authoritative event timestamps for elapsed-time calculations, displaying local dates/times in Australia/Sydney.
- Preserve research, publication and result history after removing items from the live list.
- Missing/disputed end times and postponements must be explicit unresolved states; do not guess a final whistle.
- Build the replacement admin for the current members site, verify it, switch to it, then remove the superseded old admin dashboard. The owner rejected keeping a permanent duplicate admin.
- The removal target is the superseded admin application/service; it does not authorize deleting shared member data, research history, the members site or unrelated repositories/services.

## Existing project evidence and implementation boundaries

Reviewed repository state: main commit `2cdd208ef92878cdf48b60dd213a47dd9924b8b6`. This is a code inspection, not a new runtime deployment verification.

- Current [development instructions](https://github.com/controlmars1-byte/bla-members-bundle/blob/2cdd208ef92878cdf48b60dd213a47dd9924b8b6/docs/DEVELOPMENT.md) identify this repository as the live Render members application and explicitly supersede its older README.
- Existing [One Admin proposal](https://github.com/controlmars1-byte/bla-members-bundle/blob/2cdd208ef92878cdf48b60dd213a47dd9924b8b6/docs/proposals/one-admin.md) inventories existing admin functions. This owner's latest approved scope adds the controls above and the removal decision; it does not certify them as already built.
- [PR #84](https://github.com/controlmars1-byte/bla-members-bundle/pull/84) is an existing open read-only admin-shell contribution. Inspect/reuse relevant work rather than creating a competing shell. Its read-only overview is not the new publishing/revision/test-lobby implementation.
- At the inspected commit, `server.mjs` exposes existing `research` and `watchlist` reads, administrator endpoints such as `admin/members` and `admin/edits`, and a `blaAudit` helper. The helper keeps the last 200 recent entries and `admin/edits` returns the last 15; these records do not by themselves implement revision-aware undo.
- Preserve existing authentication, storage helpers, research selection rules and membership enforcement.
- Code changes require a feature branch/PR, the required Node regressions and relevant browser checks. Do not deploy the `team-notes` branch.
- Refresh current main, open PRs and Render status immediately before integration/release, since other agents may be working concurrently. Keep held or unrelated navigation changes out of the publishing release unless separately reviewed and approved.

## First release acceptance checklist

- [ ] An admin can review a real candidate with its exact line, source and honest last-check timestamp.
- [ ] Changed/stale/unavailable source data cannot be silently represented as freshly verified.
- [ ] An approved publication appears exactly once for the intended member audience.
- [ ] Duplicate clicks, retries and concurrent requests do not create a second publication.
- [ ] Member, free-account and signed-out write attempts are rejected server-side.
- [ ] Draft/member preview is private and has no publication, notification or membership side effects.
- [ ] Test-lobby publish/edit/reset actions leave production data and communications unchanged.
- [ ] A supported edit can be undone; original and reversal events remain visible.
- [ ] A stale undo cannot overwrite a later edit.
- [ ] Card and game expiry are verified immediately before, at and after the 6-hour and 24-hour boundaries from match end.
- [ ] Required Node and relevant desktop/phone browser checks pass on the exact proposed release commit.
- [ ] Render reports the intended commit live and admin/member behaviour is verified against that release.
- [ ] No example or test props are present in the production member feed.
- [ ] Retire the superseded admin only after the replacement's access and publishing checks pass.

## Status of this update

Only this requirements checklist and its dated shared-note entry are being recorded. No new admin controls, test lobby, undo implementation, production picks, service deletion, merge or deployment is claimed by this update.
