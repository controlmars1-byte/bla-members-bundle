# COURT KINGZ — One Admin Screen Proposal

**Status:** Proposal only — no UI, backend, data, settings or permissions changed.  
**Owner:** Tiffany  
**Prepared from:** current members-site source on `main`, current NBA Prop Bot Dashboard source on `main`, and the 8 Dec 2026 team instruction.

## 1. Recommendation

Create one **Admin** area inside the existing COURT KINGZ members site. It must be visible only to authenticated administrators. The members site remains the single entry point for operational administration.

Bring across only the useful, safe administration and monitoring functions from the separate NBA Prop Bot Dashboard. Keep research, bankroll and betting analytics as read-only admin information; do not duplicate or move the underlying betting/research systems into the members app.

The dashboard must not become a new way to place bets, change betting rules, alter member balances casually, or modify the separate Grok trading desk.

**Important:** this is an information architecture proposal. Nothing in the REMOVE column is deleted by this document. No existing screen or route is to be removed until Tiffany or Claude explicitly approves the final design.

## 2. Current members-site admin inventory

The current members site exposes admin functions through several tabs and feature areas rather than one consolidated screen. The source confirms server-side admin checks on the admin endpoints.

| Existing area / function | Current purpose | Recommendation | Reason / handling |
|---|---|---|---|
| Publish a prop | Admin publishes a player-prop selection to members | KEEP | Core publishing action; place under Admin → Publishing. Preserve existing validation and publish flow. |
| All members | Lists member, join date, bankroll/unit, W/L, P&L and ROI | KEEP | Core member oversight; show only data required by admins and preserve existing access controls. |
| Edit bets / Bot record | Edit result, odds, stake and P&L, remove/restore bot records | KEEP, RESTRICT | Operational correction tool. Require reason, confirmation and audit entry for every change. Never silently rewrite original source records. |
| Site text | Edit announcement banner and greeting | KEEP | Useful content control; separate from financial or game controls. |
| Box visibility | Hide/show selected member-site boxes | KEEP | Useful layout control; group under Site & Display. |
| AI bet visibility | Hide/show an individual Tiffany_AI bet in the member view | KEEP, RESTRICT | Visibility only; must not change the underlying pick, odds, result or settlement. |
| Rocket Ladder win verification | Review settled member wins and verify/unverify qualifying wins | KEEP | Required operational check; preserve the existing rule that verification requires permanent storage and a settled win. |
| Coins administration | Enable/disable Coins, set starting balance, settle open slips, publish/close Tiffany_AI markets, record Tiffany_AI slips, manage member accounts, promotions/adjustments, freeze/reverse/void | KEEP, GROUP, RESTRICT | Core virtual-economy operations. Group by Markets, Accounts and Ledger. High-impact actions need explicit confirmation, reason and audit trail. No real-money or cash-out controls. |
| Middling Hub administration | Hub stats, posting eligibility mode, settle from NBA box scores, Boost Point administration and moderation/settlement actions | KEEP, GROUP | Core community operations; group under Middling Hub. Preserve existing settlement rules and audit. |
| Master Bot inbox | Read-only view of recent steam alerts for the Master Bot | MERGE | Put a compact alert feed/card in Admin Overview with a link to the existing feed. Do not turn alerts into automatic approvals or bets. |
| Admin audit history | Recent admin actions shown in the edit/admin response | KEEP | Make the audit trail a first-class Admin → Activity view; preserve append-only history. |

### Members-site technical observations

- The app already has distinct server routes for admin member listing, bot inbox, Rocket verification, bet/site-text editing, AI bet visibility, Coins administration and Middling Hub administration.
- Admin-only routes check the authenticated `admin` flag server-side. The consolidated UI must continue to rely on these server-side checks; hiding a button is not security.
- Coins use the existing ledger and account routes. Do not create a second wallet or ledger.
- Rocket verification can be paused when permanent storage is unavailable. Show the existing storage status; do not bypass it.
- Existing admin actions are spread across the publishing, member, edit, Rocket, Coins and Middling Hub surfaces. The proposal consolidates navigation, not business logic.

## 3. Current NBA Prop Bot Dashboard inventory

**Separate site:** `https://nba-prop-bot-dashboard.netlify.app`  
**Repository:** `controlmars1-byte/nba-prop-bot-dashboard`  
**Current implementation:** static React + TypeScript + Tailwind dashboard. The README says it has no backend and does not send data out of the browser. Settings and saved slips use browser localStorage. It is not currently a server-backed admin console.

