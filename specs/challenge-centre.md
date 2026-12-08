Below is the consolidated master prompt for Claude. It covers all eight challenge types as one integrated Black Label AI Challenge Centre, while keeping each game mode separate and preserving the existing platform.

I've also included instructions for Claude not to invent rules for the One-Way Middling or Clutch modes where the exact mechanics still need to be confirmed.

# CLAUDE MASTER BUILD PROMPT
# BLACK LABEL AI — COMPLETE CHALLENGE & COMPETITION CENTRE

## PROJECT OBJECTIVE

Build a complete Challenge and Competition Centre inside the existing Black Label AI platform.

The platform must support eight distinct challenge and competition types:

1. Ladder Challenge
2. 3PM Challenge
3. One-Way Middling Challenge
4. 3PM Ladder
5. Clutch Mode
6. Special Challenges
7. Member Competitions
8. Season Champions

These must operate as separate game modes within one integrated platform.

This is an extension of the existing Black Label AI product, NOT a rebuild.

Preserve existing authentication, member accounts, database architecture, AI Tiffany, rankings, Coins, MY SETTINGS, existing games and production functionality.

---

# PART 1 — GLOBAL PLATFORM RULES

## 1. Virtual Coins

Use the existing Black Label AI virtual Coin economy.

Coins are virtual game-playing currency.

- No real-money betting.
- No cash deposits.
- No real-money withdrawals.
- No automatic payments.
- No external wallet connections.
- No real-money execution.

Display Coin balances, entry costs, simulated stakes, rewards and results clearly.

Every Coin transaction must be recorded in the existing ledger.

Prevent duplicate deductions and incorrect balances.

Do not assume every challenge has the same entry price. Challenge entry costs, where applicable, must be configurable by the administrator.

## 2. Verified data

All player selections, prop markets, lines and odds must come from markets actually available in the game.

Never manufacture odds or invent available selections.

Use verified NBA game data, player statistics, confirmed results and available market information.

If a data source is unavailable or stale, clearly display that status.

Never settle a challenge using unverified results.

## 3. Administrator control

Provide a central administrator dashboard.

Administrators must be able to:

- Enable or disable individual challenge types.
- Configure entry costs.
- Configure eligibility.
- Set challenge rules.
- Approve or reject challenges where approval is required.
- Manage competition schedules.
- View member activity.
- View Coin transactions.
- Review results and disputes.
- View full audit histories.

Preserve existing mandatory approval rules.

No challenge requiring administrator approval can become active or commit simulated stakes before approval.

## 4. Member progression

Reuse the existing member progression and Orbit system.

Orbit is the minimum level for publishing a personal Ladder Challenge.

Members at Orbit or higher can publish their own Ladder Challenge.

Do not invent new progression levels or change existing ranking rules.

---

# PART 2 — THE EIGHT CHALLENGE TYPES

# 1. LADDER CHALLENGE

## Purpose

Allow members to create their own player-prop ladders or follow ladders created by:

- AI Tiffany.
- The Top Three Ranked Members.
- Other eligible members.

## Entry

Standard entry:
- 50 virtual Coins to create a personal Ladder Challenge.
- 50 virtual Coins to follow another eligible Ladder Challenge.

Apply the same 50-Coin entry when following AI Tiffany or a Top Three Ranked Member ladder.

Show the entry cost before confirmation.

Deduct Coins once only.

## Eligibility

Any member who has reached Orbit or higher can publish their own Ladder Challenge.

Once published, the member's ladder is visible in the public Ladder Challenge section.

Other members can browse and choose to follow it.

## Maximum selections

A Ladder Challenge can contain a maximum of TWO player-prop legs.

Use only selections, players, markets, lines and odds displayed in the Ladder Challenge section.

Members cannot introduce outside selections or invent odds.

## Daily free customisation

Every member who has paid to create or follow a ladder receives one free customisation opportunity per day, per ladder.

They can change either or both legs using selections visible in the Ladder Challenge section.

They can select from eligible displayed ladders belonging to:

- AI Tiffany.
- Top Three Ranked Members.
- Orbit-qualified members.

The original ladder is a template.

Each follower's customised selections become their own independent personal ladder.

Important:
- One free daily customisation window.
- No additional Coin charge.
- Changes must be made before the relevant games begin.
- Lock each selection when its game starts.
- No changes after the game starts.
- Keep a complete record of original and changed selections.
- Never alter the original creator's selections.

