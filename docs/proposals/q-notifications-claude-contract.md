# Q-NOTIFICATIONS & Leaderboard 3-Button Action Contract for Claude

## Scope & File Isolation
This contract provides the backend endpoints (`server.mjs` → `site/court-kings/member-notifications.mjs`) and headless browser controller (`site/court-kings/member-notifications-client.mjs`) so Claude can wire **Settings AI Notifications** and the **Leaderboard visual redesign** without overlapping visual HTML/CSS edits:
- **Untouched & preserved:** Existing `GET /api/notifications`, `PUT /api/notifications/prefs`, `POST /api/notifications/seen` (`ai-watching`, `today-bets`, `rocket-challenge`), `/bla-notify-sw.js`, `site/settings.html`, `site/leaderboard.html`, and `site/gemini/*`.

---

## 1. Independent Opt-In Channels & Sources Matrix
- **Independent Delivery Channels (Users may enable either, both, or neither):**
  1. **Email Notifications (`prefs.emailChannel`):** Member enters an email address and **must verify ownership** via single-use hashed token before any alerts are sent (`409 EMAIL_NOT_VERIFIED` if toggled on prior to verification). Uses the existing authorized single-recipient mail delivery adapter (`Cloudflare Email Sending → Webhook → Resend`, gated off until `CK_PICK_EMAIL_LIVE=1`, **never** bulk lists or exposed raw addresses; state returns only `maskedEmail` such as `p***r@example.test`). Changing the email address or unsubscribing immediately revokes previous consent and invalidates prior tokens.
  2. **Browser Push (`prefs.pushDevice`):** Enabled **only** after an explicit user click gesture + `Notification.permission === "granted"` (never auto-enabled, never prompts guests or on page load); `denied` or `unsupported` cleanly falls back to in-app/email choices.
  3. **In-App Notification Bell / List (`inbox`):** Always available to subscribed entitled members regardless of Email or Browser Push state.
- **Independent Eligible Sources (Notify only when actually published & pre-tip eligible):**
  1. **Tiffany AI (`targetId: "tiffany_ai"`):** Requires `publishToMembers === true`, `status === "PENDING"`, verified pre-tip schedule, and `odds > 1`.
  2. **Followed Leaderboard Member (`targetId: "<ck:user_...>"`):** Real non-demo listed member with `shared === true`, `allowCopy !== false`, `status === "PENDING"`, pre-tip schedule, and `odds > 1`.
  3. **AI Watching (`targetId: "ai_watching"`):** Requires `published === true`, active pre-tip schedule, and non-draft/non-private status.
- **Deduplication & Privacy:** One deduplicated event per opted channel (`pick-notify/dedup/<eventId>:<recipientId>:<channel>`). Both Email and Browser Push payloads contain generic non-sensitive copy only and open the site's authenticated review page (`/bot`), never exposing private pick details to unauthorized readers and never auto-funding or placing a slip.

---

## 2. HTTP Contract (`/api/pick-notifications/*`)
All endpoints return `cache-control: no-store`. One-click token unsubscribe (`email/unsubscribe?token=...`) works signed out; all other routes reject guests (`401`) and free/community accounts (`403`).

