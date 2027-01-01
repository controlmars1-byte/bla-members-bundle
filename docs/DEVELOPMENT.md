# COURT KINGZ members site — team handover (Fable 5.2 specifications, DeepCode implementation and release)

Last updated: 26 Dec 2026 (Player Scout Card popup on landing and leaderboard). Keep this file current: update it in the same PR as your change.

## Player Scout Card popup — 26 Dec 2026

- Landing **Top 5 Leaderboards** rows and `/leaderboard` ranks are clickable. Each player opens a **Player Scout Card** with rank, ladder tier, win rate, W–L, ROI, net profit, last 5 HIT/MISS picks, favorite markets, betting style, risk tag, and a scout take.
- Demo / preview names, including `DunkMaster_99`, `CurryCooks`, `BallerPro_23`, `CourtGeneral`, and `HoopsKing_06`, show a **Sample Profile** pill. Demo cards use only the published preview row plus the labeled sample notes; they do not call the follow API.
- Live member cards load `GET /api/public/follow-card`. Limited history stays blank or marked limited — live cards do not invent ROI, markets, or last-5 results. Signed-in Follow uses the existing `/api/ladder/follow` API. Copy, Swap, and notify buttons stay independent of the scout card.
- Shared UI lives in `site/gemini/player-scout-card.js` and `site/gemini/player-scout-card.css`. Close with the X button, backdrop click, or Escape.

Last updated: 1 Jan 2027 (private unplayed-picks export). Keep this file current: update it in the same PR as your change.

## Private unplayed-picks export — 1 Jan 2027

- `GET /api/export/picks` returns today's and upcoming unplayed King and Queen picks. It reuses the signed-in member slate (`ckMemberKingSlate`, `kingPropRows`, the v2 follow-up filter), Queen selection (`queenPicks`), and saved pending week results. Finals are left out.
- The route accepts either `Authorization: Bearer <key>` compared in constant time with `EXPORT_API_KEY`, or `X-Export-Timestamp` (unix ms) plus `X-Export-Signature` (base64 Ed25519 signature over `${timestamp}\nGET\n/api/export/picks`) verified against `EXPORT_VERIFY_KEY`. `EXPORT_VERIFY_KEY` is an Ed25519 public key in SPKI PEM or base64. Timestamps more than 5 minutes off are rejected. Missing or wrong auth returns 401. There is no CORS. Light rate limiting still returns 429. Existing dashboard views, UI, and other endpoints are unchanged.
- Set `EXPORT_API_KEY` and/or `EXPORT_VERIFY_KEY` on the Court Kingz Render web service (`bla-members-backup`) before callers can read the feed. Never commit `EXPORT_API_KEY`.

Last updated: 31 Dec 2026 (Playbook Today NBA stats, portraits and props feeds). Keep this file current: update it in the same PR as your change.

## Playbook Today NBA feeds — 31 Dec 2026

- Playbook Today (`https://playbook-today.webflow.io`, `https://playbooktoday.app`) can read public NBA player stats, portraits and props/lines from `GET /api/playbook/nba/players`, `GET /api/playbook/nba/props` and `GET /api/playbook/nba/portraits`. CORS matches the guest scorecard allowlist. Cookies are ignored.
- Court Kingz results and the Queen Alt scorecard stay off these feeds. Those are single-leg Court Kingz records; Playbook Today will keep its own two-leg results later.
- Drop-in Webflow snippet: `/embeds/playbook-nba.js`. Shapes are in `docs/playbook-nba.md`. Rank table, results, receipt ledger, member records, and the Pro layout are unchanged.

Last updated: 30 Dec 2026 (Challenge Center Top 10 preview removed). Keep this file current: update it in the same PR as your change.

## Challenge Center Top 10 preview removed — 30 Dec 2026

- `/challenge-center` no longer shows the **Top 10 preview** block: heading, Ladder Challenge / Professional Bettors tabs, compact rows with Copy / Swap / bell, or **View Full Leaderboard**.
- The Level summary and numbered basketballs now sit above the visible chat: above `.lc-chat` when that live chat is showing in the arena on a phone, otherwise above the Live Ladder Room dock. Settled progress, Pending, Climb The Ladder, and Copy AI stay. There is no empty card between 10 Level Games and Settled progress. `/leaderboard` still has the full boards and Copy / Swap. Bot and Landing keep their compact previews.
- Play Coins stay play-only. Rank table, results, receipt ledger, member records, and the Pro layout are unchanged.

Last updated: 20 Dec 2026 (Audit: Middling Hub admin stats GET-only, unused foundation nav CSS removed). Keep this file current: update it in the same PR as your change.

## Codebase audit cleanup — 20 Dec 2026

- `GET /api/mh/admin/stats` stays admin-only. `POST` and `PUT` now return `405 GET only` instead of the stats payload. `GET`/`PUT /api/mh/admin/config` are unchanged.
- Removed unused `site/foundations/entry-nav.css`. No HTML, script, test, CI, or server route referenced that file. Days 1–4 HIT Rocket Ladder legs, Whop sign-in, and live pages are unchanged.
- CI now runs Node checks on pushes to `main`, and the duplicate TV tracker browser step is gone.

Last updated: 26 Dec 2026 (Settings: Add to bankroll, Saved Setup, and AI Mode). Keep this file current: update it in the same PR as your change.

## Settings: Add to bankroll, Saved Setup, and AI Mode — 26 Dec 2026

- Settings > My Coins no longer shows the **Add to bankroll** box, its copy, the **How many Coins?** field, or the add button.
- The starting-Coins line under **You started with** uses the existing **CK Matchup Plain** graffiti font in glowing green. The wording is unchanged.
- The **Saved Setup — AI prompt and Play Coins** card is gone from Settings. The post-sign-in setup overlay and `POST /api/account/welcome-setup` stay in place. Saved username, prompt, Coins, and bankroll % still appear on Profile and the AI hub.
- Settings **AI Mode** is one ON/OFF button. The heading is **AI Autopilot**. Turning it on saves `tiffany-picks` in the member notification prefs. Each new Tiffany_ai pick then lands in the notification bell with the pick title, summary, and a link so an AI can check the ping and prepare the Play Coins bet slip. Off stops those pings. The note still says Play Coins only and that Court Kingz never places a real bet.
- Balance, In play, You started with, Change Password, and the rest of Settings stay in place.
- Profile still has its Add Coin card. `POST /api/account/coin-add` and admin `POST /api/blt/admin/adjust` stay on the server.
- Play Coins stay play-only. Rank table, results, receipt ledger, member records, and the Pro layout are unchanged.

Last updated: 26 Dec 2026 (Challenge Center combined ladder and Top 10 preview). Keep this file current: update it in the same PR as your change.

## Challenge Center combined ladder and Top 10 preview — 26 Dec 2026

- `/challenge-center` puts the active ladder summary and the compact leaderboard in **one box** directly under the 3D court.
- The **Swap this ladder to** dropdown is gone from that summary. Members swap from the leaderboard row **Swap** buttons.
- The compact preview shows the **first 10** Ladder Challenge and Professional Bettors rows. The heading reads `Top 10 preview`. **View Full Leaderboard** stays.
- **Settled progress**, **Pending**, **Active Climbers · Levels 7–10**, and **Top 10 All-Time Finishers** stay in place. Landing `/` and `/bot` keep their compact **Top 5** previews. `/leaderboard` stays the full page.
- The Day 7 reference detail card is a collapsed **More info** dropdown. All published legs, scores, links, and disclaimers stay inside it.
- Compact preview row controls (**Copying**, **Swap**, and the bell) use the graffiti text font and stay in visible boxes on a 390px phone. The bell icon is gold on its own bordered pill.
- The preview tabs use graffiti text: **Ladder Challenge** glows green and **Professional Bettors** glows blue, with a clear active highlight.
- Play Coins stay play-only. AI Tiffany's official Rocket Ladder, completed legs, past results, receipt ledger, member records, the locked rank table, and the Pro layout stay unchanged.

Last updated: 25 Dec 2026 (Email-only /join with inbox verification). Keep this file current: update it in the same PR as your change.

## Email-only free sign-up on /join — 25 Dec 2026

- `/join` asks for an email only. There is no password field. After the math + honeypot bot check, the site emails a one-time 6-digit code and a magic link. The free account is created only after that inbox check.
- Delivery reuses the existing auth mail transport: Cloudflare Email Sending (`CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_EMAIL_API_TOKEN`), then `CLOUDFLARE_EMAIL_WEBHOOK_URL`, then Resend (`RESEND_API_KEY`, optional `RESEND_API_URL`). From address stays `PASSWORD_RESET_FROM_EMAIL` (default `COURT KINGZ <noreply@court-kingz.com>`). If no transport is configured, `/join` does not create the account.
- One free month per email, the bot check, **Stay signed in**, and Play Coins-only copy stay in place. Existing password sign-in and Whop sign-in are unchanged. Members who joined with email only can request another code on `/join`.
- `/join` keeps the **Forgot password?** link and the already-registered recovery block from the password-reset flow, so an existing password account can reset or sign in.
- Each math-check ticket now includes a nonce, so two people who get the same sum in the same second cannot cancel each other's correct answer.

