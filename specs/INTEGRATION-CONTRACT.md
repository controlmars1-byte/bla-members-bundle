# How to build a feature so Claude can plug it in (read before any app build)

The live app is one compiled React file and one server file. You never edit them. You deliver a feature as
plug-in files in `contrib/chatgpt/<feature>/`, Claude pastes them in, runs the tests and deploys.

## server.js — one module, one router
- Plain JS functions and `var` constants, no imports, no npm packages.
- Export nothing; define `async function <prefix>Route(req, route, m, user, admin, kv2, deps, now, url)` that
  handles every route starting with your prefix (e.g. `cc/`, `lad/`, `lp/`, `lb/`, `pro/`). Claude adds one line
  to the dispatcher: `if (route === "lad" || route.startsWith("lad/")) return ladRoute(...)`.
- Storage: `await kv2.get(key)` / `await kv2.set(key, value)` (JSON values). Pick keys under your prefix,
  e.g. `lad/entry/<id>`. Never touch other features' keys except through their helpers below.
- Serialise writes with `blaLocked("<prefix>", async () => { ... })`. Respond with `json2(status, body)` or
  `deny(status, "Plain-English message")`. Read JSON with `await body(req)`; clean input with `str(v, max)`,
  `num2(v)`, `clean(v, max)`. IDs: `bltId("X", Date.now())`. Admin actions: `await blaAudit(kv2, user, action, detail)`.
  Rate limits: `blaRateOk(key, max, windowMs, nowMs)`.
- **Coins** (existing ledger, amounts in hundredths): use a unit of work `const uow = bltUow(kv2)`, then
  `await bltPost(uow, uid, type, amountC, nowIso, { ref, audit: { by, reason } })` and `await uow.commit()`.
  `ref` must be unique per event so nothing is charged or paid twice. Member's account: `BK.acct(uid)`.
  Entry fees use type "stake"-like debits; add new types only if needed and say so in README.
- **Boost Points** (existing ledger, whole numbers): `const uow = mhUow(kv2)`;
  `await bpPost(uow, uid, amount, type, nowIso, { ref, reason })`; `await uow.commit()`.
- **NBA data**: `await bltGames(fetchJson, nowMs)` (today's games: gameId, away, home, status 1/2/3, tipUTC),
  `await bltBox(fetchJson, gameId, nowMs)`, `bltPlayer(box, name)`, `bltStat(market, player.statistics)`,
  `bltMarket(text)` (market codes PTS, REB, AST, PRA, PA, PR, RA, 3PM, ...). `fetchJson = deps.fetchJson || bltFetch`.
- **Selections members may pick** (Ai Watching + Today's props): `bltListed(await kv2.get(K.research))` returns
  `{ key, market, side, lineNum, odds, game }[]`; Tiffany's markets are in `await kv2.get(BK.markets)`.
- **Rocket Ladder / Launch Pad levels**: `blaRocketLevelsOf(await kv2.get(K.rocket(uid)))` (array of launched
  levels); level names `["Starter","Ignition","Blue Flame","Reinforced Hull","Twin Engines","Orbit",
  "Advanced Flight","Hyperdrive","Elite","Victory"]`; Orbit = level 6. Don't change Rocket Ladder rules.
- Members: `user.id`, `user.email`, `admin` (bool). Free accounts never reach your router.
- Usernames: `const name = await blaNames(kv2, [uid, ...]); name(uid)` → "@username" or "Member".

## client.js — React components
- Use the app's globals: `a.jsx(type, props)` / `a.jsxs(type, {children:[...]})` (no JSX syntax), `S.useState`,
  `S.useEffect`, `Te(path, method, body)` → Promise (errors are `Is` instances with `.message`),
  `blaMoney(n)`, `blaOd(decimalOdds)`, `blaNum(text)`, `blaTkF(n)` (Coins format), `blaSetGo(tabId)`.
- One top-level component per tab, e.g. `function blaLadderChallenges({admin}){...}`, with names starting `bla`.
- Reuse existing CSS class names where they fit (`blt`, `blt-stake`, `blt-chipbtn`, `blt-small`, `bt-in`, `bt-f`,
  `mh-build`); new classes start with your prefix.
- Mobile first. Every button has text. No external scripts, fonts or images except art from art-inbox.

## styles.css, test.mjs, README.md
- test.mjs: node:test, copying the setup in tests/middling-hub.test.mjs (spawns a copy of server.mjs with test
  logins tester/boss(admin)/pilot/free, fake NBA feed). Claude makes it run.
- README.md: routes, keys, where each piece plugs in (tab id, nav label), anything needing Tiffany.