| Method & Path | Request Body | Purpose |
| --- | --- | --- |
| `GET /api/pick-notifications/state` | — | Returns `{ prefs, deliveryMode, inbox, unreadCount, copyState, emailLiveEnabled, pushProviderConfigured, reviewUrl: "/bot", neverPlacesBets: true, swapContractConfirmed: false }`. |
| `PUT /api/pick-notifications/subscriptions` | `{ targetId: "tiffany_ai" \| "ai_watching" \| memberId, on: boolean }` | Independent opt-in/out per source. Fresh `since` blocks stale replay; `on: false` revokes immediately. |
| `POST /api/pick-notifications/email/request-verify` | `{ email: string }` | Enters/changes alert email, revokes any prior email consent, and dispatches single-use 30-min ownership verification token. |
| `POST /api/pick-notifications/email/verify` | `{ token: string }` | Verifies ownership of pending email and enables `emailChannel`. |
| `PUT /api/pick-notifications/email` | `{ enabled: boolean }` or `{ email: string }` | Toggles verified Email channel on/off (`409 EMAIL_NOT_VERIFIED` if unverified), or changes email (revoking prior consent). |
| `POST` / `GET /api/pick-notifications/email/unsubscribe` | `{ token?: string }` or `?token=...` | Immediately revokes email consent and clears stored private address (works signed in or via one-click email token). |
| `PUT /api/pick-notifications/push-device` | `{ enabled: boolean, permission, explicitGesture: boolean }` | Enables Browser Push only when `enabled && explicitGesture && permission === "granted"`. |
| `POST /api/pick-notifications/seen` | `{ eventId?: string }` | Marks one or all in-app notifications read. |
| `POST /api/pick-notifications/row-actions` | `{ rows: [...] }` | Batch-evaluates `{ copy, swap, bell }` states for Leaderboard rows. |
| `POST /api/pick-notifications/leaderboard-action` | `{ action: "copy"\|"swap"\|"toggle-bell", rowId, demo?, unavailable?, on?, quoteVerified? }` | Executes Leaderboard member actions (`autoWager: false`, `autoFund: false`). |

---

## 3. DOM Hooks for Claude (`CKNotificationClient.bindContainer(root)`)
```js
import { createPickNotificationClient } from '/court-kings/member-notifications-client.mjs';
const notifyClient = createPickNotificationClient({ isGuest: !session });
await notifyClient.loadState(); // Never calls Notification.requestPermission()
notifyClient.bindContainer(document.body);
```

### Settings AI Notifications Controls
- **Sources:**
  - `[data-ck-notify-tiffany]` — Toggle button (`aria-pressed="true|false"`) for Tiffany AI published picks.
  - `[data-ck-notify-ai-watching]` — Toggle button (`aria-pressed="true|false"`) for AI Watching published entries.
- **Email Notifications (Independent Channel 1):**
  - `form[data-ck-notify-email-form]` containing `input[data-ck-notify-email-input]` — Submits email for ownership verification (changing address revokes prior consent).
  - `[data-ck-notify-email-toggle]` — Toggle button (`aria-pressed="true|false"`, disabled until `emailChannel.verified === true`).
  - `[data-ck-notify-email-unsub]` — Revokes/unsubscribes email alerts immediately.
  - `[data-ck-notify-email-status]` — Live masked status text.
- **Browser Push (Independent Channel 2):**
  - `[data-ck-notify-push-optin]`, `[data-ck-notify-push-revoke]`, `[data-ck-notify-push-status]`.

### Leaderboard Row Controls (`[data-ck-lb-row]`)
- `[data-ck-lb-copy]` (existing `ckCopyMember` → `/api/bot/alerts` Play Coins review workflow), `[data-ck-lb-swap]` (held disabled / `409 SWAP_CONTRACT_UNCONFIRMED`), `[data-ck-lb-bell]` (per-member `aria-pressed` alert toggle). Demo, unavailable, and self rows disable all 3 buttons.

---

## 4. Remaining Production Gates & Open `SWAP` Question
- **Email & Background Push Production Gate:** Outbound notification email reuses `ckSendPasswordResetEmail` (`Cloudflare Email Sending → Webhook → Resend`) and stays gated off (`CK_PICK_EMAIL_LIVE !== "1"`) until verified data and Admin release approval; background VAPID Web Push remains `pushProviderConfigured: false` (foreground browser notifications reuse `/bla-notify-sw.js` + Web `Notification`).
- **Exact Open `SWAP` Question for Admin:** With separate **`COPY`** and **`SWAP`** buttons side-by-side on every Leaderboard row, should **`SWAP`**:
  1. Switch the viewer's existing single pre-first-tip `ladder/member-copy` review target from Member A → Member B, **or**
  2. Open the Play Coins review drawer on `/bot` / Props to replace a staged slip leg or unlocked `#513` participation slot (`1..5`) after explicit confirmation?
