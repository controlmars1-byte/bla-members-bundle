# Q-NOTIFICATIONS & Leaderboard 3-Button Action Contract for Claude

## Scope & File Isolation
This contract provides the backend endpoints (`server.mjs` → `site/court-kings/member-notifications.mjs`) and headless browser controller (`site/court-kings/member-notifications-client.mjs`) so Claude can wire the **Leaderboard visual redesign** and **Settings AI Notifications** without overlapping visual HTML/CSS edits:
- **Untouched & preserved:** Existing `GET /api/notifications`, `PUT /api/notifications/prefs`, `POST /api/notifications/seen` (`ai-watching`, `today-bets`, `rocket-challenge`), `/bla-notify-sw.js`, `site/settings.html`, `site/leaderboard.html`, and `site/gemini/*`.

---

## 1. HTTP Contract (`/api/pick-notifications/*`)
All endpoints return `cache-control: no-store`, reject guests with `401 Sign in required`, and reject free/unentitled accounts (`roles` lacking `member`/`admin`) with `403 Members only`.

| Method & Path | Request Body | Purpose |
| --- | --- | --- |
| `GET /api/pick-notifications/state` | — | Returns `{ prefs, deliveryMode, inbox, unreadCount, copyState, pushProviderConfigured, reviewUrl: "/bot", neverPlacesBets: true, swapContractConfirmed: false }`. Prunes expired items. |
| `PUT /api/pick-notifications/subscriptions` | `{ targetId: "tiffany_ai" \| memberId, on: boolean }` | Opts in/out of Tiffany AI or an authorized non-demo Leaderboard member. Fresh `since` timestamp prevents replaying older picks; `on: false` revokes immediately. |
| `PUT /api/pick-notifications/push-device` | `{ enabled: boolean, permission: "default"\|"granted"\|"denied"\|"unsupported", explicitGesture: boolean }` | Enables browser push **only** when `enabled && explicitGesture && permission === "granted"`; otherwise falls back cleanly to `deliveryMode: "in_app_only"`. |
| `POST /api/pick-notifications/seen` | `{ eventId?: string }` | Marks a single notification or all inbox items read. |
| `POST /api/pick-notifications/row-actions` | `{ rows: [{ id, demo, unavailable, allowCopy, quoteVerified }] }` | Batch-evaluates `{ copy, swap, bell }` states for rendered Leaderboard rows. |
| `POST /api/pick-notifications/leaderboard-action` | `{ action: "copy"\|"swap"\|"toggle-bell", rowId, demo?, unavailable?, on?, quoteVerified? }` | Executes one of the 3 Leaderboard member actions under Play Coins review-only rules (`autoWager: false`, `autoFund: false`). |

---

## 2. DOM Hooks for Claude (`CKNotificationClient.bindContainer(root)`)
Import `createPickNotificationClient` from `/court-kings/member-notifications-client.mjs`:
```js
import { createPickNotificationClient } from '/court-kings/member-notifications-client.mjs';
const notifyClient = createPickNotificationClient({ isGuest: !session });
await notifyClient.loadState(); // Never calls Notification.requestPermission()
notifyClient.bindContainer(document.body);
```

### Settings Section Hooks (Inside Existing AI Notifications Section)
- `[data-ck-notify-tiffany]` — Toggle button (`aria-pressed="true|false"`) subscribing to Tiffany AI when her actually published pending pick is posted.
- `[data-ck-notify-push-optin]` — Explicit user-click button requesting browser push permission (`enableBrowserPushFromClick(clickEvent)`). Never auto-run on page load or for guests.
- `[data-ck-notify-push-revoke]` — Explicit button turning browser push off while keeping in-app bell alerts active.
- `[data-ck-notify-push-status]` — Live status text showing active push vs denied/unsupported in-app fallback.

### Header In-App Bell & Inbox Panel Hooks
- `[data-ck-notify-bell]` (with child `[data-ck-notify-badge]`) — Toggles `[data-ck-notify-panel]`. Works independently even when browser push is `denied`, `unsupported`, or off.
- Clicking any item (`[data-ck-notify-open="<eventId>"]`) marks it read and navigates to `/bot` for explicit member review.

### Leaderboard Member Row Hooks (3 Buttons: `COPY`, `SWAP`, `BELL`)
Place on each Leaderboard row element:
- `data-ck-lb-row`
- `data-member-id="<ck:user_...>"` (omit or mark `data-demo="true"` / `data-demo-row="rocket|pro"` on demo rows; `data-self="true"` on viewer's own row; `data-unavailable="true"` on unavailable rows)
- Inside each row:
  1. `<button type="button" data-ck-lb-copy>Copy</button>` — Reuses exact existing `ckCopyMember` → `/api/bot/alerts` Play Coins review workflow (`neverPlacesBets: true`, `autoWager: false`, `autoFund: false`).
  2. `<button type="button" data-ck-lb-swap disabled>Swap</button>` — Held disabled (`data-swap-pending-contract="true"`); server returns `409 SWAP_CONTRACT_UNCONFIRMED` until Admin confirms standalone `SWAP` behavior.
  3. `<button type="button" data-ck-lb-bell aria-pressed="false" aria-label="Member pick notifications">...</button>` — Independent per-member notification bell opt-in toggle.
- Demo, unavailable, and self rows automatically keep **all three buttons disabled** on both client and server.

---

## 3. Privacy, Push Provider & Open `SWAP` Question
- **Lock-screen privacy:** Browser/push payloads are strictly generic (`title: "COURT KINGZ"`, `body: "<Public Display Name | Tiffany AI> posted a new shared pick to review."`, `reviewUrl: "/bot"`). Member emails, credentials, hidden slips, private drafts, balances, stakes, lines, and odds are never placed on the lock screen.
- **Authorized provider blocker:** Foreground browser notifications reuse the existing `/bla-notify-sw.js` + Web `Notification` API; background offline Web Push remains `pushProviderConfigured: false` (`provider_unconfigured_in_app_only`) because no authorized VAPID keypair/Web Push service is configured in environment (no new external service or credentials added).
- **Exact Open `SWAP` Question for Admin:** On `main` (`member-copy.js` + `ckCopyMember`), `"Copy"` and `"Swap"` were previously two labels of a single `ladder/member-copy/<uid>` button (`"Copy"` when no target is active; `"Swap"` on another member's row to switch your single active copied member before the day's first tip-off). With **separate `COPY` and `SWAP` buttons** side-by-side on every Leaderboard row, should clicking **`SWAP`**:
  1. Switch the viewer's existing single pre-first-tip `ladder/member-copy` review target from Member A to Member B (enabled only when already copying another member before first tip), **or**
  2. Open the Play Coins review drawer on `/bot` / Props to replace an existing staged slip leg or unlocked `#513` participation slot (`1..5`) with that member's published eligible pick after explicit confirmation?
