# Four-tier checkout cutover (review only)
This change is not activated by default. To exercise the new mode on an isolated preview,
set CK_WHOP_TIER_MODE=four. No production configuration, Whop permissions, charges, customer
accounts, or credentials are changed here. All four plan/product mappings are immutable
in whop-four-tiers.mjs; the old monthly, season and trial URLs cannot override them in new mode.

The signed Whop OAuth callback (existing state, PKCE and fresh code exchange) requires a
verified email and actual Whop user ID. Membership checks query current membership records
for that user and exact new business + plan, then require exact product and active product
access. This includes reevaluation of existing sessions, not simply a signed "member" role.
Unknown/failed queries deny access. A trial may never extend past 30 days from its creation;
if it also independently holds Free Stats, expiry downgrades it to that tier; otherwise it
signs out. The free identity can read player stats and headshots only. The locked badge is
presentation, not the permission boundary. Old purchase/coin-checkout configuration is
not enabled in new mode. Whop owns actual plan charging/renewal settings.

Review gates:
- Owner must verify the new business has correct app/client authorization, callback URL,
  API key scope, and actual membership/userinfo response schema (verified email, membership
  user/company, plan, product, creation and renewal/expiry fields). Do not reuse an app or
  API credential from the old business unless Whop explicitly verifies its permission.
  No secret values in the PR. A missing or unexpected field fails closed.
- Confirm no-card/no-auto-renew trial and one-time lifetime settings in Whop. Do not initiate
  test checkout with real payment or grant test access to an actual user.
- Review reauthentication/migration of old members, whose old-business cached grants are
  deliberately not trusted in the new mode; approved existing admin/test identities remain
  separate. Public/guest sensitive API routes are restricted in the new mode. Confirm a
  safe migration and acceptable API performance before activating. Keep production unchanged
  until security and owner review.
- New views are interim, no landing-artwork redesign. Old /membership/checkout/season
  and /trial-24h routes redirect to lifetime and 30-day trial in new mode.
- GA4 is separate; only after analytics consent and authoritative creation should sign_up
  be emitted. No personal identifiers or tokens. No analytics changes here.

Tests: node --test tests/whop-four-tiers.test.mjs tests/paid-membership.test.mjs tests/whop-signin.test.mjs

Update: New-tier guest homepage Join goes to /signup; modal pay links and old plan aliases map
to the current intended plans. Public signup AI prompt and setup section are removed; first-time
verified trial/paid members get an optional two-step review-only prompt + server-authorized Coin
setup at /member-welcome. A free identity never receives that modal or any wallet access.
Lifetime Free Stats Account can read aggregate Top 20 Ladder hit rates and AI ladder hit rate only.
Its optional generic in-app notification subscription is a single separate record with a server cap,
no picks or data about the underlying update. No actual email or external transmission occurs.
The selected account ID and exact Whop membership/plan ID are saved as identity provenance, not
cached authorization; recheck fresh plan records on every session validation.

Current documented Whop API contract (2026-12-23): GET /api/v1/memberships
with account_id, user_id, variant_id (plan_ tag) and product_id; use the
member:basic:read permission. Require the returned account.id, user_id,
variant_id, product_id and mem_ identity; enforce current_period_end and
expires_at. Any conflicting legacy fields deny. See
https://docs.whop.com/api-reference/memberships/list-memberships .
OAuth requires app registration under the intended new business, exact
redirect URL and openid profile email scopes:
https://docs.whop.com/developer/guides/oauth .
Privately configure WHOP_CLIENT_ID, WHOP_CLIENT_SECRET if issued, WHOP_API_KEY,
and WHOP_REDIRECT_URI=https://court-kingz.com/auth/callback on the intended
staging service. Preserve SESSION_SECRET and admin controls. Never expose
or paste any secret. Verify the separate product check-access endpoint
with the scoped key; do not grant access if it is unavailable. The new
business currently has no registered/authorized apps according to the
owner's browser check, so live credentials and callback are unverified.

## Integrated release checklist (owner-controlled)
- Whop app app_FQxg3zsqtfXtt8 created under biz_4eXi39tBpy1nVH with member:basic:read and
  callback https://court-kingz.com/auth/callback saved. Owner maintains control of secrets.
- Render production is bla-members-backup, ID srv-dcafpdt9el5s73992lh0, environment settings:
  https://dashboard.render.com/web/srv-dcafpdt9el5s73992lh0/env . Do not edit production during
  the rehearsal; choose an approved isolated preview with separate database, origin and session secret.
- Register that private preview's exact https callback URI in the Whop app; obtain the app
  credentials and business-scoped read key privately. Configure on the preview:
  WHOP_CLIENT_ID=app_FQxg3zsqtfXtt8, WHOP_CLIENT_SECRET (if the app issues it),
  WHOP_API_KEY (read scope member:basic:read and product access verification),
  WHOP_REDIRECT_URI=<private preview origin>/auth/callback, SITE_ORIGIN=<private preview origin>,
  SESSION_SECRET=<new isolated secret>, CK_WHOP_TIER_MODE=four. Do not expose values or use
  production DB/session secret. CK_WHOP_CHECKOUTS_APPROVED stays unset/off so all checkout
  routes hold; no charge. Whop sandbox membership fixtures or owner-consented test identities
  only. Credential/service costs require separate approval.
- Use /sign-in on preview; owner completes Whop sign-in privately. Check valid state/PKCE,
  verified email, read-only membership/variant + product access, role, free-page restrictions,
  trial expiry, overlapping entitlements & one-time lifetime behavior. No real payment.
  Verify the final merged base and CI. Verify old-account migration/rollback, admin access and
  session isolation. Do not change production membership or publish listings before approval.
- Only after private verification and explicit later approval of exact release + env changes:
  deploy the reviewed commit; configure the production app ID, secret/read key, registered
  production callback, and CK_WHOP_TIER_MODE=four; preserve current production SESSION_SECRET,
  admin identity, site origin and database. Keep CK_WHOP_CHECKOUTS_APPROVED off, verify production
  auth/roles with an approved owner-controlled test identity, then obtain separate approval
  before opening sales (CK_WHOP_CHECKOUTS_APPROVED=on). All four verified routes open only then.
- Earlier optional Free Stats notification is explicitly removed, including the server route.
  Free Stats read-only page has no Coins, paid navigation, notification preferences or copy.

## Latest scope correction — archived free account; one trial per identity
The Free Stats product was archived (0 users, owner verified); earlier offer, login
fallback, aggregate and alerts are superseded. Keep historical/source records, no deletion.
Only 30-day no-card/no-renewal trial, monthly and lifetime are public offers. After trial
expiry no free entitlement is granted. A valid paid entitlement independently takes precedence.

Trial access requires a complete historical Whop list including all statuses, exact business,
variant, product, verified user and membership ID. The earliest membership is recorded before
access and never overwritten. A unique verified Whop ID, normalized-email hash and first membership
ID are stored in a separate durable PostgreSQL table, so replacement/deletion of provider rows
cannot reset a locally observed trial. Incomplete history or failed storage/query denies trial.
The approved private loopback preview may use a separate persistent CK_TRIAL_HISTORY_SQLITE
file; no production memory fallback. Before activation verify provider controls independently
prevent repeated trial redemption and that the historical list is complete. If provider cannot
supply history for prior never-observed/deleted memberships, hold activation until resolved.
No pricing discounts, rewards or new paid services in this change.
