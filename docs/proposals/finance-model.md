# COURT KINGZ — Finance Model Proposal

**Status:** Proposal only. No prices, plans, payments, Coin balances, rewards, settlement rules or member data changed.
**Purpose:** Establish a transparent operating model without treating virtual Coins as money or inventing business figures.

## 1. Non-negotiable boundaries

1. COURT KINGZ Coins are closed-loop play currency with no cash value. They cannot be bought, sold or withdrawn.
2. No real-money betting, deposits, cash-out, paid random packs or Coin purchase flow is proposed.
3. Subscription revenue, if modelled, is a separate business ledger sourced from verified membership billing records. It must never be mixed with Coins or Boost Points.
4. Boost Points remain a separate progression ledger. No forum post or artwork grants Coins, Boost Points, prizes or ranking credit.
5. This document proposes reporting and forecasting only. It does not authorise new Coin issuance, bonuses, payouts, staking rules, pricing, payment settings or ledger changes.
6. Do not include Grok crypto trading desk balances, member personal financial information, or any real-money sportsbook activity in the virtual economy model.

## 2. Separate the three accounting domains

| Domain | Authoritative source | Permitted model treatment | Prohibited treatment |
|---|---|---|---|
| Membership business | Verified Whop billing exports and actual operating invoices | Subscription revenue, refunds, processor fees, tax, operating costs and contribution margin | Guessing member counts, prices, churn or fees |
| COURT KINGZ Coins | Existing BLT account and append-only transaction ledger | Non-cash activity analytics: issuance, stakes, settlements, voids, balances and reconciliation | Revenue, cash liability, redemption value, purchase value or cash-out |
| Boost Points | Existing BP ledger | Separate progression analytics and award reconciliation | Combining with Coin balances or treating as money |

## 3. Business operating model

Use verified source data only. The model should have monthly periods and an AUD reporting view, with source currency and exchange rate recorded where the billing provider reports another currency.

Core formulas:
- Gross membership receipts = sum of successfully collected subscription charges in the period.
- Net membership receipts = gross receipts − refunds − chargebacks − processor fees.
- Tax provision = tax calculated from the actual tax treatment and invoices; do not assume GST treatment.
- Contribution margin = net membership receipts − directly attributable service costs.
- Operating result = contribution margin − shared operating costs.
- Cash runway = available business cash ÷ average monthly net cash burn; calculate only when actual cash and cost inputs are supplied.

No example prices, conversion rates, churn rates, member counts or costs are inserted. Forecasts must be labelled scenarios, not actual results.

## 4. Virtual Coin activity model (not financial revenue)

The Coin dashboard may report:
- Opening and closing virtual Coin balances.
- Gross virtual Coin grants by existing ledger transaction type.
- Stakes posted, wins returned, void returns, losses, reversals and authorised adjustments.
- Active Coin accounts, active players, average balance and balance distribution.
- Outstanding virtual balances and reconciliation exceptions.
- Settlement volume and duplicate-reference / idempotency exceptions.

Reconciliation must use the existing ledger's integer hundredths-of-a-Coin representation and immutable transaction references. A member's balance is read from the authoritative account record and reconciled to its transaction history; the model must not create or correct transactions.

Report all Coin values as **virtual Coins — no cash value**. Never use currency symbols, AUD equivalents, or a cash valuation for Coins.

## 5. Scenario framework

When source data is approved, provide three clearly labelled scenarios:
- **Base:** verified current active paid members and actual recent costs; no speculative feature conversion.
- **Downside:** lower renewals and higher observed costs, with assumptions explicitly entered and dated.
- **Upside:** only capacity-supported growth assumptions approved by Tiffany; no assumed revenue from Coin purchases, cash-out or paid chance mechanics.

Each assumption needs a source, owner, effective date and confidence label. Actuals and forecast values must be visually separated.

## 6. Controls and audit

- Read-only model; no write path to membership billing, member accounts, Coins, BP, slips, odds, settlements or admin settings.
- Keep source extracts access-restricted; aggregate member data and exclude personal identifiers.
- Show missing, stale or unreconciled data as **NEEDS REVIEW**, never as zero or a green status.
- Preserve raw source values and record any manual assumption with author, timestamp, reason and approval.
- No automated pricing, billing, Coin issuance, payout, adjustment or settlement actions.

## 7. Inputs required before numerical forecasts

- Whop billing export for a defined period, with refunds, chargebacks, fees and reported currency.
- Actual operating invoices and cost categories for the same period.
- Confirmed tax/accounting treatment from the business accountant.
- Approved reporting period and whether the primary view is monthly calendar or Whop billing cycle.
- Approved membership tiers/prices only if Tiffany wants scenario analysis of future pricing; this proposal does not change current plans or prices.

## 8. Decisions required from Tiffany

1. Confirm whether “finance model” means the **membership business operating forecast**, the **virtual Coin activity dashboard**, or both as separate reports. Recommendation: both, with strict separation.
2. Confirm the first reporting period and monthly calendar versus billing-cycle reporting.
3. Confirm whether the primary display currency is AUD only, with source currency retained for reconciliation.
4. Confirm whether any pricing scenario analysis is wanted. Current prices and plans remain untouched unless separately approved.

**No numerical forecast has been fabricated. No live code or financial setting has been changed.**
