// Local-only, opt-in development process. Never start from production server.mjs.
import http from "node:http";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { TournamentError } from "./rooms.js";
import { createPilot } from "./pilot.js";

const HOST = "127.0.0.1";
const importMap = '{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}';
const importMapHash = createHash("sha256").update(importMap).digest("base64");
const threeCsp = " https://cdn.jsdelivr.net/npm/three@0.170.0/build/ https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/ 'sha256-"+importMapHash+"'";
const assets = new Map([
  ["/3d", ["pilot-3d.html", "text/html; charset=utf-8"]],
  ["/pilot-3d.css", ["pilot-3d.css", "text/css; charset=utf-8"]],
  ["/", ["pilot.html", "text/html; charset=utf-8"]],
  ["/pilot.js", ["pilot-client.js", "text/javascript; charset=utf-8"]],
  ["/pilot.css", ["pilot.css", "text/css; charset=utf-8"]],
]);
// An asset allowlist, not a static filesystem route. Never serve room logic,
 // sessions, tests, or an arbitrary `/game/*` file from this process.
for(const path of ["arena.js","tournament/pilot-3d.js","tournament/pilot-gestures.js",
    "graphics/shot-clock-half-court.js","graphics/hoop-fire.js","graphics/lava-tiles.js","graphics/night-court-art.js","graphics/loop-track.js","graphics/trackside.js","graphics/track-life.js","graphics/track-models.js","graphics/race-models.js","graphics/showroom.js","graphics/worlds.js","graphics/hazard-art.js","graphics/arrived.js","graphics/glow-cap.js","graphics/loose-balls.js",
    "shared/constants.js","shared/course.js","shared/race-playback.js","shared/rocket-mode.js","shared/spring-pad-roles.js","shared/purple-bank.js"]) {
  assets.set("/game/"+path,["../"+path,"text/javascript; charset=utf-8"]);
}
const statusFor = error => {
  const c = error.code;
  if (c === "SESSION_REQUIRED") return 401;
  if (c === "BAD_ORIGIN" || c === "NOT_SPECTATING" || c === "NOT_ROSTERED") return 403;
  if (c === "TOO_MANY_REQUESTS") return 429;
  if (c === "QUEUE_FULL" || c === "PILOT_FULL") return 503;
  if (c === "BODY_TOO_LARGE") return 413;
  if (c === "UNKNOWN_ROUTE") return 404;
  if (["ROSTER_LOCKED", "NOT_RACING", "STALE_INPUT", "VOTE_CLOSED", "ALREADY_VOTED", "STALE_ROUND"].includes(c)) return 409;
  return 400;
};
const fail = code => { throw new TournamentError(code); };
const json = (res, status, data) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
};
async function jsonBody(req) {
  if (!/^application\/json(?:;.*)?$/i.test(req.headers["content-type"] || "")) fail("JSON_REQUIRED");
  let bytes = 0;
  const chunks = [];
  // Drain bounded keep-alive input rather than using a destroy-on-error iterator.
  await new Promise((resolve, reject) => {
    req.on("data", chunk => {
      bytes += chunk.length;
      if (bytes <= 2048) chunks.push(chunk);
    });
    req.once("end", resolve);
    req.once("error", reject);
    req.once("aborted", () => reject(new TournamentError("BAD_BODY")));
  });
  if (bytes > 2048) fail("BODY_TOO_LARGE");
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    if (!data || Array.isArray(data) || typeof data !== "object") fail("BAD_BODY");
    return data;
  } catch { fail("BAD_BODY"); }
}

export async function startPilotServer({ port = 0, autoTick = true, ...pilotOptions } = {}) {
  const pilot = createPilot(pilotOptions);
  const cache = new Map(await Promise.all([...assets].map(async ([route, [file, type]]) =>
    [route, { content: await readFile(new URL(file, import.meta.url)), type }])));
  let origin;
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    // Retain same-origin POST Origin headers, but send no referrer to the CDN.
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'"+
      (req.url==="/3d"?threeCsp:"")+"; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      if (req.headers.host !== origin.slice("http://".length)) fail("BAD_ORIGIN");
      const { pathname, search } = new URL(req.url, origin);
      if (search) fail("UNKNOWN_ROUTE");
      const a = req.method === "GET" ? cache.get(pathname) : null;
      if (a) {
        res.writeHead(200, { "Content-Type": a.type });
        res.end(a.content);
        return;
      }
      if (req.method === "POST" && req.headers.origin !== origin) fail("BAD_ORIGIN");
      if (req.method === "POST" && pathname === "/api/join") {
        const b = await jsonBody(req);
        return json(res, 201, pilot.join(b.alias));
      }
      const token = /^Bearer ([A-Za-z0-9_-]{32})$/.exec(req.headers.authorization || "")?.[1];
      if (req.method === "GET" && pathname === "/api/state") return json(res, 200, pilot.state(token));
      const action = new Map([["/api/avatar", "avatar"], ["/api/input", "input"], ["/api/queue", "queue"], ["/api/vote", "vote"], ["/api/fire-rocket", "fire-rocket"], ["/api/fire-item", "fire-item"]]).get(pathname);
      if (req.method === "POST" && action) return json(res, 200, pilot.apply(token, action, await jsonBody(req)));
      fail("UNKNOWN_ROUTE");
    } catch (e) {
      if (e instanceof TournamentError) json(res, statusFor(e), { error: e.code });
      else if (!res.destroyed) json(res, 500, { error: "PILOT_SERVER_ERROR" });
    }
  });
  server.requestTimeout = 8_000;
  server.headersTimeout = 5_000;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, resolve);
  });
  origin = `http://${HOST}:${server.address().port}`;
  const timer = autoTick ? setInterval(() => { pilot.advance(); }, 1000 / 60) : null;
  return {
    origin,
    close: () => new Promise((resolve, reject) => {
      if (timer) clearInterval(timer);
      server.close(e => e ? reject(e) : resolve());
      server.closeAllConnections();
    }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = process.argv[2] ? Number(process.argv[2]) : 3071;
  const handle = await startPilotServer({ port });
  console.log(`Full-length private lolNBA pilot: ${handle.origin}/ (only this computer)`);
}