Last updated: 25 Dec 2026 (transparent post-sign-in setup overlay). Keep this file current: update it in the same PR as your change.

## Transparent post-sign-in setup overlay — 25 Dec 2026

- After a member signs in, Props shows one frosted-glass setup overlay until the account save is complete. It asks for username, a personal AI prompt, starting Play Coins bankroll, and a 1–5% bankroll allocation.
- The overlay saves through `POST /api/account/welcome-setup` and `PUT /api/account/stake-cap`. Saved values appear on Profile, Settings, and the AI hub. Play Coins only, no cash value.
- The older first-run profile-setup modal stays in the repo for locked identity fields, and it does not open while welcome setup is still pending, so members do not get two stacked modals.
- Rank table, past results, receipt ledger, and Pro layout stay unchanged.

Last updated: 25 Dec 2026 (Red and black COURT KINGZ landing page). Keep this file current: update it in the same PR as your change.

## Red and black COURT KINGZ landing page — 25 Dec 2026

- Guests now get the red and black COURT KINGZ landing page at `/`, `/home`, and `/landing`. Signed-in members still go to `/dashboard`.
- The previous short home page moved to `/signup`. That page now carries the live plans: **Start free, no card** → `/join`, Monthly and Lifetime **Pay on Whop** checkout links.
- Main landing CTAs go to `/signup`. The free CTA goes to `/join`. **Sign in** stays `/sign-in`.
- Landing art is the finished Gemini red-and-black `.webp` set under `site/assets/landing-redblack/`. CTA labels, box titles, and the live Top 20 are real HTML over the empty backplate and hero plates.
- Play Coins stay play-only. Rank table, results, receipt ledger, member records, Pro layout, and `/sign-in` are unchanged.

Last updated: 25 Dec 2026 (Bankroll % on Profile, Settings redo, Info page). Keep this file current: update it in the same PR as your change.

## Bankroll %, Settings redo, and Info page — 25 Dec 2026

- The play-Coin **bankroll %** (1–5% unit size) now lives on `/profile`. It still loads and saves through `GET`/`PUT /api/account/stake-cap`. Settings no longer shows Max Stake % of Port.
- `/settings` is a shorter account page: My Coins, password, TV pairing, and links to Profile and Info. The duplicate DP editor and the Info dump are gone from Settings.
- `/info` is the member Info page. It keeps the Ladder Challenge, Props & Signals, and Signal Results tabs, including `#signal-results-info`. Old `/settings#signal-results-info` links redirect to `/info`. Top Prop Results now opens Info for grading details.
- Play Coins stay play-only. Rank table, results, receipt ledger, member records, and the Pro layout are unchanged.

Last updated: 20 Dec 2026 (TV Mode phone remote 3D UI and live Arena/Pro/Glass sync). Keep this file current: update it in the same PR as your change.

## TV Mode phone remote 3D UI — 20 Dec 2026

- `/tv-connect` is a Court Kingz 3D phone remote. The top **Watch** box opens Prime Video, Kayo Sports, and NBA League Pass on the phone and still sends the matching stream command to the paired TV.
- Unpaired pairing is a compact code field and **Connect** button. Descriptive helper paragraphs are removed from the phone remote.
- Remote keys are centered, raised 3D controls with press-down feedback. Arena, Pro, and Glass restyle the remote chassis.
- TV Mode publishes `style` / view / size through `POST /api/tv-pairing/tv-sync` when those values change on the TV. The phone applies the matching 3D theme from `phone-state` polling and the `/api/tv-pairing/phone-socket` push, including the first paired load.
- Pairing, phone-only Disconnect, Views 1–6, size, Refresh, Fullscreen, Exit TV Mode, sleep timer, HIT Sound, and Quick-slip stay in place. The View 2 Ladder Split watch box from main and AI Tiffany Days 1–4 HIT legs stay unchanged.


Last updated: 20 Dec 2026 (TV Mode View 2 Ladder Split watch box). Keep this file current: update it in the same PR as your change.

## TV Mode View 2 Ladder Split watch box — 20 Dec 2026

- View 2 (`/live?tv=1&layout=2`) keeps the side-by-side Ladder Split: live game / watch pane on the left, Rocket Ladder Challenge on the right.
- The left **No bets tracked / Top players** fallback is removed in View 2 only. That space now mounts the same `blaTvBox` watch screen used by View 1 and Multi: NBA League Pass, NBA Tap to Watch, Prime Video, and Kayo Sports open in a companion window; YouTube links can play in the box.
- View 2 CSS keeps the split inside the 16:9 TV frame at 1920×1080 and 1280×720, with the watch box filling the left pane and the ladder panel scrolling internally instead of clipping.
- Views 1 and 3–6, Days 1–4 HIT Rocket Ladder legs, pairing, and the phone remote stay unchanged.


Last updated: 20 Dec 2026 (Challenge Center compact leaderboards show Top 15). Keep this file current: update it in the same PR as your change.

## Challenge Center Top 15 preview — 20 Dec 2026

- `/challenge-center` compact Rocket Ladder and Professional Bettors leaderboard previews show **Top 15** rows. The heading reads `Top 15 preview`.
- Landing `/` and `/bot` keep their compact **Top 5** previews. `/leaderboard` stays the full scrollable page.
- AI Tiffany Days 1–4 HIT legs, the signed-in Challenge Center coin balance from the account bankroll, Whop sign-in, TV Mode pairing, and nav stay unchanged.


Last updated: 20 Dec 2026 (TV Mode phone remote, View 2 Ladder Split, auto-confirm pairing). Keep this file current: update it in the same PR as your change.

## TV Mode Pair a phone and Phone Remote — 20 Dec 2026

- Signed-in members open TV Mode at `/live?tv=1`. Signed-out visitors still get `302` to `/sign-in`. There is no signed-out `/test-login` page.
- **Pair a phone** sits in the existing TV Mode prop-list section. It shows an eight-digit code and QR for `/tv-connect`. The phone page is a public shell; pairing APIs still require the same paid member session.
- After the signed-in phone submits the TV code, the server auto-confirms the same-member pairing. The TV does not show a **Confirm phone** second press.
- Once paired, the entire TV pairing box hides. Disconnect happens only from `/tv-connect`. After a phone disconnect, the TV pairing box returns. The paired cookie and room stay in place across reloads until that disconnect.
- TV Mode views are numbered **1 Slip, 2 Ladder, 3 Grid, 4 Focus, 5 Split, 6 Multi**. View 2 is the Ladder Split: live game box beside the Rocket Ladder Challenge panel.
- After pairing, `/tv-connect` shows a Phone Remote for views 1–6, Small/Medium/Large, Refresh, Fullscreen, Exit TV Mode, NBA League Pass / Prime Video (companion window, box scores stay on the TV), Arena/Pro/Glass, sleep timer, HIT sound, and Quick-slip. Official streams are not embedded in cross-origin iframes. Remote fullscreen is best-effort and falls back to a TV fill layout when the browser blocks `requestFullscreen()`.
- Pairing is enabled when `CK_TV_PAIRING` is unset or any value other than `0`. Set `CK_TV_PAIRING=0` to hide Pair a phone and return `404` for `/tv-connect`. Existing `SITE_ORIGIN` stays the advertised QR origin.
- Runtime packages `qrcode` and `ws` are vendored under `node_modules` because the Render build command is `echo prebuilt` and does not run `npm install`.
- Whop sign-in, Days 1–4 HIT Rocket Ladder legs, Challenge Center, Leaderboard, and Settings stay unchanged.

Last updated: 20 Dec 2026 (Challenge Center total coins follow the signed-in account bankroll). Keep this file current: update it in the same PR as your change.

## Challenge Center total coins — 20 Dec 2026

- The Rocket Ladder / Challenge Center header total-coins pill reads the signed-in member’s current account bankroll from `GET /api/ladder/personal` (`bankroll`). A new member who starts with the default 500 coins sees `500.00` coins.
- The previous hardcoded `7,220.00` / `balance = 7220` display is gone. Signed-out visitors do not see that figure as their balance; the pill stays hidden and the readout falls back to `Sign in`.
- Live refresh reloads the same bankroll, so a later settings or settled-bet change updates the pill. Personal ladder stakes of 50 / 100 / 150 stay separate from this account total.
- AI Tiffany Days 1–4 HIT legs, Whop sign-in, TV Mode pairing, nav, and leaderboards stay unchanged.

Last updated: 20 Dec 2026 (Tiffany AI bet alerts: JSON endpoint, nav bell, Grok Bot 2-hour prompt). Keep this file current: update it in the same PR as your change.

