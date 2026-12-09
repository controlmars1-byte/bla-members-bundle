// Standalone QA gateway, not part of the member app entry point.
import http from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { makeOwnerGate } from "./owner-gate.mjs";
import { startPilotServer } from "../tournament/serve-pilot.mjs";

const PLAYTEST_LIFETIME_MS = 4 * 60 * 60 * 1_000;
const LOOPBACK = /^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/;
const QA_HOST = /^lolnba-qa-[a-z0-9-]{1,40}\.[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/;
const STATIC = new Set([
  "/", "/3d", "/pilot-3d.css", "/pilot.js", "/pilot.css", "/game/arena.js",
  ...["tournament/pilot-3d.js", "tournament/pilot-gestures.js", "graphics/shot-clock-half-court.js",
    "graphics/hoop-fire.js", "graphics/lava-tiles.js", "graphics/night-court-art.js",
    "shared/constants.js", "shared/course.js", "shared/rocket-mode.js",
    "shared/spring-pad-roles.js", "shared/purple-bank.js"].map(file => "/game/" + file),
]);
const MUTATIONS = new Set(["join", "avatar", "input", "queue", "vote", "fire-item", "fire-rocket"]
  .map(name => "/api/" + name));
const SECURITY = {
  "cache-control": "private, no-store, max-age=0",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "x-robots-tag": "noindex, nofollow, noarchive",
  "referrer-policy": "same-origin",
};
const UNLOCK_JS = `const code = window.location.hash.slice(1);
window.history.replaceState(null, "", "/qa-unlock");
const status = document.getElementById("status");
if (!/^[A-Za-z0-9_-]{43}$/.test(code)) status.textContent = "Open your private playtest link to continue.";
else fetch("/qa-unlock", { method:"POST", credentials:"same-origin",
  headers:{"Content-Type":"application/json"}, body:JSON.stringify({code}), redirect:"error" })
  .then(response => {
    if (response.status === 204) window.location.replace("/3d");
    else status.textContent = "This link could not be unlocked. Ask for a fresh link if it was already used.";
  }).catch(() => { status.textContent = "Could not reach the private playtest."; });`;
const UNLOCK_HASH = createHash("sha256").update(UNLOCK_JS).digest("base64");
const UNLOCK_PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Private preview</title></head><body><main><h1>Private preview</h1><p id="status" role="status">Opening…</p><noscript>JavaScript is required.</noscript></main><script>' + UNLOCK_JS + '</script></body></html>';
const ERROR_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const reply = (res, status, body) => {
  res.writeHead(status, { ...SECURITY, "content-type": "text/plain; charset=utf-8",
    "content-security-policy": ERROR_CSP });
  res.end(body);
};

function validate(origin, expiresAt, now) {
  const target = new URL(origin);
  if (target.origin !== origin || target.protocol !== "https:" || target.port ||
      !QA_HOST.test(target.hostname)) {
    throw new Error("Expected a separate HTTPS lolnba-qa-* hostname");
  }
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now ||
      expiresAt - now > PLAYTEST_LIFETIME_MS) throw new Error("Set a future expiry no more than four hours away");
  return target;
}

async function boundedJSON(req, res) {
  if (!/^application\/json(?:;.*)?$/i.test(req.headers["content-type"] ?? "")) {
    req.resume(); reply(res, 415, "JSON required"); return;
  }
  if (Number(req.headers["content-length"]) > 2_048) {
    req.resume(); reply(res, 413, "Request too large"); return;
  }
  let size = 0;
  const chunks = [];
  // Buffer only the bounded payload. The upstream revalidates the JSON/schema.
  return await new Promise((resolve, reject) => {
    req.on("data", chunk => {
      size += chunk.length;
      if (size <= 2_048) chunks.push(chunk);
      else if (!res.headersSent) reply(res, 413, "Request too large");
    });
    req.once("end", () => resolve(size > 2_048 ? undefined : Buffer.concat(chunks)));
    req.once("aborted", () => reject(new Error("Request closed")));
    req.once("error", reject);
  });
}