| Current section / route | What it contains | Recommendation | Reason / handling |
|---|---|---|---|
| Overview (`/overview`) | Summary of money, exposure and live status | MERGE | Read-only summary cards in Admin Overview; do not duplicate or re-author the underlying ledger. |
| Live Alerts (`/alerts`) | Alerts logged by the bot | MERGE | Summary and recent alert feed in Admin Overview; link to full detail if needed. |
| Research Terminal (`/research`) | Stage 1–4 candidate-prop screening | KEEP AS READ-ONLY LINK / PANEL | Useful operational intelligence, but keep research logic and data pipeline in its own system. Do not copy calculations into the members app. |
| Approved Picks (`/approved`) | Locked selections and approved player lists | KEEP AS READ-ONLY LINK / PANEL | Useful visibility. Do not add an admin control that changes the approved selection rules. |
| Multi Builder (`/multi`) | Manual slip construction, odds, stake and rule warnings | REMOVE FROM ADMIN ACTIONS; LINK ONLY IF NEEDED | It is a manual betting tool, not an administrative control. It must not become a bet-placement surface in the members Admin area. |
| Bet Tracker (`/tracker`) | Bot, real and fun-test bet records | KEEP AS READ-ONLY REPORT | Useful reconciliation and history. Clearly separate real, paper and fun-test records; do not merge them into Coins or member ledgers. |
| Performance Analytics (`/performance`) | ROI, strike rate and drawdown from settled bets | MERGE | Summary KPIs and drill-down link in Admin Overview; preserve existing calculation/data source. |
| Bankroll & Units (`/bankroll`) | Career bankroll, current unit, open exposure and history | KEEP AS RESTRICTED READ-ONLY REPORT | Sensitive financial-operating information. Admin-only; do not expose to members or modify staking rules from this screen. |
| Settings (`/settings`) | Theme, details toggle, browser-local what-if bankroll/unit/limits, schedule notes and security notes | MERGE / REMOVE DUPLICATE CONTROLS | Keep display preferences local to the dashboard if the separate dashboard remains. Do not copy local what-if values into live member settings or authoritative betting rules. |
| Live Board (`/live`) | Live player props / stats board, including TV presentation | KEEP AS SEPARATE LIVE VIEW | Useful monitoring screen, but it is a live operations display, not an admin configuration panel. Link to it from Admin Overview. |
| Mobile Shell (`/m`) | Mobile-specific navigation and views | KEEP AS PRESENTATION MODE | Responsive UI shell, not a separate admin function. No need for a duplicate Admin-only mobile section. |
| TV mode (`/tv` or query mode) | TV/arena presentation of live board | KEEP AS PRESENTATION MODE | Presentation mode only; link to the existing dashboard when useful. |
| Retired routes (`/risk`, `/recommendations`, `/audit`, `/sources`) | App code redirects these old paths to Overview | REMOVE FROM INVENTORY (already retired) | README still lists these legacy sections, but current App.tsx marks them as removed routes. Do not rebuild them based on stale README text. |

### Bot-dashboard technical observations

- Current visible desktop navigation has nine active sections: Overview, Live Alerts, Research Terminal, Approved Picks, Multi Builder, Bet Tracker, Performance Analytics, Bankroll & Units and Settings. Live Board is a separate route; mobile and TV are presentation modes.
- The README's older section list still names Risk Controls, Grok Recommendations, Decision Audit and Data Sources, but current App.tsx routes those old pages to Overview. They should not be represented as currently available admin sections.
- Settings values are stored in browser localStorage and are described as what-if/reference values. They are not authoritative server-side rules.
- The dashboard's README documents a real-money career bankroll and separate paper/fun-test/rollover records. These datasets must remain distinct and access-restricted. Never import real-money ledger records into COURT KINGZ Coins.
- The site is a separate Netlify project. This proposal does not authorize changing its deployment, access controls, environment variables, or production URL.

## 4. Proposed single Admin area inside the members site

Add one **Admin** entry to the existing members-site navigation. It must be hidden from non-admins and protected by server-side authorization on every API action.

### Admin Overview

At the top, show concise status cards:
- Member count and new members.
- Pending Middling Hub moderation/settlement items.
- Rocket Ladder wins awaiting verification.
- Coins system status, open slips and settlement status.
- Active Tiffany_AI markets.
- Recent Master Bot alerts.
- Latest admin actions.