## Dashboard

Include:

- Create My Ladder.
- Browse Member Ladders.
- Browse AI Tiffany Ladders.
- Browse Top Three Ladders.
- My Created Ladders.
- My Followed Ladders.
- Daily Edit Available / Used.
- Orbit progression.
- Live ladder status.
- Results and history.

---

# 2. 3PM CHALLENGE

## Purpose

Create a dedicated three-point player-prop challenge.

The standard three-pointer selection is the foundation.

AI Tiffany identifies exceptional NBA three-point matchups.

## Matchup analysis

Assess:

- Player season 3PM average.
- Last 5, 10 and 20 games.
- Three-point attempts.
- Three-point percentage.
- Minutes and starting role.
- Home and away performance.
- Opponent three-pointers allowed.
- Opponent three-point attempts allowed.
- Positional defensive matchup.
- Pace and game environment.
- Injuries and defensive changes.
- Expected minutes and blowout risk.

## Matchup grading

Use the existing agreed grading model:

| Factor | Weight |
|---|---:|
| Opponent three-point defence | 20% |
| Player recent performance | 20% |
| Three-point attempts | 15% |
| Minutes and role | 15% |
| Positional matchup | 10% |
| Pace and game environment | 10% |
| Injuries and defensive changes | 10% |

Grades:

- 95–100: PERFECT
- 90–94: ELITE
- 80–89: GOOD
- Below 80: REJECT

Only PERFECT-grade opportunities qualify by default.

Missing critical information must result in rejection or pending status, not fabricated confidence.

## Three-point extensions

Use three over selections:

Example:

- Standard line: Over 1.5 — 1 unit.
- Extension 1: Over 2.5 — 0.5 units.
- Extension 2: Over 3.5 — 0.5 units.

The two extensions must be no more than two made three-pointers above the standard line.

Total simulated exposure: 2 units.

Standard odds must be between 1.00 and 1.90.

Higher lines should seek plus-money opportunities where available.

Only display verified available odds.

## Accounting

Show:

- Each selection.
- Each line.
- Available odds.
- Simulated stake.
- Potential return.
- Actual result.
- Net result.
- Combined challenge performance.

The alternative funding method for extensions must remain an administrator-configurable option until explicitly approved:

A. All three simulated stakes committed upfront.

B. Standard selection simulated first, with extension stakes funded from its winning return/profit.

Do not silently choose between these accounting methods.

## Selection privileges

Preserve the existing rules:

- AI Tiffany can nominate opportunities.
- Top Three members ranked by verified settled 3PM prop hit percentage can nominate opportunities.
- Other members can view the official selections but cannot nominate official AI 3PM challenges unless separately authorised.

Every nomination follows the existing mandatory administrator approval process.

---

# 3. ONE-WAY MIDDLING CHALLENGE

## Purpose

Build a separate One-Way Middling Challenge mode.

This must remain distinct from the 3PM Challenge and standard Ladder Challenge.

The concept is a one-direction middling opportunity rather than a conventional two-way betting middle.

## Important development instruction

Do not invent the settlement mechanics.

First inspect the existing Black Label AI code, previous specifications and available challenge records for the original One-Way Middling concept.

Identify:

- How the two relevant lines are selected.
- How the one-direction structure works.
- Which available odds are required.
- How the result is determined.
- How simulated stakes are allocated.
- How wins, losses, pushes and voids are calculated.

If the original rules cannot be recovered, present the proposed rules to the administrator for approval before building the settlement engine.

## Required interface

Provide:

- One-Way Middling Challenge dashboard.
- Available qualifying opportunities.
- Verified player and market selections.
- Available odds.
- Simulated stake and exposure.
- Potential returns.
- Challenge status.
- Results and history.

Use only markets and odds available in the game.

Do not activate an unapproved settlement model.

---

# 4. 3PM LADDER — LIVE BASKETBALL EXPERIENCE

## Purpose

Build the dedicated live 3PM Ladder experience.

This is a visual basketball competition with live progress, player tracking and SWISH celebrations.

Keep it distinct from the 3PM Challenge's three-over extension structure.

## Live tracking

When a verified player makes a three-pointer:

