# Play Coin and Ladder release gate (staged, no production action)

Owner accepted the original private synthetic session (500 initial Coins,
100 entry debits to 400, synthetic HIT and MISS). The subsequent unlimited active
run scope, 10-item cursor and dedicated future-source switch need separate
end-to-end owner acceptance; prior acceptance does not prove actual production.

## Evidence required before any production cutover
1. Authorized raw current quote capture, provenance, current official exact game
   and player crosswalk, final stat source, and no stale/synthetic/future source
   values. Pair prices use a genuine independent combined offer bound to both
   exact selections, not multiplied display values. Kelly disabled if separately
   calibrated joint evidence cannot be verified.
2. Durable authenticated own-wallet/own-run projection and receipt APIs on the
   authoritative writer, including existing historical and free/paid boundaries;
   no request may fall back to old memory writer. The staged GET/POST contract
   is tested with native fixture sessions only; it is not mounted.
3. Inventory every writer and reader: welcome/setup/settings, manual tracker,
   Pro and admin, BLT timer/GET-triggered settlement, follow/start/swap/cashout
   and auto-copy/crowns, membership prefs/init, any topup marker. #551 profile starter/DP is a separate profile write and ckSaveUser updates native identity SQL; preserve random avatar and profile records exactly, and do not access or mutate identity credentials, session tables or permissions for Coin migration. Hold actual
   topup/redeemable-value paths including the separate protected marker
   whop/topup-payments; existing browser-synced ck_user_state/user-state keys
   are non-authoritative, must never supply balance/unit/run/receipt authority. Existing cached KV setJSON returns before
   persistence; do not confuse memory success with durable transaction receipt.
4. Rehearse read-only snapshot reconciliation with authorized disposable copy.
   Compare counts and exact protected-key hash, ledger chain, slip receipts,
   escrow entries and source-receipt identities plus prior unresolved disputes.
   Native legacy flush can requeue after denial; require zero dirty queue,
   no active flush, no scheduled retry or error, no stale memory owners,
   no active old process, all writer-gate coverage evidenced. Actual production
   counts are not yet provided. Separate owner-authoritative writer roles,
   deployment stops/drains and role/permission changes require explicit approval.
5. Rehearse settlement replay, loss, VOID, combined partial-void hold, rollover,
   Level10-only virtual escrow completion (no early cashout), swap and exact
   receipt; no actual wallet release path until complete. Document rollback after
   a committed write: quiesce, reconcile, keep durable history; not a blind
   rollback to old memory snapshots. Never delete accepted receipts or balances.
6. Fresh current-base hosted full checks, independent production-like disposable
   acceptance and exact owner-approved cutover. Rollout only the tested feature,
   preserve all live data, verify UI/health; if any gate fails, keep held.

No actual member, provider credential, role, route, payment or payout has changed.

## No-new-call source evidence option
The separate #502 source lane stages an internal (never public) ephemeral
raw-evidence getter from the already existing successful BDL hydration responses.
It requires complete active-player pagination and game responses, exact
source timestamps, selected raw offers, bounded memory, and invalidation on
authentication failure. The #513 no-network collector consumes that trusted
getter and existing official schedule/roster evidence; rejects missing raw
line/odds/type fields or unknown trade state. It makes no fetch calls itself.
No real current snapshot or genuine combined quote has been made available yet.

End-to-end native synthetic fixture: internal already-cached raw quote rows,
exact canonical official event/person IDs, independently supplied pair evidence
and native signed member session commit separate Pro and Ladder debits in a
single disposable PostgreSQL transaction. Missing combined offer and
mismatched combined price reject. Wrong final identity and partial VOID without
adjusted combined quote hold both settlements. Correct final synthetic evidence
credits Pro once and rolls only Ladder escrow, leaving the gross daily cap
unchanged. This is contract evidence, not a live quote or official result.
