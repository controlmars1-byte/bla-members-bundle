# One Admin — isolated integration package

**Approval:** Tiffany approved `docs/proposals/one-admin.md` at 00:11 on 9 Dec (recorded in `TEAM-NOTES.md`, 00:12 entry).

## Files
- `client.js`: `blaOneAdmin()`, a read-only Admin Overview shell and section navigation.
- `styles.css`: responsive COURT KINGZ admin shell styles.

## Integration
1. Import/append the component and styles using the existing compiled-asset workflow.
2. Show the Admin entry only when the authenticated `admin` flag is true.
3. Render `blaOneAdmin()` in the Admin tab.
4. Do not create new server routes: the component calls existing admin routes only:
   - `admin/members`
   - `admin/bot-inbox`
   - `admin/rocket`
   - `admin/edits`
   - `blt/admin`
   - `blt/admin/book`
   - `mh/admin/stats`
   - `mh/admin/config`
5. Keep every existing edit, settlement, verification and ledger action in its existing screen and server route. This component is a read-only navigation/overview layer; it does not write Coins, Boost Points, member data, settings or betting rules.
6. Bot dashboard sections are read-only/link-only. Do not import its browser-local what-if settings or merge its real-money records with COURT KINGZ Coins.

## Checks / limits
- All requested data routes were inspected on `main`; each is server-side admin-gated.
- Full app integration and browser regression must be run by Claude.
- No server business logic, authentication, member permissions, Coin ledger, BP ledger or live assets changed in this package.