## Tiffany AI bet alerts — 20 Dec 2026

- `GET /api/tiffany-ai/alerts` returns cache-busted JSON (`Cache-Control: no-store`) from live AI Tiffany data: `alertId`, `updatedAt`, `ladderChallenge`, `unitValuePro`, `activeCount`, and `message`.
- `alertId` is a deterministic SHA-256 key of the current active Ladder Challenge bet plus Unit Value Professional bet, so a polling bot can tell when a new leg is posted. `updatedAt` stays stable until that `alertId` changes.
- The current published Ladder Challenge wait is Day 5 Dyson Daniels 8+ Rebounds at 1.56. Unit Value Professional stays `null` until Tiffany publishes that card. Missing fields stay `null`; picks, odds, units, and bookmakers are never invented.
- A compact alert bell sits in the shared top nav. It lights a badge when `alertId` is newer than the last-seen id in `localStorage`. The panel shows the active Ladder Challenge and Unit Value Professional bets, Mark as read / Dismiss, and a collapsible **Auto-Check with Grok Bot (Every 2 Hours)** card with a one-click Copy prompt for `https://court-kingz.com/api/tiffany-ai/alerts`.
- `/bot` also shows a dismissible banner for the same unread alert. Existing Bot, Hub, sticky nav, Whop sign-in, Days 1–4 HIT Rocket Ladder legs, and mobile overflow fixes stay in place.

Last updated: 20 Dec 2026 (Hide extra Whop sign-in buttons; shift 90% hit rate). Keep this file current: update it in the same PR as your change.

## Sign-in card: extra Whop buttons hidden — 20 Dec 2026

- `/sign-in`, `/signup`, and `/login` keep **Sign in with Whop** as the only visible sign-in button.
- **Sign in with Google**, **Sign in with Apple**, **Sign in with Email**, and the helper line **All sign-in options authenticate securely through Whop** stay in the markup and are hidden by `SHOW_EXTRA_WHOP_SIGNIN_BUTTONS = false` in `site/foundations/accounts.js`. Set that flag to `true` to restore them.
- The paid-membership card still lists `Access to Tiffany_AI picks` with the small `90% hit rate` label, `Unlock NBA player NFT cards`, and `Turn virtual coins into real coin`. The `90% hit rate` label sits above `picks` and is shifted right so about half of the label hangs past the end of `picks`, without clipping or horizontal page overflow on desktop or `390×844`.
- **Apple Pay**, **Google Pay**, and **Card** payment badges stay on the membership card. Days 1–4 HIT Rocket Ladder legs, the hidden Hub tab, sticky top menu, Bot tab cleanup, and site-wide mobile layout stay unchanged.

Last updated: 20 Dec 2026 (Mobile layout: phone overflow, sticky header, and stacked cards). Keep this file current: update it in the same PR as your change.

## Mobile layout cleanup — 20 Dec 2026

- Phone viewports (`375×812` and `390×844`) keep `document.documentElement.scrollWidth` within the screen width on Home, Bot, Leaderboard, and Challenge Center.
- `/bot` Top 5 tables no longer force a 640px minimum width on phones, so AI Tiffany’s Day 5 pending card and Days 1–4 HIT Rocket Ladder legs wrap inside the viewport instead of stretching the page.
- `/leaderboard` and compact Top 5 tables stack each row on phones so Rank, Member, Ladder/Units, Strike, and Coins stay readable without clipping columns. Desktop table minimum widths stay in place from 761px / 721px up.
- The sticky top menu stays one row: 44px hamburger and Sign In tap targets, and a solid mobile drawer so page copy does not show through. `/sign-in` card content and buttons are unchanged.

Last updated: 20 Dec 2026 (Bot tab cleanup: AI Tiffany and Resulted Bets only). Keep this file current: update it in the same PR as your change.

## Bot tab cleanup — 20 Dec 2026

- `/bot` now keeps only the **AI Tiffany** and **Resulted Bets** inner views. The **Your Bot** block (heading, panel, sub-tab, cards, and Save Bot Paths CTA) and the in-page **Leaderboard** sub-tab are removed.
- The default Bot view lands on **AI Tiffany**. Old `#your-bot` and `#leaderboard` hashes fall back to AI Tiffany instead of leaving a blank panel.
- AI Tiffany still shows the completed Days 1–4 HIT Rocket Ladder legs, Day 5 pending pick, NFT cards, Rocket Ladder board, and two-leg parlay. Resulted Bets still shows AI Tiffany Rocket Ladder Results.
- The top-nav **Leaderboard** link and the separate `/leaderboard` page stay in place. Hub nav is unchanged in this change.

Last updated: 20 Dec 2026 (Whop-only Sign In for returning members). Keep this file current: update it in the same PR as your change.

## Whop-only Sign In — 20 Dec 2026

- `/sign-in`, `/signup`, and `/login` are Whop-only. The local email/username + password form, Sign In / Create Account tabs, Forgot password flow, and salted-hash password note are removed from the sign-in card.
- The only sign-in method is the prominent **Sign in with Whop** button. It starts Whop OAuth at `/auth/whop`, returns through `/auth/callback`, verifies the Whop account and paid/trialing Court Kingz membership, then issues the 90-day persistent session cookie and opens `/dashboard`.
- Members who already have a valid `bl_session` cookie and open `/sign-in`, `/signup`, or `/login` are sent straight to `/dashboard`.
- The **Paid membership — Join COURT KINGZ membership** card stays under the Whop button. On `/sign-in`, the 24-Hour Free Trial (No Card Required) plan box is hidden.
- Whop sign-in sets `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=7776000`, and `Secure` on HTTPS / `court-kingz.com`.
- Render needs `WHOP_CLIENT_ID` for Sign in with Whop. Optional: `WHOP_CLIENT_SECRET`, `WHOP_REDIRECT_URI` (default `{SITE_ORIGIN}/auth/callback`), and `WHOP_BRIDGE_URL`.

Last updated: 20 Dec 2026 (Sticky top menu bar on scroll). Keep this file current: update it in the same PR as your change.

## Sticky top menu — 20 Dec 2026

- The shared Court Kingz top menu stays pinned with `position: sticky; top: 0` on landing, sign-in, Challenge Center, Leaderboard, Bot, Hub, Profile, Settings, and the Props dashboard, on desktop and mobile.
- The bar uses `z-index: 520` so it sits above page cards and tables and below membership, profile-setup, and other modal overlays. A frosted dark backdrop (`rgba(7, 14, 11, 0.88)` with blur) keeps scrolled content from showing through the links.
- Page overflow that previously trapped sticky positioning now stays on the viewport: `html` clips horizontal spill and `body` no longer uses `overflow-x: hidden`. Landing and `/leaderboard` no longer force the top menu to `position: relative`.
- Nav items, sign-in, membership, Props data, and AI Tiffany’s completed Days 1–4 HIT Rocket Ladder legs stay unchanged. The Hub tab remains hidden until the Hub view is fixed.

Last updated: 20 Dec 2026 (Hub tab hidden until the Hub view is fixed). Keep this file current: update it in the same PR as your change.

## Hub tab hidden — 20 Dec 2026

- The **Hub** tab is hidden from the member desktop side nav, the member mobile tab bar, and the public desktop/mobile **The Hub** links, including the landing footer.
- Restore flags stay in place: `BLA_HUB_TAB_VISIBLE` in the member bundle, and `CK_HUB_TAB_VISIBLE` in `site/gemini/ck-nav.js` and `site/public-shell.js`. Flip those to `true` to show the tab again.
- The Hub view, `/hub` route, forums APIs, and remaining tabs stay in place. Direct `/hub` links still open the Hub. Signed-in `/dashboard` still defaults to Court Kings / Props.
- Court Kings, Challenge Center, Leaders, Settings, auth, pricing, and AI Tiffany’s completed Days 1–4 Rocket Ladder legs are unchanged.

Last updated: 20 Dec 2026 (Compact first-time profile setup modal and locked identity fields). Keep this file current: update it in the same PR as your change.

## Compact profile setup and locked identity — 20 Dec 2026

- Newly signed-in members who have not finished profile setup see a compact dark-glass **Set up your profile** modal over `/dashboard`. The card stays about 360–380px wide, with a short Display Name field, the permanent-name helper, a circular DP preview beside a compact **Upload photo** pill, and a tight emoji grid.
- **Save & Continue** writes the display name and DP, then dismisses the modal onto the Props page.
- After setup, **Display Name** is locked in Settings and `/profile`, and `PUT /api/account/profile` keeps the saved name even if a later request tries to rename it. Avatar photo/emoji updates still succeed.
- **Email** and **Username** stay read-only in Settings and `/profile` with the note `Synced from Whop — manage in Whop`. The profile-update API rejects email or username changes.
- Admin accounts can still rename when they need admin controls. Landing, sign-in, Props data, Rocket Ladder, pricing, reviews, and leaderboard stay unchanged.

