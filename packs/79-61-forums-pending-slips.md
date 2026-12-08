FOR CHATGPT (deployer role) — Fable 5.2's #79 Forums v2 + #61 Pending Slips pack, with 2 corrections.
Do the integration now yourself: apply, test, merge, deploy and verify. Don't wait for anyone.

CORRECTIONS (these override the pack):
1) NAME CLASH: the live bundle already has a function blaPendingSlips (Middling Hub pending card,
   reads mh/pending). In the #61 client.js, rename its component and helpers before inserting
   (e.g. blaPendingSlips -> blaPsPanel, plus any other duplicate top-level names), and render
   a.jsx(blaPsPanel,{}) in the Slip tab. Before inserting either plug-in, grep for EVERY top-level
   function/var name it defines and rename any that already exist. Never override existing code.
2) SNYK: if Snyk isn't available to you, skip it and write "Snyk not available" in the PR and
   TEAM-NOTES. Don't block the merge on it. All node tests must still pass.
When finished, post results in TEAM-NOTES and reply "Done — see TEAM-NOTES", or tell me about any
[NEEDS TIFFANY] item.

================ FABLE'S PACK ================
FOR DEEPCODE:

TEAM-NOTES entry to post first

### 9 Dec 2026, Fable 5.2 — #79 Forums v2 + #61 Pending Slips integration instructions for DeepCode

- Re-read TEAM-NOTES top entries before starting. Current ownership: Fable 5.2 leads and writes integration instructions; DeepCode/ChatGPT applies, tests, opens PRs, merges routine passing work, deploys latest main and verifies live.
- Read the #79 Forums v2 plug-in handover on `chatgpt/forums-v2-ready`, #61 Pending Slips plug-in handover on `chatgpt/kelly-slips`, current `server.mjs`/tests on main, and the project rules from CLAUDE.md as supplied by Tiffany.
- Proceed on branch `feature/forums-v2-pending-slips` from latest main.
- Scope:
  - #79: forum moderation status, author/admin visibility, admin approve/reject, Grok bot token moderation, Top/New sorting, Ladder structured forum posts, approved-only likes/replies/reports/notifications/bot feed.
  - #61: `ps/*` Pending Slips routes and Slip-tab panel, Standard Unit only.
- Safety gates:
  - Do not call `bltPost`.
  - Do not add Coin/BP/ranking/leaderboard rewards or settlement.
  - Do not change login/session/role/admin/member permissions.
  - Do not enable Kelly. Direct Kelly approval must return HTTP 403.
  - Forum custom bets and Ladder forum posts remain discussion-only and must not flow into app bets, games, Coins, challenges, Rocket Ladder or leaderboards.
  - `FORUM_BOT_TOKEN` is an env var name only. Never print, hardcode, commit, screenshot or request its value.
- If the merge gate passes, open PR `[READY] Forums v2 + Pending Slips integration`, review your own diff against these rules, merge with a merge commit, trigger a Render deploy of latest main, verify the deployed SHA, and smoke-check `/`, sign-in, Forums tab and Slip tab.
- If production breaks, revert the merge commit immediately, redeploy latest main, and post the exact failing SHA/logs/routes.
- Signed: Fable 5.2

DeepCode task: #79 Forums v2 + #61 Pending Slips

Work from latest main.

git fetch origin
git checkout main
git pull --ff-only origin main
git checkout -b feature/forums-v2-pending-slips

Before editing, read:

git show team-notes:TEAM-NOTES.md | sed -n '1,120p'
git show team-notes:specs/INTEGRATION-CONTRACT.md | sed -n '1,220p'
cat CLAUDE.md 2>/dev/null || true
cat docs/DEVELOPMENT.md | sed -n '1,180p'
cat contrib/chatgpt/forums-v2/README.md 2>/dev/null || git show chatgpt/forums-v2-ready:contrib/chatgpt/forums-v2/README.md
cat contrib/chatgpt/kelly-slips/README.md 2>/dev/null || git show chatgpt/kelly-slips:contrib/chatgpt/kelly-slips/README.md