export async function startOwnerGateway({ origin, expiresAt, gate,
  pilot, port = 0, bind = "127.0.0.1", clock = Date.now } = {}) {
  const target = validate(origin, expiresAt, clock());
  if (!Number.isInteger(port) || port < 0 || port > 65_535 ||
      !["127.0.0.1", "0.0.0.0"].includes(bind) ||
      typeof gate?.authenticated !== "function" || typeof gate?.redeem !== "function" || !LOOPBACK.test(pilot?.origin ?? "")) {
    throw new Error("Invalid QA listener or pilot loopback configuration");
  }
  const internalHost = new URL(pilot.origin).host;
  const server = http.createServer({ maxHeaderSize: 16_384 }, async (req, res) => {
    try {
      if (req.headers.host !== target.host) { req.resume(); return reply(res, 421, "Wrong QA host"); }
      if (clock() >= expiresAt) { req.resume(); return reply(res, 410, "Playtest expired"); }
      const route = req.url; // exact paths only: never accept a token in a URL query
      if (route === "/qa-unlock") {
        if (req.method === "GET") {
          if (gate.authenticated(req.headers.cookie)) { res.writeHead(303, { ...SECURITY, location: "/3d" }); return res.end(); }
          res.writeHead(200, { ...SECURITY, "content-type": "text/html; charset=utf-8",
            "content-security-policy": ERROR_CSP + "; script-src 'sha256-" + UNLOCK_HASH + "'; connect-src 'self'" });
          return res.end(UNLOCK_PAGE);
        }
        if (req.method !== "POST") { req.resume(); return reply(res, 404, "Not found"); }
        if (req.headers.origin !== target.origin || req.headers["sec-fetch-site"] === "cross-site") {
          req.resume(); return reply(res, 403, "Wrong QA origin");
        }
        const body = await boundedJSON(req, res);
        if (body === undefined) return;
        let code;
        try {
          const supplied = JSON.parse(body.toString("utf8"));
          if (Object.keys(supplied).length === 1 && Object.hasOwn(supplied, "code")) code = supplied.code;
        } catch { /* invalid submissions count against the same budget */ }
        if (clock() >= expiresAt) return reply(res, 410, "Playtest expired");
        const attempt = gate.redeem(code);
        if (attempt.status !== 204) {
          if (attempt.status === 429) res.setHeader("retry-after", "60");
          return reply(res, attempt.status, "Private preview could not be unlocked");
        }
        res.writeHead(204, { ...SECURITY, "set-cookie": attempt.cookie });
        return res.end();
      }
      if (!gate.authenticated(req.headers.cookie)) {
        req.resume(); return reply(res, 403, "Private playtest access required");
      }
      const mutate = req.method === "POST" && MUTATIONS.has(route);
      const read = req.method === "GET" && (STATIC.has(route) || route === "/api/state");
      if (!mutate && !read) { req.resume(); return reply(res, 404, "Not found"); }
      const browserOrigin = req.headers.origin;
      if ((mutate || browserOrigin !== undefined) && browserOrigin !== target.origin) {
        req.resume(); return reply(res, 403, "Wrong QA origin");
      }
      if (req.headers["sec-fetch-site"] === "cross-site") {
        req.resume(); return reply(res, 403, "Cross-site request denied");
      }

      const headers = { host: internalHost };
      const auth = req.headers.authorization;
      if (/^Bearer [A-Za-z0-9_-]{32}$/.test(auth ?? "")) headers.authorization = auth;
      let body;
      if (mutate) {
        body = await boundedJSON(req, res);
        if (body === undefined) return;
        headers.origin = pilot.origin; // only after exact browser origin + signed owner access checks
        headers["content-type"] = req.headers["content-type"];
      }
      if (clock() >= expiresAt) return reply(res, 410, "Playtest expired");
      const upstream = await fetch(pilot.origin + route, {
        method: req.method, headers, body, redirect: "error", signal: AbortSignal.timeout(5_000),
      });
      if (clock() >= expiresAt) {
        await upstream.body?.cancel();
        return reply(res, 410, "Playtest expired");
      }
      const output = { ...SECURITY };
      for (const name of ["content-type", "content-security-policy"]) {
        const value = upstream.headers.get(name);
        if (value) output[name] = value;
      }
      res.writeHead(upstream.status, output);
      if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res);
      else res.end();
    } catch {
      if (!(res.headersSent || res.destroyed)) reply(res, 502, "Private playtest unavailable");
      else res.destroy();
    }
  });
  server.requestTimeout = 8_000;
  server.headersTimeout = 5_000;
  server.keepAliveTimeout = 3_000;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, bind, resolve);
  });
  return {
    port: server.address().port,
    close: () => new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
      server.closeAllConnections();
    }),
  };
}

async function main(env) {
  if (env.LOLNBA_QA_ONLY !== "1") throw new Error("QA preview is off");
  const stamp = env.LOLNBA_QA_EXPIRES_UTC ?? "";
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(stamp)) throw new Error("UTC expiry required");
  const expiresAt = Date.parse(stamp);
  const origin = env.LOLNBA_QA_HTTPS_ORIGIN ?? env.RENDER_EXTERNAL_URL;
  validate(origin, expiresAt, Date.now());
  if (!/^[1-9]\d{0,4}$/.test(env.PORT ?? "") || +env.PORT > 65_535) throw new Error("PORT required");
  const gate = makeOwnerGate({ code: env.LOLNBA_QA_UNLOCK_CODE, expiresAt });
  const pilot = await startPilotServer({ port: 0, minionsEnabled: true, leaderPickups: true, raceItems: true });
  try {
    const gateway = await startOwnerGateway({ origin, expiresAt, gate, pilot, port: +env.PORT, bind: "0.0.0.0" });
    let shutdown;
    const stop = () => shutdown ??= (async () => {
      try { await gateway.close(); }
      finally { await pilot.close(); }
    })();
    for (const event of ["SIGINT", "SIGTERM"]) process.once(event, () => stop().catch(() => { process.exitCode = 1; }));
    // Conservative shutdown invalidates old sessions and releases resources.
    setTimeout(() => stop().catch(() => { process.exitCode = 1; }), expiresAt - Date.now()).unref();
    console.log("Owner-only LOLNBA QA gateway ready (separate from the member app).");
  } catch {
    await pilot.close();
    throw new Error("QA preview could not start");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.env).catch(() => { console.error("Invalid or unavailable QA-only configuration."); process.exitCode = 1; });
}