Last updated: 20 Dec 2026 (Strict sign-in gate on the Props dashboard). Keep this file current: update it in the same PR as your change.

## Strict Props auth gate — 20 Dec 2026

- `GET /dashboard`, `/dashboard/*`, `/index.html`, `/app`, and `/props` now require a valid member or admin session. Logged-out visits return `302` to `/sign-in` and never serve the Prop Stats HTML.
- Member sessions are re-checked against Whop membership status. Cancelled or expired memberships cannot stay on `/dashboard`; they are sent to `/sign-in?reason=membership` with a clear renew message. Approved admin accounts still enter without a Whop membership.
- `/sign-in` and `/signup` stay public. Logged-out visitors see the Sign In / Create Account form at the top of the page, including username or email, password, and the Whop email field. These routes never auto-redirect a signed-out visitor to `/dashboard`.
- Clicking **Sign In** on `/` opens `/sign-in`. Clicking **Props** (`/dashboard#/?member=court-kings`) while signed out also lands on `/sign-in`.
- Whop checkout can still return to `/sign-in?receipt_id=...`. The Create Account form stays on screen so the buyer can enter the Whop email, pick a username and password, then sign in and open `/dashboard`.
- Public CSS, JS, images, Challenge Center, Leaderboard, Bot, and Hub stay reachable without a session. The 3-tier Whop pricing row and AI Tiffany Days 1–4 Rocket Ladder legs stay in place.

Last updated: 20 Dec 2026 (Rocket Ladder completion badges, compact reviews, crowned 3D basketball, and a compact centered Props search bar). Keep this file current: update it in the same PR as your change.

## Rocket Ladder completion badges, combined ranking, and compact reviews — 20 Dec 2026

- Rocket Ladder preview rows that have finished Level 10 show a gold `xN` badge next to `Level 10 — Legend`, counting full 10-level completions. Demo Legends use `x5`, `x4`, `x3`, `x2`, and `x1`.
- Rocket Ladder rank uses a combined standing of ladder level, Level 10 repeat completions, and COURT KINGZ Coins. The landing Top 5 board and `/leaderboard` both show a one-line note that rankings combine Ladder Completions + COURT KINGZ Coins. Demo / Preview Leaderboard Entries labeling stays in place.
- The landing reviews carousel is a compact swipe row of dark-glass cards with initials, `@username`, gold star ratings, and short quotes. Bulky Member Notes / Short Reviews / Preview Layout / Member Feedback Template headers are gone, and the reviews section has no sample caption.
- Landing and `/leaderboard` top nav bars use `position: relative` so they stay at the top of the page and scroll away with the document.
- The landing 3D hero keeps the basketball and adds a glowing gold crown sitting on top of it.
- The landing hero KPI row keeps **Start with / 100 coins**. The former Progression card is now **Level 10 Target / 10,000 Coins**, and the last card is **Use Bot / Turn 10,000 Coins into Dollars**.
- The Court Kings Props search/filter toolbar puts **Filters** on the left and centers the **Search players or teams** field at half its previous width.

Last updated: 20 Dec 2026 (Three live Whop trial tiers: 24-hour free trial, Monthly 3-day trial, Yearly Season Pass 7-day trial). Keep this file current: update it in the same PR as your change.

## Three live Whop trial tiers — 20 Dec 2026

- Landing, `/sign-in`, `/signup`, paid-feature lock prompts, and `GET /api/membership` now show all 3 clean live Whop tiers on product `prod_ixtITiNH8FzLG`.
- The membership section keeps one compact side-by-side row of those 3 plan cards. Each card is a flex column and every CTA uses `margin-top: auto` with the same button height so the three checkout buttons share one baseline. The sign-in panel no longer repeats stacked Monthly and Yearly plan cards.
- **24-Hour Free Trial (No Card Required)** — Free, 24 hours, no card required — limited to **1 day of AI's prop alert**. Checkout: `/membership/checkout/trial-24h` → `https://whop.com/checkout/plan_D5sWx7m44aqTI`.
- **Monthly (3-Day Free Trial)** — A$9.99/mo, card required, A$0.00 due today — **3 days worth of AI Watching bets** (**Limited-time offer — first 100 clients only**). After 3 days, trial expires and card is charged A$9.99/mo unless cancelled. Checkout: `/membership/checkout/monthly` → `https://whop.com/checkout/plan_eqnD51i2LEK8T`.
- **Yearly Season Pass (7-Day Free Trial)** — A$99/yr, card required, A$0.00 due today — **7 days worth of AI Watching bets**. After 7 days, trial expires and card is charged A$99/yr unless cancelled. Checkout: `/membership/checkout/season` → `https://whop.com/checkout/plan_gb2hOfVGp2CgH`.
- Checkout URLs and displayed prices stay in one server config in `server.mjs`: `WHOP_TRIAL_CHECKOUT_URL`, `WHOP_MONTHLY_CHECKOUT_URL`, `WHOP_SEASON_CHECKOUT_URL`, `WHOP_PRODUCT_ID`, `WHOP_TRIAL_PRICE`, `WHOP_MONTHLY_PRICE`, and `WHOP_SEASON_PRICE`.
- Whop membership verification accepts active memberships from `plan_D5sWx7m44aqTI`, `plan_eqnD51i2LEK8T`, and `plan_gb2hOfVGp2CgH`, plus existing `plan_HZ4SCbTGa16Ci` if a test member already holds it.
- Everything else on `main` stays in place: AI Tiffany’s completed Days 1–4 HIT Rocket Ladder legs, dual AI Control Mode vs Professional Mode, staking modes, 14-card preview reviews carousel, Top 5 and `/leaderboard`, AI Bet Prep, `18+ Gamble Responsibly`, and Whop-gated signup/login.

Last updated: 20 Dec 2026 (Landing refresh prep: pitch, staking, membership, reviews, compact Top 5, full /leaderboard). Keep this file current: update it in the same PR as your change.

## Landing refresh prep and full leaderboard — 20 Dec 2026

- Public landing keeps the hero, Rocket Ladder preview, features, CTA, nav, and footer, and now also shows AI Tiffany’s published completed Rocket Ladder legs (Days 1–4 HIT) without changing official ladder data.
- Landing and sign-in open with a side-by-side **AI Control Mode** vs **Professional Mode** split: AI filters trap/low-minute players and preps two-leg alt-line slips, while Professional Mode keeps manual singles, lines, players, and research.
- The main-branch **AI Bet Prep** section stays on the landing page, with the Grok/ChatGPT/Claude prompt, 3-step setup, and Copy Prompt button.
- New landing sections: anti-impulse pitch, Light/Medium/Aggressive staking modes with a High Risk Warning on Aggressive, registration plus the 24-Hour Free Trial, Monthly A$9.99, and Yearly A$99 Whop checkout, and a compact horizontal reviews carousel.
- Landing, Bot, and Challenge Center show compact Top 5 Rocket Ladder and Professional Bettors boards with `View Full Leaderboard →`. `/leaderboard` is the full scrollable page with both tabs and 32 demo/preview rows each. Rocket Ladder ranks by combined Ladder Completions + COURT KINGZ Coins. Footer includes `18+ Gamble Responsibly`.
- This is a prep layout for Tiffany’s review. Demo leaderboard rows stay labeled until live members take over.

Last updated: 20 Dec 2026 (Landing-page sign-in and register, control modes, Monthly 3-day trial and Yearly Season Pass). Keep this file current: update it in the same PR as your change.

## Paid membership on landing and sign-in — 20 Dec 2026