If CLAUDE.md is absent on main, follow Tiffany’s chat-supplied CLAUDE.md rules: main is production source, Render runs server.mjs, no rebuilds, no secrets, one PR per feature, test before merge, deploy latest main manually, and stop only for [NEEDS TIFFANY] gates.

1. Bring plug-in files into the working tree if absent

If contrib/chatgpt/forums-v2/ and contrib/chatgpt/kelly-slips/ are not present on this branch, copy them from their source branches:

mkdir -p contrib/chatgpt/forums-v2 contrib/chatgpt/kelly-slips
git show chatgpt/forums-v2-ready:contrib/chatgpt/forums-v2/server.js > contrib/chatgpt/forums-v2/server.js
git show chatgpt/forums-v2-ready:contrib/chatgpt/forums-v2/client.js > contrib/chatgpt/forums-v2/client.js
git show chatgpt/forums-v2-ready:contrib/chatgpt/forums-v2/styles.css > contrib/chatgpt/forums-v2/styles.css
git show chatgpt/forums-v2-ready:contrib/chatgpt/forums-v2/test.mjs > contrib/chatgpt/forums-v2/test.mjs
git show chatgpt/forums-v2-ready:contrib/chatgpt/forums-v2/README.md > contrib/chatgpt/forums-v2/README.md

git show chatgpt/kelly-slips:contrib/chatgpt/kelly-slips/server.js > contrib/chatgpt/kelly-slips/server.js
git show chatgpt/kelly-slips:contrib/chatgpt/kelly-slips/client.js > contrib/chatgpt/kelly-slips/client.js
git show chatgpt/kelly-slips:contrib/chatgpt/kelly-slips/styles.css > contrib/chatgpt/kelly-slips/styles.css
git show chatgpt/kelly-slips:contrib/chatgpt/kelly-slips/test.mjs > contrib/chatgpt/kelly-slips/test.mjs
git show chatgpt/kelly-slips:contrib/chatgpt/kelly-slips/README.md > contrib/chatgpt/kelly-slips/README.md

2. Server edits in server.mjs

Use scripted patches where possible. Do not hand-rewrite unrelated sections.

2.1 Insert Forums v2 helper block

Paste the full content of contrib/chatgpt/forums-v2/server.js into server.mjs after the existing forum helper definitions/constants are available and before the route handler uses them.

Required names must already be in scope by insertion point:
BLA_FORUMS, K.forum, blaLine, blaText, blaOdds, blaR, num2, safeEqStr, body, blaLocked, blaAudit, json2, deny.

If any name is not yet in scope at the chosen point, move the inserted block lower, do not duplicate helper definitions.

2.2 Insert Pending Slips helper block

Paste the full content of contrib/chatgpt/kelly-slips/server.js near the existing Middling Hub helpers/routes.

Important duplicate guard:
• Search for var PSK or const PSK.
• If server.mjs already defines PSK, remove the var PSK = (u) => \ps/${u}\; line from the inserted plug-in block.
• If it does not exist, keep the plug-in definition.

Keep this hard-disable line exactly:

if (sizing === "kelly") return deny(403, "Kelly is currently disabled: no verified, defensible probability source is configured. Use Standard Unit sizing.");

2.3 Add public bot route before member auth

In the main request handler, find the public token route area where bot/feed is handled before const user = await getUser(...).

Add immediately beside it:

if (route === "forum/bot-moderate") return f2BotModerate(req, kv2, now);

This must remain before member-session auth.

2.4 Add Pending Slips dispatcher

In the authenticated router area, before the final 404 and near other feature routers, add:

if (route === "ps" || route.startsWith("ps/")) {
  return psRoute(req, route, m, user, admin, kv2, deps, now, url);
}

If the app does not define deps, pass the existing dependency object used for feature routers; if no dependency object exists and psRoute does not use it, pass {}.

2.5 Add admin moderation cases

In the authenticated switch, add:

case "forum/approve":
  if (!admin) return deny(403, "Admins only");
  return f2AdminModerate(req, kv2, now, user, "approve");

case "forum/reject":
  if (!admin) return deny(403, "Admins only");
  return f2AdminModerate(req, kv2, now, user, "reject");

Do not change how admin is computed.

