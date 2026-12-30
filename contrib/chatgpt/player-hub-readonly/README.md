# COURT KINGZ — Player Hub / Profile / Locker, read-only M1 review pack

This is a narrow replacement proposal. The earlier Fable staging notes refer to `feature/player-hub-readonly`, but no implementation or original code packet was recovered. The broader profile/shop/avatar specification is not this release. This contribution is **not** wired into production, and its separate PR must not be reported as a release.

## Surface
- Existing member **Settings → Player Hub** (paid member/admin only). No existing nav labels, game, auth, or member permissions change.
- Private self-profile: existing forum username and original account start date, if recorded. There is an initials badge, not a licensed/player avatar.
- Existing virtual Coins: balance, lifetime credits and spending from the existing read helpers, and up to eight recent transactions; respects existing Slip visibility and service availability. No claim, stake, payout or transaction change from the Hub.
- Trophy Room: verified Rocket Ladder accomplishments from the existing ledger; no progress, statistics or rewards inferred from LOLNBA.
- Locker: honest unconnected state, not an invented outfit or collection. No profile editing, public pages, cosmetics, avatars, shop, purchases, achievements writes or game hooks are included.

## Integration contract
1. Add `server.js` to the existing server scope, with `blaHubReadonly(m, user, admin, kv2, vis, url)` dispatched for exactly `player-hub` after the existing guest/community checks. Do not add the route to the community allowlist. It responds to GET only, rejects account selectors, uses only the authenticated identity, and returns only explicit display fields with the existing `no-store` header. It intentionally does not call `memberOf()`, as that can provision or migrate records on reads.
2. Add `client.js` to the existing member client bundle. Add a Player Hub entry to the existing paid Settings sub-view, with its Back to Settings behavior. Use `styles.css` scoped to `.ckph`. Preserve the existing compiled asset versioning and all previously referenced CSS.
3. `node contrib/chatgpt/player-hub-readonly/preview.mjs` copies the current app into a private temporary directory and applies count-checked integration anchors only there. Review its changes against the pack. For release an integrator must repeat anchors against current main and **separately** commit the integration. The pack contains no payment or storage migration.
4. `node --test contrib/chatgpt/player-hub-readonly/test.mjs` runs the applied preview against the real HTTP dispatcher with synthetic local accounts. Verify the existing site suite and Chromium at desktop/mobile. Before declaring live, verify the deployed SHA, paid member and guest/community browser behavior, and compare wallet values via the existing No Cash Value Coins display.

Inputs read: existing `K.member`, `K.profile`, `K.rocket` and the existing BLT config/account/transaction read helpers. No new persisted records, writes, identifiers in responses, or packages.