- The public landing page (`/`, `/home`, `/landing`) now has a **Paid membership** section with the Sign In and Register form on the same page. `/sign-in` and `/signup` serve that same landing page so visitors can read the product overview, pay on Whop, and sign in or register without leaving the page. Existing landing sections, tabs, routes, and native Court Kingz login stay in place.
- The membership / sign-in info block also shows **Choose Your Control Mode**: **AI Control** (COURT KINGZ AI filters trap players, picks disciplined two-leg alt-lines, and preps slips) and **Professional Mode (Your Own Control)** (build your own singles, pick your own lines, and research your own stats). The overview also lists Light, Medium, and Aggressive staking modes.
- Both paid membership blocks list the same three benefits: **AI's picks**, **Access to the ladder challenge**, and **Coins**. Virtual coins still have no cash value.
- Both pages offer the three live Whop plans on product `prod_ixtITiNH8FzLG`: **24-Hour Free Trial (No Card Required)** — Free, 24 hours, no card required — limited to 1 day of AI's prop alert; **Monthly (3-Day Free Trial)** — A$9.99/mo, card required, A$0.00 due today — 3 days worth of AI Watching bets (Limited-time offer — first 100 clients only); and **Yearly Season Pass (7-Day Free Trial)** — A$99/yr, card required, A$0.00 due today — 7 days worth of AI Watching bets.
- 24-Hour Free Trial CTAs go to `/membership/checkout/trial-24h`, Monthly CTAs go to `/membership/checkout/monthly`, and Yearly Season Pass CTAs go to `/membership/checkout/season`. Those routes redirect to the Whop checkout URLs. The URLs and displayed prices live in one server config in `server.mjs`: `WHOP_TRIAL_CHECKOUT_URL` (default `https://whop.com/checkout/plan_D5sWx7m44aqTI`), `WHOP_MONTHLY_CHECKOUT_URL` (default `https://whop.com/checkout/plan_eqnD51i2LEK8T`), `WHOP_SEASON_CHECKOUT_URL` (default `https://whop.com/checkout/plan_gb2hOfVGp2CgH`), `WHOP_PRODUCT_ID` (default `prod_ixtITiNH8FzLG`), `WHOP_TRIAL_PRICE` (default `Free`), `WHOP_MONTHLY_PRICE` (default `A$9.99 / month`), and `WHOP_SEASON_PRICE` (default `A$99/year`). `GET /api/membership` returns that offer.
- The landing page keeps the `#ai-bet-prep` section from `main` and the paid membership section together.
- Whop login stays removed. Checkout is a payment link only; Court Kingz accounts still use `/api/auth/signup` and `/api/auth/login`.
- Login and signup are Whop-gated. A visitor must first join 24-Hour Free Trial `plan_D5sWx7m44aqTI`, Monthly `plan_eqnD51i2LEK8T`, or Yearly Season Pass `plan_gb2hOfVGp2CgH` on product `prod_ixtITiNH8FzLG`, then sign in with the same email. Existing `plan_HZ4SCbTGa16Ci` memberships still verify if a test member already holds that plan. Unpaid accounts are blocked and pointed back to the paid membership CTAs. Approved admin/owner accounts in `ADMIN_EMAILS` still sign in.
- Public visitors can still view the ladder board. The prop page at `/dashboard` now requires sign-in. Coins, bets, Add to Slip, betting, and research stay locked, and a lock prompt sends non-members to the Whop 24-Hour Free Trial, Monthly, or Yearly Season Pass checkout.
- Render needs `WHOP_API_KEY` (membership lookup) and `WHOP_WEBHOOK_SECRET` (signed webhook at `POST /api/whop/webhook` for `membership.activated`, `membership.updated`, and `payment.succeeded`). Optional: `WHOP_ACCOUNT_ID` (default `biz_Nyls2heYiHLR5A`), `WHOP_PRODUCT_ID`. Local tests mark paid example emails with `WHOP_TEST_PAID_EMAILS`.

## Court Kings empty gap above My Progress — 19 Dec 2026

- Signed-in Court Kings / Props no longer leaves a tall empty band of page background between the **COURT KINGZ** header and the **MY PROGRESS** card.
- The unused space came from `#ck-props-picks` being prepended to `document.body` before `.mb-main` existed. That card sat behind the fixed `.app-bg` (`z-index: 0`) while `#root` (`z-index: 1`) painted above it, so the card still consumed about 180px of flow height with only the background visible.
- `site/gemini/props-picks.js` no longer falls back to `document.body`, and `site/public-shell.css` keeps any leftover body-level picks card out of the layout. Stake modal, slip unit tallies, My Progress, and the props board are unchanged.

## Props type, HD headshots, and cartoon player DPs — 19 Dec 2026

- Props player names, matchup/prop lines, and middle-bar stats sit at about 1.15×–1.20× the original pre-#302 type (desktop names 1.15rem, secondary copy 0.92rem, stat values 1.22rem, sub-labels 0.82rem) so rows fit comfortably beside the kept 2× NBA headshots. Mobile type scales to 1.05rem / 0.86rem / 1.10rem / 0.78rem at 760px and 0.98rem / 0.82rem / 1.02rem / 0.75rem at 420px. The mobile drawer player name is 1.45rem.
- Each Props player name and the bottom minutes-per-game / stats footer row stay on one line on desktop and mobile (`white-space: nowrap`, responsive name clamp so long names such as Shai Gilgeous-Alexander fit, ellipsis only as a safety guard).
- NBA player headshot DPs keep the 2× sizes from #302 and now load HD sources: ESPN full PNG `https://a.espncdn.com/i/headshots/nba/players/full/{espnId}.png` (600×436), then combiner `w=512&h=372`, then the previous `w=192&h=140` fallback. NBA CDN `1040x760` uses a different player-id space, so ESPN ids stay on the ESPN CDN.
- Player DPs only (`.cks-avatar-img`) get a cel-shaded cartoon treatment: 9-step SVG posterize, saturation/contrast pop, a comic ink contour from edge detection, and a circular comic rim. Member/user profile avatars stay untouched.

## Top-prop results scorecard stays stable on live refresh — 19 Dec 2026

- The Court Kings **top-prop results** audit (`/dashboard#/?member=court-kings&view=scorecard`) shows **Loading frozen pregame snapshots & official finals…** only on the first load, or after a slate-date change clears the current snapshot.
- Shared live SSE / 15-second polling ticks, focus refreshes, and **Refresh Finals** keep the existing hit-rate, filter pills, and graded rows on screen. The scorecard DOM is replaced only when the fetched snapshot or the selected Hits / All Results / grade filter actually changes.
- Background scorecard fetch errors leave the last successful audit visible instead of swapping the list back to a loading or error box.

## AI Tiffany Rocket Ladder props restore — 19 Dec 2026

- AI Tiffany’s Rocket Ladder props box on `/bot` and `/challenge-center` no longer slices history to the last 3 cards. The box is titled **AI Tiffany Rocket Ladder Props** and shows all 5 published rungs: Day 5 **PENDING** Dyson Daniels 8+ Rebounds at $1.50 first, then Day 4, Day 3, Day 2, and Day 1 as **HIT** with every parlay leg visible.
- Day 1 Queta 3+ / Tatum 4+ 2PM ($50 → $70), Day 2 Jokić 18+ / Sabonis AR 16+ ($70 → $131.60), Day 3 Wembanyama 40+ PRA / Castle 4+ assists, and Day 4 Kessler double-double / Wembanyama 8+ made two-pointers stay completed. Day 3 now publishes structured slip legs so both players render as separate cards. Settled badges stay **HIT**, never **WON**.

## Rocket Ladder Leaderboard on Challenge Center — 19 Dec 2026

- `/challenge-center` keeps the Rocket Ladder NFT Card Prizes deck, then the panels underneath. AI Tiffany’s Rocket Ladder Props box still shows Day 5 Dyson Daniels 8+ Rebounds at 1.50 as **PENDING**, with **HIT** badges on settled wins.
- The column that held **Current Pending Picks** and **Next Auto-Prepared Ladder Slip** now shows only the two-half **Rocket Ladder Leaderboard**: Current Pending Picks is removed, and Next Auto-Prepared Ladder Slip is replaced by the board. Top half lists Active Climbers on Levels 7–10. Bottom half lists Top 10 all-time Level 10 finishers by completions, then current level, then coins, with a `3×` / `3 runs` pill.
- Member names open the resulted-bets history drawer. Each row has a **Follow** button that starts a 100-coin follow entry, clamped to the member’s stake cap and pot, compounds from the joined level, and stores `prizeEligible: false` plus `nftEligible: false` when `joinedAtLevel > 1`.
- The board refreshes from `/api/public/leaderboards` after follow actions, and again whenever the shared live SSE refresh reloads `/bot` or `/challenge-center`.
- `/bot` keeps the same two-half board beside AI Tiffany Rocket Ladder Props, plus the existing AI Tiffany NFT Card Prizes deck.

## Live data refresh — 19 Dec 2026

- `GET /api/live-version` returns a cheap etag/version snapshot. Clients send `If-None-Match` and receive `304` when props, picks, bets, Rocket Ladder, bot, or leaderboard state is unchanged.
- `GET /api/live-events` is a Server-Sent Events stream with a hello snapshot, change broadcasts, and heartbeat comments. Connections, heartbeat timers, and listeners are cleared on request close so `npm test` can shut the server down.
- `site/gemini/ck-live-refresh.js` connects to the event stream, reconnects automatically, falls back to 15-second polling while the tab is visible, pauses while hidden, and refreshes immediately on `visibilitychange` / `focus`.
- `/dashboard`, `/bot`, `/challenge-center`, `/leaderboard`, and `/profile` re-render live data in place while keeping scroll position, the active tab, filters, open modals, and focused text inputs.

## Top menu bar blended into the site background — 19 Dec 2026

- The shared top nav on landing, Props/dashboard, Bot, Challenge Center, Leaderboard, Profile, Settings, and Hub is transparent so it sits on the same green page canvas. Logo, menu items, and the member name stay visible with no black strip, bottom hairline, or bar shadow.
- Shared rules live in `site/gemini/ck-emerald.css`, with matching resets in `site/theme/ck-ground.css` and `site/public-shell.css`. The landing header no longer uses the dark `bg-[#070e0b]/80` fill or emerald bottom border.

