# COURT KINGZ Forums V2 — plug-in package

**Branch:** `chatgpt/forums-v2`  
**Scope:** Forums only. Member-created custom bets remain discussion posts and have NO effect on app bets, games, Rocket Ladder, Member Ladder Challenges, Coins, Boost Points, leaderboards or rankings.

## Files
- `server.js` — moderation, visibility, Top/New sorting, ladder-post validation and token-auth helpers.
- `client.js` — Top/New toggle, moderation controls and Ladder structured-post renderer.
- `styles.css` — moderation and Ladder-card styling.
- `test.mjs` — node:test coverage for legacy compatibility, pending/rejected visibility, interaction gates, Top/New sorting, Ladder validation, bot-token fail-closed behaviour and absence of reward writes.

Run locally with `node --test contrib/chatgpt/forums-v2/test.mjs`. This contribution has not yet been run in the repository runtime; Claude must run it and the full forum regression suite during integration.

## Behaviour
- Every new post in Line Comparing, +EV Pick'em, Middling and Ladder is created as `moderationStatus:"pending"`.
- Pending posts are visible only to the author and admins. Rejected posts remain visible only to the author and admins, with the short rejection reason shown to the author.
- Admins can approve or reject pending posts from the thread card. Reject requires a 3–160 character reason.
- Grok can approve/reject only through `POST /api/forum/bot-moderate`, authenticated by the `FORUM_BOT_TOKEN` environment variable. The token is never hardcoded, committed or sent through chat. The endpoint accepts `Authorization: Bearer <token>` or `x-forum-bot-token: <token>`.
- Existing posts with no moderation field are treated as approved; no migration is required.
- Members can like, reply to and report approved posts only. Existing likes, replies, reports and author/admin remove/restore behaviour are retained.
- Notifications and the Master Bot Steam feed include approved posts only.
- Forum sorting is **Top** by default (likes descending, newest first for ties) or **New** (newest first). Old `sort=liked` links are treated as Top.
- The Ladder forum receives a structured custom-pick form (player, market, side, line, odds, level and optional game). These values are display-only forum data; they are never copied into app bet slips or any challenge/Coins ledger.
- Line Comparing, +EV Pick'em and Middling retain their existing structured forms. Middling retains the existing over/under and “Middle analysis” preview; it does not invoke the old Middling Hub reward/ranking paths.
- No forum post earns Coins, Boost Points, prizes or ranking points. No new rewards or leaderboard writes are added.

## Server integration instructions

### 1. Helper insertion
Paste `server.js` after the existing forum helper definitions/constants are available (it uses `BLA_FORUMS`, `K.forum`, `blaLine`, `blaText`, `blaOdds`, `blaR`, `num2`, `safeEqStr`, `body`, `blaLocked`, `blaAudit`, `json2` and `deny`).

### 2. Bot route before the member-session check
In the main request handler, the existing `bot/feed` public-token route is before `const user = await getUser(...)`. Add immediately beside it:
```js
if (route === "forum/bot-moderate") return f2BotModerate(req, kv2, now);
```
This is deliberately before the member-session requirement so Grok can use the separate bot token without a member login.

### 3. Admin routes
Add these cases to the authenticated route switch:
```js
case "forum/approve":
  if (!admin) return deny(403, "Admins only");
  return f2AdminModerate(req, kv2, now, user, "approve");
case "forum/reject":
  if (!admin) return deny(403, "Admins only");
  return f2AdminModerate(req, kv2, now, user, "reject");
```

### 4. Existing forum route patches
Apply these small changes to the existing routes; do not replace the forum store or existing actions.

- **`case "forum"` GET:** change sort parsing to `const requestedSort = url.searchParams.get("sort");`; filter with `f2CanSee(t, user.id, admin)` in addition to the existing forum/removed filters; call `const sorted = f2SortForumThreads(list, requestedSort, admin)`; return `sort:sorted.sort` and map `sorted.threads`. This puts an admin's pending/rejected queue first, keeps member-owned pending posts visible to their author, and applies Top/New ranking only to approved posts.
- **`case "forum/thread"` GET:** return 404 if `!f2CanSee(t, user.id, admin)` (keep the existing removed-post rule).
- **`case "forum/post"` POST:** when constructing the new thread, add:
  ```js
  moderationStatus: "pending",
  approvedAt: null, approvedBy: null,
  rejectedAt: null, rejectedBy: null, rejectionReason: null
  ```
  Keep the existing username, rate-limit, URL and duplicate-title checks. Do not add a Coins/BP award.
- **`case "forum/reply"` POST:** after locating the thread, add `if (!f2CanInteract(t)) return deny(409, "Replies open after approval.");`.
- **`case "forum/like"` POST:** after locating the thread/target, add `if (!f2CanInteract(t)) return deny(409, "Likes open after approval.");`.
- **`case "forum/report"` POST:** after locating the thread/target, add `if (!f2CanInteract(t)) return deny(409, "Only approved posts can be reported.");`.
- Leave **`forum/remove`** unchanged so author delete and admin remove/restore remain available.