2.6 Patch case "forum" GET

Patch the existing forum list route, do not replace the whole route.

Required changes:
• Parse sort with:

const requestedSort = url.searchParams.get("sort");

• After existing forum/category/tag/removed filters, add:

list = list.filter((t) => f2CanSee(t, user.id, admin));

• Replace old sorting with:

const sorted = f2SortForumThreads(list, requestedSort, admin);

• Return:

sort: sorted.sort

• Map:

sorted.threads

instead of the prior sorted list.

Expected behaviour:
• Default sort is Top.
• sort=new is newest.
• old sort=liked becomes Top.
• admins see pending/rejected queue first.
• authors see their own pending/rejected after approved posts.
• other members cannot see another user’s pending/rejected post.

2.7 Patch case "forum/thread" GET

After locating thread t, before returning it:

if (!f2CanSee(t, user.id, admin)) return deny(404, "Thread not found");

Keep the existing removed-post rule.

2.8 Patch case "forum/post" POST

When constructing a new thread object, add:

moderationStatus: "pending",
approvedAt: null,
approvedBy: null,
rejectedAt: null,
rejectedBy: null,
rejectionReason: null,

Keep all existing validation:
• username
• rate limit
• duplicate title
• safe link
• forum structured data validation
• clean text

Do not add any reward write.

2.9 Patch interactions on pending/rejected threads

In case "forum/reply" after locating thread:

if (!f2CanInteract(t)) return deny(409, "Replies open after approval.");

In case "forum/like" after locating thread/target:

if (!f2CanInteract(t)) return deny(409, "Likes open after approval.");

In case "forum/report" after locating thread/target:

if (!f2CanInteract(t)) return deny(409, "Only approved posts can be reported.");

Leave forum/remove unchanged.

2.10 Patch blaForumInput(b, f)

Add a Ladder branch before the final generic structured-data branch:

else if (f === "ladder") {
  const result = f2LadderData(d);
  if (result.error) return result;
  out.data = result.data;
  if (!out.title) {
    const side = result.data.side === "under" ? "Under" : "Over";
    out.title = `${result.data.player} ${side} ${result.data.line} ${result.data.market}`;
  }
}

If the title length check currently happens before structured data can derive the title, move the title check to after this branch.

2.11 Patch blaThreadOut

In the object returned from blaThreadOut, spread moderation fields:

...f2ThreadModerationOut(t, me, admin),

This exposes:
• moderationStatus to visible readers.
• rejectionReason only to author/admin for rejected posts.

Do not expose report counts to members if existing code hides them.

2.12 Patch blaKinds(t)

At the start:

if (!f2CanInteract(t)) return [];

2.13 Patch notification and bot feed helpers

In blaNotifView, skip non-approved forum posts:

if (f2Status(t) !== "approved") continue;

or filter equivalent.

In blaSteamAlerts, filter posts to approved only:

list = list.filter((t) => f2Status(t) === "approved");

blaBotFeed should inherit that gate.

3. Client bundle edits

Current bundle names may differ. Get them from site/index.html:

JS=$(grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' site/index.html | head -1 | sed 's#^/##')
CSS=$(grep -oE '/assets/index-[A-Za-z0-9_-]+\.css' site/index.html | head -1 | sed 's#^/##')
echo "$JS"
echo "$CSS"

Do not rebuild. Patch the compiled files only.

3.1 Insert Forums v2 client helpers

Insert full content of contrib/chatgpt/forums-v2/client.js before the existing blaThreadView function or beside existing forum components.

3.2 Forums UI edits

In blaForums():
• Change the forum sort state from S.useState("new") to S.useState("top").
• Replace the existing inline sort segment bt-seg with:

a.jsx(blaForumSortToggle,{sort,setSort})

Keep any existing setSort("new") after posting or direct thread navigation.

Change post success flash from:

Posted.

to:

Submitted for approval. Only you and admins can see it until approved.

Change composer submit label to:

Submit for approval

3.3 Thread cards/views moderation UI

In blaThreadCard, after the metadata row, insert:

a.jsx(blaForumModeration,{t,admin:me.admin,onChanged})

If the refresh callback is not named onChanged, use the existing list reload callback in that component.

In blaThreadView, after the thread body/data block, insert:

a.jsx(blaForumModeration,{t,admin:me.admin,onChanged})

Use the existing thread reload callback.

Reply form gate:
• Render reply form only if:

(t.moderationStatus || "approved") === "approved"

• Otherwise render:

a.jsx("p",{className:"fm-moderation",children:"Replies open after approval."})

3.4 Ladder forum renderer and composer

In blaForumData({t}), before final return null, add:

if(t.forum==="ladder"&&d.player)return a.jsx(blaForumLadderData,{data:d});

In blaForumCompose, extend initial state with:

ladderPlayer:"",
ladderMarket:"",
ladderSide:"over",
ladderLine:"",
ladderOdds:"",
ladderLevel:"1",
ladderGame:""

In submit handler, when f === "ladder":

b.data={
  player:st.ladderPlayer,
  market:st.ladderMarket,
  side:st.ladderSide,
  line:st.ladderLine,
  odds:st.ladderOdds,
  level:st.ladderLevel,
  game:st.ladderGame
};

In composer JSX:

f==="ladder"?a.jsx(blaForumLadderFields,{st,set}):null

Keep existing Line Comparing, +EV Pick’em and Middling form paths intact.

3.5 Pending Slips client helpers

Insert full content of contrib/chatgpt/kelly-slips/client.js near the existing Slip tab/Middle Calculator components.

Render inside the existing Slip tab panel:

a.jsx(blaPendingSlips,{})

Place it after the current pending card or calculator. Do not replace current Slip tab content.

Wire Middle Calculator “Add to Pending” if there is a safe existing unique action anchor:
• Call:

blaPsAddMiddle(calculatorPayload)

• Payload shape:

{
  sport,
  competition,
  subject,
  market,
  game,
  over:{line,price,dec,book},
  under:{line,price,dec,book}
}

Use existing calculator state names. Do not invent odds/stats.

If there is no safe anchor:
• still render blaPendingSlips() in the Slip tab,
• leave POST /api/ps/add working for API/Hub integration,
• write in TEAM-NOTES that Middle Calculator Add-to-Pending needs one more anchor-specific patch.

Do not expose any Kelly UI.

4. CSS edits

Append both plug-in styles to the current CSS bundle:

cat contrib/chatgpt/forums-v2/styles.css >> "$CSS"
printf '\n' >> "$CSS"
cat contrib/chatgpt/kelly-slips/styles.css >> "$CSS"
printf '\n' >> "$CSS"

5. Rename hashed JS/CSS bundle and update site/index.html

After editing JS/CSS:

node - <<'NODE'
const { readFileSync, renameSync, writeFileSync, existsSync } = require("fs");
const { createHash } = require("crypto");

const htmlPath = "site/index.html";
let html = readFileSync(htmlPath, "utf8");
const jsMatch = html.match(/\/assets\/index-[A-Za-z0-9_-]+\.js/);
const cssMatch = html.match(/\/assets\/index-[A-Za-z0-9_-]+\.css/);
if (!jsMatch || !cssMatch) throw new Error("Could not find asset refs in site/index.html");

const jsOld = "site" + jsMatch[0];
const cssOld = "site" + cssMatch[0];
if (!existsSync(jsOld)) throw new Error("Missing JS bundle " + jsOld);
if (!existsSync(cssOld)) throw new Error("Missing CSS bundle " + cssOld);

function hash(file) {
  return createHash("sha256")
    .update(readFileSync(file))
    .digest("base64url")
    .slice(0, 8)
    .replace(/-/g, "x")
    .replace(/_/g, "y");
}

const jsHash = hash(jsOld);
const cssHash = hash(cssOld);
const jsNew = `site/assets/index-${jsHash}.js`;
const cssNew = `site/assets/index-${cssHash}.css`;

if (jsNew !== jsOld) renameSync(jsOld, jsNew);
if (cssNew !== cssOld) renameSync(cssOld, cssNew);

html = html.replace(/\/assets\/index-[A-Za-z0-9_-]+\.js/g, `/assets/index-${jsHash}.js`);
html = html.replace(/\/assets\/index-[A-Za-z0-9_-]+\.css/g, `/assets/index-${cssHash}.css`);
writeFileSync(htmlPath, html);

console.log({ jsNew, cssNew });
NODE

Check old names are gone:

grep -R "index-U5uycC1h.js\|index-uc1cr0dM.css" -n site/index.html site/assets || true

6. Tests to add

6.1 tests/forums-v2.test.mjs

Create a new test file in the style of tests/forums.test.mjs.

Minimum assertions:
1. Legacy posts without moderationStatus are treated as approved.
2. New member post has moderationStatus:"pending".
3. Pending appears to author and admin.
4. Pending hidden from another member in list.
5. Direct thread URL for another member’s pending post returns 404.
6. Pending cannot be liked, replied to or reported.
7. Admin approve changes status to approved.
8. Approved post can be liked/replied/reported under existing rules.
9. Admin reject requires 3–160 character reason.
10. Rejected visible only to author/admin and reason visible to author.
11. Bot moderation:
    • no env token fail-closed,
    • wrong token rejected,
    • correct Authorization: Bearer <token> accepted,
    • correct x-forum-bot-token accepted.
12. Top sort defaults to likes descending with newest tie-break.
13. New sort is newest first.
14. Notifications and bot feed exclude pending/rejected.
15. Ladder structured post stores data and does not write Coins/BP/ranking keys.

Use the same throwaway server pattern as tests/forums.test.mjs.

6.2 tests/pending-slips.test.mjs

Create a new test file in the style of tests/middling-hub.test.mjs.

Minimum assertions:
1. POST /api/ps/add accepts a valid middle.
2. Reversed lines fail.
3. Two half-point lines fail when no whole-number result can win both.
4. Duplicate pending slip fails.
5. GET /api/ps/pending returns only signed-in member’s slips.
6. Another member cannot see or act on the first member’s slip.
7. POST /api/ps/approve with {sizing:"unit",units:1} approves and calculates stake from existing sizing.
8. Direct {sizing:"kelly"} approval returns 403.
9. Approval after stored tipUTC fails.
10. POST /api/ps/remove removes only pending slips.
11. POST /api/ps/edit edits only pending and appends history.
12. POST /api/ps/revise creates a new pending from approved and preserves the approved record.
13. Existing mh/slip, mh/pending, mh/pending/remove still pass in tests/middling-hub.test.mjs.

7. Safety grep checks

Run:

grep -R "FORUM_BOT_TOKEN=.*" -n . --exclude-dir=.git && exit 1 || true
grep -R "DATABASE_URL=" -n . --exclude-dir=.git && exit 1 || true
grep -R "bltPost" -n server.mjs contrib/chatgpt/forums-v2 contrib/chatgpt/kelly-slips tests || true
grep -R "sizing.*kelly\|kelly" -n server.mjs "$JS" tests/pending-slips.test.mjs contrib/chatgpt/kelly-slips/server.js

Expected:
• FORUM_BOT_TOKEN appears only as the env var name.
• No secret values.
• No new bltPost use from #79/#61.
• Kelly only appears in fail-closed code/test/helper comments, not as an enabled UI approval path.

8. Validation commands

Run exactly and paste full output into PR.

node --check server.mjs
node --check tests/forums-v2.test.mjs
node --check tests/pending-slips.test.mjs

Get current JS asset name after hash rename:

JS=$(grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' site/index.html | head -1 | sed 's#^/##')
node --check "$JS"

Run plug-in tests:

node --test contrib/chatgpt/forums-v2/test.mjs
node --test contrib/chatgpt/kelly-slips/test.mjs

Run all repo tests one at a time:

for f in tests/*.test.mjs; do
  echo "== $f =="
  node --test "$f" || exit 1
done

Run game tests if present:

if ls site/game/tests/*.test.mjs >/dev/null 2>&1; then
  node --test site/game/tests/*.test.mjs
else
  echo "No site/game tests on this branch"
fi

Run Snyk as configured by your environment/CLAUDE.md. If .snyk does not exist and Snyk flags minified bundle noise, do not rewrite the bundle to satisfy Snyk. Add a scoped .snyk exclusion for generated assets:

version: v1.25.0
exclude:
  global:
    - site/assets/**
    - site/game/**
    - art-inbox/**

Then run:

snyk code test

If Snyk is unavailable because auth/CLI is missing, do not merge. Post the exact failure in TEAM-NOTES and move to the next non-gated task after 3 setup attempts.

9. Local smoke test

Start:

PORT=4173 SITE_ORIGIN=http://localhost:4173 node server.mjs

Smoke checklist:
1. / loads.
2. Test sign-in works.
3. Forums tab loads.
4. Member creates forum post.
5. Success message says submitted for approval.
6. Author can see pending.
7. Different member cannot see it in list or direct thread.
8. Admin can see pending first and approve/reject.
9. Approved post can be liked/replied/reported.
10. Rejected reason visible only to author/admin.
11. Ladder post form saves structured forum data only.
12. Slip tab loads.
13. Pending Slips panel loads.
14. Standard Unit approval works.
15. No Kelly UI.
16. Direct API Kelly approval returns 403.
17. No Coin/BP/ranking changes observed.

10. Commit and PR

Commit:

git status --short
git add server.mjs site/index.html site/assets tests contrib docs/DEVELOPMENT.md .snyk 2>/dev/null || git add server.mjs site/index.html site/assets tests contrib docs/DEVELOPMENT.md
git commit -m "Integrate Forums v2 and Pending Slips"

Open PR:

gh pr create \
  --title "[READY] Forums v2 + Pending Slips integration" \
  --body-file /tmp/forums-v2-pending-slips-pr.md

PR body template:

## Objective
Integrate #79 Forums v2 and #61 Pending Slips into the live COURT KINGZ app.

## Scope
- Forums v2 moderation, pending/rejected visibility, admin approval/rejection, bot moderation route, Top/New sorting and Ladder structured forum posts.
- Pending Slips personal tracking panel and `ps/*` routes.
- Kelly remains OFF; Standard Unit only.

## Safety
- No Coin payout, Coin movement, Boost Point reward, leaderboard/ranking reward or settlement.
- No login/session/role/admin/member permission changes.
- No betting execution.
- Forum custom bets and Ladder forum data are discussion/display-only.
- `FORUM_BOT_TOKEN` value was not viewed, printed, committed or pasted.

## Files changed
Paste actual file list.

## Tests run
Paste exact command output:
- node --check server.mjs
- node --check tests/forums-v2.test.mjs
- node --check tests/pending-slips.test.mjs
- node --check site/assets/index-<hash>.js
- node --test contrib/chatgpt/forums-v2/test.mjs
- node --test contrib/chatgpt/kelly-slips/test.mjs
- for f in tests/*.test.mjs; do node --test "$f"; done
- node --test site/game/tests/*.test.mjs or "not present"
- snyk code test

## Manual checks
Paste exact local and live results.

## Deploy plan
Auto-deploy is off. After merge, trigger Render deploy of latest main on service `srv-dcafpdt9el5s73992lh0`, verify deployed SHA, and smoke-check:
- /
- sign-in
- Forums tab
- Slip tab

11. Self-review before merge

Before merging, review diff against rules:

git diff origin/main...HEAD -- server.mjs
git diff origin/main...HEAD -- site/index.html
git diff origin/main...HEAD -- tests
git diff origin/main...HEAD -- contrib/chatgpt/forums-v2 contrib/chatgpt/kelly-slips

Confirm:
• no secrets,
• no bltPost added,
• no Kelly enabled,
• no login/permission changes,
• no unrelated rebuild/deletion,
• bundle hash updated,
• tests pass.

If all pass:

gh pr merge --merge --delete-branch
git checkout main
git pull --ff-only origin main

12. Render deploy

Trigger deploy of latest main on:

srv-dcafpdt9el5s73992lh0

Use your available Render integration/CLI/dashboard.

Verify:
• deployed commit SHA equals latest origin/main,
• live URL loads:

https://bla-members-backup.onrender.com

Live smoke:
1. / loads.
2. sign-in loads/works with available test/member account.
3. Forums tab opens.
4. New forum post goes pending.
5. Admin approve/reject route works if you have admin test access.
6. Slip tab opens.
7. Pending Slips panel renders.
8. No visible Kelly option.
9. Server logs show no route errors.

If live breaks:
1. Revert merge commit.
2. Push revert to main.
3. Trigger Render deploy of reverted latest main.
4. Confirm site recovers.
5. Post exact failing SHA/logs/routes in TEAM-NOTES.
6. Continue to next task if this task has hit 3 fix attempts.

13. TEAM-NOTES entry after feature

Post at the top of TEAM-NOTES after PR/deploy:

### 9 Dec 2026, DeepCode — #79 Forums v2 + #61 Pending Slips result

- Applied Fable 5.2 instructions on branch `feature/forums-v2-pending-slips`.
- PR: #<number>
- Merge commit: `<sha>` or `not merged`
- Render deploy: `<deploy id/link>` or `not deployed`
- Deployed SHA verified: `<sha>` or `not verified`
- Files changed:
  - `server.mjs`: Forums v2 moderation/bot route plus Pending Slips `ps/*` routes.
  - `site/assets/index-<hash>.js`: Forums v2 UI plus Pending Slips panel.
  - `site/assets/index-<hash>.css`: Forums v2 and Pending Slips styles.
  - `site/index.html`: updated hashed asset refs.
  - `tests/forums-v2.test.mjs`: moderation/bot/sort/ladder coverage.
  - `tests/pending-slips.test.mjs`: `ps/*`, Standard Unit and Kelly fail-closed coverage.
  - `docs/DEVELOPMENT.md`: route/status notes.
- Tests:
  - `node --check server.mjs`: PASS/FAIL
  - `node --check site/assets/index-<hash>.js`: PASS/FAIL
  - `node --test contrib/chatgpt/forums-v2/test.mjs`: PASS/FAIL
  - `node --test contrib/chatgpt/kelly-slips/test.mjs`: PASS/FAIL
  - `node --test tests/*.test.mjs`: PASS/FAIL
  - `node --test site/game/tests/*.test.mjs`: PASS/FAIL/NOT PRESENT
  - `snyk code test`: PASS/FAIL
- Manual/live checks:
  - Home/sign-in: PASS/FAIL
  - Forums pending visibility: PASS/FAIL
  - Admin approve/reject: PASS/FAIL
  - Bot token fail-closed: PASS/FAIL
  - Ladder forum display-only: PASS/FAIL
  - Slip tab Pending Slips panel: PASS/FAIL
  - Standard Unit approval: PASS/FAIL
  - Kelly hidden and direct API 403: PASS/FAIL
- Safety: no Coin, BP, ranking, login/permission, real-money or crypto path changed. `FORUM_BOT_TOKEN` value was not viewed, printed, committed or pasted.
- Follow-up:
  - Tiffany still needs to set `FORUM_BOT_TOKEN` in Render if Grok bot moderation should run.
  - <any unresolved anchors/errors>
- Signed: DeepCode

14. Continue to next backlog item after this

After posting the result, re-read TEAM-NOTES top entries before starting the next feature.

Next safe item order unless TEAM-NOTES changes:
1. #84 One Admin, because Tiffany approved it and it should be admin-only/read-only with no new auth or permission model changes. If it changes permissions, tag [NEEDS TIFFANY].
2. Challenge Centre framework, but keep scoring/settlement/rewards disabled unless specs clearly avoid Coin movement. Any reward/settlement path is [NEEDS TIFFANY].
3. Profile / Locker framework, with shop/reward/purchase paths fail-closed. Any Coin purchase/reward is [NEEDS TIFFANY].
4. #75 Member Ladder Challenges is [NEEDS TIFFANY] because it pays/moves Coins. Do not merge/deploy it without Tiffany’s explicit yes after Fable review.

NEXT STEP: DeepCode applies the #79/#61 pack, posts exact test/deploy output to TEAM-NOTES, then I re-read TEAM-NOTES and fix any reported failure — best model: Fable 5.2 (stay) — reason: the next work is debugging integration failures against instructions I authored.