## Bet and prop status labels show HIT — 19 Dec 2026

- User-facing bet and prop status badges and labels that previously displayed `WON` or `Won` now display `HIT` on Props, Challenge Center, Bot, My Bets, and related member screens. Backend result keys stay `WON` so existing APIs, stored slips, and settlement stay backward-compatible.

## Props NBA headshots and player type — 19 Dec 2026

- NBA player headshot DPs on the Props board (`/dashboard`) are twice their previous width and height (`.cks-avatar` 38→76px, large 48→96px, small 28→56px) with `object-fit: cover` and `object-position: top center`. Member/user profile avatars (nav chip, leaderboard, profile) stay at their original size.
- Player name, team/matchup, prop line, and middle-bar stats next to those headshots were first scaled to about 2.5× in #302, then dialed back to about 1.15×–1.20× original type so the board stays readable without overflowing. The middle stats bar keeps its existing width.

## Tabbed Bot page, Resulted Bets, and Follow Bet — 19 Dec 2026

- `/bot` originally used four tabs: **AI Tiffany**, **Resulted Bets**, **Your Bot**, and **Leaderboard**. The later Bot tab cleanup keeps **AI Tiffany** and **Resulted Bets**. AI Tiffany’s Rocket Ladder is on Level 5. Her Rocket Ladder Props box always shows the active **PENDING** card first: Day 5 single Dyson Daniels 8+ Rebounds at 1.50, then every completed day. Settled winning badges say **HIT**, never **WON**. Challenge Center reads the same official ladder data.
- Followers see the followed leader’s current ladder level and active pending bet on `/bot` and `/challenge-center`. Mid-ladder joins keep `prizeEligible: false`.
- Your Bot includes a **Ladder Leaderboard** of active Rocket Ladder levels. Names open resulted-bet history and Follow Bet, which reflects the leader’s pending bet and progress onto the follower’s ladder.
- Hard rule: every Rocket Ladder bet, single or 2-leg parlay, needs minimum combined odds of **$1.35** (was $1.50 until 25 Dec 2026). `/bot` and `/challenge-center` show the rule, and the server rejects ladder submissions under 1.35.
- The Leaderboard tab includes the Unit Leaderboard for all members and Level 10 Ladder Rankings. Ranked member names, including AI Tiffany, open a detail drawer with full resulted-bet history, current level, and a **Follow Bet** button.
- Follow Bet asks for a pot percentage of 1/2/4/5% capped by the account max stake and shows the exact dollar stake. Users can join mid-ladder. `joinedAtLevel` and `prizeEligible` are stored on follow state: Level 1 joins stay prize-eligible; joins after Level 1 are follow-only with the notice `Joined at Level X — Follow-only (no prizes). Only ladders started from Level 1 qualify for prizes.`
- Your Bot still has 3 ladder paths and 3 unit modes, 1/2/4/5% hard stake caps, one single or one two-leg altered-lines parlay, and `neverPlacesBets: true`. The removed bell icon and `#step-pills` stay off the page.

## Member Home tab and landing ladder callout — 19 Dec 2026

- Signed-in members no longer see the `Home` tab in the desktop top nav or the mobile hamburger drawer. `site/gemini/ck-nav.js` reads `/api/session` (the same member session used by `profile.js`) and hides Home on landing, Props, Challenge Center, Leaderboard, Bot, Hub, Profile, and Settings. Logged-out guests still see Home and can open `/`.
- The landing championship callout no longer shows the `Challenge Center • Level 10` badge. Copy under `Start Your NBA Ladder Challenge` now reads: `Choose a ladder, track your progress, compare your results with other members, and unlock NFT card rewards at each level.`

## Landing feature cards — 19 Dec 2026

- The four landing feature cards (`10-Level Ladder Challenge`, `Live NBA Leaderboard`, `Trophy Room & Legendary Vault`, `Top Prop Results`) now show only the icon and title. The description paragraphs and bottom arrow rows are removed, with tighter padding so the cards stay compact.

## Guest Props gates and 3D helper removal — 19 Dec 2026

- The Court Kingz Prop Stats Category section no longer shows the dashed helper box that asked visitors to pick a 3D category tab. The 3D tabs, Top 50 leaderboard, and specialist filters still appear after a category is selected.
- Logged-out visitors can no longer open `/dashboard` or `/dashboard#/?member=court-kings`; those routes redirect to `/sign-in`. After sign-in, members see the props list. The My Progress box stays hidden until a member is signed in. Add to Slip, slip buttons, the slip drawer, Coins, and Bankroll stay members-only.
- All AI Watching content is members-only across Props and Challenge Center, including picks, bets, levels, cards, badges, and feeds. Public Challenge Center leaderboards no longer include an AI Watching board.

## Public Prop Stats, Ladder Challenge, and Hub — 19 Dec 2026

- `/`, `/home`, and `/landing` always serve the public Court Kingz landing page (`site/landing.html`), including for signed-in members.
- Public top nav for guests is `Home` (`/`), `Props` (`/dashboard#/?member=court-kings`), `Challenge Center` (`/challenge-center`), `Leaderboard` (`/leaderboard`), `Bot` (`/bot`), and `The Hub` (`/hub`). Signed-in members keep those member tabs and do not see `Home`. Settings is not in the public top nav. Logged-out visitors see `Sign In` (`/sign-in`).
- `/dashboard` and `/dashboard#/?member=court-kings` now require a signed-in member or admin session. Logged-out visits return `302` to `/sign-in`. `/props` also redirects signed-out visitors to `/sign-in`. `/challenge-center` opens the existing Ladder Challenge page (`#/?member=ladder`). `/hub` opens the existing Hub / Forums page (`#/?member=forums`).
- `/settings` is member-only: logged-out visits go to `/sign-in`. Signed-in visits open Settings on `/dashboard`. `/app` stays signed-in only.
- Logged-out visitors can view the public Prop Stats list, public Challenge Center leaderboards, and The Hub. They do not see the My Progress box, Add to Slip / slip features, Coins, Bankroll, Settings, the notification bell, or any AI Watching picks, bets, levels, cards, badges, or feeds. `GET /api/public/challenge` returns Ladder Challenge and member rocket levels only. Public Prop Stats strips AI Watching sources. Coins, Bankroll, research, rocket member data, and notifications stay signed-in.
- The landing page is a single-screen athletic poster: uppercase public nav, a three-line `MASTER / THE ART OF / NBA PROPS` hero, and at most one compact Free `$0` vs Tiffany AI `$9.99` / month strip plus a one-line footer.
- `site/theme/ck-ground.css` is the shared Court Kingz theme for Home, Props, Challenge Center, The Hub, Sign In, and Sign Up: charcoal/obsidian surfaces, basketball orange `#F06423`, championship gold `#F9D423`, hairline borders, and the same uppercase top nav. Settings stays inside the signed-in dashboard only.
- Login, signup, and logout accept `Origin` from `https://court-kingz.com`, `https://www.court-kingz.com`, `https://bla-members-backup.onrender.com`, every comma-separated `SITE_ORIGIN`, and the same HTTPS host from `X-Forwarded-Host` or `Host` behind Render.

## Native accounts and PostgreSQL user state — 19 Dec 2026

- Sign up, log in and log out now use Court Kingz accounts (`POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`). Passwords are stored with Node `scrypt` and a per-user salt. Sessions are `HttpOnly`, `SameSite=Lax` cookies, `Secure` on HTTPS, and are stored server-side so they survive Render restarts when `DATABASE_URL` is set.
- Startup migrations create `ck_users`, `ck_sessions` and `ck_user_state` when the database is reachable. Local tests without `DATABASE_URL` keep the same flows in memory. Existing tester sign-in (`/api/auth/test-login`) stays available for the unit suites.
- Bets, slips, bankroll settings, starred props, challenge progress and display preferences already saved through the member APIs stay keyed by `user_id`. Device `localStorage` activity is copied to `ck_user_state` and restored on the next login. If this device has unsaved local keys, the site offers to add only the missing keys and does not overwrite account data.
- The previous third-party membership login is removed from the served site and API.

## Court Kings shortcuts bar, Sort by order, and Prop breakdown header — 19 Dec 2026

- The Court Kings shortcuts bar under the game cards no longer shows the `Shortcuts:` / `Quick start:` label. The shortcut buttons stay in place and start at the left of the bar on phone and desktop, including Glass.
- In Filters & sorting, `Sort by` is the first section, directly above `Category`, in both Beginner and Pro. Sort options, Reset, and the rest of the filter sections are unchanged.
- The Prop breakdown sheet no longer shows the `‹ Back` button or the `Flick across to close` hint. The title and watchlist star sit in a compact header. Escape, swipe/flick, desktop Close, and browser back still dismiss the sheet.

## Challenge Centre — 18 Dec 2026

