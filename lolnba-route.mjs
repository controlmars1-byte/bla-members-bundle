import { readFile } from "node:fs/promises";
import { createLolnbaGuestRoute } from "./lolnba-guest-route.mjs";
import { createPilot } from "./site/game/tournament/pilot.js";
import { TournamentError } from "./site/game/tournament/rooms.js";

export const GAME_ONLINE = "/game/online";
const API = GAME_ONLINE + "/api/";
const actions = new Set(["avatar", "input", "queue", "vote", "fire-rocket", "fire-item"]);
// Only these rendered game assets belong under the static tournament prefix.
const clientAssets = new Set(["pilot.css", "pilot-3d.css", "pilot-client.js", "pilot-3d.js", "pilot-gestures.js"]);
export function blockLolnbaInternals(normalizedPath) {
  const name = normalizedPath.replace(/^\/+/, "");
  if (name === "game/tests" || name.startsWith("game/tests/")) return true;
  if (name === "game/tournament") return true;
  if (!name.startsWith("game/tournament/")) return false;
  return !clientAssets.has(name.slice("game/tournament/".length));
}
const MAX_BODY = 2048;
const MAX_SESSIONS = 256;
const IDLE_MS = 300_000;
const fail = reason => { throw new TournamentError(reason); };
const statusFor = reason => ({
  SESSION_REQUIRED: 401, MEMBERSHIP_REQUIRED: 401, BAD_ORIGIN: 403,
  NOT_SPECTATING: 403, NOT_ROSTERED: 403, TOO_MANY_REQUESTS: 429,
  QUEUE_FULL: 503, PILOT_FULL: 503, GAME_UNAVAILABLE: 503,
  BODY_TOO_LARGE: 413, UNKNOWN_ROUTE: 404, METHOD_NOT_ALLOWED: 405,
  ROSTER_LOCKED: 409, NOT_RACING: 409, STALE_INPUT: 409, VOTE_CLOSED: 409,
  ALREADY_VOTED: 409, STALE_ROUND: 409,
}[reason] ?? 400);

