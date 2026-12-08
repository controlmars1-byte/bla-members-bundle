### PROMPT 2 — KELLY CONFIGURATIONS & BET SLIP APPROVAL SYSTEM

This is a separate build task. The key requirement is that members choose their Kelly percentage inside the Slips tab, after adding a middle and before approving it.

# BLACK LABEL AI — KELLY CONFIGURATIONS & MIDDLING BET SLIPS
## FULL WEBSITE INTEGRATION & BUILD SPECIFICATION

You are responsible for building the Kelly Stake Configuration and Bet Slip Approval System inside my existing Black Label AI website.

This feature connects to the Middling Hub and existing Middle Calculator.

IMPORTANT WORKFLOW:

Members first add a middle to their Pending Slips.

They then open the Slips tab, choose their preferred stake sizing method, review their calculations and explicitly approve the slip.

Kelly selection must be available inside the Slips tab.

Do not force members to select Kelly when initially adding a middle.

# 1. PRESERVATION RULES

- Do not rebuild the website.
- Do not replace existing dashboard functionality.
- Do not change existing bot roles or tasks.
- Do not modify MY SETTINGS except for adding the required stake-size preferences.
- Do not modify Rocket Ladder rules.
- Preserve existing NBA research workflows.
- Reuse the existing Middle Calculator.
- Reuse existing authentication and database infrastructure.
- Do not interfere with the Middling Hub ranking or Boost Point systems.
- Keep production untouched during development.

Build on a separate feature branch.

# 2. COMPLETE USER WORKFLOW

The required workflow is:

1. Member finds a middle.
2. Member adds it to Pending Slips.
3. Member opens the Slips tab.
4. Member selects the pending slip.
5. Member chooses Standard Unit or Kelly %.
6. Member configures their stake.
7. Calculator updates both legs.
8. Member reviews total exposure and potential returns.
9. Member clicks APPROVE SLIP.
10. Slip moves from Pending to Approved.

Adding a slip is NOT approval.

Approving a slip is NOT real-money execution.

This system is for tracking and simulation only.

# 3. PENDING SLIPS

When a middle is added from the Middling Hub or Middle Calculator, automatically transfer:

- Sport.
- Competition.
- Matchup.
- Player.
- Over selection.
- Over odds.
- Over sportsbook.
- Under selection.
- Under odds.
- Under sportsbook.
- Middle window.
- Original calculation.

Save it as Pending.

Do not automatically:
- Approve the slip.
- Select Kelly.
- Apply a stake.
- Execute a bet.

Members must control their own stake configuration.

# 4. SLIPS TAB — STAKE CONFIGURATION

Each Pending Slip must open an individual review screen.

Title:

MIDDLING BET APPROVAL

Display the middle details at the top.

Below that, provide a STAKE SIZING METHOD selector.

OPTION A — STANDARD UNIT SIZE

Allow the member to:
- Use their saved standard unit.
- Change the unit size.
- Select the number of units.
- Set individual stakes for each leg if desired.

Example:

1 Unit = $25.

Over stake = $25.

Under stake = $25.

Total exposure = $50.

Save the preferred standard unit in the member's profile.

OPTION B — KELLY PERCENTAGE

Give members the following choices:

- Full Kelly.
- 1/2 Kelly.
- 1/4 Kelly (default).
- Custom Kelly percentage.

Allow the member to configure:
- Estimated edge.
- Bankroll.
- Probability estimates where available.
- Odds.
- Kelly fraction.

Display:
- Full Kelly recommendation.
- Selected Kelly recommendation.
- Stake as a percentage of bankroll.
- Stake amount.
- Total exposure across both legs.

Provide an APPLY KELLY STAKE button.

IMPORTANT:

Kelly is a sizing calculation, not a guarantee of profit.

Do not treat an arbitrary edge percentage as a probability.

Use mathematically correct calculations.

For a single wager:

Full Kelly fraction = (b × p - q) / b

Where:
- b = decimal odds minus 1.
- p = probability of winning.
- q = 1 - p.

For middles, calculate the combined outcomes of both legs.

Where possible, use a joint probability model covering:
- Both legs win.
- Over wins and Under loses.
- Under wins and Over loses.
- Both legs lose.
- Pushes.
- Voids.

Use the actual payout and net return for each outcome.

Do not apply single-bet Kelly blindly to a two-leg middle.

If reliable joint probabilities are unavailable, clearly label Kelly as an estimate.

If the calculated Kelly value is zero or negative, do not recommend a positive Kelly stake.

# 5. CUSTOM KELLY

Allow members to enter a custom fraction or percentage.

Examples:
- 10% Kelly.
- 20% Kelly.
- 25% Kelly.
- 50% Kelly.
- 75% Kelly.
- 100% Kelly.

Validate the input and enforce configurable maximum bankroll exposure limits.

Do not allow negative stake amounts or amounts exceeding the permitted bankroll limit.

# 6. CALCULATION DISPLAY

Update calculations immediately whenever the member changes:

- Bankroll.
- Edge.
- Probability estimates.
- Odds.
- Kelly fraction.
- Standard unit.
- Number of units.
- Individual leg stakes.

Display:

MIDDLE SUMMARY:
- Over line and odds.
- Under line and odds.
- Sportsbooks.
- Middle window.

STAKE SUMMARY:
- Over stake.
- Under stake.
- Total stake.
- Percentage of bankroll.
- Selected sizing method.

RETURN SUMMARY:
- Combined payout if both legs win.
- Net profit if the middle hits.
- Net result if both legs lose.
- Net result for each one-leg-win scenario.
- Push and void outcomes.
- Maximum possible loss.