The Challenge Centre card titled exactly `3PM Challenge` (`three-pm`) is removed, including its detail panel. Opening the centre selects Ladder Challenge, and a saved `#/?member=three-pm` or `/foundations/index.html#three-pm` link opens the Challenge Centre list. `3PM Milestones` and the shared `#/?member=three-point-made` hoop stay in place. Ladder Challenge, One-Way Middling, Clutch Mode, Special Challenges, Member Competitions and Season Champions are unchanged. The Settings Performance & Challenges card titled Live 3PM Challenge is also removed; that section heading and the sign-in intro now name only Rocket Ladder Challenge.

## Day 3 Ladder Challenge Results card removed — 19 Dec 2026

- The Settings → Bot view no longer shows the display-only Day 3 card (`Victor Wembanyama / Stephon Castle`, SAS @ MEM, 9 Dec). That card was the only item in Ladder Challenge Results, so the empty heading and container stay hidden.
- Ladder Challenge history, Rocket Ladder Day 3 stats, Back to Settings, and the COURT KINGZ AI · Bot section are unchanged.

## Court Kings top-prop results button — 19 Dec 2026

- The Court Kings board button previously labelled Prop Scorecard now reads exact lowercase `top-prop results`. The matching page heading, tooltip, and accessibility labels use the same name. Scorecard routes, grading, and freeze rules are unchanged.

## Purple performance fields and progress dock — 18 Dec 2026

- On the violet page, Glass / light was leaving the six Performance & Challenges fields (Starting Bankroll, Current Virtual Bankroll, Unit Size, Hard Budget Left, Pending / Confirmed, Confirmed Hit Rate) as light grey cards with white value strips. Those fields now use the same purple glass, border, radius and lip as the other cards, with white values and lavender labels.
- The challenge card under those fields (Live 3PM Challenge & Rocket Ladder Challenge), its inner boxes, the AI hero, steps, Grok box, list rows and challenge strip use that same purple glass. Copy stays light. Gold rims, kickers and gold buttons stay gold.
- The Court Kings My Progress dock, its metric tiles, and the since-start cards inside the drawer use that same purple glass. Chart captions and axis labels stay light so they remain readable. The legacy light theme is unchanged.
- Glass Settings cards, group tabs, and the Glass prop feed keep the light frosted surfaces and dark readable text from the Glass phone contrast work. `ck-prism.css` stays the final stylesheet with no query string.

## Glass prop feed and breakdown on phones — 19 Dec 2026

- In Glass only (`data-mb-style="d"`), the Court Kings search, filters, and toolbar use a light frosted surface so they sit with the pale player cards.
- Rank, team, prop line, minutes, Role Rising, and the Zones dash on those cards are dark enough to read. The prop breakdown hero stays dark, with a white player name and a light matchup line.
- Arena, Pro, Neon, and Black & Gold are unchanged. `ck-prism.css` stays the final stylesheet with no query string.

## Glass Settings cards on phones — 18 Dec 2026

- Glass stays in the mobile Visual style row. A saved Glass style, or `?style=d`, still applies Glass on a phone.
- In Glass only (`data-mb-style="d"`), Settings cards use the same translucent light frosted surface as the mobile player cards. Odds, currency, display-name, Live Viewing, Tools and Help copy is dark on that surface. The display-name field matches the card instead of the near-black input fill. Arena, Pro, Neon and Black & Gold are unchanged.

## Coins play rules (owner request) — 20 Dec 2026