Cards are links to their relevant admin sections. No card itself should change data.

### Proposed Admin sections

1. **Overview** — status cards and recent audit activity.
2. **Publishing** — publish player props; show current published/approved state.
3. **Members** — member list, account status and relevant performance summary. No password, OAuth token or private credential display.
4. **Middling Hub** — hub statistics, posting mode, pending settlement/moderation, verified result actions and Boost Point adjustments.
5. **Rocket Ladder** — settled winning slips awaiting verification, verification history and permanent-storage status.
6. **Coins & Tiffany_AI** — Coins configuration, Tiffany_AI market publishing/closing, settlement, AI slips, member account management, ledger adjustments and reversals. Split into clearly labelled subsections.
7. **Bot & Research** — read-only Research Terminal, Approved Picks, recent alerts, Bet Tracker and performance summaries. Link out to the separate dashboard for full reports where the members app does not have a safe, verified data feed.
8. **Bankroll & Risk** — read-only summary of bankroll, units, open exposure and risk status. No editable staking/risk controls in this consolidation proposal.
9. **Site & Display** — site announcement/greeting and box visibility toggles.
10. **Activity & Audit** — searchable admin action history, actor, time, target, reason and outcome.

The separate live board and TV mode remain links under Bot & Research rather than becoming configuration tabs.

## 5. Suggested screen layout

**Desktop**
- Left Admin navigation with the 10 sections above.
- Main content area with a compact title, environment/status indicator and section content.
- High-impact controls visually separated from read-only information.
- Sticky warning banner for storage or feed failures.

**Mobile**
- Admin landing page with stacked status cards.
- Compact section selector.
- Tables become member/record cards.
- Destructive or financial-impacting actions require a second confirmation step and a reason.

**Visual rules**
- Reuse COURT KINGZ member-site design tokens and components.
- Clearly distinguish read-only information from controls.
- Use green for verified/success, amber for pending/warnings, red for destructive or failed states.
- Display all timestamps in Australia/Melbourne.
- Never hide a failed data feed behind a zero value or empty success state.

## 6. Safety, permissions and audit requirements

- Every admin API route must verify the authenticated admin role server-side.
- Do not add client-only access control as a substitute for server checks.
- Require explicit confirmation and a reason for member account changes, Coin adjustments/reversals/freezes, market closure, settlement reruns, Rocket verification changes, bot record edits and member content changes.
- Keep an immutable audit entry with actor, timestamp, action, target, reason and outcome.
- Use existing ledger, settlement, verification and audit helpers. Do not create parallel implementations.
- Read-only Bot Dashboard data must be labelled with its source and last-updated time.
- Missing or stale telemetry must display NEEDS MORE INFORMATION / NO-GO, never inferred values.
- Do not add bet placement, bookmaker credentials, payment settings, cash-out, real-money execution or automatic betting.
- Do not change betting maths, player research, odds, selections, staking, bankroll, risk rules, member balances, permissions or login/OAuth as part of consolidation.
- The separate Grok trading desk is explicitly out of scope.

## 7. Migration approach — only after approval

1. Confirm the final KEEP / MERGE / REMOVE decisions with Tiffany.
2. Map the current members-site admin routes and components to the proposed sections.
3. Build the Admin shell as an isolated contribution/PR.
4. Move navigation and presentation only; retain the existing route handlers and business logic.
5. Add read-only Bot Dashboard panels only where a supported, authenticated and auditable data path exists. Otherwise provide a clearly labelled link to the separate dashboard.
6. Test admin and non-admin access, all existing actions, audit records, mobile layout and regression suites.
7. Keep old admin entry points available during a verification period.
8. Remove duplicate navigation only after Tiffany or Claude confirms the new Admin area fully covers it.
9. Deploy only through Claude's normal approval process.

## 8. Decisions required before implementation

- Confirm whether the separate NBA Prop Bot Dashboard should remain a separate admin-only tool with links from the members-site Admin area, or whether selected read-only reports should be copied into the Admin Overview.
- Confirm whether all 10 proposed sections are wanted, or whether any should be combined further.
- Confirm the level of access to real-money bankroll and performance reports inside the members-site Admin area. Recommendation: administrator-only, read-only, and never visible to ordinary members.

**No changes have been made to either live site as part of this proposal.**
