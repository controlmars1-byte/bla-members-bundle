# Central virtual coin system — stage zero shadow contract
No production route, storage, balance, permissions, or Ladder engine change. Coins are play-only, cannot redeem or transfer. Existing balances and 150-coin entries remain unchanged.

## Current source audit
- The unified slip (site/court-kings/slip-drawer.js) reports success for Pro-only without a write; Both calls only ladder/personal. Never interpret that receipt as Pro persistence.
- server.mjs props/picks stores outcome, units, pct, createdAt and settledAt, but no immutable stake snapshot or verified quote. Missing odds default to 1.91. Legacy rows without verified evidence remain unknown; do not reconstruct from the current unit value or treat fallback odds as verified. props-picks.js similarly substitutes odds in net units.
- Production routes and UI remain unchanged until ownership and admission contracts are approved; do not attach a Pro write to the shared slip's Both branch until a transactional allocation contract exists.

## Safe next implementation order
1. Read-only shadow reconciliation: compare canonical verified wallet, existing entry records, ownership, quotes/event IDs, and settled results. Report null where no audit evidence; no production backfill. The new pure contract is a deterministic proof only; it checks integer-hundredth balanced postings and rejects duplicate/malformed posting IDs when reconciling.
2. Choose atomic storage and transaction boundaries before admitting entries. Lock wallet plus slots, version and compare-and-swap; record immutable quote/source/time/event/tipoff, unit basis, pct, units, stake and odds. Unique idempotency key on accepted slip and allocation (slip/type/slot). Distinguish Pro from Ladder; Both may only commit atomically when both destinations are implemented; never report a partial success. Return durable receipt; replay returns exact prior receipt.
3. Reserve available → dedicated allocation escrow then settle verified official event result exactly once with keyed version. Pre-tip cancellation releases reservation only with verified tipoff and freshness. Corrections require explicit reversal plus replacement; old result remains auditable. No manual result should count as independently verified. Keep old records read-only. Validate insufficient available, multiple open entries, stale quotes, duplicates, push, void, reversal, timezone, concurrent requests and failures.
4. Read projections: Wallet & Performance, upcoming units/stake snapshots, Monday weekly P&L, daily/weekly/monthly/quarterly/yearly account history, lifetime personal and AI hit rates independently, growth graph, open exposure, recent net units/ROI. Null when no reliable stake/outcome; no fallback prices. Remove redundant panels only after visual acceptance.
5. Separate staged migration and reconciliation, then a rollback-capable controlled release. No deployment from this contract.

## Decisions not yet approved
- precise cap above 10,000; whether unit basis is available + reserved excluding Ladder escrow or another canonical current bankroll
- single global versus separate Ladder escrow/account allocations; treatment of follower copies, refunds and owned-only leaderboard completions
- refill policy, simulated-dollar display ratio, week boundary timezone; event/quote freshness policy
- whether legacy manual outcomes count in personal hits vs verified-only reporting
