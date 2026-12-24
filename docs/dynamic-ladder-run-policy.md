# Dynamic Ladder run staging — production held

Owner now permits as many active virtual Ladder entries as the settled available
Play Coin balance allows, not a business limit of five. The existing 50 / 100 /
200 entry denominations remain unchanged. The interface displays 10 at a time;
cursor paging reads stable server-assigned positive ordinals and immutable run
IDs, not visual positions. No record is recycled by reusing a display number.

All new entry/rollover receipts come from the same native ledger and transaction.
The dynamic wrapper allocates the next ordinal under the wallet lock, binds
request identity and exact active run ID/slot/version, and stores a replay record
in the same transaction. Both mode retains separate Pro and Ladder debits; Pro
daily cap remains gross 10% of opening settled bankroll. A running stage uses
existing escrow without a second debit. Insufficient balance or rollback yields
no receipt, no new run, and no part of either debit.

Future-source switch is a separate no-debit CAS action. It cannot change an
already accepted pending leg or an ended run. A trusted source resolver must
verify self, Tiffany, currently eligible Top20 identity or the member's own
unaccepted review. A trusted run-selection resolver must bind future rollover
to that source and actual exact quote. Existing stage, escrow, settled history,
funded receipt, and prior price remain immutable. Fresh waiting entry can become
eligible for a new review but cannot inherit a stale/started pick. No generic
legacy follow endpoint is reused.

The dynamic functions are not mounted. Existing production legacy routes remain
held, as do complete provider identity/price verification, writer migration,
reconciled read models, actual cashout/completion release and user acceptance.
The earlier downloadable practice package represents only the earlier fixed-five
run fixture, not this revised unlimited-count contract.