1. Update the player's three-point count.
2. Update the ladder progress.
3. Advance the challenge where its rules require.
4. Illuminate successful selections.
5. Trigger the SWISH celebration.

Only use confirmed game events.

Deduplicate event IDs so duplicate data updates cannot trigger duplicate celebrations.

Display delayed or stale data clearly.

## SWISH animation

Create a premium cinematic celebration:

- Basketball travels through the hoop.
- Net reacts naturally.
- Hoop glows green.
- Green energy pulse spreads across the screen.
- Display SWISH / THREE!
- Update the hit counter.
- Advance the ladder.
- Illuminate successful player selections.

Design must be smooth on mobile, desktop and television-sized screens.

Use the supplied video reference for the animation style.

Do not trigger a SWISH celebration for an unconfirmed event.

## Dashboard

Show:

- Live NBA games.
- Player three-point totals.
- Challenge progress.
- Hit counter.
- Remaining selections.
- Completed ladder stages.
- Winning and losing status.
- Historical performance.

---

# 5. CLUTCH MODE

## Purpose

Create a separate competitive basketball challenge mode called CLUTCH MODE.

It must be visually and functionally distinct from the Ladder Challenge and 3PM Challenge.

## Required structure

Create the Clutch Mode framework with:

- Dedicated challenge landing page.
- Clutch selection interface.
- Eligible player and game selections.
- Challenge entry and rules display.
- Live status.
- Results and leaderboard.
- Historical performance.
- Administrator controls.

## Important

Do not invent the final Clutch Mode scoring, entry or settlement rules.

Inspect previous specifications and existing platform functionality.

If the exact rules cannot be recovered, prepare a proposed game design for approval before implementing scoring or settlement.

---

# 6. SPECIAL CHALLENGES

## Purpose

Allow Black Label AI to run limited-time and special-event basketball challenges.

Examples of possible event categories:

- NBA opening-night challenges.
- Christmas basketball challenges.
- Playoff challenges.
- Finals challenges.
- All-Star challenges.
- Special player milestone challenges.
- Limited-time three-point competitions.
- Weekend competitions.

These are examples, not automatic active competitions.

## Required functionality

Administrators must be able to:

- Create a special challenge.
- Give it a title and description.
- Set start and end dates.
- Choose eligible markets.
- Set entry costs.
- Set eligibility.
- Set selection limits.
- Configure rewards in virtual Coins.
- Approve and publish the challenge.
- Close and settle the competition.

Show countdowns and challenge availability.

Clearly label limited-time competitions.

---

# 7. MEMBER COMPETITIONS

## Purpose

Allow members to compete against other members through dedicated basketball challenges.

## Required functionality

- Member-versus-member competitions.
- Public competition listings.
- Private invitations where supported.
- Challenge creation.
- Join and entry process.
- Competition start and end times.
- Individual player selections.
- Independent result tracking.
- Competition leaderboards.
- Win/loss records.
- Historical performance.

## Fairness

Every competition must have clearly defined rules before entry.

Prevent members from changing locked selections.

Prevent duplicate results and manipulation.

Keep an audit trail of all selections, entries and results.

Use virtual Coins only.

---

# 8. SEASON CHAMPIONS

## Purpose

Create longer-running competitions where members compete throughout an NBA season or an administrator-defined period.

## Required functionality

- Season registration.
- Season leaderboard.
- Weekly and monthly rankings.
- Accumulated points.
- Settled challenge records.
- Member performance statistics.
- Season progress.
- Finals or championship stage.
- Season winner.
- Historical champions archive.

## Performance tracking

Track:

- Total challenges.
- Wins.
- Losses.
- Pushes.
- Hit percentage.
- Total virtual Coins entered.
- Net virtual Coin performance.
- ROI.
- Current streak.
- Season ranking.

Use verified settled results.

Pushes must be excluded from the win/loss hit-percentage denominator.

Do not delete historical losses or allow settled records to be altered.

---

# PART 3 — CENTRAL CHALLENGE CENTRE

Create one central landing page called:

BLACK LABEL AI — CHALLENGE CENTRE

Display eight separate challenge cards:

1. Ladder Challenge
2. 3PM Challenge
3. One-Way Middling
4. 3PM Ladder
5. Clutch Mode
6. Special Challenges
7. Member Competitions
8. Season Champions

Each card must show:

- Challenge name.
- Short description.
- Current availability.
- Entry cost, where applicable.
- Eligibility.
- Active competitions.
- Member progress.
- Link to the dedicated challenge page.

Use the existing Black Label AI branding.

Premium dark interface, gold accents, clear green winning states and red losing states.

Build mobile-first, with desktop and tablet support.

---

# PART 4 — DATABASE AND SYSTEM ARCHITECTURE

Before implementation, inspect the existing database.

Design the new challenge functionality around the current architecture.

Keep separate records for:

- Challenge type.
- Challenge creator.
- Challenge followers.
- Individual member selections.
- Original ladder selections.
- Customised selections.
- Coin transactions.
- Challenge entries.
- Game events.
- Settlement results.
- Rankings.
- Season records.
- Administrator approvals.
- Audit logs.

Never overwrite the original creator's ladder when a follower changes their personal selections.

Never combine individual member results.

Ensure transaction processing is idempotent.

Use database transactions for Coin deductions and challenge creation.

Preserve existing data and compatibility.

---

# PART 5 — ADMINISTRATOR DASHBOARD

Build a central control area for all eight modes.

The administrator must be able to:

- Enable or disable each mode.
- Set entry prices.
- Set eligibility.
- Set challenge limits.
- Review nominations.
- Approve or reject challenges.
- Manage AI Tiffany selections.
- Manage Top Three permissions.
- Manage member-created ladders.
- View member participation.
- View Coin transactions.
- Review settlement.
- Review disputes.
- Manage special events.
- Manage seasons.
- View complete audit histories.

Do not bypass existing mandatory approval controls.

---

# PART 6 — TESTING AND QUALITY ASSURANCE

Test each mode independently and as part of the complete Challenge Centre.

Required tests include:

1. Member eligibility.
2. Orbit publishing eligibility.
3. 50-Coin Ladder creation.
4. 50-Coin Ladder following.
5. Daily free ladder customisation.
6. Two-leg maximum on Ladder Challenges.
7. Available prop and odds validation.
8. Original and follower ladder separation.
9. 3PM extension calculations.
10. 3PM approval workflow.
11. One-Way Middling settlement after rule approval.
12. Live three-point event processing.
13. SWISH animation event deduplication.
14. Clutch Mode rules after approval.
15. Special Challenge entry and expiry.
16. Member competition fairness.
17. Season ranking calculations.
18. Coin ledger accuracy.
19. Duplicate transaction prevention.
20. Historical results integrity.

Do not weaken existing rules to make tests pass.

---

# PART 7 — DEVELOPMENT SAFETY

This is a protected extension to the existing Black Label AI platform.

MANDATORY:

- Inspect the existing codebase before changing anything.
- Reuse existing components and infrastructure.
- Work on a separate feature branch.
- Do not rebuild the platform.
- Do not overwrite existing production features.
- Do not change MY SETTINGS.
- Do not change existing AI Tiffany rules without approval.
- Do not alter the Top Three ranking system without approval.
- Do not delete existing data.
- Do not merge into main.
- Do not deploy to production.
- Do not activate real-money functionality.

Complete the work in stages.

After each stage, report what was built, what was tested, and any outstanding issues.

Present the implementation plan before making significant changes.

Do not merge or deploy until I explicitly approve.

---

# FINAL PRODUCT VISION

Black Label AI must become a complete basketball challenge and competition platform.

Members should be able to create their own ladders, follow AI Tiffany, follow the Top Three, customise their personal selections, participate in three-point challenges, enjoy live SWISH celebrations, enter special competitions, compete against other members and build a season-long performance record.

AI Tiffany provides intelligence.

Members provide competition and community.

The Challenge Centre brings everything together.

Every game mode must have its own rules, scoring, eligibility and results, while sharing the existing member accounts, virtual Coin economy, verified basketball data and platform infrastructure.

Build a premium, reliable and engaging basketball experience without compromising the existing Black Label AI platform.

### One important point before Claude builds

The prompt deliberately separates the two three-point products:

* 3PM Challenge: The standard selection plus two higher 3PM extensions.

* 3PM Ladder: The live basketball progression experience with the SWISH animation.

They should not become the same game just because both involve three-pointers.

The One-Way Middling and Clutch Mode settlement rules also need to be recovered or approved before Claude activates them.