const safeHeaders = {
  "cache-control": "no-store", "x-content-type-options": "nosniff",
  "x-frame-options": "DENY", "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "same-origin",
};
function json(res, status, data) {
  res.writeHead(status, { ...safeHeaders, "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}
async function requestBody(req) {
  if (!/^application\/json(?:;.*)?$/i.test(req.headers["content-type"] || "")) fail("JSON_REQUIRED");
  const len = req.headers["content-length"];
  if (len && (!/^\d+$/.test(len) || Number(len) > MAX_BODY)) fail("BODY_TOO_LARGE");
  let size = 0;
  const parts = [];
  for await (const part of req) {
    size += part.length;
    // Consume the request cleanly but never buffer more than MAX_BODY.
    if (size <= MAX_BODY) parts.push(part);
  }
  if (size > MAX_BODY) fail("BODY_TOO_LARGE");
  try {
    const value = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (!value || Array.isArray(value) || typeof value !== "object") fail("BAD_BODY");
    return value;
  } catch { fail("BAD_BODY"); }
}

function gamePage(source, guest = false) {
  return source
    .replace('</head>', guest ? '<link rel="stylesheet" href="/game/guest-ui/shell.css"><script type="module" src="/game/guest-ui/shell.js"></script></head>' : '</head>')
    .replace('width=device-width, initial-scale=1', guest ? 'width=device-width, initial-scale=1, viewport-fit=cover' : 'width=device-width, initial-scale=1')
    .replace("<body data-3d>", guest ? '<body data-3d data-guest-race>' : '<body data-3d data-member-race data-population-settings>')
    .replace('<meta name="robots" content="noindex">', "")
    .replace('href="/pilot.css"', 'href="/game/tournament/pilot.css"')
    .replace('href="/pilot-3d.css"', 'href="/game/tournament/pilot-3d.css"')
    .replace('src="/pilot.js"', 'src="/game/tournament/pilot-client.js"')
    .replace("Local multiplayer pilot", guest ? "Free Casual Race" : "Online Race")
    .replace("PRIVATE FULL-LENGTH PLAYTEST", guest ? "FREE CASUAL RACE" : "ONLINE RACE")
    .replace("Join with minions, or open two browser profiles for human opponents. Nothing here is public matchmaking.",
      guest ? "Choose your avatar before the race starts. Race other guests, AI Racers and Minions. No membership, official rankings, or rewards." :
        "Members get first choice of multiplayer seats. Clearly marked AI Racers fill empty seats when the race starts, alongside the smaller Minions.")
    .replace('<p><a href="/">Open the 2D playtest</a></p>',
      guest ? '<p><a href="/game/index.html">Back to solo play</a> · <a href="/game/online">Member race</a></p>' :
        '<p><a href="/game/index.html">Back to solo play</a> · <a href="/game/guest">Free casual race</a> · <a href="/">Member sign-in</a></p><p id="new-pickups" role="status" hidden>New weapons live</p>')
    .replace('<ul id="roster" aria-label="Racers"></ul>', '<ul id="roster" aria-label="Racers"></ul><small id="ai-legend" hidden></small>')
    .replace(/<label>Racer name .*?<\/label>/, label => guest ? '<input id="alias" type="hidden" value="Guest">' : label)
    .replace("Join local queue", guest ? "Join free casual race" : "Join online race");
}

/**
 * Mounts only the game route given the site's existing, trusted member
 * verifier. Does not issue accounts/cookies, read a wallet, or touch site data.
 * Pilot state is process-local; deploy on one game-serving instance.
 */
export function createLolnbaRoute({ origin, verifyMember, readPage = () => readFile(
  new URL("./site/game/tournament/pilot-3d.html", import.meta.url), "utf8"),
  makeRace = () => createPilot({ minionsEnabled: true, fillMultiplayerSeats: true, populationSettings: true, maxActiveRooms: 3, keepCruiseAfterContact: true }),
  now = Date.now, autoTick = true } = {}) {
  const members = new Map();
  const guest = createLolnbaGuestRoute({origin, now, readPage: async () => gamePage(await readPage(),true), autoTick});
  let race, ticker, broken = false;
  const getRace = () => {
    if (broken) fail("GAME_UNAVAILABLE");
    if (!race) {
      race = makeRace();
      if (autoTick) {
        ticker = setInterval(() => {
          try { race.advance(); }
          catch { broken = true; clearInterval(ticker); }
        }, 1000 / 60);
        ticker.unref();
      }
    }
    return race;
  };
  async function handle(req, res, url) {
    if (guest.matches(url.pathname)) return guest.handle(req,res,url);
    try {
      const method = req.method || "GET";
      if (url.search) fail("UNKNOWN_ROUTE");
      if (url.pathname === GAME_ONLINE) {
        if (method !== "GET" && method !== "HEAD") fail("METHOD_NOT_ALLOWED");
        const content = await readPage();
        res.writeHead(200, { ...safeHeaders, "content-type": "text/html; charset=utf-8" });
        return res.end(method === "HEAD" ? undefined : gamePage(content));
      }

      const route = url.pathname.slice(API.length);
      if (route !== "join" && route !== "state" && !actions.has(route)) fail("UNKNOWN_ROUTE");
      if (method !== (route === "state" ? "GET" : "POST")) fail("METHOD_NOT_ALLOWED");
      if (method === "POST") {
        const expected = origin?.();
        if (!expected) fail("GAME_UNAVAILABLE");
        if (req.headers.origin !== expected) fail("BAD_ORIGIN");
      }
      const member = await verifyMember(req);
      if (typeof member !== "string" || !member) fail("MEMBERSHIP_REQUIRED");
      const race = getRace();
      const stamp = now();
      for (const [key, bound] of members) {
        if (stamp - bound.touched > IDLE_MS) members.delete(key);
      }
      if (route === "join") {
        const body = await requestBody(req);
        const bound = members.get(member);
        if (bound) {
          try {
            const state = race.state(bound.token);
            bound.touched = stamp;
            return json(res, 201, { token: bound.token, state });
          } catch (error) {
            if (error?.code !== "SESSION_REQUIRED") throw error;
            members.delete(member);
          }
        }
        if (members.size >= MAX_SESSIONS) fail("PILOT_FULL");
        const result = race.join(body.alias, body.population);
        members.set(member, { token: result.token, touched: stamp });
        return json(res, 201, result);
      }
      const bound = members.get(member);
      const token = /^Bearer ([A-Za-z0-9_-]{32})$/.exec(req.headers.authorization || "")?.[1];
      if (!bound || !token || token !== bound.token) fail("SESSION_REQUIRED");
      bound.touched = stamp;
      return json(res, 200, route === "state"
        ? race.state(token) : race.apply(token, route, await requestBody(req)));
    } catch (error) {
      if (res.destroyed || res.headersSent) return;
      const code = error?.code;
      if (error instanceof TournamentError) return json(res, statusFor(code), { error: code });
      return json(res, 500, { error: "GAME_SERVER_ERROR" });
    }
  }
  return {
    matches: pathname => pathname === GAME_ONLINE || pathname.startsWith(API) || guest.matches(pathname),
    handle,
    close: () => { if (ticker) clearInterval(ticker); guest.close(); },
  };
}
