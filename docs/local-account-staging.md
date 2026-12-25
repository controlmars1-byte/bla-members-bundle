# Non-Whop member account: private staging rehearsal
This preview is disabled by default. It does not change existing sign-in, create any
production accounts, grant a role, send email, set a password for anyone or fund a wallet.
Use a completely separate browser profile, test database and session secret. Never use
the owner's admin session or a production database. There are no paid operations in the preview UI.

1. For a private staging instance only, set its own SITE_ORIGIN and CK_LOCAL_ACCOUNTS=staging,
   with the normal server secrets and a disposable PostgreSQL DATABASE_URL. Do not change the
   Whop membership gate or test-user lists. Existing public production origins are refused.
   Run the existing server and open /local-account. Free users choose a username (3–12 letters,
   digits or underscores), a display name (spaces allowed) and their own password (12–200 chars).
   Names are case-insensitive for sign-in. No email or payment is required for the free reading area.
   Free identities use their own namespace and cookie. They cannot enter member, coin, or admin APIs.
2. For the individual complimentary membership only, verify the person's mailbox and their control
   of the signed-in local account out of band through a trusted channel. Do not accept a display
   name, a user-supplied role, an email match, or an arbitrary account ID as proof. Bind the grant
   to the immutable local account ID, not their name. Never commit personal addresses or tokens.
   The operator can use parameterized database tooling, in a transaction, on that staging database:
   UPDATE ck_local_preview_accounts SET lifetime=1, verified_email=$1
     WHERE id=$2 AND handle_key=$3 AND lifetime=0 RETURNING id;
   Check the returned ID and require exactly one row before committing. No browser/admin grant API
   is provided. A lifetime account has member access only. Keep a private record of the approved
   grant and who verified it. To revoke, update that exact ID to lifetime=0, verified_email=NULL.
3. The member signs out and back in with their own password. Their first coin amount is never
   preselected; the existing member welcome setup accepts a starting choice of 100–10,000 Play Coins.
   Subsequent free additions use the existing coin ledger and remaining room, including any open
   local Ladder entry. Ordinary free accounts never see the form. Do not put a yearly or admin
   flag on a lifetime account. Use the existing Profile picture upload for the actual approved
   Alien artwork once supplied; the source register has no finished Alien 51 image. Do not substitute.
4. A real user's account, a verification email or a hosted deployment requires a separate provisioning
   step; none is part of these tests. Free username-only accounts have no self-service recovery in
   this preview. Before public launch: review password recovery and device rate limiting, test
   the PostgreSQL workflow, verify staging/production isolation, then approve any real access grant.

Test: node --test tests/local-account-preview.test.mjs tests/user-accounts.test.mjs tests/whop-membership-gate.test.mjs tests/coin-start-rules.test.mjs