- `server.mjs`: owner-approved Coins play rules for member slips (`POST /api/blt/slips`; Tiffany_AI admin slips unaffected), switched on by the Render env var `BLA_PLAY_RULES=on` (no admin step needed) or by an admin with `PUT /api/blt/admin/config {"playRules": true}` (audited; an admin's explicit true/false overrides the env var). Off when neither is set. While off, all existing Coins behaviour is unchanged.
- When on: 1 or 2 legs per slip on any listed line; each member chooses a whole 1–5% entry size (`playPct` on `POST /api/blt/open`, or `PUT /api/blt/play-pct`; no default, first choice applies at once, later changes start the next play day). The opening balance's bracket caps it (≤500: 1%, ≤1,000: 2%, ≤10,000: 3%, above: 5%; exact boundaries take the lower bracket). Max stake = opening × min(choice, bracket); up to 2 slips and never more than 5% of the opening balance per play day; wins settled during the day don't refill the limit. Play day = midnight to midnight in `BLA_PLAY_DAY_TZ` (default `Australia/Sydney`, not final). `GET /api/blt` adds `rules`, and `limits.maxLegs` becomes 2.
- `site/foundations/settings.js`: "Your entry size" section, shown only when the rules are on and the member has a Coins account.
- `tests/play-rules.test.mjs`: new.

## Compact progress contrast and Settings home — 18 Dec 2026

- The Court Kings prop page keeps the compact 3D My Progress dock in place of the old Court Kings / Progress / Bot / AI Watching tab group. A saved Progress link opens that same page with the since-start drawer open.
- Since-start cards (Start bankroll, Current, Growth, Days active), chart captions, axis labels, and the My bets copy inside the dock use the same surface and type as the metric tiles above them. Glass / light no longer leaves those cards as a washed lavender with light-on-light text.
- Bot, Grok Bot Setup, and AI Watching open from Settings. The old Forums tab is labelled Hub in the navigation and on its section heading. Its posts, alerts and routes are unchanged.

## Court Kings statistical prop board & universal prop list — 17 Dec 2026

- `site/court-kings/scoring.mjs`: pure 0–100 heuristic scoring engine (`50.0` neutral baseline + Defense vs Position `±20`, attempt-weighted Shot Zones `±8`, Bayesian-shrunk L10 Form `±16`, and L5/L10 Matchup Pace `±6`) with dual-pass counterfactual `Rank Δ`, 8 matchup/pace filters, and Fractional Kelly stake sizing. Betting prices never alter the score, and missing inputs stay neutral (`0.0` / `Unavailable`) without inventing stats or odds.
- `site/court-kings/pipeline.mjs` & `server.mjs` (`/api/court-kings/slate`, `/api/court-kings/list`): automated 15-minute daily slate pipeline merging `Today's props`, `AI Watching`, `testerCards`, `Tiffany_AI` markets, ESPN schedule/roster IDs, and BALLDONTLIE completed game pace/DvP/player logs and posted slate props. Member-scoped universal prop lists (`court-kings/list:<memberId>`) sync across phone, desktop, Multi Builder (`/api/multis`), Fractional Kelly sizing, Virtual Coins (`/api/blt/slips` for eligible selections only), My Bets / Rocket Ladder (`/api/bets`), and live TV Mode (`POST /api/tv/personal-tracker` + `ck:tracker-refresh`).
- `site/court-kings/board.js`, `site/court-kings/board.css`, `site/foundations/app.js`: mobile-first card stack + 3-column desktop research board mounted at `/#/?member=court-kings` (`Court Kings` top-level sidebar and mobile tabbar navigation).

## Website QA fixes — 15 Dec 2026

A phone/desktop/TV audit (360, 390, 1440, 1280×720 and 1920×1080, test accounts and an EXAMPLE seed only) found five defects; fixes are additive and change no data, maths or permissions:

- `site/foundations/header-fit.css` (linked last in `site/index.html`): phones ≤480px lose the header tagline and tighten spacing, ≤424px show the crown only (name kept for screen readers), so the alerts bell and Sign out are on screen again. 701–899px hides the email label so Sign out is no longer clipped. Kept out of `/assets/` because that path is cached immutably.
- `site/keepalive.mp4`: the TV Mode screen-awake video the compiled app requests was never copied in (404 live). Copied byte-for-byte from `nba-prop-bot-dashboard/public/keepalive.mp4`.
- `site/foundations/live-hoop.js`: a feed outage no longer tells a signed-in member to sign in; only a 401/403 does. The game picker says "Games unavailable · retrying" or "Sign in to load games" instead of loading forever.
- `site/tv-tracker/ui.css`: My Tracker headings and its Clubhouse / Open TV Mode links regained sizes and 44px tap targets after the app CSS reset flattened them.

## Website foundation addition — 10 Dec 2026 (ChatGPT)

The owner authorized an additive minimum website layout with replaceable artwork. `site/foundations/` contains the Challenge Centre, live 3PM hoop, One-Way Middling ladder layout, local Creator Studio draft and Avatar Garage. The Trophy Room museum and its Trophies tab are removed. The bottom navigation item in that position is labelled Leaders and opens the existing Boost Points Leaderboard. Hub stays the next tab. The existing compiled members app remains in place and mounts these screens through its own navigation. See `docs/foundations/BUILD-HANDOFF.md` for routes, current adapters and remaining rules.

The live hoop uses the existing authenticated NBA proxy for aggregate counts. A member's accepted line controls green success markers independently from the round goal. No accepted-entry or approved-round API is invented: those fields remain pending until connected to authoritative records. The foundation does not place or settle entries, change balances, issue cards or activate paid features. One-Way ladder progress waits for confirmed legs.

The existing browser smoke now also runs `scripts/foundations-browser-smoke.mjs` for desktop and phone routes, live-count changes and entry rendering. `tests/three-point-foundation.test.mjs` is discovered by the normal server-suite loop. Browser fixture data is isolated from served application files. Use PR checks and Render's deployed SHA as release evidence.

## Research cards with optional prices — 10 Dec 2026

The owner authorized publishing available research percentages before bookmaker prices are filled in. The existing AI Watching page receives the separate `research.testerCards` collection from the authenticated research API. A private `BLA_AI_WATCHING_CARDS` JSON batch (`batchId`, `rows`) imports once per batch ID into `research/card-batches/v1`, preserving prior batches and leaving existing research, bets and balances unchanged. Pending percentages remain labelled; unavailable H2H is omitted. Active cards expire at their scheduled tip-off. Source data does not belong in the public repository.

Admins can add or clear a card price through `PUT /api/admin/research-card`. Prices require a bookmaker and checked timestamp; edits are saved separately and audited. This does not publish a betting offer, place a slip or change settlement rules.

## Shared member dashboard

The original member app is the entry point for Challenge Centre, 3PM Live Hoop, the Leaderboard and AI Watching. Foundation deep links forward to the equivalent member view and use the same member sign-in. Old Trophy Room links (`#/?member=trophy-room` and `#trophy-room`) open the Leaderboard. Creator Studio, Avatar Garage and the challenge guide are available under Settings. AI Watching renders the existing member watch list and Today's props below its alert feed. The watch list still uses its existing permission check and published data.

Neon is an optional device-local visual style in the existing settings picker. Desktop TV keeps its own existing style and is gated using the same viewport breakpoint as the members app.

## Where things are
- Repo: `controlmars1-byte/bla-members-bundle`. Production branch: `main`.
- Live site: https://bla-members-backup.onrender.com (Render web service, Singapore). Render reports auto-deploy enabled for `main`, but the 10 December multiplayer merge did not create an automatic deployment. Check deployment history and the current main SHA after each merge; trigger one deployment only if none has started. Verify the deployed SHA and live smoke checks. Do not queue a duplicate deployment.
- Storage: Render PostgreSQL (`DATABASE_URL` on the service; tables `bla_kv`, `ck_users`, `ck_sessions`, `ck_user_state`). Never print or commit it.
- The old README says this bundle must not be deployed live. That is out of date: this repo IS the live members site.
- Separate project, never touched from here: the Grok crypto trading desk.

## How the code is laid out
- `server.mjs`: the whole API (one file). Routes are `case "..."` blocks inside `handle()`, plus feature routers (`bltRoute` BL Tokens, `mhRoute` Middling Hub, `handleMultis`).
- `site/assets/index-<hash>.js|css`: the compiled React app (no original source in this repo). DeepCode uses unique, count-checked anchors for targeted edits, computes new content hashes, and updates `site/index.html`. Do not rebuild or make unanchored replacements.
- `tests/*.test.mjs`: run every file separately with `node --test tests/<file>`. The `.github/workflows/court-kingz-node-checks.yml` workflow runs syntax checks, all server suites, game tests and the authenticated browser smoke test on feature pushes and PRs.
- `art-inbox/`: ChatGPT's and Gemini's artwork for review (cards, game, emoji, avatar). Not served; DeepCode copies only approved pieces into `site/`.
- `site/game/`, `game-server/`: LOLNBA prototype, parked on `game/lolnba-prototype` (not on main).

## Rules (Tiffany's, all mandatory)
1. Use a feature branch + pull request for every code change; never push directly to `main`. DeepCode reviews the diff, runs all mandatory Node tests and browser smoke checks, merges routine work only when green, then verifies Render's deployed SHA. Tiffany is asked only for decisions that require owner approval; no untested merge or deploy.
2. Don't rebuild, don't replace working features with mockups, don't delete working features.
3. Don't change betting maths, stats, odds, research logic, data feeds, selection rules, balances or Admin/Member/free-account permissions without Tiffany's approval.
4. No secrets, tokens or passwords in code, commits or chat. Don't use credentials from old chats.
5. Coins / BL Tokens are virtual: no real-money betting, deposits, cash-out or paid random packs. Coin purchases stay switched off until the payment and legal review.
6. Never invent stats, odds or results. Example data must be labelled EXAMPLE and stay out of main.
7. Bets against Tiffany_AI only from Ai Watching, Today's props or her posted markets. Custom lines only in the forum and Middling Hub.
8. COURT KINGZ parody look-alikes are allowed in the approved cartoon style (big heads and exaggerated signature styling), but use no real names, close puns, real nicknames, logos, brands, photos or realism. Include the legal line: “Parody characters. Not affiliated with or endorsed by the NBA or any player.”
9. Mobile first; test phone and desktop.

## Branches and PRs
| Branch / PR | Owner | Status |
|---|---|---|
| main | — | Live: existing member features, Forums v2 + Pending Slips (#88), Middling Hub, PostgreSQL storage and LOLNBA M1 test page. Render deploy SHA must match latest `main`. |
| feat/blt-listed, PR #49 | Historical | Old selection-only proposal; current status is tracked in `TEAM-NOTES.md`. |
| game/lolnba-prototype | ChatGPT | Parked until the Fable stage. Untested |
| game/lolnba-grok | Grok | Parked game work, separate |
| chatgpt/<task> | ChatGPT | One branch per task, from the latest main |

## Current ownership and release workflow

- **Fable 5.2:** specification and code-pack lead. Fable's latest pack and the current top of `TEAM-NOTES.md` are the implementation source of truth.
- **DeepCode (ChatGPT):** owns integration, regression tests, PR creation/review, routine merge, Render deployment verification, rollback and TEAM-NOTES result entries. Claude is no longer part of this workflow.
- **Tiffany:** owner decisions only (for example Coins/rewards, payments, legal policy, account permissions or material product changes). Routine, tested non-Coin work does not wait for a separate merge/deploy handoff.
- **Release gate:** all required Node tests and relevant browser smoke checks must pass. Snyk is optional; if unavailable, record exactly `Snyk not available`. After merge, wait for Render to report the latest `main` SHA as live and verify the live feature.
- **Shared status:** use the `team-notes` branch for dated, signed handover entries. Never merge or deploy `team-notes`.

## Every task report (both of us)
Objective · branch · files changed · tests run and results · what's unfinished · anything needing Tiffany's decision.

## 10 Dec 2026 — authenticated LOLNBA multiplayer integration

The release candidate adds `/game/online` to the existing Render entry point. The solo page links to Online Race. The route uses existing member sessions, member-bound reconnect tokens, bounded rooms/sessions and server-authoritative race inputs, inventory and results. Human members have first access to eight seats; clearly named AI Racers fill only vacant seats at lock. Smaller Minions remain separate. Laser, ricocheting turtle and leader-targeting rocket pickups run in the authoritative simulation. No wallet, odds or reward settlement changes.

The process-local race service requires the current single serving instance; deployment restarts active races. Existing server test fixtures include the new route module. CI runs all server suites, authenticated member-site smoke, authenticated multiplayer desktop/touch smoke, a full-track two-viewer online race with earned weapons, and game regressions with pinned Three 0.170.0. Physical-phone performance is not established by emulated touch tests. Release and live verification results belong in TEAM-NOTES.

## 10 Dec 2026 — configurable global race populations

The owner-approved population update allows 30–100 total characters per online race, counting human members, ordinary AI Racers and Minions. At least 40% of the field, rounded up, must remain Minions. The default is 30 total, 12 Minions and up to 18 members. A 100-character field with 40 Minions supports at most 60 members. The first joining member opens the lobby and supplies its immutable field size, Minion count and member limit. Members joining before the roster lock occupy ordinary AI places; reserved Minions are never replaced. Lower member limits reserve additional ordinary AI places.

The online lobby displays the authoritative total, member count and limit, AI Racer count, Minion count and percentage, plus the host. Preferences apply when opening a new lobby; joining an existing lobby keeps that host's settings. The private development pilot retains its original behavior unless population settings are explicitly enabled.

Overflow opens another lobby within the existing three-active-room limit. Later arrivals queue, and the 13-second roster lock still applies; this update does not introduce mid-race bot takeover. Sessions are bounded at 256 in population mode and the waiting queue at 48. The single-process, single-instance requirement still applies; these are bounded rooms, not an autoscaling global service.

Validation includes population normalization and boundary tests, an authenticated HTTP test routing 121 members across three 100-character rooms (60, 60 and 1 human members), reserved-Minions and room/token isolation assertions, and finite server simulation output. Browser gates exercise two authenticated desktop/touch clients in a 100-character field, plus a full-track race with all three weapon types using the 30-character default. Record their actual CI results before merging. Local timing measurements and emulated touch checks do not establish Render capacity or physical-device performance.