Use accurate decimal and American odds conversion.

Do not assume both legs have the same odds or stakes.

# 7. FINAL APPROVAL SCREEN

Before approval, display a confirmation summary.

The member must see:

- Matchup.
- Player market.
- Over selection.
- Under selection.
- Sportsbooks.
- Odds.
- Stake on each leg.
- Stake sizing method.
- Kelly percentage if applicable.
- Bankroll snapshot.
- Total exposure.
- Maximum possible loss.
- Potential middle profit.

Provide two buttons:

APPROVE SLIP

EDIT SLIP

Require explicit member confirmation.

After approval:
- Save the confirmed stake amounts.
- Save the sizing method.
- Save the Kelly percentage if selected.
- Save the calculation inputs.
- Save the approval timestamp.
- Move the slip from Pending to Approved.

Display a confirmation toast:

"Slip successfully approved."

# 8. ACTIVE SLIPS

Create an Active Slips section within the existing Slips tab.

Show approved slips with:

- Matchup.
- Player.
- Both selections.
- Both sportsbooks.
- Odds.
- Stake per leg.
- Total exposure.
- Stake method.
- Potential return.
- Approval timestamp.
- Current status.

Statuses:

- Pending.
- Approved.
- Live, only when supported by verified data.
- Won.
- Lost.
- Push.
- Void.
- Settled.

Do not fabricate live results.

Use verified data for settlement where available.

# 9. EDITING AND APPROVAL RULES

Pending slips can be edited freely.

Once approved:
- Preserve the approved version.
- Do not silently recalculate the stake.
- Any change to the approved stake, odds or selection must create a revised version requiring fresh approval.
- Maintain an audit history.

Never overwrite the original community middle.

The member's personal slip must remain independent from the original post.

# 10. USER PROFILE SETTINGS

Add a stake configuration section to existing member settings.

Allow members to save:
- Preferred bankroll.
- Standard unit size.
- Preferred Kelly fraction.
- Preferred currency.
- Maximum permitted exposure.
- Default stake method.

Defaults:
- Kelly: 1/4.
- Bankroll: $1,000 only when no saved value exists.
- Standard unit: member-defined.

Use the existing account currency conventions and clearly label currencies.

Do not overwrite existing settings.

# 11. DATABASE

Inspect the existing database before adding migrations.

Create or extend a bet_slips table with:

- id
- user_id
- middle_id
- sport
- matchup
- leg1_details
- leg2_details
- stake_method
- kelly_fraction
- edge_estimate
- probability_estimates
- bankroll_snapshot
- total_stake
- maximum_loss
- potential_profit
- status
- created_at
- approved_at
- settled_at

Also provide an audit/history structure to preserve:
- Original slip.
- Edited version.
- Previous stake.
- New stake.
- Previous odds.
- New odds.
- Approval history.
- Timestamps.

Adapt this to existing database conventions.

# 12. SECURITY AND VALIDATION

Implement:
- Server-side validation.
- Authentication.
- User-specific slip permissions.
- Duplicate submission protection.
- Atomic database writes.
- Stake limits.
- Invalid odds protection.
- Bankroll validation.
- Audit logging.

Do not trust client-side calculations.

The server must independently validate approved stake values.

# 13. DESIGN

Match the existing Black Label AI website.

- Dark navy and black.
- Neon green #00FF00.
- Purple accents.
- Rounded cards.
- Subtle borders.
- Mobile-first responsive layout.

Make the Slips tab easy to use on mobile.

Ensure the Kelly selector and approval controls are clearly visible.

# 14. TESTING

Demonstrate:

1. Adding a middle to Pending Slips.
2. Opening the Slips tab.
3. Selecting Standard Unit.
4. Selecting 1/4 Kelly.
5. Selecting 1/2 Kelly.
6. Selecting Full Kelly.
7. Selecting Custom Kelly.
8. Editing bankroll.
9. Editing edge.
10. Different odds on each leg.
11. Different stakes on each leg.
12. Correct middle settlement calculations.
13. Push and void outcomes.
14. Insufficient bankroll.
15. Negative or zero Kelly.
16. Approving a slip.
17. Editing a pending slip.
18. Revising an approved slip.
19. Preventing duplicate approval.
20. Preserving audit history.
21. Mobile and desktop functionality.

# 15. FINAL DELIVERY

Before implementation:
- Inspect the current website.
- Identify existing Slips functionality.
- Identify the Middle Calculator integration.
- Identify the database structures.
- Report files requiring modification.

After implementation:
- List all components created.
- List API routes.
- List database migrations.
- Show calculation methodology.
- Provide screenshots.
- Provide test results.
- Identify outstanding issues.
- Provide feature branch and pull request.

Do not deploy to production without approval.

FINAL REQUIREMENT:

Members must be able to add middles to Pending Slips first, then choose their own Standard Unit or Kelly percentage inside the Slips tab, review all calculations and explicitly approve their slips.

Kelly configuration and approval must remain under the member's control.

This is a paper/tracking system only. Do not connect to real-money sportsbook execution or place bets automatically.

### How to give these to Claude

I recommend sending them in this order:

First: Middling Hub

Task 1

Build the community, rankings, Boost Points and calculator integration.

Second: Kelly & Slips

Task 2

Build stake sizing, pending slips, Kelly options and approvals.

Third: Integration testing

Ask Claude to verify both features work together without duplicate components, database conflicts or changes to existing functionality.

Important: Have Claude finish and test Prompt 1 before starting Prompt 2. Both should remain on feature branches until you've reviewed the changes.

That gives Black Label AI two distinct systems that work together without confusing community posting permissions with a member's personal betting decisions.