### 5. Existing helper patches
- In `blaForumInput(b,f)`, add a `else if (f === "ladder")` branch that calls `f2LadderData(d)`; return its error if present, otherwise assign `out.data = result.data`. If the title is blank, derive it from player + side + line + market. Keep the existing title minimum check.
- In `blaThreadOut`, spread `...f2ThreadModerationOut(t, me, admin)` into the returned object. This exposes status to visible readers and exposes rejection reason only to author/admin.
- In `blaKinds(t)`, return `[]` immediately when `!f2CanInteract(t)`.
- In `blaNotifView`, skip posts when `f2Status(t) !== "approved"`.
- In `blaSteamAlerts`, filter to `f2Status(t) === "approved"`; `blaBotFeed` then inherits the same moderation gate.

## Client integration instructions
Paste `client.js` alongside the existing forum components, before `blaThreadView`.

1. In `blaForums()`, change initial sort state from `S.useState("new")` to `S.useState("top")`.
2. Replace the existing inline `bt-seg` with:
   `a.jsx(blaForumSortToggle, {sort, setSort})`.
3. Keep the existing `setSort("new")` when navigating directly to a thread or after posting. Change the post success flash from `Posted.` to `Submitted for approval. Only you and admins can see it until approved.`.
4. In `blaThreadCard`, insert `a.jsx(blaForumModeration, {t, admin:me.admin, onChanged})` after the metadata row.
5. In `blaThreadView`, insert the same moderation component after the thread body. Render the reply form only when `t.moderationStatus === "approved"`; otherwise show “Replies open after approval.”
6. In `blaForumData({t})`, before the final `return null`, add:
   `if (t.forum === "ladder" && d.player) return a.jsx(blaForumLadderData, {data:d});`
7. In `blaForumCompose`, add Ladder fields to state: `ladderPlayer:"", ladderMarket:"", ladderSide:"over", ladderLine:"", ladderOdds:"", ladderLevel:"1", ladderGame:""`. In submit, when `f === "ladder"`, send `b.data={player:st.ladderPlayer,market:st.ladderMarket,side:st.ladderSide,line:st.ladderLine,odds:st.ladderOdds,level:st.ladderLevel,game:st.ladderGame}`. Add the form branch `f === "ladder" ? a.jsx(blaForumLadderFields,{st,set}) : null`. Keep the existing Middling over/under form and its Middle analysis preview intact.
8. Change the composer submit label to **Submit for approval**. The post success callback must show the pending message above, not imply publication.

Append `styles.css` to the existing stylesheet.

## Render configuration — Tiffany/Claude action required
For Grok bot moderation to work, set a new secret environment variable on the existing Render web service:
- Name: `FORUM_BOT_TOKEN`
- Value: a newly generated random secret of at least 24 characters.

Do not put the value in source code, PRs, TEAM-NOTES, screenshots or chat. Do not change any existing environment variables. After saving the variable, restart/redeploy the service through Claude's normal approved deployment process. ChatGPT has not set this secret.

Example bot request (placeholder only; never use the placeholder as a real token):
```http
POST /api/forum/bot-moderate
Authorization: Bearer <FORUM_BOT_TOKEN>
Content-Type: application/json

{"id":"t123","action":"approve"}
```
Reject:
```json
{"id":"t123","action":"reject","reason":"Missing the listed market and odds source."}
```

## Safety and regression checklist
- Pending post is visible to its author and admins, but not another member (list and direct thread URL).
- Rejected post is hidden from other members and the author sees the short reason.
- Admin approve/reject works; non-admin member cannot use admin routes.
- Bot route rejects missing/wrong token, rejects when env var is absent/too short, and accepts only the configured token.
- Pending/rejected posts cannot be liked, replied to or reported.
- Approved posts retain existing like/reply/report/remove/restore behaviour.
- Existing posts with no moderationStatus remain visible and approved.
- Top is the default; likes desc then newest tie-break; New is newest first.
- All four forums use structured forms; Middling math preview remains intact.
- Ladder form data is only stored/rendered in Forums and never flows into app bets, games, Coins, BP, rankings or challenge systems.
- Notifications and Master Bot Steam feed exclude pending/rejected posts.
- No `bltPost`, Boost Point award, reward or ranking call is added to forum flows.
- Run the full repository test/build suite after integration. No production deployment by ChatGPT.

## Current status
Plug-in files only. ChatGPT has not edited `server.mjs` or `site/assets/`, has not configured Render secrets, and has not run the full app test/build suite. Claude must integrate, test and coordinate the secret with Tiffany before enabling Grok moderation.
