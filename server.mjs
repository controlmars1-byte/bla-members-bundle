// Enable the membership transition on the hosted web service. Keep an explicit rollback override.
if (process.env.RENDER === 'true' && process.env.NODE_ENV !== 'test') process.env.CK_WEEKLY_DRAFT ??= '1';
const weeklyDraft = () => process.env.CK_WEEKLY_DRAFT === "1";
const { premiumAccess, standardSlateInParts, freeResults, freeWeek, accountView, weeklyCheckoutUrl, weeklyCheckoutReady, parseWeeklyWhopReceipt, selectLatestWeeklyProof } = weeklyDraft() ? await import('./weekly-access.mjs') : {};
const ckWeeklyCheckoutReady = () => Boolean(weeklyDraft() && weeklyCheckoutReady?.());
const ckWeeklyCheckoutUrl = () => (weeklyDraft() && weeklyCheckoutUrl?.()) || "/signup";
const { evaluatePreTipSignalSets: weeklySignals } = weeklyDraft() ? await import('./king-signal.mjs') : {};
import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);

// render/server.ts
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
const privateTvPendingWrites = new Map();
let privateTvStatsLoad;
function getPrivateTvStats() {
  return privateTvStatsLoad ??= import("./bdl-tv-tracker-feed.mjs").then(({createBdlTrackerFeed}) =>
    createBdlTrackerFeed(process.env.BALLDONTLIE_API_KEY));
}
let ckQuarterMinutesLoad;
// Results-page context only. Nothing that settles a slip, ladder or balance calls this.
function ckCachedQuarterMinutes(eventIds) {
  // Never initialize the provider or start a request for a guest.
  return ckQuarterMinutesLoad ? ckQuarterMinutesLoad.then(read => read.cached(eventIds)) : new Map();
}
function ckQuarterMinutes(eventIds) {
  ckQuarterMinutesLoad ??= import("./bdl-quarter-minutes.mjs").then(({createBdlQuarterMinutes}) =>
    createBdlQuarterMinutes(process.env.BALLDONTLIE_API_KEY));
  return ckQuarterMinutesLoad.then(read => read(eventIds));
}
import { fileURLToPath } from "node:url";

// render/blobs-shim.ts
import { brotliCompress, constants as zlibConstants, gunzipSync, gzip } from "node:zlib";
import { readFileSync as blaReadFileSync, writeFileSync as blaWriteFileSync, renameSync as blaRenameSync, statSync as blaStatSync } from "node:fs";
function loadSeed() {
  const raw = process.env.DATA_SEED;
  if (!raw) return null;
  try {
    const s2 = JSON.parse(gunzipSync(Buffer.from(raw, "base64")).toString("utf8"));
    return s2 && typeof s2 === "object" && s2.kv && s2.career ? s2 : null;
  } catch {
    return null;
  }
}
var seed = loadSeed();
var mem = new Map(Object.entries(seed?.kv ?? {}));
var seedLoaded = () => !!seed;
// Permanent storage (Tiffany approved storage, 7 Dec 2026). Dormant until a Render disk is mounted at
// BLA_DATA_DIR (default /var/data). Only keys the app writes are saved; seed-only data is never saved.
var BLA_DATA_DIR = process.env.BLA_DATA_DIR || "/var/data";
var BLA_DATA_FILE = path.join(BLA_DATA_DIR, "bla-members-kv.json");
var blaFileOn = (() => {
  try {
    return blaStatSync(BLA_DATA_DIR).isDirectory();
  } catch {
    return false;
  }
})();
var blaDiskOn = blaFileOn;
var blaWritten = new Map();
var blaSavedAt = null;
var blaSaveTimer = null;
if (blaFileOn && seed) {
  try {
    const saved = JSON.parse(blaReadFileSync(BLA_DATA_FILE, "utf8"));
    if (saved && saved.kv && typeof saved.kv === "object") for (const [k, v] of Object.entries(saved.kv)) {
      mem.set(k, v);
      blaWritten.set(k, v);
    }
    blaSavedAt = saved && saved.savedAt || null;
    console.log(`members storage: loaded ${blaWritten.size} saved keys`);
  } catch (e) {
    if (!e || e.code !== "ENOENT") console.error("members storage: could not read saved data:", e && e.message);
  }
}
function blaSaveNow() {
  if (!blaFileOn) return;
  try {
    const at = (/* @__PURE__ */ new Date()).toISOString();
    const tmp = BLA_DATA_FILE + ".tmp";
    blaWriteFileSync(tmp, JSON.stringify({ v: 1, savedAt: at, kv: Object.fromEntries(blaWritten) }));
    blaRenameSync(tmp, BLA_DATA_FILE);
    blaSavedAt = at;
    return true;
  } catch (e) {
    console.error("members storage: save failed:", e && e.message);
    return false;
  }
}
function blaSaveSoon() {
  if (!blaFileOn) return;
  if (blaSaveTimer) clearTimeout(blaSaveTimer);
  blaSaveTimer = setTimeout(() => {
    blaSaveTimer = null;
    blaSaveNow();
  }, 200);
}
var blaStorage = () => ({ permanent: blaDiskOn, savedAt: blaDbOn ? blaDbSavedAt : blaSavedAt, database: blaDbOn, error: blaDbError ? "The last database save failed; it will retry" : null });
if (blaFileOn) for (const sig of ["SIGTERM", "SIGINT"]) process.once(sig, () => {
  if (blaSaveTimer) {
    clearTimeout(blaSaveTimer);
    blaSaveNow();
  }
  process.exit(0);
});
var ckLiveVersion = 1;
var ckLiveUpdatedAt = new Date().toISOString();
var ckLiveClients = new Set();
var ckLiveHeartbeatMs = Math.max(250, Number(process.env.BLA_LIVE_HEARTBEAT_MS) || 15000);
function ckLiveEtag() {
  return 'W/"ck-live-' + ckLiveVersion + '"';
}
function ckLiveSnapshot(topics) {
  return {
    ok: true,
    version: ckLiveVersion,
    etag: ckLiveEtag(),
    updatedAt: ckLiveUpdatedAt,
    topics: Array.isArray(topics) ? topics : ["props", "picks", "ladder", "bot", "leaderboard", "bets", "profile"]
  };
}
function ckLiveTopicForKey(key) {
  const k = String(key || "");
  if (!k || k.startsWith("session/") || k.startsWith("admin/audit") || k.startsWith("notify/") || k.startsWith("chat/") || k.startsWith("forum/")) return "";
  if (k.startsWith("research") || k.startsWith("court-kings") || k.startsWith("props/") || k.startsWith("picks/") || k.includes("slate")) return "props";
  if (k.startsWith("ladder/") || k.startsWith("rocket/")) return "ladder";
  if (k.includes("bot")) return "bot";
  if (k.startsWith("members/") || k === "members/index" || k.startsWith("profile/") || k.startsWith("blt/") || k.startsWith("bp/")) return "leaderboard";
  if (k.includes("bet") || k.includes("pick")) return "picks";
  return "leaderboard";
}
function ckDropLiveClient(client) {
  if (!client) return;
  if (client.heartbeat) {
    clearInterval(client.heartbeat);
    client.heartbeat = null;
  }
  ckLiveClients.delete(client);
  try { client.res.end(); } catch {}
}
function ckCloseLiveClients() {
  for (const client of [...ckLiveClients]) ckDropLiveClient(client);
}
function ckBumpLive(topic) {
  ckLiveVersion += 1;
  ckLiveUpdatedAt = new Date().toISOString();
  const payload = JSON.stringify(ckLiveSnapshot(topic ? [topic] : undefined));
  for (const client of [...ckLiveClients]) {
    try {
      client.res.write("event: change\ndata: " + payload + "\n\n");
    } catch {
      ckDropLiveClient(client);
    }
  }
}
function ckHandleLiveVersion(req, res) {
  const etag = ckLiveEtag();
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    etag,
    ...SEC
  };
  if (String(req.headers["if-none-match"] || "") === etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  res.writeHead(200, headers);
  res.end(JSON.stringify(ckLiveSnapshot()));
}
function ckHandleLiveEvents(req, res) {
  if (req.method === "HEAD") {
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      connection: "keep-alive",
      ...SEC
    });
    res.end();
    return;
  }
  res.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-store",
    connection: "keep-alive",
    "x-accel-buffering": "no",
    ...SEC
  });
  if (typeof res.flushHeaders === "function") res.flushHeaders();
  const client = { res, heartbeat: null };
  ckLiveClients.add(client);
  try {
    res.write("retry: 3000\n\n");
    res.write("event: hello\ndata: " + JSON.stringify(ckLiveSnapshot()) + "\n\n");
  } catch {
    ckDropLiveClient(client);
    return;
  }
  client.heartbeat = setInterval(() => {
    try {
      res.write(": ping " + Date.now() + "\n\n");
    } catch {
      ckDropLiveClient(client);
    }
  }, ckLiveHeartbeatMs);
  client.heartbeat.unref?.();
  const drop = () => ckDropLiveClient(client);
  req.on("close", drop);
  req.on("aborted", drop);
  res.on("close", drop);
  res.on("error", drop);
}
function getStore(_o) {
  return {
    get: async (k, _opts) => mem.has(k) ? structuredClone(mem.get(k)) : null,
    setJSON: async (k, v) => {
      const topic = ckLiveTopicForKey(k), same = topic && onlyNewTime(mem.get(k), v);
      mem.set(k, structuredClone(v));
      if (/^(?:research\/|blt\/markets$|court-kings\/nba-traditional\/)/.test(k)) lists.changed(); // the prop list is made from these
      if (topic && !same) ckBumpLive(topic);
      if (blaDiskOn) {
        blaWritten.set(k, structuredClone(v));
        blaSaveSoon();
        blaDbQueue(k);
      }
    }
  };
}

// Permanent storage in PostgreSQL (Tiffany approved, 8 Dec 2026, 13:51). Switched on by DATABASE_URL.
// The app keeps working from memory as before; every key the app writes is also saved to one table
// (bla_kv: key, value jsonb), in a transaction, within about 200 ms, and everything saved is loaded back
// at start-up before the server takes requests. Seed-only data is never saved. A small built-in client
// is used (no extra packages): startup, SCRAM-SHA-256 / md5 / password auth, TLS when asked, and
// parameterised queries through the extended protocol, so values are never pasted into SQL.
import { connect as blaNetConnect } from "node:net";
import { connect as blaTlsConnect } from "node:tls";
import { createHash as blaHash, createHmac as blaHmac, pbkdf2Sync as blaPbkdf2, randomBytes as blaRand, randomInt as blaRandInt, scrypt as blaScrypt, timingSafeEqual } from "node:crypto";
class BlaPg {
  constructor(url) {
    const u = new URL(url);
    this.cfg = { host: u.hostname, port: Number(u.port) || 5432, user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database: decodeURIComponent(u.pathname.slice(1)) || decodeURIComponent(u.username), ssl: u.searchParams.get("sslmode") === "require" || u.searchParams.get("ssl") === "true" || /\.render\.com$/.test(u.hostname) };
    this.buf = Buffer.alloc(0);
    this.waiters = [];
    this.chain = Promise.resolve();
  }
  async open() {
    let sock = await new Promise((res, rej) => {
      const s = blaNetConnect(this.cfg.port, this.cfg.host, () => res(s));
      s.once("error", rej);
      s.setTimeout(15e3, () => s.destroy(new Error("database connect timeout")));
    });
    sock.setTimeout(0);
    if (this.cfg.ssl) {
      const req = Buffer.alloc(8);
      req.writeInt32BE(8, 0);
      req.writeInt32BE(80877103, 4);
      sock.write(req);
      const ok = await new Promise((res, rej) => {
        sock.once("data", (d) => res(d[0] === 83));
        sock.once("error", rej);
      });
      if (!ok) throw new Error("database refused TLS");
      sock = await new Promise((res, rej) => {
        const t = blaTlsConnect({ socket: sock, servername: this.cfg.host, rejectUnauthorized: false }, () => res(t));
        t.once("error", rej);
      });
    }
    this.sock = sock;
    sock.on("data", (d) => {
      this.buf = Buffer.concat([this.buf, d]);
      this.pump();
    });
    sock.on("error", (e) => this.fail(e));
    sock.on("close", () => this.fail(new Error("database connection closed")));
    const params = Buffer.from(`user\0${this.cfg.user}\0database\0${this.cfg.database}\0client_encoding\0UTF8\0\0`);
    const start = Buffer.alloc(8);
    start.writeInt32BE(8 + params.length, 0);
    start.writeInt32BE(196608, 4);
    sock.write(Buffer.concat([start, params]));
    await this.auth();
  }
  fail(e) {
    this.dead = e;
    for (const w of this.waiters.splice(0)) w.rej(e);
  }
  pump() {
    while (this.buf.length >= 5) {
      const len = this.buf.readInt32BE(1);
      if (this.buf.length < len + 1) return;
      const msg = { type: String.fromCharCode(this.buf[0]), body: this.buf.subarray(5, len + 1) };
      this.buf = this.buf.subarray(len + 1);
      if (msg.type === "N" || msg.type === "S" || msg.type === "K" || msg.type === "A") continue;
      const w = this.waiters.shift();
      if (w) w.res(msg);
      else (this.early = this.early || []).push(msg);
    }
  }
  next() {
    if (this.early && this.early.length) return Promise.resolve(this.early.shift());
    if (this.dead) return Promise.reject(this.dead);
    return new Promise((res, rej) => this.waiters.push({ res, rej }));
  }
  send(type, body) {
    const head = Buffer.alloc(5);
    head.write(type, 0);
    head.writeInt32BE(body.length + 4, 1);
    this.sock.write(Buffer.concat([head, body]));
  }
  static err(body) {
    const f = {};
    let i = 0;
    while (i < body.length && body[i] !== 0) {
      const code = String.fromCharCode(body[i]);
      const end = body.indexOf(0, i + 1);
      f[code] = body.toString("utf8", i + 1, end);
      i = end + 1;
    }
    return new Error("database: " + (f.M || "error") + (f.C ? " (" + f.C + ")" : ""));
  }
  async auth() {
    let nonce, first, salted, authMsg;
    for (; ; ) {
      const m = await this.next();
      if (m.type === "E") throw BlaPg.err(m.body);
      if (m.type === "Z") return;
      if (m.type !== "R") continue;
      const code = m.body.readInt32BE(0);
      if (code === 0) continue;
      if (code === 3) this.send("p", Buffer.from(this.cfg.password + "\0"));
      else if (code === 5) {
        const salt = m.body.subarray(4, 8);
        const inner = blaHash("md5").update(this.cfg.password + this.cfg.user).digest("hex");
        this.send("p", Buffer.from("md5" + blaHash("md5").update(Buffer.concat([Buffer.from(inner), salt])).digest("hex") + "\0"));
      } else if (code === 10) {
        nonce = blaRand(18).toString("base64");
        first = "n=*,r=" + nonce;
        const mech = Buffer.from("SCRAM-SHA-256\0"), msg = Buffer.from("n,," + first), len = Buffer.alloc(4);
        len.writeInt32BE(msg.length, 0);
        this.send("p", Buffer.concat([mech, len, msg]));
      } else if (code === 11) {
        const srv = m.body.subarray(4).toString();
        const a2 = Object.fromEntries(srv.split(",").map((kv) => [kv[0], kv.slice(2)]));
        if (!a2.r || !a2.r.startsWith(nonce)) throw new Error("database: bad SCRAM nonce");
        salted = blaPbkdf2(this.cfg.password.normalize("NFKC"), Buffer.from(a2.s, "base64"), Number(a2.i), 32, "sha256");
        const clientKey = blaHmac("sha256", salted).update("Client Key").digest();
        const storedKey = blaHash("sha256").update(clientKey).digest();
        const finalNoProof = "c=biws,r=" + a2.r;
        authMsg = first + "," + srv + "," + finalNoProof;
        const sig = blaHmac("sha256", storedKey).update(authMsg).digest();
        const proof = Buffer.from(clientKey.map((b, i) => b ^ sig[i])).toString("base64");
        this.send("p", Buffer.from(finalNoProof + ",p=" + proof));
      } else if (code === 12) {
        const v = Object.fromEntries(m.body.subarray(4).toString().split(",").map((kv) => [kv[0], kv.slice(2)])).v;
        const serverKey = blaHmac("sha256", salted).update("Server Key").digest();
        if (v !== blaHmac("sha256", serverKey).update(authMsg).digest("base64")) throw new Error("database: server signature mismatch");
      } else throw new Error("database: unsupported auth method " + code);
    }
  }
  query(sql, params = []) {
    const run = this.chain.then(() => this.run(sql, params));
    this.chain = run.catch(() => {
    });
    return run;
  }
  async run(sql, params) {
    if (this.dead) throw this.dead;
    const cstr = (s) => Buffer.from(s + "\0");
    const i16 = (n) => {
      const b = Buffer.alloc(2);
      b.writeInt16BE(n, 0);
      return b;
    };
    const i32 = (n) => {
      const b = Buffer.alloc(4);
      b.writeInt32BE(n, 0);
      return b;
    };
    this.send("P", Buffer.concat([cstr(""), cstr(sql), i16(0)]));
    const vals = params.map((p) => p === null || p === void 0 ? i32(-1) : (() => {
      const b = Buffer.from(String(p));
      return Buffer.concat([i32(b.length), b]);
    })());
    this.send("B", Buffer.concat([cstr(""), cstr(""), i16(0), i16(params.length), ...vals, i16(0)]));
    this.send("D", Buffer.concat([Buffer.from("P"), cstr("")]));
    this.send("E", Buffer.concat([cstr(""), i32(0)]));
    this.send("S", Buffer.alloc(0));
    const rows = [];
    let cols = [], error = null;
    for (; ; ) {
      const m = await this.next();
      if (m.type === "T") {
        const n = m.body.readInt16BE(0);
        let o = 2;
        cols = [];
        for (let k = 0; k < n; k++) {
          const end = m.body.indexOf(0, o);
          cols.push(m.body.toString("utf8", o, end));
          o = end + 1 + 18;
        }
      } else if (m.type === "D") {
        const n = m.body.readInt16BE(0);
        let o = 2;
        const row = {};
        for (let k = 0; k < n; k++) {
          const len = m.body.readInt32BE(o);
          o += 4;
          row[cols[k] || k] = len < 0 ? null : m.body.toString("utf8", o, o + len);
          if (len > 0) o += len;
        }
        rows.push(row);
      } else if (m.type === "E") error = BlaPg.err(m.body);
      else if (m.type === "Z") break;
    }
    if (error) throw error;
    return rows;
  }
  close() {
    try {
      this.send("X", Buffer.alloc(0));
      this.sock.end();
    } catch (e) {
    }
  }
}
var blaDb = null, blaDbUrl = null, blaDbOn = false, blaDbDirty = /* @__PURE__ */ new Set(), blaDbTimer = null, blaDbFlushing = null, blaDbSavedAt = null, blaDbError = null;
async function blaDbStart(url) {
  blaDbUrl = url;
  const db = new BlaPg(url);
  await db.open();
  await db.query("CREATE TABLE IF NOT EXISTS bla_kv (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())");
  const rows = await db.query("SELECT key, value::text AS value FROM bla_kv");
  for (const r of rows) {
    try {
      const v = JSON.parse(r.value);
      mem.set(r.key, v);
      blaWritten.set(r.key, v);
    } catch (e) {
      console.error("members storage: skipped unreadable key", r.key);
    }
  }
  blaDb = db;
  blaDbOn = true;
  await ckAccountsMigrateAndLoad(db);
  for (const [k, v] of mem) if (k.startsWith("user-state/") && v && typeof v === "object") ckUserState.set(k.slice(11), v);
  console.log(`members storage: database on, loaded ${rows.length} saved keys`);
}
function blaDbQueue(k) {
  if (!blaDbOn) return;
  blaDbDirty.add(k);
  if (!blaDbTimer) blaDbTimer = setTimeout(() => {
    blaDbTimer = null;
    blaDbFlush();
  }, 200);
}
async function blaDbFlush() {
  if (blaDbFlushing) {
    await blaDbFlushing;
    if (blaDbDirty.size) return blaDbFlush();
    return;
  }
  if (!blaDbDirty.size) return;
  const keys = [...blaDbDirty];
  blaDbDirty.clear();
  blaDbFlushing = (async () => {
    try {
      if (blaDb.dead) {
        const d = new BlaPg(blaDbUrl);
        await d.open();
        blaDb = d;
      }
      await blaDb.query("BEGIN");
      for (const k of keys) {
        if (blaWritten.has(k)) await blaDb.query("INSERT INTO bla_kv (key, value, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()", [k, JSON.stringify(blaWritten.get(k))]);
      }
      await blaDb.query("COMMIT");
      blaDbSavedAt = (/* @__PURE__ */ new Date()).toISOString();
      blaDbError = null;
    } catch (e) {
      blaDbError = String(e && e.message || e).slice(0, 200);
      console.error("members storage: database save failed:", blaDbError);
      try {
        await blaDb.query("ROLLBACK");
      } catch (e2) {
      }
      for (const k of keys) blaDbDirty.add(k);
      if (!blaDbTimer) blaDbTimer = setTimeout(() => {
        blaDbTimer = null;
        blaDbFlush();
      }, 5e3);
    }
  })();
  await blaDbFlushing;
  blaDbFlushing = null;
}

// src/data/sizing.ts
var UNIT_PCT = 0.02;
var round2 = (n) => Math.round(n * 100) / 100;
var isOpenResult = (r) => r === "PENDING";
var isSettledResult = (r) => !!r && /^(WON|WIN|LOST|LOSS|VOID)$/i.test(r);
function bankrollOf(start, bets) {
  return round2(start + bets.filter((b) => isSettledResult(b.result)).reduce((s2, b) => s2 + (b.pnl ?? 0), 0));
}
function openStakeOf(bets) {
  return round2(bets.filter((b) => isOpenResult(b.result)).reduce((s2, b) => s2 + (b.stake ?? 0), 0));
}
function availableOf(bankroll, openStake) {
  return round2(Math.max(0, bankroll - openStake));
}
function nextUnitOf(available, pct = UNIT_PCT) {
  return round2(Math.max(0, available) * pct);
}
function sizingFor(start, bets, pct = UNIT_PCT) {
  const bankroll = bankrollOf(start, bets);
  const openStake = openStakeOf(bets);
  const available = availableOf(bankroll, openStake);
  return { bankroll, openStake, available, unit: nextUnitOf(available, pct), pct };
}

// src/shared/pnl.ts
var r2 = (n) => Math.round(n * 100) / 100;
var WON = /^(WON|WIN)$/i;
var LOST = /^(LOST|LOSS)$/i;
var VOID = /^(VOID|PUSH|CANCELLED)$/i;
function recordOf(bets) {
  let won = 0, lost = 0, vd = 0, pending = 0, staked = 0, pnl = 0;
  for (const b of bets) {
    const res = b.result ?? "PENDING";
    if (WON.test(res)) {
      won++;
      staked += b.stake ?? 0;
      pnl += b.pnl ?? 0;
    } else if (LOST.test(res)) {
      lost++;
      staked += b.stake ?? 0;
      pnl += b.pnl ?? -(b.stake ?? 0);
    } else if (VOID.test(res)) vd++;
    else pending++;
  }
  const decided = won + lost;
  return { bets: bets.filter((b) => !/^CANCELLED$/i.test(b.result ?? "")).length, won, lost, void: vd, pending, strike: decided ? r2(won / decided * 100) : null, staked: r2(staked), pnl: r2(pnl), roi: staked > 0 ? r2(pnl / staked * 100) : null };
}
function pnlFor(result, stake, odds) {
  if (result === "LOST") return -r2(stake);
  if (result === "VOID") return 0;
  return odds !== null && odds > 1 ? r2(stake * (odds - 1)) : null;
}
function progressOf(start, startDate, bets, today) {
  const settled = bets.filter((b) => WON.test(b.result ?? "") || LOST.test(b.result ?? "") || VOID.test(b.result ?? "")).map((b) => ({ when: (b.settledAt ?? b.date ?? startDate).slice(0, 10), pnl: b.pnl ?? (LOST.test(b.result ?? "") ? -(b.stake ?? 0) : 0) })).sort((a, b) => a.when.localeCompare(b.when));
  const points = [{ date: startDate, bankroll: r2(start), pnl: 0 }];
  let cum = 0;
  for (const s2 of settled) {
    cum = r2(cum + s2.pnl);
    points.push({ date: s2.when, bankroll: r2(start + cum), pnl: cum });
  }
  const days = Math.max(1, Math.floor((Date.parse(today + "T00:00:00Z") - Date.parse(startDate + "T00:00:00Z")) / 864e5) + 1);
  return { start: r2(start), startDate, current: r2(start + cum), pnl: cum, growthPct: start > 0 ? r2(cum / start * 100) : 0, daysActive: isNaN(days) ? 1 : days, points };
}
var melbourneToday = (d = /* @__PURE__ */ new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });

// src/shared/members.ts
var MEMBER_START_BANKROLL = 500;
var LEGACY_MEMBER_START_AUD = 2e4;
var MEMBER_BOXES = [
  { id: "progress", title: "My progress since start" },
  { id: "bot", title: "Black Label" },
  { id: "research", title: "Research Terminal" },
  { id: "live-alerts", title: "Ai Watching" },
  { id: "ai-watching", title: "Watch list" },
  { id: "multi-builder", title: "Multi Builder" },
  { id: "mybets", title: "My bets" },
  { id: "scoreboard", title: "Live scoreboard" },
  { id: "watch", title: "Watch NBA live" },
  { id: "tv", title: "TV mode" },
  { id: "how-it-works", title: "How it works" },
  { id: "bankroll", title: "Bankroll manager" }
];
var TOGGLABLE_BOX_IDS = MEMBER_BOXES.map((b) => b.id).filter((id) => id !== "tv");
function isTwoMadeMarket(...parts) {
  const t = parts.filter(Boolean).join(" ").toLowerCase();
  return /\b(2pm|two[\s-]?made|two[\s-]?pointers? made|twos? made)\b/.test(t);
}
function bookieForMarket(market, explicit, line) {
  if (isTwoMadeMarket(market, line)) return "Dabble";
  return explicit?.trim() || void 0;
}
var PALETTES = ["violet", "blue", "emerald", "gold"];
var STYLES = ["f", "c", "d"];

// src/shared/multis.ts
var MULTI_MIN_LEGS = 2;
var MULTI_MAX_LEGS = 12;
var MULTI_MAX_ENTRIES = 500;
var r22 = (n) => Math.round(n * 100) / 100;
var clean = (v, max) => typeof v === "string" ? v.replace(/[<>\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";
var num = (v) => typeof v === "number" && isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && isFinite(Number(v)) ? Number(v) : null;
var ymd = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : null;
var LEG_RESULTS = ["WON", "LOST", "VOID"];
var RESULTS = ["PENDING", "WON", "LOST", "VOID"];
function combinedOdds(legs) {
  const live = legs.filter((l) => l.result !== "VOID");
  if (!live.length) return null;
  return r22(live.reduce((p, l) => p * l.odds, 1));
}
function settleOdds(m) {
  return m.customOdds ? m.odds : combinedOdds(m.legs);
}
function multiPnl(m) {
  if (m.result === "PENDING") return null;
  if (m.result === "LOST") return -r22(m.stake);
  if (m.result === "VOID") return 0;
  const o = settleOdds(m);
  return o !== null && o > 1 ? r22(m.stake * (o - 1)) : null;
}
function multiStats(list) {
  let won = 0, lost = 0, vd = 0, open = 0, staked = 0, pnl = 0;
  for (const m of list) {
    if (m.result === "WON") {
      won++;
      staked += m.stake;
      pnl += m.pnl ?? 0;
    } else if (m.result === "LOST") {
      lost++;
      staked += m.stake;
      pnl += m.pnl ?? -m.stake;
    } else if (m.result === "VOID") vd++;
    else open++;
  }
  const decided = won + lost;
  return { total: list.length, open, settled: won + lost + vd, won, lost, void: vd, staked: r22(staked), pnl: r22(pnl), winRate: decided ? r22(won / decided * 100) : null, roi: staked > 0 ? r22(pnl / staked * 100) : null };
}
function buildMulti(body2, existing, nowIso, today, newId) {
  let legs;
  if (body2.legs !== void 0 || !existing) {
    if (!Array.isArray(body2.legs)) return { ok: false, error: "Add the legs of your multi" };
    if (body2.legs.length < MULTI_MIN_LEGS) return { ok: false, error: `A multi needs at least ${MULTI_MIN_LEGS} legs` };
    if (body2.legs.length > MULTI_MAX_LEGS) return { ok: false, error: `Up to ${MULTI_MAX_LEGS} legs per multi` };
    legs = [];
    for (const raw of body2.legs) {
      if (!raw || typeof raw !== "object") return { ok: false, error: "Each leg needs a player, market and odds" };
      const L = raw;
      const player = clean(L.player, 80), market = clean(L.market, 40), line = clean(L.line, 20);
      const odds2 = num(L.odds);
      if (!player || !market) return { ok: false, error: "Each leg needs a player and a market" };
      if (odds2 === null || !(odds2 > 1) || odds2 > 1e3) return { ok: false, error: "Each leg needs decimal odds above 1.00, for example 1.85" };
      const leg = { player, market, odds: r22(odds2) };
      if (line) leg.line = line;
      if (L.result !== void 0 && L.result !== null && L.result !== "" && L.result !== "PENDING") {
        if (typeof L.result !== "string" || !LEG_RESULTS.includes(L.result)) return { ok: false, error: "A leg result must be Won, Lost or Void" };
        leg.result = L.result;
      }
      legs.push(leg);
    }
  } else legs = existing.legs;
  const stake = body2.stake !== void 0 || !existing ? num(body2.stake) : existing.stake;
  if (stake === null || !(stake > 0) || stake > 1e6) return { ok: false, error: "Enter your stake: more than A$0 and at most A$1,000,000" };
  let odds;
  let customOdds = false;
  const oddsIn = body2.comboOdds !== void 0 ? body2.comboOdds : void 0;
  if (oddsIn !== void 0 && oddsIn !== null && oddsIn !== "") {
    const o = num(oddsIn);
    if (o === null || !(o > 1) || o > 1e5) return { ok: false, error: "Combined odds must be above 1.00" };
    odds = r22(o);
    customOdds = true;
  } else if (oddsIn === void 0 && existing?.customOdds && body2.legs === void 0) {
    odds = existing.odds;
    customOdds = true;
  } else {
    const c2 = combinedOdds(legs) ?? combinedOdds(legs.map((l) => ({ odds: l.odds })));
    if (c2 === null) return { ok: false, error: "Add odds to your legs" };
    odds = c2;
  }
  let bookie;
  if (body2.bookie !== void 0) bookie = clean(body2.bookie, 40) || void 0;
  else bookie = existing?.bookie;
  if (!bookie && legs.some((l) => bookieForMarket(l.market, null, l.line) === "Dabble")) bookie = "Dabble";
  const date = body2.date !== void 0 ? ymd(body2.date) : existing?.date ?? today;
  if (!date) return { ok: false, error: "Date must be yyyy-mm-dd" };
  if (date > new Date(Date.parse(today + "T00:00:00Z") + 864e5).toISOString().slice(0, 10)) return { ok: false, error: "Date cannot be in the future" };
  let result;
  if (body2.result !== void 0) {
    if (typeof body2.result !== "string" || !RESULTS.includes(body2.result)) return { ok: false, error: "Result must be Open, Won, Lost or Void" };
    result = body2.result;
  } else result = existing?.result ?? "PENDING";
  if (result === "WON" && legs.some((l) => l.result === "LOST")) return { ok: false, error: "A multi with a lost leg cannot be marked Won" };
  if (result === "LOST" && legs.every((l) => l.result === "WON" || l.result === "VOID")) return { ok: false, error: "Every leg is marked Won or Void, so the multi cannot be Lost" };
  const draft = { odds, customOdds, legs, stake: r22(stake), result };
  const pnl = multiPnl(draft);
  if (result === "WON" && pnl === null) return { ok: false, error: "At least one leg must still count to mark the multi Won" };
  const multi = {
    id: existing?.id ?? newId(),
    date,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    legs,
    odds,
    stake: r22(stake),
    result,
    pnl,
    settledAt: result === "PENDING" ? null : existing && existing.result === result && existing.settledAt ? existing.settledAt : nowIso
  };
  if (customOdds) multi.customOdds = true;
  if (bookie) multi.bookie = bookie;
  return { ok: true, multi };
}

// netlify/functions/_core/multis.ts
var key = (id) => `multis/${encodeURIComponent(id)}`;
var json = (status, body2) => new Response(JSON.stringify(body2), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
var fail = (status, error) => json(status, { error });
var newestFirst = (l) => [...l].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
var view = (l) => ({ multis: newestFirst(l), stats: multiStats(l) });
async function handleMultis(req, route, user, kv2, now, today) {
  const m = req.method.toUpperCase();
  const idPart = route.replace(/^multis\/?/, "");
  const rec = await kv2.get(key(user.id)) ?? { v: 1, multis: [] };
  const list = Array.isArray(rec.multis) ? rec.multis : [];
  const body2 = async () => {
    try {
      const b = await req.json();
      return b && typeof b === "object" && !Array.isArray(b) ? b : {};
    } catch {
      return {};
    }
  };
  const save = (next2) => kv2.set(key(user.id), { v: 1, multis: next2 });
  const newId = () => "M" + now.getTime().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  if (!idPart) {
    if (m === "GET") return json(200, view(list));
    if (m !== "POST") return fail(405, "GET or POST");
    if (list.length >= MULTI_MAX_ENTRIES) return fail(400, "You have reached the limit of saved multis. Delete some old ones first.");
    const built2 = buildMulti(await body2(), null, now.toISOString(), today, newId);
    if (!built2.ok) return fail(400, built2.error);
    const next2 = [...list, built2.multi];
    await save(next2);
    return json(201, { multi: built2.multi, ...view(next2) });
  }
  if (!/^[A-Za-z0-9]{1,24}$/.test(idPart)) return fail(404, "No such multi in your history");
  const cur = list.find((x) => x.id === idPart);
  if (!cur) return fail(404, "No such multi in your history");
  if (m === "DELETE") {
    const next2 = list.filter((x) => x !== cur);
    await save(next2);
    return json(200, { deleted: idPart, ...view(next2) });
  }
  if (m !== "PUT" && m !== "PATCH") return fail(405, "PUT, PATCH or DELETE");
  const built = buildMulti(await body2(), cur, now.toISOString(), today, newId);
  if (!built.ok) return fail(400, built.error);
  const next = list.map((x) => x === cur ? built.multi : x);
  await save(next);
  return json(200, { multi: built.multi, ...view(next) });
}

// src/shared/watchList.ts
var GAME_OVER_AFTER_MS = 3.5 * 3600 * 1e3;
function tipIsOver(tipAEDT, now) {
  const t = Date.parse(tipAEDT);
  return Number.isNaN(t) || now.getTime() - t > GAME_OVER_AFTER_MS;
}
var upcomingOnly = (rows, now) => rows.filter((r) => !tipIsOver(r.tipAEDT, now));

// netlify/functions/_core/watchList.ts
var METHOD = /outlier|props\.?\s?cash|propscash|paper|\bunits?\b|\bgreen\b|\bamber\b|grade|check|stage|h2h|head.to.head|matchup|shot.?chart|hit.?rate|\bl5\b|\bl10\b|espn|nba\.com|reference|statmuse|analytix|threshold/i;
var s = (v, max) => typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null;
function memberWatchList(raw, now) {
  const rows = raw && typeof raw === "object" && Array.isArray(raw.rows) ? raw.rows : [];
  const out = [];
  for (const r0 of rows.slice(0, 60)) {
    if (!r0 || typeof r0 !== "object") continue;
    const r = r0;
    const row = { id: s(r.id, 120), player: s(r.player, 80), team: s(r.team, 60), game: s(r.game, 60), tip: s(r.tip, 60), tipAEDT: s(r.tipAEDT, 40), market: s(r.market, 60), line: s(r.line, 20) };
    if (!row.id || !row.player || !row.game || !row.tip || !row.tipAEDT || !row.market || !row.line) continue;
    if (METHOD.test(`${row.player} ${row.team ?? ""} ${row.game} ${row.market} ${row.line}`)) continue;
    out.push({ ...row, team: row.team ?? "" });
  }
  return upcomingOnly(out, now);
}

// netlify/functions/_core/api.ts
var K = { research: "research/latest", greens: "research/greens", picks: "picks/all", vis: "admin/visibility", members: "members/index", member: (id) => `members/${id}`, content: "admin/content", betEdits: "admin/bet-edits", aiHidden: "admin/ai-hidden", audit: "admin/audit", rocket: (id) => `rocket/${id}`, rocketVer: (id) => `rocket/verified/${id}`, forum: "forum/v1", profile: (id) => `profile/${id}`, usernames: "profile/usernames", notify: (id) => `notify/${id}`, chat: "chat/live", chatMod: "chat/mod" };
// Admin editor helpers (7 Dec 2026). Bet edits change only how the Bot record shows a bet; the seed is untouched.
function blaApplyBetEdits(bot, edits) {
  if (!edits || typeof edits !== "object" || !Object.keys(edits).length) return bot;
  const bets = [];
  for (const b of bot.bets) {
    const e = edits[b.id];
    if (!e) {
      bets.push(b);
      continue;
    }
    if (e.removed) continue;
    const n = { ...b };
    for (const f of ["result", "odds", "stake", "pnl"]) if (e[f] !== void 0) n[f] = e[f];
    bets.push(n);
  }
  return { ...bot, bets };
}
var blaContentOf = (c) => ({ announcement: c && typeof c.announcement === "string" ? c.announcement : "", greeting: c && typeof c.greeting === "string" ? c.greeting : "" });
var blaIdList = (v) => Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 300) : [];
var blaCleanText = (v, max) => typeof v === "string" ? v.replace(/[<>]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "";
// Rocket Ladder Challenge (7 Dec 2026, test branch).
var BLA_ROCKET_LEVELS = 10;
// Saved ledger text keeps its original words; members see the current name.
var ckShownName = (v) => typeof v === "string" ? v.replace(/Rocket Ladder(?: Challenge)?/g, "Ladder Challenge") : v;
var blaLocks = /* @__PURE__ */ new Map();
function blaLocked(key, fn) {
  const run = (blaLocks.get(key) || Promise.resolve()).then(fn, fn);
  const tail = run.catch(() => {
  });
  blaLocks.set(key, tail);
  tail.then(() => {
    if (blaLocks.get(key) === tail) blaLocks.delete(key);
  });
  return run;
}
var blaRocketLevelsOf = (rk) => rk && Array.isArray(rk.levels) ? rk.levels : [];
function blaRocketQualifying(levels, entries, ver) {
  const used = new Set(levels.map((l) => l.slip && l.slip.trackId));
  const days = new Set(levels.map((l) => l.slip && l.slip.date));
  const ok = (entries || []).filter((e) => e && e.result === "WON" && ver && ver[e.trackId] && !used.has(e.trackId) && !days.has(e.date));
  ok.sort((x, y) => String(x.date).localeCompare(String(y.date)) || String(x.settledAt || "").localeCompare(String(y.settledAt || "")) || String(x.trackId).localeCompare(String(y.trackId)));
  const e = ok[0];
  return e ? { trackId: e.trackId, label: e.label, legs: e.legs, date: e.date, odds: e.odds, stake: e.stake, settledAt: e.settledAt, verifiedAt: ver[e.trackId].at } : null;
}
function blaRocketWaiting(levels, entries, ver) {
  const used = new Set(levels.map((l) => l.slip && l.slip.trackId));
  const days = new Set(levels.map((l) => l.slip && l.slip.date));
  const wins = (entries || []).filter((e) => e && e.result === "WON" && !used.has(e.trackId));
  if (!wins.length) return "no_win";
  if (wins.some((e) => !ver || !ver[e.trackId])) return "unverified";
  return wins.some((e) => !days.has(e.date)) ? "unverified" : "same_day";
}
function blaRocketView(rk, entries, ver) {
  const levels = blaRocketLevelsOf(rk);
  const done = Math.min(levels.length, BLA_ROCKET_LEVELS);
  const complete = done >= BLA_ROCKET_LEVELS;
  const qualifying = complete || !blaDiskOn ? null : blaRocketQualifying(levels, entries, ver);
  return { total: BLA_ROCKET_LEVELS, done, levels, startedAt: rk && rk.startedAt || null, completedAt: rk && rk.completedAt || null, qualifying, waiting: complete || qualifying ? null : !blaDiskOn ? "storage_off" : blaRocketWaiting(levels, entries, ver), permanent: blaDiskOn, verification: "admin" };
}
// Forums, alerts and the Master Bot steam feed (8 Dec 2026 brief, sections 1, 2, 6 and 7).
// Members post, reply, like and report; the server checks every rule. Admins remove and restore.
var BLA_FORUMS = { lines: { tags: ["steam", "sharp", "move", "injury"] }, pickem: {}, middling: {}, ladder: {} };
var BLA_REGIONS = ["au", "us", "uk", "ca", "nz", "global"];
var BLA_PICKEM_BOOKS = ["PrizePicks", "Underdog", "Pick6", "Betr", "Other"];
var BLA_VENUES = ["Kalshi", "Novig", "Polymarket", "ProphetX", "Other"];
var BLA_NOTIFY_KINDS = ["steam", "sharp", "middling", "pickem", "ladder", "live", "rocket"];
var BLA_MEMBER_NOTIFY_KINDS = ["ai-watching", "today-bets", "rocket-challenge", "tiffany-picks"];
var BLA_REPORT_REASONS = ["spam", "off-topic", "abuse", "illegal", "other"];
var BLA_RESERVED_NAMES = /^(admin|administrator|mod|mods|moderator|support|staff|team|official|system|root|help|blacklabel|black_label|blacklabelai|masterbot|master_bot|grok|bot)$/i;
var BLA_FORUM_MAX = 600, BLA_REPLY_MAX = 200;
var blaRates = /* @__PURE__ */ new Map();
function blaRateOk(key, max, windowMs, nowMs) {
  if (blaRates.size > 2e4) blaRates.clear();
  const arr = (blaRates.get(key) || []).filter((t) => nowMs - t < windowMs);
  const ok = arr.length < max;
  if (ok) arr.push(nowMs);
  blaRates.set(key, arr);
  return ok;
}
var blaText = (v, max) => typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮⁦-⁩﻿]/g, "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "";
var blaLine = (v, max) => blaText(typeof v === "number" && isFinite(v) ? String(v) : v, 4e3).replace(/\s+/g, " ").slice(0, max).trim();
function blaLink(v) {
  const s = blaLine(v, 300);
  if (!s) return null;
  try {
    const u = new URL(s);
    return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password && u.hostname.includes(".") ? u.href : false;
  } catch (e) {
    return false;
  }
}
function blaOdds(v) {
  const s = String(v == null ? "" : v).trim().replace(/\s/g, "").replace(/[−–—]/g, "-");
  if (!s) return null;
  if (/^[+-]\d+(\.\d+)?$/.test(s) || /^\d{3,}$/.test(s)) {
    const n = Number(s);
    if (!isFinite(n) || Math.abs(n) < 100) return null;
    return n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n);
  }
  const d = Number(s);
  return isFinite(d) && d > 1 && d < 1001 ? d : null;
}
var blaR = (n, dp) => Math.round(n * 10 ** dp) / 10 ** dp;
// COURT KINGZ Forums V2 helpers. Existing forum storage, likes, reports and replies are preserved.
function f2Status(thread){
  return thread&&thread.moderationStatus?thread.moderationStatus:"approved";
}
function f2CanSee(thread,userId,admin){
  return !!thread&&(f2Status(thread)==="approved"||!!admin||thread.by===userId);
}
function f2CanInteract(thread){
  return f2Status(thread)==="approved";
}
function f2ThreadModerationOut(thread,me,admin){
  const status=f2Status(thread),out={moderationStatus:status};
  if((admin||thread.by===me)&&status==="rejected")out.rejectionReason=thread.rejectionReason||"No reason supplied.";
  return out;
}
function f2SortForumThreads(list,requestedSort,admin){
  const sort=requestedSort==="new"?"new":"top";
  const order=arr=>arr.slice().sort(sort==="top"
    ?(x,y)=>(y.likes||[]).length-(x.likes||[]).length||String(y.at).localeCompare(String(x.at))
    :(x,y)=>String(y.at).localeCompare(String(x.at)));
  const approved=list.filter(t=>f2Status(t)==="approved");
  const privateRows=list.filter(t=>f2Status(t)!=="approved");
  const recent=arr=>arr.slice().sort((x,y)=>String(y.at).localeCompare(String(x.at)));
  const threads=admin?[...recent(privateRows),...order(approved)]:[...order(approved),...recent(privateRows)];
  return {sort,threads:threads.slice(0,100)};
}
function f2LadderData(d){
  const player=blaLine(d&&d.player,60),market=blaLine(d&&d.market,60);
  const side=d&&d.side==="over"?"over":d&&d.side==="under"?"under":null;
  const line=num2(d&&d.line),odds=blaOdds(d&&d.odds),level=num2(d&&d.level),game=blaLine(d&&d.game,80);
  if(!player||!market||!side||line===null||!odds||!Number.isInteger(level)||level<1||level>10){
    return {error:"Ladder posts need a player, market, Over/Under, line, decimal/American odds and a level from 1 to 10."};
  }
  return {data:{player,market,side,line,price:blaLine(d.odds,12),dec:blaR(odds,4),level,game}};
}
function f2BotTokenFromEnv(){
  try{return String(typeof process!=="undefined"&&process.env&&process.env.FORUM_BOT_TOKEN||"").trim();}
  catch(e){return "";}
}
function f2BotTokenFromRequest(req){
  const h=req.headers.get("authorization")||"";
  const bearer=/^Bearer\s+/i.test(h)?h.replace(/^Bearer\s+/i,"").trim():"";
  return bearer||String(req.headers.get("x-forum-bot-token")||"").trim();
}
function f2BotTokenValid(req){
  const expected=f2BotTokenFromEnv(),supplied=f2BotTokenFromRequest(req);
  return expected.length>=24&&!!supplied&&safeEqStr(supplied,expected);
}
async function f2ModerateApply(b,kv2,now,actorId,actorUser){
  const id=blaLine(b&&b.id,30),action=b&&b.action;
  if(!/^t\d+$/.test(id))return deny(400,"A valid forum post ID is required.");
  if(action!=="approve"&&action!=="reject")return deny(400,"Action must be approve or reject.");
  const reason=action==="reject"?blaText(b.reason,160):"";
  if(action==="reject"&&reason.length<3)return deny(400,"Add a short rejection reason (3–160 characters).");
  return blaLocked("forum",async()=>{
    const doc=await kv2.get(K.forum)??{seq:0,threads:[]};
    const t=doc.threads.find(x=>x.id===id);
    if(!t)return deny(404,"Pending forum post not found.");
    if(f2Status(t)!=="pending")return deny(409,"Only pending forum posts can be approved or rejected.");
    if(action==="approve"){
      t.moderationStatus="approved";t.approvedAt=now.toISOString();t.approvedBy=actorId;
      t.rejectionReason=null;t.rejectedAt=null;t.rejectedBy=null;
    }else{
      t.moderationStatus="rejected";t.rejectedAt=now.toISOString();t.rejectedBy=actorId;t.rejectionReason=reason;
    }
    await kv2.set(K.forum,doc);
    const auditUser=actorUser||{id:"grok-bot",email:"grok-bot"};
    try{await blaAudit(kv2,auditUser,action==="approve"?"Forum approval":"Forum rejection",id+(reason?" · "+reason:""));}
    catch(e){console.error("forum moderation audit failed",e&&e.message);}
    return json2(200,{ok:true,id,status:t.moderationStatus,rejectionReason:t.rejectionReason||null});
  });
}
async function f2AdminModerate(req,kv2,now,user,action){
  if(req.method!=="POST")return deny(405,"POST only");
  const b=await body(req);
  return f2ModerateApply({...b,action},kv2,now,user.id,user);
}
async function f2BotModerate(req,kv2,now){
  if(req.method!=="POST")return deny(405,"POST only");
  const expected=f2BotTokenFromEnv();
  if(expected.length<24)return deny(503,"Bot moderation is not configured. Set FORUM_BOT_TOKEN in Render.");
  if(!f2BotTokenValid(req))return deny(401,"Invalid forum bot token.");
  const b=await body(req);
  return f2ModerateApply(b,kv2,now,"grok-bot",null);
}

function blaForumInput(b, f) {
  const d = b && b.data && typeof b.data === "object" ? b.data : {};
  const out = { title: blaLine(b.title, 100), body: blaText(b.body, 2e3), link: null, region: null, tags: [], data: {} };
  const link = blaLink(b.link);
  if (link === false) return { error: "Links must be a full web address starting with https://" };
  out.link = link;
  if (f === "lines") {
    out.region = null;
    out.tags = [...new Set((Array.isArray(b.tags) ? b.tags : []).filter((t) => BLA_FORUMS.lines.tags.includes(t)))];
    const prices = [];
    for (const r of (Array.isArray(d.prices) ? d.prices : []).slice(0, 8)) {
      const book = blaLine(r && r.book, 30), price = blaLine(r && r.price, 12);
      if (!book && !price) continue;
      const dec = blaOdds(price);
      if (!book || !dec) return { error: "Check the book and price on each odds line" + (book ? " (" + book + ")" : "") };
      prices.push({ book, price, dec: blaR(dec, 4) });
    }
    out.data = { market: blaLine(d.market, 120), prices };
    if (out.tags.includes("sharp")) {
      const s2 = d.sharp && typeof d.sharp === "object" ? d.sharp : {};
      const venue = BLA_VENUES.includes(s2.venue) ? s2.venue : null, whale = blaOdds(s2.whalePrice), mine = blaOdds(s2.yourPrice);
      if (!venue || !whale || !mine) return { error: "Sharp money posts need where the whales bet, their price and your price" };
      if (!(mine > whale + 1e-9)) return { error: "Only post sharp money when your price is better than what the whales got" };
      out.data.sharp = { venue, whalePrice: blaLine(s2.whalePrice, 12), yourPrice: blaLine(s2.yourPrice, 12), whaleDec: blaR(whale, 4), yourDec: blaR(mine, 4) };
    }
    if (!out.title) out.title = out.data.market;
  } else if (f === "pickem") {
    const book = BLA_PICKEM_BOOKS.includes(d.book) ? d.book : null, legs = num2(d.legs), payout = num2(d.payout), req2 = num2(d.requiredHit), edge = num2(d.edge);
    if (!book) return { error: "Pick the app: PrizePicks, Underdog, Pick6, Betr or Other" };
    if (!(Number.isInteger(legs) && legs >= 2 && legs <= 8)) return { error: "Legs must be a whole number from 2 to 8" };
    if (payout != null && !(payout > 1 && payout <= 1e3)) return { error: "Check the payout multiplier (for example 3 for 3x)" };
    const hit = payout != null ? Math.pow(1 / payout, 1 / legs) * 100 : req2;
    if (hit == null || !(hit > 0 && hit < 100)) return { error: "Add the payout multiplier or the hit rate each leg needs" };
    if (edge == null || !(edge > -100 && edge <= 500)) return { error: "Add your current edge %" };
    out.data = { book, legs, payout: payout != null ? blaR(payout, 2) : null, requiredHit: blaR(hit, 1), edge: blaR(edge, 1) };
  } else if (f === "ladder") {
    const result = f2LadderData(d);
    if (result.error) return result;
    out.data = result.data;
    if (!out.title) out.title = `${result.data.player} ${result.data.side === "under" ? "Under" : "Over"} ${result.data.line} ${result.data.market}`;
  } else if (f === "middling") {
    const o = d.over && typeof d.over === "object" ? d.over : {}, u = d.under && typeof d.under === "object" ? d.under : {};
    const ol = num2(o.line), ul = num2(u.line), od = blaOdds(o.price), ud = blaOdds(u.price);
    if (ol == null || ul == null || !od || !ud) return { error: "Add both lines and both prices" };
    if (!(ul > ol)) return { error: "The under line must be higher than the over line" };
    out.data = { market: blaLine(d.market, 120), over: { line: ol, price: blaLine(o.price, 12), dec: blaR(od, 4), book: blaLine(o.book, 30) }, under: { line: ul, price: blaLine(u.price, 12), dec: blaR(ud, 4), book: blaLine(u.book, 30) } };
    if (!out.title) out.title = (out.data.market ? out.data.market + ": " : "") + `over ${ol} / under ${ul}`;
  }
  out.title = out.title.slice(0, 100);
  if (out.title.length < 3) return { error: "Add a title of at least 3 characters" };
  return { ok: out };
}
function blaKinds(t) {
  if (!f2CanInteract(t)) return [];
  if (t.forum === "lines") {
    const tg = t.tags || [], k = [];
    if (!tg.length || tg.some((x) => x !== "sharp")) k.push("steam");
    if (tg.includes("sharp")) k.push("sharp");
    return k;
  }
  return BLA_NOTIFY_KINDS.includes(t.forum) ? [t.forum] : [];
}
async function blaNames(kv2, ids) {
  const map = /* @__PURE__ */ new Map();
  for (const id of new Set(ids)) {
    const p = await kv2.get(K.profile(id));
    map.set(id, p && p.username ? "@" + p.username : "Member");
  }
  return (id) => map.get(id) || "Member";
}
function blaThreadOut(t, me, admin, name, full) {
  const live = t.replies.filter((r) => !r.removed);
  const o = { id: t.id, forum: t.forum, title: t.title, body: full ? t.body : t.body.slice(0, 280), more: !full && t.body.length > 280, link: t.link, region: t.region, tags: t.tags, data: t.data, at: t.at, by: name(t.by), staff: !!t.staff, mine: t.by === me, likes: t.likes.length, liked: t.likes.includes(me), replies: live.length, removed: t.removed ? t.removed.who : null };
  Object.assign(o, f2ThreadModerationOut(t, me, admin));
  if (admin) o.reports = (t.reports || []).length;
  if (full) o.replyList = t.replies.map((r) => r.removed && !admin ? { id: r.id, at: r.at, removed: r.removed.who } : { id: r.id, body: r.body, at: r.at, by: name(r.by), staff: !!r.staff, mine: r.by === me, likes: r.likes.length, liked: r.likes.includes(me), removed: r.removed ? r.removed.who : null, ...admin ? { reports: (r.reports || []).length } : {} });
  return o;
}
function blaFindTarget(doc, b) {
  const t = doc.threads.find((x) => x.id === b.id);
  if (!t) return {};
  return { t, target: b.replyId ? t.replies.find((r) => r.id === b.replyId) : t };
}
async function blaNotifView(kv2, userId, memberTopics = false) {
  const p = await kv2.get(K.notify(userId)) ?? {};
  const on = p.on || {}, since = p.since || {}, prefs = {};
  for (const k of BLA_NOTIFY_KINDS) prefs[k] = !!on[k];
  const doc = memberTopics ? await kv2.get(K.forum) ?? { threads: [] } : { threads: [] };
  const items = [];
  for (const t of doc.threads) {
    if (t.removed || t.by === userId || f2Status(t) !== "approved") continue;
    const kinds = blaKinds(t).filter((k) => prefs[k] && since[k] && String(t.at) >= since[k]);
    if (!kinds.length) continue;
    items.push({ id: t.id, forum: t.forum, kind: kinds[0], title: t.title, at: t.at, unread: !p.seenAt || String(t.at) > p.seenAt, ...(t.tags || []).includes("steam") ? { priority: "high" } : {} });
  }
  if (memberTopics && prefs.live && since.live) {
    const chat = await kv2.get(K.chat) ?? { msgs: [] };
    for (const c of chat.msgs) {
      if (c.removed || c.by === userId || String(c.at) < since.live || Date.now() - Date.parse(c.at) > 108e5) continue;
      items.push({ id: "c" + c.id, forum: "live", kind: "live", title: c.game.label + ": " + c.text.slice(0, 80), at: c.at, unread: !p.seenAt || String(c.at) > p.seenAt });
    }
  }
  if (memberTopics) for (const w of await ckWatchedPicks(kv2, userId)) items.push({ ...w, forum: "ladder", kind: "rocket-challenge", unread: !p.seenAt || String(w.at) > p.seenAt });
  if (memberTopics && on["tiffany-picks"] && since["tiffany-picks"]) {
    for (const ping of await ckTiffanyPickPings(kv2, since["tiffany-picks"], new Date())) {
      items.push({ ...ping, unread: !p.seenAt || String(ping.at) > p.seenAt });
    }
  }
  items.sort((x, y) => String(y.at).localeCompare(String(x.at)));
  const out = { prefs, items: items.slice(0, 30), unread: items.filter((i) => i.unread).length };
  if (memberTopics) {
    out.topicSince = {};
    out.topicPrefs = {};
    for (const k of BLA_MEMBER_NOTIFY_KINDS) {
      out.topicPrefs[k] = !!on[k];
      if (out.topicPrefs[k] && since[k]) out.topicSince[k] = since[k];
    }
    out.memberScope = blaHmac("sha256", process.env.SESSION_SECRET || "").update("notify:" + userId).digest("base64url");
  }
  return out;
}
function blaFeedToken() {
  try {
    return String(typeof process !== "undefined" && process.env && process.env.BLA_BOT_FEED_TOKEN || "").trim();
  } catch (e) {
    return "";
  }
}
function blaSteamAlerts(doc, now) {
  const since = now.getTime() - 3 * 864e5;
  return doc.threads.filter((t) => t.forum === "lines" && !t.removed && f2Status(t) === "approved" && (t.tags || []).includes("steam") && Date.parse(t.at) >= since).sort((x, y) => String(y.at).localeCompare(String(x.at))).slice(0, 50).map((t) => ({ id: t.id, priority: "high", kind: "steam", at: t.at, region: t.region, tags: t.tags, title: t.title, market: t.data && t.data.market || null, prices: (t.data && t.data.prices || []).map((p) => ({ book: p.book, price: p.price })), notes: t.body.slice(0, 500), link: t.link, likes: t.likes.length }));
}
async function blaBotFeed(req, kv2, now) {
  if (req.method !== "GET") return deny(405, "GET only");
  const want = blaFeedToken();
  if (want.length < 24) return deny(404, "Not enabled");
  const h = req.headers.get("authorization") || "";
  const got = /^Bearer\s+/i.test(h) ? h.replace(/^Bearer\s+/i, "").trim() : "";
  if (!got || !safeEqStr(got, want)) return deny(401, "Bad token");
  const doc = await kv2.get(K.forum) ?? { threads: [] };
  return json2(200, { generatedAt: now.toISOString(), note: "High-priority steam alerts from the Black Label Line comparing forum, newest first. Only act while the price still beats where the market moved.", alerts: blaSteamAlerts(doc, now) });
}
function ckExportApiKey() {
  try {
    return String(typeof process !== "undefined" && process.env && process.env.EXPORT_API_KEY || "").trim();
  } catch (e) {
    return "";
  }
}
function ckExportKeyMatches(got, want) {
  const left = blaHash("sha256").update(String(got || "")).digest();
  const right = blaHash("sha256").update(String(want || "")).digest();
  return left.length === right.length && timingSafeEqual(left, right) && String(want || "").length >= 24 && String(got || "").length > 0;
}
var ckExportHits = new Map();
function ckExportRateLimited(key, nowMs) {
  const windowMs = 60_000;
  const max = 30;
  const cur = ckExportHits.get(key);
  if (!cur || cur.resetAt <= nowMs) {
    ckExportHits.set(key, { count: 1, resetAt: nowMs + windowMs });
    return false;
  }
  cur.count += 1;
  return cur.count > max;
}
async function ckExportSavedEntries(kv2, nowMs) {
  const { formatEtSlateDate } = await import("./site/court-kings/top-group.mjs");
  const today = formatEtSlateDate(nowMs);
  const index = await kv2.get("court-kings/scorecard/v1/index");
  const dates = [...new Set([index?.dates, index?.archived, [today]].flatMap(list => (Array.isArray(list) ? list : [])))].filter(d => d >= today).sort();
  const entries = [];
  for (const date of dates) {
    const doc = await kv2.get("court-kings/scorecard/v1/" + date);
    if (Array.isArray(doc?.entries)) entries.push(...doc.entries);
    if (Array.isArray(doc?.kingEntries)) entries.push(...doc.kingEntries);
  }
  return entries;
}
async function ckExportPicks(req, kv2, now) {
  if (req.method !== "GET") return deny(405, "GET only");
  const ip = String(req.headers.get("x-forwarded-for") || req.headers.get("x-nf-client-connection-ip") || "unknown").split(",")[0].trim().slice(0, 80) || "unknown";
  if (ckExportRateLimited("export:" + ip, Number(now))) return deny(429, "Too many requests");
  const want = ckExportApiKey();
  const header = req.headers.get("authorization") || "";
  const got = /^Bearer\s+/i.test(header) ? header.replace(/^Bearer\s+/i, "").trim() : "";
  const bearerOk = ckExportKeyMatches(got, want);
  let signatureOk = false;
  if (!bearerOk) {
    const { verifyExportSignature } = await import("./site/court-kings/export-picks.mjs");
    signatureOk = verifyExportSignature({
      timestamp: req.headers.get("x-export-timestamp"),
      signature: req.headers.get("x-export-signature"),
      verifyKey: process.env.EXPORT_VERIFY_KEY,
      nowMs: Number(now),
    });
  }
  if (!bearerOk && !signatureOk) return deny(401, "Unauthorized");
  const svc = await getCkSlateService();
  const testerCards = await ckResearchCards(kv2, now);
  const base = await svc.buildSlate({ kv: kv2, testerCards, forceRefresh: false });
  const { getPlayerStats } = await import("./site/court-kings/nba-stats-server.mjs");
  const stats = await getPlayerStats(kv2).catch(() => null);
  const slate = await ckMemberKingSlate(kv2, base, now, stats).catch(() => base);
  const [{ getWeekResults }, { replayAdditions }, { alignWeek }, { collectExportPicks }] = await Promise.all([
    import("./site/court-kings/scorecard-server.mjs"),
    import("./king-prop-replay.mjs"),
    import("./weekly-access.mjs"),
    import("./site/court-kings/export-picks.mjs"),
  ]);
  const snapshot = await getWeekResults({ kv: kv2, replayAdditions, nowMs: Number(now) });
  const { settledHistory } = await readSignalHistory(kv2, Number(now));
  const week = alignWeek(snapshot, settledHistory, Number(now));
  const savedEntries = await ckExportSavedEntries(kv2, Number(now));
  const body = collectExportPicks({ slate, statsData: stats, week, savedEntries, nowMs: Number(now) });
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json", "cache-control": "private, no-store" },
  });
}
// Live +EV chat (8 Dec 2026 brief, section 3): live opportunities only, moderated.
// Messages need a game the official NBA scoreboard shows in play; the score and clock are stamped by the server.
var BLA_CHAT_KINDS = { lag: "Lagging line", timeout: "Timeout", break: "Break", score: "Score change" };
var BLA_TRI = { GS: "GSW", NO: "NOP", NY: "NYK", SA: "SAS", UTAH: "UTA", WSH: "WAS", PHO: "PHX", BRK: "BKN", CHO: "CHA" };
var blaTri = (v) => {
  const s2 = String(v || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  return BLA_TRI[s2] || s2;
};
var blaChatWaiters = /* @__PURE__ */ new Set();
var blaChatWake = () => {
  for (const f of [...blaChatWaiters]) f();
};
var blaLiveCache = { at: 0, games: null };
async function blaLiveGames(deps, nowMs) {
  if (blaLiveCache.games && nowMs - blaLiveCache.at < 2e4) return blaLiveCache.games;
  if (!deps.fetchJson) return null;
  try {
    const src = typeof process !== "undefined" && process.env && process.env.BLA_NBA_SCOREBOARD_URL || NBA_SCOREBOARD;
    const j = await deps.fetchJson(src);
    const list = j && j.scoreboard && Array.isArray(j.scoreboard.games) ? j.scoreboard.games : [];
    const games = list.map((g) => ({ away: blaTri(g.awayTeam && g.awayTeam.teamTricode), home: blaTri(g.homeTeam && g.homeTeam.teamTricode), status: g.gameStatus, clock: String(g.gameStatusText || "").trim().slice(0, 30), awayScore: g.awayTeam ? g.awayTeam.score : null, homeScore: g.homeTeam ? g.homeTeam.score : null }));
    blaLiveCache = { at: nowMs, games };
    return games;
  } catch (e) {
    return null;
  }
}
var blaChatOut = (c, me, admin) => ({ id: c.id, at: c.at, kind: c.kind, text: c.text, name: c.name, staff: !!c.staff, mine: c.by === me, game: c.game, ...admin ? { by: c.by } : {} });
var blaAedt = (iso) => {
  try {
    return new Date(iso).toLocaleTimeString("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit" });
  } catch (e) {
    return "";
  }
};
var blaAedtDay = (iso) => {
  try {
    return new Date(iso).toLocaleString("en-AU", { timeZone: "Australia/Sydney", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  } catch (e) {
    return "";
  }
};
function blaChatBan(mod, kind, id, nowMs) {
  const v = mod && mod[kind] && mod[kind][id];
  return v && Date.parse(v.until) > nowMs ? v.until : null;
}
async function blaIsNew(kv2, user, nowMs) {
  if (!blaDiskOn || isAdmin(user)) return false;
  const rec = await kv2.get(K.member(user.id));
  const t = rec ? Date.parse(rec.createdAt) : NaN;
  return !isFinite(t) || nowMs - t < 3 * 864e5;
}
var BLA_URLISH = /(https?:\/\/|www\.)/i;
// ===== Coins (Prompts 1 and 5, Tiffany, 8 Dec 2026; feature branch) =====
// A closed-loop play currency. Tokens have no cash value: they can't be bought, sold or withdrawn, and no
// bet is placed anywhere. Every balance change is a ledger entry that records the previous and new balance.
// All writes run under one lock and are committed together, so a settlement posts once and no balance can
// go below zero. Amounts are stored as whole hundredths of a token ("C" = cents of a token).
// Slips settle from the official NBA box score with fixed rules (bltLegResult): over wins when the stat is
// above the line, under wins when it is below, an exact tie or a player who did not play is void, and a
// multi is paid at the product of its winning legs' odds (void legs drop out). Gross return = stake x odds.
var BK = { cfg: "blt/config", members: "blt/members", open: "blt/open", acct: (u) => `blt/acct/${u}`, tx: (u, mo) => `blt/tx/${u}/${mo}`, slips: (u) => `blt/slips/${u}` };
var BLT_LOCK = "blt";
var BLT_MAX_LEGS = 8, BLT_LEG_MAX_ODDS = 50, BLT_MAX_ODDS = 1e3, BLT_MAX_START_C = 1e8, BLT_MAX_GRANT_C = 1e8;
var BLT_SETTLER = "AI settler";
// ---- Play rules (owner request, 20 Dec 2026). On when the Render env var BLA_PLAY_RULES=on, or when an admin sets
// PUT blt/admin/config {playRules:true}; an admin's explicit true/false overrides the env var. ----
// Coins are play-only: no real-world value, not purchasable, transferable or redeemable. For members (not Tiffany_AI):
// each slip has 1 or 2 legs, on any listed line, and up to 2 slips a play day. Each member chooses a whole 1-5% size.
// Owner decision, 24 Dec 2026: the stake is that % of the CURRENT balance, worked out again after every slip, so
// winnings compound into the next stake. This replaced the balance brackets and the daily total on the opening balance.
var PLAY_MAX_LEGS = 2, PLAY_MAX_SLIPS_PER_DAY = 2, PLAY_MAX_ENTRY_CAP = 7;
var PLAY_DAY_TZ = process.env.BLA_PLAY_DAY_TZ || "Australia/Sydney";
var playUnitC = (balanceC, pct) => pct ? Math.floor(Math.max(0, balanceC) * pct / 100) : 0;
function playDayId(ms, tz = PLAY_DAY_TZ) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}
function playTzOffsetMs(ms, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(ms / 1e3) * 1e3;
}
function playDayStartMs(ms, tz = PLAY_DAY_TZ) {
  const base = Date.parse(playDayId(ms, tz) + "T00:00:00Z");
  let guess = base;
  for (let i = 0; i < 2; i++) guess = base - playTzOffsetMs(guess, tz);
  return guess;
}
var playValidPct = (v) => Number.isInteger(v) && v >= 1 && v <= 5;
function playChoiceFor(acct, day) {
  if (acct.playPctNext && day >= acct.playPctNext.from) return acct.playPctNext.pct;
  return playValidPct(acct.playPct) ? acct.playPct : null;
}
// The limits for one account right now: the next stake is a share of the current balance.
async function playDayState(uow, uid, acct, slips, nowMs, gameCount) {
  const startMs = playDayStartMs(nowMs), day = playDayId(nowMs);
  // A bet the member cancelled before tip-off gives its place back.
  const today = slips.filter((x) => Date.parse(x.createdAt) >= startMs && !(x.settlement && x.settlement.source === "cancelled"));
  const choice = playChoiceFor(acct, day), unitC = playUnitC(acct.balanceC, choice);
  const spentC = today.reduce((a, x) => a + x.stakeC, 0);
  const maxSlips = Math.min(PLAY_MAX_SLIPS_PER_DAY, PLAY_MAX_ENTRY_CAP, Number.isInteger(gameCount) ? gameCount : PLAY_MAX_SLIPS_PER_DAY);
  return { day, startMs, balanceC: acct.balanceC, choice, pct: choice, unitC, spentC, slips: today.length, maxSlips, slipsLeft: Math.max(0, maxSlips - today.length) };
}
var playRulesOut = (enabled, acct, ps) => ({
  enabled, maxLegs: PLAY_MAX_LEGS, maxSlipsPerDay: PLAY_MAX_SLIPS_PER_DAY, dayTimeZone: PLAY_DAY_TZ,
  choice: acct && playValidPct(acct.playPct) ? acct.playPct : null, nextChoice: acct && acct.playPctNext ? acct.playPctNext : null,
  today: ps ? { day: ps.day, balance: bltTok(ps.balanceC), effectivePct: ps.pct, maxStake: bltTok(ps.unitC), used: bltTok(ps.spentC), slips: ps.slips, maxSlips: ps.maxSlips } : null
});
// Tiffany_AI (Prompts 2 and 4): as bookmaker she posts priced markets with a liability cap; as competitor she has her
// own token account, placed through the same rules as members (tip-off lock, balance, settlement). Her bankroll is a
// normal account; the book's results are reported from the slips, never mixed into her bankroll.
var BLT_AI_UID = "ai:tiffany", BLT_AI_NAME = "Tiffany_AI";
BK.markets = "blt/markets";
var BLT_MARKETS = [["PTS", /^(PTS|POINTS?)$/], ["REB", /^(REB|REBS|REBOUNDS?)$/], ["AST", /^(AST|ASTS|ASSISTS?)$/], ["PRA", /^(PRA|P\+R\+A|PTS\+REB\+AST)$/], ["PA", /^(PA|AP|P\+A|A\+P|PTS\+AST)$/], ["PR", /^(PR|RP|P\+R|R\+P|PTS\+REB)$/], ["RA", /^(RA|AR|R\+A|A\+R|REB\+AST)$/], ["STL", /^(STL|STEALS?)$/], ["BLK", /^(BLK|BLOCKS?)$/], ["3PM", /^(3PM|3PT|3PTM|THREES)$/], ["2PM", /^(2PM|TWOS)$/], ["DD", /^(DD|DOUBLE-?DOUBLE)$/]];
var BLT_MARKET_NAMES = { PTS: "Points", REB: "Rebounds", AST: "Assists", PRA: "Pts + Reb + Ast", PA: "Pts + Ast", PR: "Pts + Reb", RA: "Reb + Ast", STL: "Steals", BLK: "Blocks", "3PM": "Threes made", "2PM": "Twos made", DD: "Double-double" };
class BltErr extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
var bltSeq = 0;
var bltId = (p, nowMs) => p + nowMs.toString(36).toUpperCase() + (++bltSeq % 1296).toString(36).toUpperCase().padStart(2, "0") + Math.random().toString(36).slice(2, 5).toUpperCase();
var bltTok = (c) => Math.round(c) / 100;
var bltMarket = (v) => {
  const t = String(v || "").toUpperCase().replace(/\s+/g, "");
  for (const [c, re] of BLT_MARKETS) if (re.test(t)) return c;
  return null;
};
var bltName = (v) => String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, "").replace(/[^a-z]/g, "");
// One unit of work: reads are cached, writes are staged and committed together with no I/O in between.
function bltUow(kv2) {
  const cache = new Map(), dirty = new Set();
  return {
    async get(k, dflt) {
      if (!cache.has(k)) {
        const v = await kv2.get(k);
        cache.set(k, v ?? (typeof dflt === "function" ? dflt() : dflt ?? null));
      }
      return cache.get(k);
    },
    put(k, v) {
      cache.set(k, v);
      dirty.add(k);
    },
    async commit() {
      await Promise.all([...dirty].map((k) => kv2.set(k, cache.get(k))));
      dirty.clear();
    }
  };
}
async function bltCfg(kv2) {
  const c = await kv2.get(BK.cfg);
  return { enabled: !!(c && c.enabled), playRules: c && typeof c.playRules === "boolean" ? c.playRules : process.env.BLA_PLAY_RULES === "on", startBalanceC: c && Number.isInteger(c.startBalanceC) ? c.startBalanceC : 0, updatedAt: c && c.updatedAt || null, updatedBy: c && c.updatedBy || null };
}
// The only way a balance changes. Refuses anything that would take it below zero.
async function bltPost(uow, uid, type, amountC, nowIso, info) {
  if (!Number.isInteger(amountC)) throw new BltErr(400, "Amounts are in hundredths of a token");
  const a = await uow.get(BK.acct(uid));
  if (!a) throw new BltErr(404, "No Coins account for that member");
  const prevC = a.balanceC, newC = prevC + amountC;
  if (newC < 0) throw new BltErr(409, type === "stake" ? "Not enough Coins for that stake" : "That would take the balance below zero");
  const mo = nowIso.slice(0, 7);
  const list = await uow.get(BK.tx(uid, mo), () => []);
  if (info.ref && list.some((t) => t.ref === info.ref)) throw new BltErr(409, "Already posted: " + info.ref);
  const tx = { id: bltId("T", Date.parse(nowIso)), uid, type, amountC, prevC, newC, slipId: info.slipId || null, at: nowIso, ref: info.ref || null, audit: info.audit || { by: "system" } };
  list.push(tx);
  uow.put(BK.tx(uid, mo), list);
  a.balanceC = newC;
  if (!a.months.includes(mo)) a.months.push(mo);
  if (type === "promo") a.promoC += amountC;
  if (type === "adjust") a.adjustC += amountC;
  uow.put(BK.acct(uid), a);
  return tx;
}
// ---- NBA feeds (server side, cached) ----
var bltGamesCache = { at: 0, games: null };
async function bltGames(fetchJson, nowMs) {
  if (bltGamesCache.games && nowMs - bltGamesCache.at < 2e4 && !process.env.BLA_BLT_NO_CACHE) return bltGamesCache.games;
  const src = process.env.BLA_NBA_SCOREBOARD_URL || NBA_SCOREBOARD;
  const j = await fetchJson(src);
  const list = j && j.scoreboard && Array.isArray(j.scoreboard.games) ? j.scoreboard.games : null;
  if (!list) throw new Error("scoreboard unreadable");
  const games = list.map((g) => ({ gameId: String(g.gameId || ""), away: blaTri(g.awayTeam && g.awayTeam.teamTricode), home: blaTri(g.homeTeam && g.homeTeam.teamTricode), status: Number(g.gameStatus) || 0, tipUTC: String(g.gameTimeUTC || ""), text: String(g.gameStatusText || "").trim().slice(0, 30) })).filter((g) => /^\d{10}$/.test(g.gameId) && g.away && g.home);
  bltGamesCache = { at: nowMs, games };
  return games;
}
// The NBA scoreboard only lists today's games, but the props board already shows the next day's. ESPN, the source of those
// props, fills in the rest. An ESPN game keeps a 10 digit id starting "04" (NBA ids start "00"), so it settles from ESPN's box.
var espnGame = (id) => /^0[1-9]\d{8}$/.test(String(id));
var espnGamesCache = { at: 0, games: null };
async function espnGames(fetchJson, nowMs) {
  const src = process.env.BLA_ESPN_SCOREBOARD_URL || (process.env.BLA_NBA_SCOREBOARD_URL ? "" : "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates={dates}");
  if (!src) return [];
  if (espnGamesCache.games && nowMs - espnGamesCache.at < 3e4 && !process.env.BLA_BLT_NO_CACHE) return espnGamesCache.games;
  const ymd = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/New_York" }).replace(/-/g, "");
  const days = await Promise.all([nowMs, nowMs + 864e5].map((ms) => fetchJson(src.replace("{dates}", ymd(ms)))));
  if (!days.every((j) => Array.isArray(j && j.events))) throw new Error("ESPN schedule unreadable");
  const games = [...new Map(days.flatMap((j) => j.events).map((e) => [e.id, e])).values()].map((e) => {
    const c = e.competitions && e.competitions[0], side = (h) => blaTri(((c && c.competitors || []).find((x) => x.homeAway === h) || {}).team?.abbreviation);
    const t = e.status && e.status.type || {}, tip = new Date(e.date);
    const status = t.state === "post" ? 3 : t.state === "in" ? 2 : t.name === "STATUS_SCHEDULED" ? 1 : 0;
    return { gameId: String(e.id || "").padStart(10, "0"), away: side("away"), home: side("home"), status, tipUTC: isNaN(+tip) ? "" : tip.toISOString(), text: String(t.shortDetail || "").slice(0, 30) };
  }).filter((g) => espnGame(g.gameId) && g.away && g.home && g.tipUTC);
  espnGamesCache = { at: nowMs, games };
  return games;
}
async function ckCoinGames(fetchJson, nowMs) {
  const [nba, espn] = await Promise.allSettled([bltGames(fetchJson, nowMs), espnGames(fetchJson, nowMs)]);
  if (nba.status === "rejected" && !(espn.value || []).length) throw nba.reason;
  const list = nba.value || [], key = (g) => `${g.away}@${g.home}@${Date.parse(g.tipUTC)}`, have = new Set(list.map(key));
  return [...list, ...(espn.value || []).filter((g) => !have.has(key(g)))];
}
// ESPN's box score in the shape the settler reads. A called-off game comes back final with no players, so its legs are void.
function espnBox(j, gameId) {
  const c = j && j.header && j.header.competitions && j.header.competitions[0], t = c && c.status && c.status.type;
  if (!t || String(j.header.id || c.id) !== String(Number(gameId))) return null;
  if (t.name === "STATUS_POSTPONED" || t.name === "STATUS_CANCELED") return { gameId, gameStatus: 3, source: "espn", awayTeam: { players: [] }, homeTeam: { players: [] } };
  const team = (g) => ({ players: (g.statistics && g.statistics[0] && g.statistics[0].athletes || []).map((a) => {
    const keys = g.statistics[0].keys || [], at = (k) => { const i = keys.indexOf(k); return i < 0 ? NaN : parseInt(String((a.stats || [])[i]).split("-")[0], 10); };
    const played = !a.didNotPlay && Array.isArray(a.stats) && a.stats.length > 0;
    const three = at("threePointFieldGoalsMade-threePointFieldGoalsAttempted"), fg = at("fieldGoalsMade-fieldGoalsAttempted");
    return { espnId: String(a.athlete && a.athlete.id || ""), name: a.athlete && a.athlete.displayName || "", played: played ? "1" : "0", statistics: played ? { points: at("points"), reboundsTotal: at("rebounds"), assists: at("assists"), steals: at("steals"), blocks: at("blocks"), threePointersMade: three, fieldGoalsMade: fg, twoPointersMade: fg - three } : {} };
  }) });
  const teams = (j.boxscore && j.boxscore.players || []).map(team);
  const full = teams.length === 2 && teams.every((x) => x.players.filter((p) => p.played === "1").length >= 5) && teams.every((x) => x.players.every((p) => p.played === "0" || Object.values(p.statistics).every(Number.isFinite)));
  // "Final" with a half-loaded box is not final yet: wait for the next check rather than void a real pick.
  return { gameId, gameStatus: t.state === "post" && t.completed && full ? 3 : t.state === "pre" ? 1 : 2, source: "espn", awayTeam: teams[0] || { players: [] }, homeTeam: teams[1] || { players: [] } };
}
var bltBoxCache = /* @__PURE__ */ new Map();
async function bltBox(fetchJson, gameId, nowMs) {
  const c = bltBoxCache.get(gameId);
  if (c && nowMs - c.at < (Number(c.game.gameStatus) === 3 ? 6e5 : 45e3) && !process.env.BLA_BLT_NO_CACHE) return c.game;
  if (espnGame(gameId)) {
    const src = process.env.BLA_ESPN_BOX_URL || "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event={id}";
    const box = espnBox(await fetchJson(src.replace("{id}", String(Number(gameId)))), gameId);
    if (box) bltBoxCache.set(gameId, { at: nowMs, game: box });
    return box;
  }
  const tpl = process.env.BLA_NBA_BOX_URL;
  const j = await fetchJson(tpl ? tpl.replace("{id}", gameId) : nbaBox(gameId));
  const game = j && j.game && typeof j.game === "object" ? j.game : null;
  if (game && String(game.gameId || gameId) === gameId) bltBoxCache.set(gameId, { at: nowMs, game });
  return game;
}
var bltFetch = async (url) => {
  const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8e3) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
};
function bltGameFor(v, games) {
  const m = String(v || "").toUpperCase().match(/\b([A-Z]{2,4})\s*(?:@|\bAT\b|\bVS\b\.?|\bV\b\.?)\s*([A-Z]{2,4})\b/);
  if (!m) return null;
  const x = blaTri(m[1]), y = blaTri(m[2]);
  return games.find((g) => g.away === x && g.home === y) || games.find((g) => g.away === y && g.home === x) || null;
}
// ---- settlement rules ----
function bltPlayer(box, name) {
  const all = [...box.homeTeam && Array.isArray(box.homeTeam.players) ? box.homeTeam.players : [], ...box.awayTeam && Array.isArray(box.awayTeam.players) ? box.awayTeam.players : []];
  const want = bltName(name);
  if (!want) return null;
  const full = (p) => bltName(p.name || `${p.firstName || ""} ${p.familyName || ""}`);
  let hits = all.filter((p) => full(p) === want);
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return null;
  const parts = String(name).trim().split(/\s+/), first = bltName(parts[0]).slice(0, 1), last = bltName(parts.slice(1).join(" "));
  if (!first || !last) return null;
  hits = all.filter((p) => bltName(p.familyName) === last && bltName(p.firstName).slice(0, 1) === first);
  return hits.length === 1 ? hits[0] : null;
}
function bltStat(market, st) {
  const n = (k) => Number(st && st[k]) || 0;
  const pts = n("points"), reb = n("reboundsTotal"), ast = n("assists");
  switch (market) {
    case "PTS": return pts;
    case "REB": return reb;
    case "AST": return ast;
    case "STL": return n("steals");
    case "BLK": return n("blocks");
    case "3PM": return n("threePointersMade");
    case "2PM": return st && st.twoPointersMade !== void 0 ? n("twoPointersMade") : n("fieldGoalsMade") - n("threePointersMade");
    case "PRA": return pts + reb + ast;
    case "PA": return pts + ast;
    case "PR": return pts + reb;
    case "RA": return reb + ast;
    case "DD": return [pts, reb, ast, n("steals"), n("blocks")].filter((x) => x >= 10).length >= 2 ? 1 : 0;
  }
  return null;
}
function bltLegResult(leg, box) {
  if (!box || Number(box.gameStatus) !== 3) return null;
  const p = leg.espnId && box.source === "espn" && [...box.awayTeam.players, ...box.homeTeam.players].find((x) => x.espnId === leg.espnId) || bltPlayer(box, leg.player);
  if (!p) return { result: "VOID", why: "Not in the final box score" };
  if (String(p.played) !== "1") return { result: "VOID", why: "Did not play" };
  const stat = bltStat(leg.market, p.statistics);
  if (stat === null) return { result: "VOID", why: "Market not settled" };
  if (stat === leg.lineNum) return { result: "VOID", stat, why: "Push: exactly on the line" };
  return { result: (leg.side === "under" ? stat < leg.lineNum : stat > leg.lineNum) ? "WON" : "LOST", stat };
}
function bltDecide(results) {
  if (results.some((r) => r && r.result === "LOST")) return "LOST";
  if (results.some((r) => !r)) return null;
  return results.every((r) => r.result === "VOID") ? "VOID" : "WON";
}
async function bltApplySettlement(uow, slip, results, outcome, nowIso, audit) {
  if (slip.status !== "open") throw new BltErr(409, "That slip is already settled");
  const n = (slip.settleCount || 0) + 1, ref = `settle:${slip.id}:${n}`;
  slip.legs = slip.legs.map((l, i) => ({ ...l, result: results[i] ? results[i].result : null, stat: results[i] && results[i].stat !== void 0 ? results[i].stat : null, why: results[i] && results[i].why || null }));
  let tx;
  if (outcome === "WON") {
    const odds = r22(slip.legs.filter((l) => l.result === "WON").reduce((p, l) => p * l.odds, 1));
    const gross = Math.round(slip.stakeC * odds);
    tx = await bltPost(uow, slip.uid, "win", gross, nowIso, { slipId: slip.id, ref, audit });
    slip.settledOdds = odds;
    slip.payoutC = gross;
  } else if (outcome === "VOID") {
    tx = await bltPost(uow, slip.uid, "void", slip.stakeC, nowIso, { slipId: slip.id, ref, audit });
    slip.settledOdds = 1;
    slip.payoutC = slip.stakeC;
  } else {
    tx = await bltPost(uow, slip.uid, "loss", 0, nowIso, { slipId: slip.id, ref, audit });
    slip.payoutC = 0;
  }
  slip.status = outcome.toLowerCase();
  slip.settleCount = n;
  slip.settledAt = nowIso;
  slip.settlement = { ref, txId: tx.id, at: nowIso, by: audit.by, source: audit.source || null, reason: audit.reason || null };
  delete slip.hold;
}
var bltLast = { at: null, settled: 0, checked: 0, error: null };
var bltRunning = null, bltRanAt = 0;
function bltSettleSoon(kv2, fetchJson, nowMs, force) {
  if (bltRunning) return bltRunning;
  if (!force && nowMs - bltRanAt < 6e4) return Promise.resolve(null);
  bltRanAt = nowMs;
  bltRunning = bltSettle(kv2, fetchJson, nowMs).catch((e) => {
    bltLast = { ...bltLast, error: String(e && e.message || e).slice(0, 120) };
    console.error("blt settle:", e && e.message);
    return null;
  }).finally(() => {
    bltRunning = null;
  });
  return bltRunning;
}
async function bltSettle(kv2, fetchJson, nowMs) {
  const open = await kv2.get(BK.open) ?? [];
  const ids = [...new Set(open.flatMap((o) => Array.isArray(o.games) ? o.games : []))];
  const boxes = {};
  for (const id of ids) {
    try {
      boxes[id] = await bltBox(fetchJson, id, nowMs);
    } catch (e) {
      boxes[id] = null;
    }
  }
  const out = await blaLocked(BLT_LOCK, async () => {
    const uow = bltUow(kv2), nowIso = new Date(nowMs).toISOString();
    const cur = await uow.get(BK.open, () => []), keep = [];
    let settled = 0;
    for (const o of cur) {
      const slips = await uow.get(BK.slips(o.uid), () => []);
      const slip = slips.find((x) => x.id === o.slipId);
      if (!slip || slip.status !== "open") continue;
      if (slip.hold) {
        keep.push(o);
        continue;
      }
      const results = slip.legs.map((l) => bltLegResult(l, boxes[l.gameId]));
      const outcome = bltDecide(results);
      if (!outcome) {
        keep.push(o);
        continue;
      }
      await bltApplySettlement(uow, slip, results, outcome, nowIso, { by: BLT_SETTLER, source: "Official NBA box score" });
      uow.put(BK.slips(o.uid), slips);
      settled++;
    }
    uow.put(BK.open, keep);
    await uow.commit();
    return { settled, checked: cur.length };
  });
  bltLast = { at: new Date(nowMs).toISOString(), settled: out.settled, checked: out.checked, error: null };
  return out;
}
// ---- reading ----
function bltStatsOf(slips, since) {
  let stakedOpenC = 0, openCount = 0, potentialC = 0, earnedC = 0, lostC = 0, won = 0, lost = 0, voids = 0, settledStakeC = 0;
  for (const s2 of slips) {
    if (s2.status === "open") {
      stakedOpenC += s2.stakeC;
      openCount++;
      potentialC += s2.potentialC;
      continue;
    }
    if (since && !(String(s2.settledAt) >= since)) continue;
    if (s2.status === "won") {
      won++;
      earnedC += s2.payoutC - s2.stakeC;
      settledStakeC += s2.stakeC;
    } else if (s2.status === "lost") {
      lost++;
      lostC += s2.stakeC;
      settledStakeC += s2.stakeC;
    } else if (s2.status === "void") voids++;
  }
  const netC = earnedC - lostC;
  return { stakedOpenC, openCount, potentialC, earnedC, lostC, netC, won, lost, voids, settledStakeC, winPct: won + lost ? r22(won / (won + lost) * 100) : null, roi: settledStakeC ? r22(netC / settledStakeC * 100) : null };
}
function bltSydOffsetMin(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1e3) * 1e3) / 6e4);
}
// Weeks start Monday and months on the 1st, both at midnight Sydney time.
function bltPeriodStart(period, nowMs) {
  if (period !== "week" && period !== "month") return null;
  const local = new Date(nowMs + bltSydOffsetMin(nowMs) * 6e4);
  const day = period === "month" ? 1 : local.getUTCDate() - (local.getUTCDay() + 6) % 7;
  const wall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), day);
  return new Date(wall - bltSydOffsetMin(wall - 11 * 36e5) * 6e4).toISOString();
}
var bltSlipOut = (s2) => ({ id: s2.id, kind: s2.kind, createdAt: s2.createdAt, odds: s2.odds, stake: bltTok(s2.stakeC), potential: bltTok(s2.potentialC), profit: bltTok(s2.potentialC - s2.stakeC), status: s2.status, payout: s2.payoutC === null || s2.payoutC === void 0 ? null : bltTok(s2.payoutC), settledOdds: s2.settledOdds || null, settledAt: s2.settledAt || null, hold: !!s2.hold, by: s2.settlement ? s2.settlement.by : null, legs: s2.legs.map((l) => ({ player: l.player, market: l.market, marketName: BLT_MARKET_NAMES[l.market] || l.market, side: l.side, lineNum: l.lineNum, odds: l.odds, game: l.game, tipUTC: l.tipUTC, result: l.result || null, stat: l.stat === void 0 ? null : l.stat, why: l.why || null })) });
var bltStatsOut = (st) => ({ staked: bltTok(st.stakedOpenC), open: st.openCount, potential: bltTok(st.potentialC), earned: bltTok(st.earnedC), lost: bltTok(st.lostC), net: bltTok(st.netC), won: st.won, lostCount: st.lost, void: st.voids, winPct: st.winPct, roi: st.roi });
async function bltNameOf(kv2, uid) {
  if (uid === BLT_AI_UID) return BLT_AI_NAME;
  const p = await kv2.get(K.profile(uid));
  return p && p.username || "Member " + String(uid).slice(-4);
}
async function bltLeaders(kv2, period, nowMs, meUid, withIds) {
  const since = bltPeriodStart(period, nowMs);
  const uids = await kv2.get(BK.members) ?? [];
  const rows = [];
  for (const u of uids) {
    const acct = await kv2.get(BK.acct(u));
    if (!acct) continue;
    const st = bltStatsOf(await kv2.get(BK.slips(u)) ?? [], since);
    if (!(st.won + st.lost)) continue;
    rows.push({ uid: u, name: await bltNameOf(kv2, u), netC: st.netC, roi: st.roi, winPct: st.winPct, settled: st.won + st.lost, ai: !!acct.ai, createdAt: acct.createdAt });
  }
  rows.sort((a, b) => b.netC - a.netC || (b.roi ?? -1e9) - (a.roi ?? -1e9) || (b.winPct ?? -1) - (a.winPct ?? -1) || String(a.createdAt).localeCompare(String(b.createdAt)));
  const out = rows.map((r, i) => ({ rank: i + 1, name: r.name, net: bltTok(r.netC), roi: r.roi, winPct: r.winPct, settled: r.settled, ai: r.ai, me: r.uid === meUid, ...withIds ? { uid: r.uid } : {} }));
  return { period, since, total: out.length, rows: out.slice(0, 10), me: out.find((r) => r.me) || null };
}
async function bltAllTx(kv2, acct, limit) {
  const out = [];
  for (const mo of [...acct.months].sort().reverse()) {
    const list = await kv2.get(BK.tx(acct.uid, mo)) ?? [];
    for (let i = list.length - 1; i >= 0; i--) out.push(list[i]);
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}
var bltTxOut = (t) => ({ id: t.id, type: t.type, amount: bltTok(t.amountC), prev: bltTok(t.prevC), next: bltTok(t.newC), slipId: t.slipId, at: t.at, ref: t.ref, by: t.audit && t.audit.by || null, reason: t.audit && t.audit.reason || null, reverses: t.reverses || null, reversedBy: t.reversedBy || null });
// ---- placing ----
function bltLegs(raw, games, nowMs) {
  if (!Array.isArray(raw) || !raw.length) return { error: "Add at least one leg" };
  if (raw.length > BLT_MAX_LEGS) return { error: `Up to ${BLT_MAX_LEGS} legs per slip` };
  const legs = [], seen = /* @__PURE__ */ new Set();
  for (const L of raw) {
    if (!L || typeof L !== "object") return { error: "Each leg needs a player, market, line and odds" };
    const player = clean(L.player, 60), market = bltMarket(L.market), lineNum = num(L.lineNum), odds = num(L.odds);
    const side = L.side === void 0 || L.side === "over" ? "over" : L.side === "under" ? "under" : null;
    if (player.length < 3) return { error: "Each leg needs a player" };
    if (!market) return { error: `${player}: that market can't be settled automatically yet` };
    if (!side) return { error: `${player}: side must be over or under` };
    if (lineNum === null || lineNum < 0 || lineNum > 150) return { error: `${player}: the line must be between 0 and 150` };
    if (odds === null || odds < 1.01 || odds > BLT_LEG_MAX_ODDS) return { error: `${player}: odds must be between 1.01 and ${BLT_LEG_MAX_ODDS}.00` };
    const g = bltGameFor(L.game, games);
    if (!g) return { error: `${player}: that game isn't on today's NBA schedule` };
    if (g.status !== 1 || !(Date.parse(g.tipUTC) > nowMs)) return { error: `${player}: ${g.away} @ ${g.home} has started. Slips lock at tip-off.` };
    const line = Math.round(lineNum * 10) / 10, k = `${bltName(player)}|${g.gameId}|${market}|${side}|${line}`;
    if (seen.has(k)) return { error: `${player}: the same leg is in the slip twice` };
    seen.add(k);
    legs.push({ player, market, side, lineNum: line, odds: r22(odds), gameId: g.gameId, game: `${g.away} @ ${g.home}`, tipUTC: g.tipUTC, result: null, stat: null, ...L.marketId ? { marketId: String(L.marketId) } : {} });
  }
  return { legs };
}
// Selections members may bet: Today's props (research.props, overs) and Ai Watching (research.alerts, "Over 24.5" style lines).
function bltListed(doc) {
  const out = [], add = (player, market, side, lineNum, odds, game) => {
    const mk = bltMarket(market), dec = blaOdds(odds);
    if (player && mk && (side === "over" || side === "under") && lineNum !== null && dec && dec >= 1.01) out.push({ key: bltName(player), market: mk, side, lineNum: Math.round(lineNum * 10) / 10, odds: r22(dec), game: game || null });
  };
  for (const r of doc && Array.isArray(doc.props) ? doc.props : []) if (r && typeof r === "object") add(r.player, r.market || r.prop, r.side === "under" ? "under" : "over", num(r.line), r.odds, r.game);
  for (const r of doc && Array.isArray(doc.alerts) ? doc.alerts : []) {
    if (!r || typeof r !== "object") continue;
    const m2 = String(r.line || "").match(/^\s*(over|under|o|u)\s*([0-9]+(?:\.[0-9]+)?)/i);
    if (m2) add(r.player, r.prop || r.market, /^u/i.test(m2[1]) ? "under" : "over", Number(m2[2]), r.odds, r.game);
    else add(r.player, r.prop || r.market, r.side === "under" ? "under" : "over", num(r.line), r.odds, r.game);
  }
  return out;
}
function bltOnlyListed(legs, listed) {
  for (const l of legs) {
    if (l.marketId) continue;
    const x = listed.find((y) => y.key === bltName(l.player) && y.market === l.market && y.side === l.side && Math.abs(y.lineNum - l.lineNum) < 1e-6);
    if (!x) return { error: `${l.player}: only selections shown in Ai Watching or Today's props can be bet against Tiffany_AI` };
    l.odds = x.odds;
  }
  return null;
}
function bltNewSlip(uid, legs, stakeC, nowMs) {
  const odds = r22(legs.reduce((p, l) => p * l.odds, 1));
  return { id: bltId("S", nowMs), uid, createdAt: new Date(nowMs).toISOString(), kind: legs.length > 1 ? "parlay" : "single", legs, odds, stakeC, potentialC: Math.round(stakeC * odds), status: "open", payoutC: null, settledAt: null, settleCount: 0 };
}
async function bltOpenAccount(uow, uid, cfg, nowIso, extra) {
  const a = { uid, createdAt: nowIso, balanceC: 0, frozen: false, months: [], promoC: 0, adjustC: 0, startC: cfg.startBalanceC, ...extra || {} };
  uow.put(BK.acct(uid), a);
  const members = await uow.get(BK.members, () => []);
  if (!members.includes(uid)) members.push(uid);
  uow.put(BK.members, members);
  if (cfg.startBalanceC > 0) await bltPost(uow, uid, "start", cfg.startBalanceC, nowIso, { ref: "start:" + uid, audit: { by: "system", reason: "Starting balance" } });
  return a;
}
// Opens a member's ledger account with the Coins they already have on screen, so nothing is added or lost (owner rule,
// 24 Dec 2026: members choose their own starting Coins). Members who track bets by hand keep their current setup.
async function ckOpenChosenCoins(kv2, user, me, nowIso) {
  if (!(await bltCfg(kv2)).enabled || me.entries.length || await kv2.get(BK.acct(user.id))) return false;
  const startC = Math.round(sizingView(me).bankroll * 100);
  if (!Number.isSafeInteger(startC) || startC < 0) return false;
  const pct = ckMaxStakePctFor(user, me);
  return blaLocked(BLT_LOCK, async () => {
    const uow = bltUow(kv2);
    if (await uow.get(BK.acct(user.id))) return false;
    await bltOpenAccount(uow, user.id, { startBalanceC: startC }, nowIso, { linked: true, ...playValidPct(pct) ? { playPct: pct, playPctSetAt: nowIso } : {} });
    await uow.commit();
    return true;
  });
}
// ---- Pro Bettor picks on the Coins ledger (owner decision, 24 Dec 2026) ----
// One published prop per slip. The server reads the price, line and game from the current slate, takes the stake from
// the balance, and the box-score settler pays it. The browser only names the prop, so it can't set a price or a result.
var ckProOpen = async (kv2, me, acct) => (await bltCfg(kv2)).enabled && (acct ? !!acct.linked : !me.entries.length);
var CK_PRO_RESULT = { won: "WON", lost: "LOST", void: "VOID" };
function ckProPickOf(slip) {
  const l = slip.legs[0], name = (x) => BLT_MARKET_NAMES[x.market] || x.market;
  if (slip.legs.length > 1) return { id: slip.id, auto: true, kind: "parlay", player: slip.legs.map((x) => x.player).join(" + "), market: slip.legs.map(name).join(" + "), side: l.side, line: l.lineNum, game: [...new Set(slip.legs.map((x) => x.game))].join(" + "), legs: slip.legs.map((x) => ({ player: x.player, market: name(x), side: x.side, line: x.lineNum, odds: x.odds, game: x.game, result: x.result || null })), odds: slip.odds, stakeMode: "pct", stakeValue: slip.pro.pct, pct: slip.pro.pct, units: slip.pro.units, coins: bltTok(slip.stakeC), result: CK_PRO_RESULT[slip.status] || "PENDING", createdAt: slip.createdAt, settledAt: slip.settledAt || void 0 };
  return { id: slip.id, auto: true, kind: "single", player: l.player, market: name(l), side: l.side, line: l.lineNum, game: l.game, odds: slip.odds, stakeMode: "pct", stakeValue: slip.pro.pct, pct: slip.pro.pct, units: slip.pro.units, coins: bltTok(slip.stakeC), result: CK_PRO_RESULT[slip.status] || "PENDING", createdAt: slip.createdAt, settledAt: slip.settledAt || void 0 };
}
// Every Pro Bettor pick a member has: the hand-tracked ones, then the ones the ledger settles itself.
async function ckProPicks(kv2, id) {
  return [...await kv2.get("props/picks/" + id) || [], ...(await kv2.get(BK.slips(id)) || []).filter((x) => x.pro).map(ckProPickOf)];
}
function ckProReceipt(slip, acct, pct, slipsLeft) {
  return { receiptId: slip.id, idempotencyKey: slip.pro.key, acknowledgedDebitCoins: bltTok(slip.stakeC), acknowledgedVersion: 1, pick: ckProPickOf(slip), potential: bltTok(slip.potentialC), balance: bltTok(acct.balanceC), nextStake: bltTok(playUnitC(acct.balanceC, pct)), slipsLeft };
}
// Owner limits, 25 Dec 2026 (raised from 1.5): 2 units on a regular single, 2 units on a two-leg altered-line pair.
var usDay = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
var CK_MAX_UNITS = { single: 2, parlay: 2 };
async function ckProPick(kv2, user, now, b, fetchJson) {
  // One regular line, or two altered lines together (owner, 25 Dec 2026).
  const pair = Array.isArray(b && b.ids), ids = pair ? b.ids : [b && b.id], id = ids.join("|"), key = b && typeof b.idempotencyKey === "string" ? b.idempotencyKey : "";
  const units = b && b.units === void 0 ? 1 : num(b && b.units), seen = num(b && b.odds);
  if (ids.length < 1 || ids.length > 2 || new Set(ids).size !== ids.length || ids.some((x) => typeof x !== "string" || !x || x.length > 250)) return deny(400, "Choose one published prop, or two ALT lines");
  const alts = ids.filter((x) => x.includes("::alt-")).length;
  if (alts && !await weeklyPremium(user,now)) return deny(403,"Premium required");
  if (ids.length === 1 ? alts : alts !== 2) return deny(400, "Pick one regular line, or two ALT lines together.");
  const maxUnits = CK_MAX_UNITS[ids.length > 1 ? "parlay" : "single"];
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return deny(400, "This pick needs a request key. Refresh the page and try again.");
  if (units === null || !(units > 0)) return deny(400, "Enter how many units to stake");
  if (units > maxUnits) return deny(400, `The most you can put on ${ids.length > 1 ? "two ALT lines" : "a single"} is ${maxUnits} units`);
  let me = await memberOf(kv2, user, now);
  if (!await ckProOpen(kv2, me, await kv2.get(BK.acct(user.id)))) return deny(409, "Your bets are tracked by hand, so this pick can't use your Coins balance");
  if (await ckOpenChosenCoins(kv2, user, me, now.toISOString())) me = await memberOf(kv2, user, now);
  const pct = ckMaxStakePctFor(user, me), unitPct = Math.min(me.settings.unitPct * 100 || pct, 5);
  const saved = (await kv2.get(BK.slips(user.id)) || []).find((x) => x.pro && x.pro.key === key);
  let legs = null, games = [];
  if (!saved) {
    const { slateLeg, samePick, pairIssue } = await ckGameRules(), svc = await getCkSlateService();
    try {
      const [slate, sched] = await Promise.all([svc.buildSlate({ kv: kv2, testerCards: await ckResearchCards(kv2, now), forceRefresh: false }), ckCoinGames(fetchJson, now.getTime())]);
      games = sched;
      legs = ids.map((one) => {
        const s = slateLeg(one, slate.props || [], games, now, bltMarket), g = games.find((x) => x.gameId === s.gameId);
        return { player: s.player, ...(s.espnId ? { espnId: s.espnId } : {}), market: s.market, side: s.side, lineNum: s.lineNum, odds: r22(s.odds), gameId: s.gameId, game: `${g.away} @ ${g.home}`, tipUTC: s.tipUTC, propId: one, ...(s.altTier === "medium" ? {altTier:s.altTier,bookmaker:s.bookmaker,quoteId:s.quoteId} : {}), result: null, stat: null };
      });
      if (legs.length > 1 && samePick(legs[0], legs[1])) return deny(409, "Choose different player markets");
      const issue = pairIssue(...legs);
      if (issue) return deny(409, issue);
    } catch (e) {
      return deny(409, e.message || "That prop can't be checked right now. Try again shortly.");
    }
    const price = r22(legs.reduce((p, l) => p * l.odds, 1));
    if (seen !== null && Math.abs(r22(seen) - price) > 1e-6) return deny(409, `The price is now ${price.toFixed(2)}. Remove ${legs.length > 1 ? "these picks, add them" : "this pick, add it"} again and check the new price.`);
  }
  return blaLocked(BLT_LOCK, async () => {
    const uow = bltUow(kv2), nowIso = now.toISOString();
    const acct = await uow.get(BK.acct(user.id)), slips = await uow.get(BK.slips(user.id), () => []);
    if (!acct) return deny(409, "Choose your starting Coins in Settings first");
    const ps = await playDayState(uow, user.id, acct, slips, now.getTime(), legs ? games.filter((g) => usDay(g.tipUTC) === usDay(legs[0].tipUTC)).length || void 0 : void 0);
    const again = slips.find((x) => x.pro && x.pro.key === key);
    if (again) return again.legs.map((l) => l.propId).join("|") === id ? json2(200, { ...ckProReceipt(again, acct, unitPct, ps.slipsLeft), replay: true }) : deny(409, "That request was already used for another pick");
    if (!legs) return deny(409, "Try that pick again");
    if (acct.frozen) return deny(403, "Your Coins account is frozen" + (acct.frozenReason ? ": " + acct.frozenReason : ""));
    const same = slips.find((x) => x.status === "open" && x.pro && x.legs.length === legs.length && legs.every((l) => x.legs.some((y) => bltName(y.player) === bltName(l.player) && y.market === l.market && Date.parse(y.tipUTC) === Date.parse(l.tipUTC))));
    if (same) return deny(409, "You already have an open Pro Bettor pick on this player and market");
    if (ps.slipsLeft < 1) return deny(409, `You've used your ${ps.maxSlips} slip${ps.maxSlips === 1 ? "" : "s"} for today`);
    const stakeC = Math.floor(acct.balanceC * unitPct / 100 * units + 1e-6), capPct = r22(Math.min(5, pct * maxUnits)), capC = Math.floor(acct.balanceC * capPct / 100 + 1e-6);
    // The unit is the member's own % from Settings, so 1.5 or 2 units may pass it. 5% of the balance is still the ceiling.
    if (stakeC > capC) return deny(409, `Your max stake right now is ${bltTok(capC).toFixed(2)} Coins (${capPct}% of your balance of ${bltTok(acct.balanceC).toFixed(2)})`);
    if (stakeC < 100) return deny(409, "That stake is under 1 Coin. Raise your bet size in Profile or stake more units.");
    const slip = { ...bltNewSlip(user.id, legs, stakeC, now.getTime()), pro: { key, units: r22(units), pct: r22(unitPct * units) } };
    await bltPost(uow, user.id, "stake", -stakeC, nowIso, { slipId: slip.id, ref: "stake:" + slip.id, audit: { by: bltWho(user), source: "Pro Bettor" } });
    slips.push(slip);
    const open = await uow.get(BK.open, () => []);
    open.push({ uid: user.id, slipId: slip.id, games: [...new Set(legs.map((l) => l.gameId))], at: nowIso });
    uow.put(BK.slips(user.id), slips);
    uow.put(BK.open, open);
    await uow.commit();
    return json2(201, ckProReceipt(slip, acct, unitPct, ps.slipsLeft - 1));
  });
}
// My Bets, Copy Bets and Results in My Progress. Only this member's own saved bets, plus the bets of the members they copy.
async function ckMyBets(kv2, user, now) {
  const { slipRow, handRow, entryRow, ownLadderRows, groupBets } = await import("./my-bets.mjs"), id = user.id;
  await bltSettleSoon(kv2, bltFetch, now.getTime(), false).catch(() => null);
  const run = await ckGameSettle(kv2, id, now).catch(() => kv2.get(ckGameKey(id)));
  await ckLadderSweep(kv2, id, now).catch(() => null);
  const [me, slips, hand, log, follows, kept] = await Promise.all([memberOf(kv2, user, now), kv2.get(BK.slips(id)), kv2.get("props/picks/" + id), kv2.get(ckGameResultsKey(id)), ckCopyTargets(kv2, id), kv2.get(ckCopyLogKey(id))]);
  const mine = [...(slips || []).map((s) => slipRow(s, BLT_MARKET_NAMES)), ...(hand || []).map((p) => handRow(p, BLT_MARKET_NAMES)), ...(me.entries || []).map(entryRow), ...ownLadderRows(run, log || [], BLT_MARKET_NAMES)];
  // What can still be cancelled: pending bets whose first game has not tipped off.
  const clock = +ckLadderNow(now), early = (legs) => legs.length > 0 && legs.every((l) => Date.parse(l.tipUTC) > clock), can = new Set();
  for (const s of slips || []) if (s.status === "open" && s.pro && early(s.legs)) can.add(s.id);
  for (const x of hand || []) if (x.result === "PENDING") can.add(x.id);
  if (run && !run.finished && run.pick && run.pick.status === "PENDING" && early(run.pick.legs)) can.add("own-" + run.pick.postedAt);
  for (const r of mine) if (can.has(r.id)) r.canCancel = true;
  const live = (await Promise.all(follows.map((f) => ckCopyRowsOf(kv2, f).catch(() => [])))).flat();
  const copying = await kv2.get(ckCopyKey(id)), copied = copying && copying.target && follows.find((f) => f.target === copying.target);
  return { ...groupBets({ mine, copy: [...live, ...kept || []] }), copying: copied ? { name: copying.target === "tiffany_ai" ? "Tiffany AI" : await ckPublicName(kv2, copying.target), what: copying.what || "both" } : null };
}
// Cancelling one of your own bets before tip-off (owner, 26 Dec 2026). A Pro Bettor stake comes straight back. A ladder
// pick is taken off and the ladder stays at its level with its Coins, so another pick can be made. Never after tip-off.
const ckCancelLogKey = uid => 'ladder/cancel-log/' + uid;
async function ckCancelBet(kv2, user, now, b) {
  const id = b && typeof b.id === "string" ? b.id : "", uid = user.id, clock = +ckLadderNow(now), nowIso = ckLadderNow(now).toISOString();
  if (!id || id.length > 80 || Object.keys(b).some((k) => k !== "id")) return deny(400, "Choose one of your pending bets");
  const late = "The game has started, so this bet can't be cancelled.", gone = "That bet is not pending any more.";
  const legText = (l) => `${l.player} ${l.side === "under" ? "under" : "over"} ${l.lineNum ?? l.line} ${BLT_MARKET_NAMES[l.market] || l.market}`;
  let what = null, ladder = false, refunded = 0, placedAt = null;
  if (id.startsWith("own-")) {
    const key = ckGameKey(uid), bad = await blaLocked(key, async () => {
      const run = await kv2.get(key), pick = run && run.pick;
      if (!pick || run.finished || pick.status !== "PENDING" || "own-" + pick.postedAt !== id) return deny(409, gone);
      if (!pick.legs.every((l) => Date.parse(l.tipUTC) > clock)) return deny(409, late);
      const { alert, ...rest } = run, before = new Date(Date.parse(pick.day + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
      await kv2.set(key, { ...rest, pick: null, lastPickDay: before });
      what = pick.legs.map(legText).join(" + "); ladder = true;
      return null;
    });
    if (bad) return bad;
  } else {
    const slip = (await kv2.get(BK.slips(uid)) || []).find((x) => x.id === id);
    if (slip) {
      const bad = await blaLocked(BLT_LOCK, async () => {
        const uow = bltUow(kv2), slips = await uow.get(BK.slips(uid), () => []), s = slips.find((x) => x.id === id);
        if (!s || s.status !== "open" || !s.pro) return deny(409, gone);
        if (!s.legs.every((l) => Date.parse(l.tipUTC) > clock)) return deny(409, late);
        await bltApplySettlement(uow, s, s.legs.map(() => ({ result: "VOID", why: "Cancelled by the member" })), "VOID", nowIso, { by: bltWho(user), source: "cancelled", reason: "Cancelled before tip-off" });
        uow.put(BK.slips(uid), slips);
        uow.put(BK.open, (await uow.get(BK.open, () => [])).filter((o) => o.slipId !== id));
        await uow.commit();
        what = s.legs.map(legText).join(" + "); refunded = bltTok(s.stakeC); placedAt = s.createdAt;
        return null;
      });
      if (bad) return bad;
    } else {
      const key = "props/picks/" + uid, picks = await kv2.get(key) || [], x = picks.find((q) => q.id === id);
      if (!x || x.result !== "PENDING") return deny(409, gone);
      await kv2.set(key, picks.map((q) => q.id === id ? { ...q, result: "VOID", cancelled: true, settledAt: nowIso } : q));
      what = (x.legs && x.legs.length ? x.legs : [x]).map(legText).join(" + "); placedAt = x.createdAt;
    }
  }
  const title = `Bet cancelled: ${what}${refunded ? `. $${refunded.toFixed(2)} Play Coins returned` : ladder ? ". Your ladder stays at its level" : ""}`;
  const entry = { id: "x" + blaHash("sha256").update(uid + id + nowIso).digest("hex").slice(0, 20), at: nowIso, what, ladder, placedAt, title: title.slice(0, 200) };
  await blaLocked(ckCancelLogKey(uid), async () => kv2.set(ckCancelLogKey(uid), [entry, ...await kv2.get(ckCancelLogKey(uid)) || []].slice(0, 20)));
  return json2(200, { ok: true, message: entry.title, refunded });
}
// Hits, misses and Play Coin P&L for one member, this week (from Monday, Sydney time) and since they started.
// Every settled bet counts once: singles, parlays, hand-tracked bets and their own Ladder Challenge picks.
async function ckMemberStats(kv2, id, me, acct, nowMs, progress = null) {
  const { ladderStrike } = await import("./site/leaderboard-rank.mjs");
  const since = Date.parse(bltPeriodStart("week", nowMs)), sum = (xs) => r2(xs.reduce((n, x) => n + (Number(x) || 0), 0));
  const [slips, hand, log] = await Promise.all([kv2.get(BK.slips(id)), kv2.get("props/picks/" + id), kv2.get(ckGameResultsKey(id))]);
  const entries = (me && me.entries || []).filter((e) => e.result === "WON" || e.result === "LOST");
  const bets = [
    ...(slips || []).filter((x) => x.status === "won" || x.status === "lost").map((x) => ({ hit: x.status === "won", at: x.settledAt })),
    ...[...(hand || []).filter((x) => x.result === "WON" || x.result === "LOST"), ...entries].map((x) => ({ hit: x.result === "WON", at: x.settledAt })),
    ...(log || []).filter((x) => x.status === "HIT" || x.status === "MISS").map((x) => ({ hit: x.status === "HIT", at: x.tipUTC }))
  ];
  const week = bets.filter((x) => Date.parse(x.at) >= since), hits = bets.filter((x) => x.hit).length, weekHits = week.filter((x) => x.hit).length;
  const p = progress || (acct && acct.linked ? await ckCoinProgress(kv2, id, acct, nowMs) : null);
  return {
    weekPnl: p ? p.weekPnl : sum(entries.filter((e) => Date.parse(e.settledAt) >= since).map((e) => e.pnl)), weekHits, weekMissed: week.length - weekHits,
    totalPnl: p ? p.pnl : sum(entries.map((e) => e.pnl)), hits, missed: bets.length - hits, totalStrike: bets.length ? Math.round(1000 * hits / bets.length) / 10 : null,
    ...ladderStrike(log || [])
  };
}
// The stat card on a member's profile page. Members only. It never carries an email, a balance, an open bet or a stake.
async function ckCopierCount(kv2, targetId, listed) {
  let count = 0;
  for (const uid of listed) {
    if (!uid || uid === targetId) continue;
    const targets = await ckCopyTargets(kv2, uid).catch(() => []);
    if (targets.some((f) => f && f.target === targetId)) count++;
  }
  return count;
}
// Works out which profile basketball spins a member has earned and saves them. Runs when their card opens, when they spin and when a ladder they are in ends.
const ckSpinFollow = (f, c) => ({ key: String(f.joinedAt || f.target), joinedAt: f.joinedAt, joined: f.joinedAtLevel, wins: c.wins, base: f.base && f.base.wins });
async function ckSpinFacts(kv2, id) {
  const [me, slips, hand, log, follows] = await Promise.all([kv2.get(K.member(id)), kv2.get(BK.slips(id)), kv2.get("props/picks/" + id), kv2.get(ckGameResultsKey(id)), ckFollows(kv2, id)]);
  const settled = [...hand || [], ...me && me.entries || []].filter((x) => x.result === "WON" || x.result === "LOST");
  return {
    bets: [...(slips || []).filter((x) => x.status === "won" || x.status === "lost").map((x) => ({ id: x.id, hit: x.status === "won", at: x.settledAt })), ...settled.map((x) => ({ id: x.id || x.settledAt, hit: x.result === "WON", at: x.settledAt }))],
    log: log || [], follows: await Promise.all((follows || []).map(async (f) => ckSpinFollow(f, await ckCompoundFollowCoins(kv2, f))))
  };
}
async function ckSpinEarn(kv2, uid, facts, then) {
  const T = await import("./game-tokens.mjs"), key = T.TOKEN_KEY(uid), all = facts || await ckSpinFacts(kv2, uid);
  return blaLocked(key, async () => {
    const was = await kv2.get(key), next = T.earnSpins(was, all), out = then ? await then(T, next) : { state: next };
    if (JSON.stringify(was) !== JSON.stringify(out.state || next)) await kv2.set(key, out.state || next);
    return { ...out, state: out.state || next };
  });
}
// At most two of the rare top spins a week across the whole site (weeks start Monday, Sydney).
const ckRareSpin = (kv2, nowMs) => blaLocked("ladder/spin-rare", async () => {
  const week = bltPeriodStart("week", nowMs), was = await kv2.get("ladder/spin-rare"), n = was && was.week === week ? was.n : 0;
  if (n >= 2) return false;
  await kv2.set("ladder/spin-rare", { week, n: n + 1 });
  return true;
});
async function ckMemberCard(kv2, user, rawId, now) {
  const id = String(rawId || "").trim() || user.id;
  const listed = new Set(await kv2.get(K.members) ?? []);
  for (const raw of ckUsers.keys()) listed.add(CK_ACCOUNT_PREFIX + raw);
  if (id !== user.id && !listed.has(id)) return deny(404, "That member was not found.");
  if (id !== user.id && ckUserIsAdmin(ckUserFromPublicId(id), ckAccountFromPublic({ id }))) return deny(404, "That member was not found.");
  const [ident, me, acct, copiers] = await Promise.all([ckIdentity(kv2, id), kv2.get(K.member(id)), kv2.get(BK.acct(id)), ckCopierCount(kv2, id, listed)]);
  const run = await kv2.get(ckGameKey(id));
  const stats = await ckMemberStats(kv2, id, me, acct, now.getTime());
  const mine = id === user.id;
  const spin = mine ? (await import("./game-tokens.mjs")).spinView((await ckSpinEarn(kv2, id)).state, now.getTime()) : null;
  return json2(200, { id, mine, displayName: await ckPublicName(kv2, id), avatar: ident.avatar, level: run && !run.finished ? Math.max(1, Math.min(10, Number(run.level) || 1)) : null, copiers, stats, ...(mine ? { spin } : {}) });
}
async function ckProfileSpin(kv2, user, now, b) {
  const which = String(b?.ball || "").trim().toLowerCase();
  if (which !== "small" && which !== "big") return deny(400, "Choose small or big basketball.");
  const out = await ckSpinEarn(kv2, user.id, null, (T, state) => T.claimSpin(state, which, T.swipeForce(b.swipe, b.mouse), now.getTime(), Math.random, () => ckRareSpin(kv2, now.getTime())));
  if (!out.ok) return deny(409, out.error);
  ckTokenBoard = null;
  return json2(200, { ok: true, ball: which, won: out.won, tokens: out.state.tokens, spin: (await import("./game-tokens.mjs")).spinView(out.state, now.getTime()) });
}
// Straight Shot tokens: the member's own count, and the Token Leaders. Members only. The admin is never ranked.
let ckTokenBoard = null;
async function ckTokens(kv2, user, now, b) {
  const T = await import("./game-tokens.mjs"), key = T.TOKEN_KEY(user.id);
  let saved = await kv2.get(key);
  if (b) {
    if (!Array.isArray(b.events) || b.events.length > 80) return deny(400, "Send up to 80 shots at a time.");
    const [follows, own] = await Promise.all([ckFollows(kv2, user.id).then((all) => Promise.all(all.map(async (f) => ({ ...f, ...await ckCompoundFollowCoins(kv2, f) })))), kv2.get(ckGameKey(user.id))]);
    saved = await blaLocked(key, async () => {
      const next = T.playTokens(await kv2.get(key), b.events, T.seatsOf(follows, own), now.getTime());
      await kv2.set(key, next);
      return next;
    });
  }
  if (!ckTokenBoard || Date.now() - ckTokenBoard.at > 10000) {
    const ids = new Set(await kv2.get(K.members) ?? []), rows = [];
    for (const raw of ckUsers.keys()) ids.add(CK_ACCOUNT_PREFIX + raw);
    for (const id of ids) {
      const t = await kv2.get(T.TOKEN_KEY(id));
      if (!t || !(t.tokens > 0) || ckUserIsAdmin(ckUserFromPublicId(id), ckAccountFromPublic({ id }))) continue;
      const ident = await ckIdentity(kv2, id), name = await ckPublicName(kv2, id);
      if (name.toLowerCase().replace(/[^a-z]/g, "") === "courtkingz") continue;
      rows.push({ id, name, avatar: ident.avatar, tokens: t.tokens, best: t.best });
    }
    ckTokenBoard = { at: Date.now(), rows };
  }
  // The member's own row is always up to date, even while the rest of the board is a few seconds old.
  const mine = T.mineOf(saved), rows = ckTokenBoard.rows.filter((r) => r.id !== user.id);
  if (mine.tokens > 0 && !isAdmin(user)) rows.push({ id: user.id, name: await ckPublicName(kv2, user.id), avatar: (await ckIdentity(kv2, user.id)).avatar, tokens: mine.tokens, best: mine.best });
  const ranked = T.rankTokens(rows), at = ranked.find((r) => r.id === user.id);
  return json2(200, { me: { ...mine, rank: at ? at.rank : null }, players: ranked.length, top: ranked.slice(0, 10).map((r) => ({ ...r, mine: r.id === user.id })) });
}
async function ckMyCoins(kv2, user, now) {
  await ckLadderSweep(kv2, user.id, now);
  const me = await memberOf(kv2, user, now);
  const acct = await kv2.get(BK.acct(user.id));
  const linked = !!(acct && acct.linked);
  const slipsC = (await kv2.get(BK.slips(user.id)) || []).filter((x) => x.status === "open").reduce((n, x) => n + x.stakeC, 0);
  const ladder = await ckFollowEntryC(kv2, user.id);
  const chosen = !!(me.welcomeSetup && me.welcomeSetup.done) || me.settings.startBankroll !== MEMBER_START_BANKROLL;
  const own = await kv2.get(ckGameKey(user.id)), ownIn = own?.paid && !own.finished ? Number(own.startCoins) || 0 : 0;
  const balance = sizingView(me).bankroll, inPlay = r2(bltTok(slipsC) + ladder + ownIn);
  const progress = linked ? await ckCoinProgress(kv2, user.id, acct, now.getTime()) : null;
  return {
    linked, chosen, pro: await ckProOpen(kv2, me, acct), balance, started: me.settings.startBankroll, inPlay,
    maxCoins: await ckMaxStartCoins(user), ...await ckCoinOffers(kv2, user, balance, inPlay),
    recent: linked ? (await bltWallet(kv2, acct)).recent : [],
    stats: await ckMemberStats(kv2, user.id, me, acct, now.getTime(), progress),
    progress
  };
}
// My Progress, read straight from the Coins ledger. Display only: nothing here writes to a slip or a balance.
// The next payout is what the open pick that finishes first pays back if it wins.
async function ckCoinProgress(kv2, id, acct, nowMs = Date.now()) {
  const slips = await kv2.get(BK.slips(id)) || [], open = slips.filter((x) => x.status === "open");
  const ends = (x) => Math.max(...x.legs.map((l) => Date.parse(l.tipUTC) || 0));
  const next = [...open].sort((a, b) => ends(a) - ends(b))[0] || null;
  const won = slips.filter((x) => x.status === "won").length, lost = slips.filter((x) => x.status === "lost").length;
  const pnlC = slips.filter((x) => x.status === "won" || x.status === "lost").reduce((n, x) => n + (x.payoutC || 0) - x.stakeC, 0);
  const all = await bltAllTx(kv2, acct, 5e3), tx = all.slice(0, 60).reverse();
  // Ladders count once they end: what came back, less the entry.
  const runs = new Map();
  for (const t of all) {
    const m = /^(own-ladder-entry|own-ladder-end|ladder-entry|ladder-cashout|ladder-refund):(.+)$/.exec(t.ref || "");
    if (!m) continue;
    const r = runs.get(m[2]) || { inC: 0, outC: 0, ended: false };
    if (m[1].endsWith("entry")) r.inC -= t.amountC; else { r.outC += t.amountC; r.ended = true; r.at = t.at; }
    runs.set(m[2], r);
  }
  const ladderC = [...runs.values()].filter((r) => r.ended).reduce((n, r) => n + r.outC - r.inC, 0);
  // Weekly P&L (owner, 26 Dec 2026): bets and ladders that finished since Monday, Sydney time.
  const week = Date.parse(bltPeriodStart("week", nowMs)), inWeek = (at) => Date.parse(at) >= week;
  const weekNets = [...slips.filter((x) => (x.status === "won" || x.status === "lost") && inWeek(x.settledAt)).map((x) => (x.payoutC || 0) - x.stakeC), ...[...runs.values()].filter((r) => r.ended && inWeek(r.at)).map((r) => r.outC - r.inC)];
  return {
    nextPayout: next ? bltTok(next.potentialC) : null, nextPick: next ? next.legs.map((l) => l.player).join(" + ") : null, open: open.length,
    pnl: bltTok(pnlC + ladderC), weekPnl: bltTok(weekNets.reduce((n, x) => n + x, 0)), won, lost, strike: won + lost ? Math.round(100 * won / (won + lost)) : null,
    points: tx.map((t) => ({ at: t.at, balance: bltTok(t.newC) }))
  };
}
var bltAcctOut = (a) => a ? { balance: bltTok(a.balanceC), frozen: !!a.frozen, frozenReason: a.frozen ? a.frozenReason || null : null, promo: bltTok(a.promoC), adjust: bltTok(a.adjustC), createdAt: a.createdAt } : null;
var bltCfgOut = (c) => ({ enabled: c.enabled, playRules: !!c.playRules, startBalance: bltTok(c.startBalanceC), updatedAt: c.updatedAt, updatedBy: c.updatedBy });
var bltWho = (user) => user.email || user.id;
// Wallet totals for the member's own view. Earned = starting, promo, winning and positive adjustment credits;
// spent = stakes, less stakes handed back by voids. Display only: the ledger itself is unchanged.
async function bltWallet(kv2, acct) {
  if (!acct) return null;
  const all = await bltAllTx(kv2, acct, 5e3);
  let earnedC = 0, spentC = 0;
  for (const t of all) {
    if (t.type === "start" || t.type === "promo" || t.type === "win" || t.type === "adjust" && t.amountC > 0) earnedC += t.amountC;
    else if (t.type === "stake") spentC -= t.amountC;
    else if (t.type === "void") spentC -= t.amountC;
  }
  return { earned: bltTok(earnedC), spent: bltTok(Math.max(0, spentC)), recent: all.slice(0, 8).map((t) => ({ id: t.id, type: t.type, amount: bltTok(t.amountC), next: bltTok(t.newC), at: t.at })) };
}
async function bltMemberView(kv2, user, cfg, nowMs, fetchJson) {
  const acct = await kv2.get(BK.acct(user.id)), slips = await kv2.get(BK.slips(user.id)) ?? [];
  const st = bltStatsOf(slips, null);
  const all = acct ? await bltLeaders(kv2, "all", nowMs, user.id, false) : null;
  let games = [];
  try {
    games = (await bltGames(fetchJson, nowMs)).filter((g) => g.status === 1 && Date.parse(g.tipUTC) > nowMs).map((g) => ({ game: `${g.away} @ ${g.home}`, tipUTC: g.tipUTC }));
  } catch (e) {
    games = null;
  }
  const mk = (await kv2.get(BK.markets) ?? []).filter((x) => x.status === "open" && Date.parse(x.tipUTC) > nowMs).map(bltMarketOut);
  let ps = null;
  if (acct) {
    let gameCount = null;
    try { gameCount = (await bltGames(fetchJson, nowMs)).length; } catch (e) { gameCount = null; }
    ps = await playDayState(bltUow(kv2), user.id, acct, slips, nowMs, gameCount);
  }
  return { rules: playRulesOut(cfg.playRules, acct, ps), offers: mk, enabled: cfg.enabled, startBalance: bltTok(cfg.startBalanceC), account: bltAcctOut(acct), wallet: await bltWallet(kv2, acct), stats: bltStatsOut(st), rank: all && all.me ? all.me.rank : null, ranked: all ? all.total : 0, slips: [...slips].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 80).map(bltSlipOut), games, markets: BLT_MARKET_NAMES, settler: { at: bltLast.at, error: bltLast.error ? "The NBA feed could not be read on the last check" : null }, limits: { maxLegs: cfg.playRules ? PLAY_MAX_LEGS : BLT_MAX_LEGS, legMaxOdds: BLT_LEG_MAX_ODDS, maxOdds: BLT_MAX_ODDS } };
}
var bltMarketOut = (x) => ({ id: x.id, player: x.player, market: x.market, marketName: BLT_MARKET_NAMES[x.market] || x.market, side: x.side, lineNum: x.lineNum, odds: x.odds, game: x.game, tipUTC: x.tipUTC, source: x.source });
async function bltBook(kv2) {
  const markets = await kv2.get(BK.markets) ?? [], uids = await kv2.get(BK.members) ?? [], by = {};
  for (const x of markets) by[x.id] = { stakesC: 0, liabilityC: 0, houseC: 0, slips: 0 };
  for (const u of uids) for (const sl of u === BLT_AI_UID ? [] : await kv2.get(BK.slips(u)) ?? []) {
    const ids = [...new Set(sl.legs.map((l) => l.marketId).filter((id) => id && by[id]))];
    for (const id of ids) {
      const r = by[id];
      r.slips++;
      r.stakesC += sl.stakeC;
      if (sl.status === "open") r.liabilityC += sl.potentialC - sl.stakeC;
      else if (sl.status === "lost") r.houseC += sl.stakeC;
      else if (sl.status === "won") r.houseC -= sl.payoutC - sl.stakeC;
    }
  }
  return markets.map((x) => ({ ...bltMarketOut(x), status: x.status, maxLiability: bltTok(x.maxLiabilityC), slips: by[x.id].slips, stakes: bltTok(by[x.id].stakesC), liability: bltTok(by[x.id].liabilityC), house: bltTok(by[x.id].houseC) }));
}
async function bltRoute(req, route, m, user, admin, kv2, deps, now, url) {
  const nowMs = now.getTime(), nowIso = now.toISOString(), fetchJson = deps.fetchJson || bltFetch;
  try {
    const cfg = await bltCfg(kv2);
    if (route === "blt") {
      if (m !== "GET") return deny(405, "GET only");
      await bltSettleSoon(kv2, fetchJson, nowMs, false);
      return json2(200, { ...await bltMemberView(kv2, user, cfg, nowMs, fetchJson), admin });
    }
    if (route === "blt/board") {
      if (m !== "GET") return deny(405, "GET only");
      const p = url.searchParams.get("period");
      return json2(200, await bltLeaders(kv2, p === "week" || p === "month" ? p : "all", nowMs, user.id, false));
    }
    if (route === "blt/open") {
      if (m !== "POST") return deny(405, "POST only");
      if (!cfg.enabled) return deny(409, "Coins hasn't opened yet");
      const ob = await body(req).catch(() => ({}));
      const refused = await blaLocked(BLT_LOCK, async () => {
        const uow = bltUow(kv2);
        if (await uow.get(BK.acct(user.id))) return deny(409, "Your Coins account is already open");
        const pick = ob && ob.playPct !== void 0 && ob.playPct !== null ? Number(ob.playPct) : null;
        if (pick !== null && !playValidPct(pick)) return deny(400, "Choose an entry size of 1, 2, 3, 4 or 5%");
        const mine = await memberOf(kv2, user, now);
        const shownC = Math.round(sizingView(mine).bankroll * 100);
        const chose = !mine.entries.length && (mine.welcomeSetup && mine.welcomeSetup.done || mine.settings.startBankroll !== MEMBER_START_BANKROLL);
        const openCfg = chose ? { ...cfg, startBalanceC: shownC } : cfg;
        const linked = !mine.entries.length && openCfg.startBalanceC === shownC;
        await bltOpenAccount(uow, user.id, openCfg, nowIso, { ...linked ? { linked: true } : {}, ...pick ? { playPct: pick, playPctSetAt: nowIso } : {} });
        await uow.commit();
        return null;
      });
      if (refused) return refused;
      return json2(201, { ...await bltMemberView(kv2, user, cfg, nowMs, fetchJson), admin });
    }
    if (route === "blt/play-pct") {
      if (m !== "PUT") return deny(405, "PUT only");
      const b = await body(req), pick = Number(b && b.pct);
      if (!playValidPct(pick)) return deny(400, "Choose an entry size of 1, 2, 3, 4 or 5%");
      return await blaLocked(BLT_LOCK, async () => {
        const uow = bltUow(kv2);
        const acct = await uow.get(BK.acct(user.id));
        if (!acct) return deny(409, "Open your Coins account first");
        const day = playDayId(nowMs), current = playChoiceFor(acct, day);
        if (acct.playPctNext && day >= acct.playPctNext.from) { acct.playPct = acct.playPctNext.pct; delete acct.playPctNext; }
        let starts;
        if (!playValidPct(acct.playPct)) { acct.playPct = pick; acct.playPctSetAt = nowIso; starts = day; }
        else if (pick === current) { delete acct.playPctNext; starts = day; }
        else { starts = playDayId(playDayStartMs(nowMs) + 36 * 36e5); acct.playPctNext = { pct: pick, from: starts, at: nowIso }; }
        uow.put(BK.acct(user.id), acct);
        await uow.commit();
        return json2(200, { choice: acct.playPct, nextChoice: acct.playPctNext || null, starts });
      });
    }
    if (route === "blt/slips" || route === "blt/admin/ai-slip") {
      if (m !== "POST") return deny(405, "POST only");
      const asAi = route === "blt/admin/ai-slip";
      if (asAi && !admin) return deny(403, "Admins only");
      const uid = asAi ? BLT_AI_UID : user.id;
      if (!cfg.enabled) return deny(409, "Coins hasn't opened yet");
      if (!blaRateOk("blt:" + uid, 40, 36e5, nowMs)) return deny(429, "That's a lot of slips. Try again in a while.");
      const b = await body(req);
      const allMk = await kv2.get(BK.markets) ?? [];
      if (Array.isArray(b.legs)) b.legs = b.legs.map((L) => {
        if (!L || !L.marketId) return L;
        const x = allMk.find((y) => y.id === String(L.marketId));
        return x && x.status === "open" ? { marketId: x.id, player: x.player, market: x.market, side: x.side, lineNum: x.lineNum, odds: x.odds, game: x.game } : { bad: true };
      });
      if (Array.isArray(b.legs) && b.legs.some((L) => L && L.bad)) return deny(409, "That market is closed");
      const mode = b.mode === "singles" ? "singles" : "multi";
      const stake = num(b.stake), stakeC = stake === null ? NaN : Math.round(stake * 100);
      if (!Number.isInteger(stakeC) || stakeC < 100 || Math.abs(stake * 100 - stakeC) > 1e-6) return deny(400, "Stake at least 1 Coin, in steps of 0.01");
      let games;
      try {
        games = await bltGames(fetchJson, nowMs);
      } catch (e) {
        return deny(503, "Can't read the NBA schedule right now, so tip-off can't be checked. Try again shortly.");
      }
      const v = bltLegs(b.legs, games, nowMs);
      if (v.error) return deny(400, v.error);
      if (!asAi) {
        const bad = bltOnlyListed(v.legs, bltListed(await kv2.get(K.research)));
        if (bad) return deny(400, bad.error);
      }
      if (mode === "multi" && v.legs.length < 2) return deny(400, "A multi needs at least 2 legs");
      if (cfg.playRules && !asAi && mode === "multi" && v.legs.length > PLAY_MAX_LEGS) return deny(400, `A slip can have 1 or ${PLAY_MAX_LEGS} legs, no more`);
      const groups = mode === "singles" ? v.legs.map((l) => [l]) : [v.legs];
      for (const g of groups) if (r22(g.reduce((p, l) => p * l.odds, 1)) > BLT_MAX_ODDS) return deny(400, `Combined odds can't be above ${BLT_MAX_ODDS}`);
      return await blaLocked(BLT_LOCK, async () => {
        const uow = bltUow(kv2);
        const acct = await uow.get(BK.acct(uid));
        if (!acct) return deny(409, asAi ? "Open Tiffany_AI's account first" : "Open your Coins account first");
        if (acct.frozen) return deny(403, "Your Coins account is frozen" + (acct.frozenReason ? ": " + acct.frozenReason : ""));
        if (cfg.playRules && !asAi) {
          const ps = await playDayState(uow, uid, acct, await uow.get(BK.slips(uid), () => []), nowMs, games.length);
          if (!ps.choice) return deny(409, "Choose your bankroll % (1 to 5%) in Profile before placing a slip");
          if (acct.playPctNext && ps.day >= acct.playPctNext.from) { acct.playPct = acct.playPctNext.pct; delete acct.playPctNext; uow.put(BK.acct(uid), acct); }
          const slipsLeft = ps.slipsLeft;
          if (groups.length > slipsLeft) return deny(409, `Daily limit: ${ps.maxSlips} slip${ps.maxSlips === 1 ? "" : "s"} per day. You have ${slipsLeft} left today.`);
          if (ps.unitC < 100) return deny(409, "Your entry size is under 1 Coin today, so slips are paused until your balance grows");
          // Several singles sent together are still separate slips: each one is measured after the stake before it.
          for (let i = 0; i < groups.length; i++) {
            const nowC = ps.balanceC - stakeC * i, maxC = playUnitC(nowC, ps.pct);
            if (stakeC > maxC) return deny(409, `Your max stake ${i ? "on slip " + (i + 1) : "right now"} is ${bltTok(maxC).toFixed(2)} Coins (${ps.pct}% of your balance of ${bltTok(nowC).toFixed(2)})`);
          }
        }
        if (acct.balanceC < stakeC * groups.length) return deny(409, `Not enough Coins: ${groups.length > 1 ? groups.length + " singles at " : ""}${bltTok(stakeC).toFixed(2)} needs ${bltTok(stakeC * groups.length).toFixed(2)}, you have ${bltTok(acct.balanceC).toFixed(2)}`);
        const slips = await uow.get(BK.slips(uid), () => []), open = await uow.get(BK.open, () => []), made = [];
        const mkIds = [...new Set(groups.flat().map((l) => l.marketId).filter(Boolean))];
        if (mkIds.length && !asAi) {
          const extra = {};
          for (const g of groups) {
            const odds = r22(g.reduce((p, l) => p * l.odds, 1));
            for (const id of new Set(g.map((l) => l.marketId).filter(Boolean))) extra[id] = (extra[id] || 0) + Math.round(stakeC * odds) - stakeC;
          }
          const book = await bltBook(kv2);
          for (const id of mkIds) {
            const r = book.find((x) => x.id === id), cap = allMk.find((x) => x.id === id).maxLiabilityC;
            if (Math.round(r.liability * 100) + extra[id] > cap) return deny(409, `Tiffany_AI's book is full on ${r.player} ${r.marketName}. Try a smaller stake.`);
          }
        }
        for (const g of groups) {
          const slip = bltNewSlip(uid, g, stakeC, nowMs);
          await bltPost(uow, uid, "stake", -stakeC, nowIso, { slipId: slip.id, ref: "stake:" + slip.id, audit: { by: bltWho(user), source: asAi ? "Tiffany_AI" : "member" } });
          slips.push(slip);
          open.push({ uid, slipId: slip.id, games: [...new Set(slip.legs.map((l) => l.gameId))], at: nowIso });
          made.push(slip);
        }
        uow.put(BK.slips(uid), slips);
        uow.put(BK.open, open);
        await uow.commit();
        return json2(201, { placed: made.map(bltSlipOut), balance: bltTok(acct.balanceC) });
      });
    }
    if (!route.startsWith("blt/admin")) return deny(404, "Not found");
    if (!admin) return deny(403, "Admins only");
    if (route === "blt/admin") {
      if (m !== "GET") return deny(405, "GET only");
      const uids = await kv2.get(BK.members) ?? [], accounts = [];
      for (const u of uids) {
        const a = await kv2.get(BK.acct(u));
        if (!a) continue;
        const st = bltStatsOf(await kv2.get(BK.slips(u)) ?? [], null);
        accounts.push({ uid: u, name: await bltNameOf(kv2, u), balance: bltTok(a.balanceC), net: bltTok(st.netC), open: st.openCount, frozen: !!a.frozen, ai: !!a.ai, createdAt: a.createdAt });
      }
      return json2(200, { config: bltCfgOut(cfg), accounts, openSlips: (await kv2.get(BK.open) ?? []).length, settler: bltLast });
    }
    if (route === "blt/admin/config") {
      if (m !== "PUT") return deny(405, "PUT only");
      const b = await body(req);
      const next = { ...await kv2.get(BK.cfg) ?? {}, enabled: cfg.enabled, startBalanceC: cfg.startBalanceC };
      if (b.enabled !== void 0) next.enabled = b.enabled === true;
      if (b.playRules !== void 0) next.playRules = b.playRules === true;
      if (b.startBalance !== void 0) {
        const v = num(b.startBalance), c = v === null ? NaN : Math.round(v * 100);
        if (!Number.isInteger(c) || c < 0 || c > BLT_MAX_START_C) return deny(400, "Starting balance must be between 0 and 1,000,000 tokens");
        next.startBalanceC = c;
      }
      next.updatedAt = nowIso;
      next.updatedBy = bltWho(user);
      await kv2.set(BK.cfg, next);
      await blaAudit(kv2, user, "blt.config", `enabled ${next.enabled}, start ${bltTok(next.startBalanceC)}, play rules ${!!next.playRules}`);
      return json2(200, { config: bltCfgOut(await bltCfg(kv2)) });
    }
    if (route === "blt/admin/book") {
      if (m !== "GET") return deny(405, "GET only");
      const ai = await kv2.get(BK.acct(BLT_AI_UID));
      return json2(200, { markets: await bltBook(kv2), ai: ai ? { ...bltAcctOut(ai), stats: bltStatsOut(bltStatsOf(await kv2.get(BK.slips(BLT_AI_UID)) ?? [], null)), slips: (await kv2.get(BK.slips(BLT_AI_UID)) ?? []).slice(-30).reverse().map(bltSlipOut) } : null });
    }
    if (route === "blt/admin/ai-open") {
      if (m !== "POST") return deny(405, "POST only");
      const refused = await blaLocked(BLT_LOCK, async () => {
        const uow = bltUow(kv2);
        if (await uow.get(BK.acct(BLT_AI_UID))) return deny(409, "Tiffany_AI's account is already open");
        await bltOpenAccount(uow, BLT_AI_UID, cfg, nowIso, { ai: true });
        await uow.commit();
        return null;
      });
      if (refused) return refused;
      await blaAudit(kv2, user, "blt.ai-open", `start ${bltTok(cfg.startBalanceC)}`);
      return json2(201, { ok: true });
    }
    if (route === "blt/admin/market") {
      if (m !== "POST") return deny(405, "POST only");
      const b = await body(req);
      let games;
      try {
        games = await bltGames(fetchJson, nowMs);
      } catch (e) {
        return deny(503, "Can't read the NBA schedule right now");
      }
      const v = bltLegs([b], games, nowMs);
      if (v.error) return deny(400, v.error);
      const source = clean(b.source, 120), cap = num(b.maxLiability), capC = cap === null ? NaN : Math.round(cap * 100);
      if (source.length < 3) return deny(400, "Say where the price comes from (bookmaker and time), so no price is made up");
      if (!Number.isInteger(capC) || capC < 100 || capC > BLT_MAX_GRANT_C) return deny(400, "Set the most Tiffany_AI can lose on this market (at least 1 token)");
      const x = { id: bltId("K", nowMs), ...v.legs[0], source, maxLiabilityC: capC, status: "open", createdAt: nowIso, by: bltWho(user) };
      delete x.result;
      delete x.stat;
      await blaLocked(BLT_LOCK, async () => {
        const list = await kv2.get(BK.markets) ?? [];
        list.push(x);
        await kv2.set(BK.markets, list.slice(-300));
      });
      await blaAudit(kv2, user, "blt.market", `${x.player} ${x.market} ${x.side} ${x.lineNum} @ ${x.odds} (${source})`);
      return json2(201, { market: bltMarketOut(x) });
    }
    if (route === "blt/admin/market-close") {
      if (m !== "POST") return deny(405, "POST only");
      const b = await body(req);
      const ok = await blaLocked(BLT_LOCK, async () => {
        const list = await kv2.get(BK.markets) ?? [], x = list.find((y) => y.id === String(b.id || ""));
        if (!x) return false;
        x.status = "closed";
        await kv2.set(BK.markets, list);
        return true;
      });
      if (!ok) return deny(404, "No such market");
      await blaAudit(kv2, user, "blt.market-close", String(b.id));
      return json2(200, { ok: true });
    }
    if (route === "blt/admin/settle") {
      if (m !== "POST") return deny(405, "POST only");
      const r = await bltSettleSoon(kv2, fetchJson, nowMs, true);
      return json2(200, { result: r, settler: bltLast });
    }
    if (route === "blt/admin/member") {
      if (m !== "GET") return deny(405, "GET only");
      const uid = String(url.searchParams.get("uid") || "");
      const a = await kv2.get(BK.acct(uid));
      if (!a) return deny(404, "No Coins account for that member");
      const slips = await kv2.get(BK.slips(uid)) ?? [];
      return json2(200, { uid, name: await bltNameOf(kv2, uid), account: bltAcctOut(a), stats: bltStatsOut(bltStatsOf(slips, null)), txs: (await bltAllTx(kv2, a, 400)).map(bltTxOut), slips: [...slips].sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt))).slice(0, 200).map(bltSlipOut) });
    }
    if (m !== "POST") return deny(405, "POST only");
    const b = await body(req);
    const uid = typeof b.uid === "string" ? b.uid.slice(0, 80) : "";
    const reason = clean(b.reason !== void 0 ? b.reason : b.note, 200);
    const who = bltWho(user);
    return await blaLocked(BLT_LOCK, async () => {
      const uow = bltUow(kv2);
      const acct = await uow.get(BK.acct(uid));
      if (!acct) return deny(404, "No Coins account for that member");
      if (route === "blt/admin/promo" || route === "blt/admin/adjust") {
        const promo = route === "blt/admin/promo", v = num(b.amount), c = v === null ? NaN : Math.round(v * 100);
        if (!Number.isInteger(c) || c === 0 || Math.abs(c) > BLT_MAX_GRANT_C || promo && c < 0) return deny(400, promo ? "Promo amount must be above 0" : "Adjustment must be a non-zero amount");
        if (reason.length < 4) return deny(400, promo ? "Add a note for the promo" : "Give a reason for the adjustment");
        const tx = await bltPost(uow, uid, promo ? "promo" : "adjust", c, nowIso, { audit: { by: who, reason, source: "admin" } });
        await uow.commit();
        await blaAudit(kv2, user, promo ? "blt.promo" : "blt.adjust", `${uid} ${bltTok(c)}: ${reason}`);
        return json2(200, { tx: bltTxOut(tx), account: bltAcctOut(acct) });
      }
      if (route === "blt/admin/freeze") {
        const frozen = b.frozen === true;
        if (frozen && reason.length < 4) return deny(400, "Give a reason for freezing the account");
        acct.frozen = frozen;
        acct.frozenReason = frozen ? reason : null;
        acct.frozenAt = frozen ? nowIso : null;
        acct.frozenBy = frozen ? who : null;
        uow.put(BK.acct(uid), acct);
        await uow.commit();
        await blaAudit(kv2, user, frozen ? "blt.freeze" : "blt.unfreeze", `${uid}${reason ? ": " + reason : ""}`);
        return json2(200, { account: bltAcctOut(acct) });
      }
      if (route === "blt/admin/reverse") {
        if (reason.length < 4) return deny(400, "Give a reason for the reversal");
        const txId = String(b.txId || "");
        let found = null, foundMo = null;
        for (const mo of acct.months) {
          const list = await uow.get(BK.tx(uid, mo), () => []);
          const t = list.find((x) => x.id === txId);
          if (t) {
            found = t;
            foundMo = mo;
            break;
          }
        }
        if (!found) return deny(404, "No such transaction for that member");
        if (found.reversedBy) return deny(409, "That transaction is already reversed");
        if (!["win", "void", "loss", "promo", "adjust", "start"].includes(found.type)) return deny(400, found.type === "stake" ? "Void the slip instead of reversing its stake" : "That transaction can't be reversed");
        const rev = await bltPost(uow, uid, "reversal", -found.amountC, nowIso, { slipId: found.slipId, ref: "reverse:" + found.id, audit: { by: who, reason, source: "admin" } });
        rev.reverses = found.id;
        found.reversedBy = rev.id;
        const list = await uow.get(BK.tx(uid, foundMo));
        uow.put(BK.tx(uid, foundMo), list);
        if (found.type === "promo") acct.promoC -= found.amountC;
        if (found.type === "adjust") acct.adjustC -= found.amountC;
        uow.put(BK.acct(uid), acct);
        if (["win", "void", "loss"].includes(found.type) && found.slipId) {
          const slips = await uow.get(BK.slips(uid), () => []);
          const slip = slips.find((x) => x.id === found.slipId);
          if (slip && slip.settlement && slip.settlement.txId === found.id) {
            slip.history = [...slip.history || [], { reversed: slip.settlement, status: slip.status, payoutC: slip.payoutC, at: nowIso, by: who, reason }];
            slip.status = "open";
            slip.hold = true;
            slip.payoutC = null;
            slip.settledAt = null;
            slip.settledOdds = null;
            slip.settlement = null;
            slip.legs = slip.legs.map((l) => ({ ...l, result: null, stat: null, why: null }));
            uow.put(BK.slips(uid), slips);
            const open = await uow.get(BK.open, () => []);
            if (!open.some((o) => o.slipId === slip.id)) open.push({ uid, slipId: slip.id, games: [...new Set(slip.legs.map((l) => l.gameId))], at: nowIso });
            uow.put(BK.open, open);
          }
        }
        await uow.commit();
        await blaAudit(kv2, user, "blt.reverse", `${uid} ${found.id} (${found.type} ${bltTok(found.amountC)}): ${reason}`);
        return json2(200, { tx: bltTxOut(rev), account: bltAcctOut(acct) });
      }
      if (route === "blt/admin/void" || route === "blt/admin/rerun") {
        const slips = await uow.get(BK.slips(uid), () => []);
        const slip = slips.find((x) => x.id === String(b.slipId || ""));
        if (!slip) return deny(404, "No such slip for that member");
        if (slip.status !== "open") return deny(409, "Only open slips can be changed. Reverse the settlement first.");
        if (route === "blt/admin/rerun") {
          delete slip.hold;
          uow.put(BK.slips(uid), slips);
          await uow.commit();
          await blaAudit(kv2, user, "blt.rerun", `${uid} ${slip.id}`);
          return json2(200, { slip: bltSlipOut(slip) });
        }
        if (reason.length < 4) return deny(400, "Give a reason for voiding the slip");
        await bltApplySettlement(uow, slip, slip.legs.map(() => ({ result: "VOID", why: "Voided by Black Label" })), "VOID", nowIso, { by: who, source: "admin", reason });
        uow.put(BK.slips(uid), slips);
        uow.put(BK.open, (await uow.get(BK.open, () => [])).filter((o) => o.slipId !== slip.id));
        await uow.commit();
        await blaAudit(kv2, user, "blt.void", `${uid} ${slip.id}: ${reason}`);
        return json2(200, { slip: bltSlipOut(slip), account: bltAcctOut(acct) });
      }
      return deny(404, "Not found");
    });
  } catch (e) {
    if (e instanceof BltErr) return deny(e.status, e.message);
    throw e;
  }
}
if (!process.env.BLA_BLT_NO_TIMER) {
  const t = setInterval(() => {
    bltSettleSoon(kv(), bltFetch, Date.now(), false);
  }, 12e4);
  if (t.unref) t.unref();
}
async function blaAudit(kv2, user, action, detail) {
  const log = await kv2.get(K.audit) ?? [];
  log.push({ at: (/* @__PURE__ */ new Date()).toISOString(), by: user.email || user.id, action, detail: String(detail || "").slice(0, 300) });
  await kv2.set(K.audit, log.slice(-200));
}
var json2 = (status, body2) => new Response(JSON.stringify(body2), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
var deny = (status, error) => json2(status, { error });
var isAdmin = (u) => !!u && u.roles.includes("admin");
var r23 = (n) => Math.round(n * 100) / 100;
var money = (n, cur) => `${cur === "AUD" ? "A$" : "US$"}${n.toLocaleString("en-AU", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
var pctLabel = (p) => `${r23(p * 100)}%`;
function blaMemberCur(m) {
  const st = m && m.settings;
  if (!st || st.currency) return m;
  if (st.startBankroll === LEGACY_MEMBER_START_AUD && !(m.entries || []).length) return { ...m, settings: { ...st, startBankroll: MEMBER_START_BANKROLL, currency: "USD" } };
  return { ...m, settings: { ...st, currency: "AUD" } };
}
function sizingView(m) {
  m = blaMemberCur(m);
  const cur = m.settings.currency === "AUD" ? "AUD" : "USD";
  const s2 = Number.isFinite(m.coinBalance) ? sizingFor(m.coinBalance, [], m.settings.unitPct) : sizingFor(m.settings.startBankroll, m.entries.map((e) => ({ stake: e.stake, result: e.result, pnl: e.pnl })), m.settings.unitPct);
  return { ...s2, currency: cur, label: `Next bet 1u = ${money(s2.unit, cur)} (${pctLabel(s2.pct)} of available ${money(s2.available, cur)})` };
}
function careerAsMember(bot, me) {
  const entries = bot.bets.filter((b) => !/^CANCELLED$/i.test(b.result ?? "")).map((b) => ({
    trackId: b.id,
    source: "manual",
    pickId: null,
    version: null,
    label: b.legs.join(" + "),
    legs: b.legs,
    stake: b.stake ?? 0,
    odds: b.odds,
    bookie: b.bookie ?? null,
    placedAt: `${b.date}T00:00:00+11:00`,
    date: b.date,
    result: b.result === "WON" || b.result === "WIN" || b.result === "LOST" || b.result === "LOSS" || b.result === "VOID" || b.result === "PENDING" ? b.result : "PENDING",
    pnl: b.pnl,
    settledAt: null,
    settledBy: null
  }));
  return { ...me, settings: { startBankroll: bot.startBankroll, startDate: bot.startDate, unitPct: 0.02, currency: "AUD" }, entries };
}
var joinDateOf = (m) => melbourneToday(new Date(m.createdAt));
function botView(ledger, from, today) {
  const bets = ledger.bets.filter((b) => !/^CANCELLED$/i.test(b.result ?? ""));
  const inWin = bets.filter((b) => from === null || b.date >= from);
  const before = bets.filter((b) => from !== null && b.date < from);
  const startAtWindow = r23(ledger.startBankroll + recordOf(before).pnl);
  const winStart = from === null || from < ledger.startDate ? ledger.startDate : from;
  const s2 = sizingFor(ledger.startBankroll, bets.map((b) => ({ stake: b.stake, result: b.result, pnl: b.pnl })));
  const all = recordOf(bets);
  return {
    record: recordOf(inWin),
    progress: progressOf(startAtWindow, winStart, inWin, today),
    allTime: { pnl: all.pnl, roi: all.roi, since: ledger.startDate },
    unit: s2.unit,
    unitLabel: `Next bet 1u = ${money(s2.unit, "AUD")} (2% of available ${money(s2.available, "AUD")})`,
    history: inWin.map((b) => ({ id: b.id, date: b.date, legs: b.legs, odds: b.odds, stake: b.stake, result: b.result ?? "PENDING", pnl: b.pnl })),
    historyFrom: from
  };
}
async function memberOf(kv2, u, now) {
  const m = await kv2.get(K.member(u.id));
  if (m) {
    const base = m.settings ? m : { ...m, settings: { startBankroll: m.start ?? LEGACY_MEMBER_START_AUD, startDate: melbourneToday(new Date(m.createdAt)), unitPct: 0.02 } };
    const mm = blaMemberCur(base);
    if (mm !== base) await kv2.set(K.member(u.id), mm);
    // A linked ledger account is the member's real Coin balance. Read it fresh every time, never from the saved copy.
    const { coinBalance, ...plain } = mm;
    const acct = await kv2.get(BK.acct(u.id));
    return acct && acct.linked ? { ...plain, coinBalance: bltTok(acct.balanceC) } : plain;
  }
  const capPct = ckMaxStakePctFor(u, null);
  const fresh = { id: u.id, email: u.email, settings: { startBankroll: MEMBER_START_BANKROLL, startDate: melbourneToday(now), unitPct: capPct / 100, maxStakePct: capPct, currency: "USD" }, entries: [], createdAt: now.toISOString() };
  await kv2.set(K.member(u.id), fresh);
  const idx = await kv2.get(K.members) ?? [];
  if (!idx.includes(u.id)) await kv2.set(K.members, [...idx, u.id]);
  const opened = await kv2.get(BK.acct(u.id));
  return opened && opened.linked ? { ...fresh, coinBalance: bltTok(opened.balanceC) } : fresh;
}
function pickExtras(b) {
  const out = {};
  const player = str(b.player, 80);
  if (player) out.player = player;
  const market = str(b.market, 80);
  if (market) out.market = market;
  const line = str(b.line, 20);
  if (line) out.line = line;
  const tip = str(b.tip, 40);
  if (tip) out.tip = tip;
  const bookmaker = str(b.bookmaker, 40);
  if (bookmaker) out.bookmaker = bookmaker;
  const twoMadeFromFields = isTwoMadeMarket(str(b.market, 80), str(b.line, 40));
  const priceReadAt = str(b.priceReadAt, 40);
  if (priceReadAt) out.priceReadAt = priceReadAt;
  if (b.stakeUnits !== void 0 && b.stakeUnits !== null && b.stakeUnits !== "") {
    const stake = num2(b.stakeUnits);
    if (stake === null || stake <= 0 || stake > 10) return deny(400, "stakeUnits must be a positive number up to 10");
    out.stakeUnits = stake;
  }
  const combinedLabel = str(b.combinedLabel, 160);
  if (combinedLabel) out.combinedLabel = combinedLabel;
  const tag = str(b.tag, 40);
  if (tag) out.tag = tag;
  if (b.officialLegs !== void 0) {
    if (!Array.isArray(b.officialLegs) || !b.officialLegs.length) return deny(400, "officialLegs must be a non-empty list");
    const legs = [];
    for (const raw of b.officialLegs.slice(0, 8)) {
      if (!raw || typeof raw !== "object") return deny(400, "each official leg must be an object");
      const L = raw;
      const player2 = str(L.player, 80);
      const market2 = str(L.market, 80);
      const line2 = str(L.line, 40);
      const odds = num2(L.odds);
      const when = str(L.priceReadAt, 40);
      if (!player2 || !market2 || !line2 || odds === null || odds <= 1 || !when) return deny(400, "each official leg needs player, market, line, odds over 1, and priceReadAt");
      const leg = { player: player2, market: market2, line: line2, odds, priceReadAt: when };
      const reason = str(L.reason, 300);
      if (reason) leg.reason = reason;
      if (Array.isArray(L.recentL5) && L.recentL5.length) {
        const recent = L.recentL5.map((n) => num2(n)).filter((n) => n !== null);
        if (recent.length) leg.recentL5 = recent;
      }
      const ratesIn = L.rates;
      if (ratesIn && typeof ratesIn === "object") {
        const rates = {};
        for (const k of ["l5", "l10", "l20"]) {
          const r = ratesIn[k];
          if (!r || typeof r !== "object") continue;
          const hit = num2(r.hit);
          const of = num2(r.of);
          const pct = num2(r.pct);
          if (hit === null || of === null || pct === null || of <= 0) return deny(400, "hit rates need hit, of and pct");
          rates[k] = { hit, of, pct };
        }
        if (Object.keys(rates).length) leg.rates = rates;
      }
      legs.push(leg);
    }
    out.officialLegs = legs;
  }
  const twoMade = out.officialLegs?.length ? out.officialLegs.every((leg) => isTwoMadeMarket(leg.market, leg.line)) : twoMadeFromFields;
  if (twoMade) out.bookmaker = bookieForMarket(out.officialLegs?.[0]?.market ?? str(b.market, 80), out.bookmaker, out.officialLegs?.[0]?.line ?? str(b.line, 40)) ?? "Dabble";
  return out;
}
function latestPicks(all) {
  const best = /* @__PURE__ */ new Map();
  for (const p of all) {
    const b = best.get(p.id);
    if (!b || p.version > b.version) best.set(p.id, p);
  }
  return [...best.values()].sort((a, b) => a.published_at.localeCompare(b.published_at));
}
function publicResearch(doc) {
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return doc;
  const out = { ...doc };
  delete out.officialPick;
  return out;
}
// Owner-published research cards are kept outside the public code bundle.
// Import batches append to their own history; existing research and bets are untouched.
const CK_CARD_BATCHES = "research/card-batches/v1";
const CK_CARD_EDITS = "research/card-edits/v1";
function ckCardText(value, max) {
  return typeof value === "string" ? value.replace(/[<>]/g, "").trim().slice(0, max) : "";
}
function ckCardPercent(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value * 10) / 10 : null;
}
function ckExactCardSplit(value, limit) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { hit, of } = value;
  return Number.isInteger(hit) && Number.isInteger(of) && of > 0 && of <= limit && hit >= 0 && hit <= of
    ? { hit, of } : null;
}

const CK_SHOT_ZONES = ["rim", "paint", "midRange", "leftCorner", "rightCorner", "aboveArc"];
function ckShotPercent(made,attempted) {
  if (!Number.isInteger(made)||!Number.isInteger(attempted)||made<0||attempted<1||attempted>10000||made>attempted) return null;
  const whole=Math.floor(made*100/attempted);
  return whole===79?80:Math.floor(whole/10)*10;
}
function ckBuildMemberShotChart(raw,card,approvedSource=process.env.BLA_MEMBER_SHOT_SOURCE_ID) {
  const market=card?.market?.toLowerCase().replace(/[^a-z]/g,"");
  if(!/^(alt)?(points|pra|pa|pr|ptsrebast|ptsast|ptsreb|pointsreboundsassists|pointsassists|pointsrebounds)$/.test(market??""))return null;
  if(!approvedSource||!raw||raw.sourceId!==approvedSource||!/^[a-z0-9][a-z0-9_-]{2,63}$/i.test(approvedSource)||/props.?cash|outlier/i.test(approvedSource)||raw.metric!=="court_zone_fg_v1"||raw.player!==card.player||raw.game!==card.game)return null;
  const result={};
  for(const window of ["lastFive","headToHead"]){
    const current=raw[window];if(!current||!Number.isInteger(current.games)||current.games<1||current.games>(window==="lastFive"?5:100))return null;
    const values={};
    for(const zone of CK_SHOT_ZONES){const r=current.zones?.[zone];if(!r||r.attempted===0)continue;const value=ckShotPercent(r.made,r.attempted);if(value===null)return null;values[zone]=value;}
    if(!Object.values(values).some(n=>n>50))return null;
    result[window]=values;
  }
  return result;
}

function ckCardRow(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = ckCardText(raw.id, 100), player = ckCardText(raw.player, 80), game = ckCardText(raw.game, 60);
  const market = ckCardText(raw.market, 60), line = ckCardText(raw.line, 30), tipAEDT = ckCardText(raw.tipAEDT, 40);
  if (!id || !player || !game || !market || !line || !Number.isFinite(Date.parse(tipAEDT))) return null;
  const h2h = ckCardPercent(raw.h2h);
  const exactSplits = {};
  for (const [key, cap] of [["l5", 5], ["l10", 10], ["h2h", 500]]) {
    const counts = ckExactCardSplit(raw.exactSplits?.[key], cap);
    if (counts) exactSplits[key] = counts;
  }
  const seasonPct = ckCardPercent(raw.seasonPct);
  const grade = typeof raw.matchupGrade === "string" ? raw.matchupGrade.trim().toUpperCase() : "";
  return { id, player, game, market, line, tipAEDT,
    tip: ckCardText(raw.tip, 60), l5: ckCardPercent(raw.l5), l10: ckCardPercent(raw.l10), l20: ckCardPercent(raw.l20),
    ...(h2h !== null ? { h2h, ...(Number.isInteger(raw.h2hSample) && raw.h2hSample > 0 ? { h2hSample: raw.h2hSample } : {}) } : {}),
    ...(Object.keys(exactSplits).length ? { exactSplits } : {}),
    ...(seasonPct !== null ? { seasonPct } : {}),
    ...(/^[ABCDF][+-]?$/.test(grade) ? { matchupGrade: grade } : {}),
    odds: null, bookmaker: null, priceReadAt: null,
    verificationStatus: "pending", verificationNote: ckCardText(raw.verificationNote, 300) || "Stats awaiting verification"
  };
}
async function ckImportCardBatch(store) {
  const raw = process.env.BLA_AI_WATCHING_CARDS;
  if (!raw) return;
  try {
    if (raw.length > 200000) throw new Error("batch too large");
    const source = JSON.parse(raw), batchId = ckCardText(source.batchId, 100);
    if (!batchId || !Array.isArray(source.rows) || !source.rows.length || source.rows.length > 100) throw new Error("invalid batch");
    const rows = source.rows.map(raw => { const row=ckCardRow(raw); if(!row)return row; return ckBuildMemberShotChart(raw.shotChartInputs,row)?{...row,shotChartInputs:raw.shotChartInputs}:row; });
    if (rows.some(row => !row) || new Set(rows.map(row => row.id)).size !== rows.length) throw new Error("invalid rows");
    const history = await store.get(CK_CARD_BATCHES) || { batches: [] };
    const batches = Array.isArray(history.batches) ? history.batches : [];
    if (batches.some(batch => batch.batchId === batchId)) return;
    await store.set(CK_CARD_BATCHES, { batches: [...batches, { batchId, importedAt: new Date().toISOString(), rows }] });
    console.log(`research cards: imported ${rows.length} cards`);
  } catch (error) {
    console.error("research cards: import rejected; existing data retained");
  }
}
let ckBdlPilot = null;
let ckBdlBatch = null;
function ckWithBdlBatch(row) {
  if(!ckBdlBatch)return row;
  const entry=ckBdlBatch.cards.get(row.id),out=ckBdlBatch.apply(row,entry);
  return !out.shotChart&&entry?.memberShotChart&&entry.fingerprint===ckBdlBatch.fingerprint(row)&&Date.parse(row.tipAEDT)>Date.now()
    ? {...out,shotChart:entry.memberShotChart} : out;
}
async function ckRunBdlBatch(store, key) {
  const [{ createBdlCountsQuery }, { collectVerifiedCards, applyVerifiedDisplay, cardFingerprint }, { refreshStatSnapshot }] = await Promise.all([
    import("./bdl-card-counts.mjs"), import("./bdl-active-research.mjs"), import("./bdl-display-snapshot.mjs")
  ]);
  const now = new Date();
  const active = await ckResearchCards(store, now);
  return refreshStatSnapshot({
    store, rows: active, durable: blaDbOn,
    refresh: () => collectVerifiedCards(active, createBdlCountsQuery(key), now.getTime(), {
      approveMemberChart: process.env.BLA_MEMBER_SHOT_SOURCE_ID === "balldontlie" ? ckBuildMemberShotChart : null
    }),
    install: cards => { ckBdlBatch = { apply: applyVerifiedDisplay, cards, fingerprint: cardFingerprint }; }
  });
}
function ckWithBdlPilot(row) {
  const p = ckBdlPilot;
  if (!p || !["id","player","game","market","line","tipAEDT"].every(key => row[key] === p.card[key])) return row;
  return { ...row, l5: p.l5.hit * 20, l10: p.l10.hit * 10, exactSplits: { ...row.exactSplits, l5: p.l5, l10: p.l10 } };
}
async function ckRunBdlPilot(store, key) {
  const now = new Date();
  const rows = await ckResearchCards(store, now);
  const { enrichSingleBdlPointsCard, createBdlCountsQuery } = await import("./bdl-card-counts.mjs");
  const target = { player: "Anthony Davis", game: "IND @ WAS", line: "Over 19.5",
    tipUTC: "2026-12-11T00:00:00Z", providerDate: "2026-12-10", season: 2026 };
  const out = await enrichSingleBdlPointsCard(rows, target, createBdlCountsQuery(key), now);
  if (out === rows) return "no-exact-complete-provider-match";
  const i = out.findIndex((row, index) => row !== rows[index]);
  if (i < 0 || Date.parse(out[i].tipAEDT) <= Date.now()) return "no-active-matching-card";
  const card = rows[i], l5 = ckExactCardSplit(out[i].exactSplits?.l5,5), l10 = ckExactCardSplit(out[i].exactSplits?.l10,10);
  if (l5?.of !== 5 || l10?.of !== 10) return "no-complete-pregame-windows";
  ckBdlPilot = { card, l5, l10 };
  return "verified l5=" + l5.hit + "/5 l10=" + l10.hit + "/10";
}
async function ckResearchCards(store, now, includeExpired = false) {
  const history = await store.get(CK_CARD_BATCHES) || { batches: [] };
  const edits = await store.get(CK_CARD_EDITS) || {};
  const cards = new Map();
  for (const batch of Array.isArray(history.batches) ? history.batches : []) {
    for (const raw of Array.isArray(batch.rows) ? batch.rows : []) {
      const row = ckCardRow(raw);
      if (row) { const shotChart=ckBuildMemberShotChart(raw.shotChartInputs,row); cards.set(row.id, { ...row, ...(edits[row.id] || {}), ...(shotChart?{shotChart}:{}) }); }
    }
  }
  return [...cards.values()].filter(row => includeExpired || Date.parse(row.tipAEDT) > now.getTime()).map(row => includeExpired ? row : ckWithBdlPilot(ckWithBdlBatch(row)));
}
async function ckMemberKingSlate(store, slate, now, stats, background = false) {
  if (!slate?.props?.length || slate.stale) return slate;
  const { memberKingSlate } = await import("./king-prop-feed.mjs");
  return memberKingSlate(store, slate, stats, Number(now), background);
}

// Freeze confirmed picks even if nobody has opened the board. Only read the
// cached slate near a tip. Keep background work off the guest request path.
let kingTickRunning = false, lastKingSignature = "[]";
async function ckKingTick() {
  if (kingTickRunning || !process.env.CK_KP_SCHEMA_V1) return;
  kingTickRunning = true;
  try {
    const store = kv(), svc = await getCkSlateService(), now = new Date();
    const ext = await svc.getExternalSlate(Number(now), false);
    if (!ext.games?.some(g => Date.parse(g.tipISO) > now && Date.parse(g.tipISO)-now <= 120*60000)) return;
    const { getPlayerStats } = await import("./site/court-kings/nba-stats-server.mjs");
    const stats = await getPlayerStats(store).catch(() => null);
    const slate = await svc.buildSlate({kv:store, testerCards:await ckResearchCards(store,now),forceRefresh:false});
    const member = await ckMemberKingSlate(store, slate, now, stats, true);
    const signature = JSON.stringify(member?.kingProps?.ids || []);
    if (signature !== lastKingSignature) {
      lastKingSignature = signature;
      lists.changed("member");
      ckBumpLive("props");
    }
    if (!member?.kingProps?.ids?.length) return;
    const { syncPregameScorecardToKv } = await import("./site/court-kings/scorecard-server.mjs");
    await syncPregameScorecardToKv({kv:store,slate:member,statsData:stats,nowMs:Date.now(),kingOnly:true});
  } finally { kingTickRunning = false; }
}

let ckSlateServicePromise = null;
// Finished-game stats, kept across restarts (public box-score data only).
const CK_GAMES_KEY = "court-kings/finished-games";
const ckGzip = (buf, level = 6) => new Promise((ok, no) => gzip(buf, { level }, (e, out) => e ? no(e) : ok(out)));
// The built prop list is the same for everyone who may see it, so it is built once and shared (site/site-speed.mjs).
const ckSharedAnswers = new WeakMap(); // answer -> its bytes, and those bytes squeezed once for everybody
const ckSharedSlate = async (kind, build) => process.env.NODE_ENV === "test" ? namedList(await build(() => {})) : lists.get(kind, build);
const ckJsonBody = (shared, req) => {
  const headers = { "cache-control": "no-store", etag: shared.name, ...(shared.until ? { "x-ck-until": String(shared.until) } : {}) };
  if (hasList(req?.headers.get("if-none-match"), shared.name)) return new Response(null, { status: 304, headers }); // this page has the list already
  const answer = new Response(shared.bytes, { status: 200, headers: { "content-type": "application/json", ...headers } }); ckSharedAnswers.set(answer, shared); return answer;
};
async function getCkSlateService() {
  if (!ckSlateServicePromise) {
    ckSlateServicePromise = import("./site/court-kings/pipeline.mjs").then(m =>
      m.createCourtKingsSlateService({
        onAltLinesUpdated: () => {
          lists.changed();
          try { ckBumpLive("props"); } catch {}
        },
        async loadGames() {
          const saved = await kv().get(CK_GAMES_KEY);
          return saved?.gz ? JSON.parse(gunzipSync(Buffer.from(saved.gz, "base64")).toString("utf8")) : null;
        },
        async saveGames(games) {
          const gz = await ckGzip(Buffer.from(JSON.stringify(games)));
          await kv().set(CK_GAMES_KEY, { v: 1, count: games.length, at: new Date().toISOString(), gz: gz.toString("base64") });
        },
      })
    );
  }
  return ckSlateServicePromise;
}
const ckHeadshotCache = new Map();
const CK_HEADSHOT_MAX_BYTES = 1200000;
function ckHeadshotSourceUrls(id) {
  return [
    `https://a.espncdn.com/i/headshots/nba/players/full/${id}.png`,
    `https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/${id}.png&w=512&h=372`,
    `https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/${id}.png&w=192&h=140`
  ];
}
async function ckFetchHeadshotImage(url) {
  const r = await fetch(url, { headers: { Accept: "image/*" }, signal: AbortSignal.timeout(8000) });
  const type = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!r.ok || !type.startsWith("image/")) return null;
  const ab = await r.arrayBuffer();
  if (ab.byteLength < 64 || ab.byteLength > CK_HEADSHOT_MAX_BYTES) return null;
  return { buf: new Uint8Array(ab), type };
}
async function ckServeHeadshot(rawId) {
  const id = typeof rawId === "string" ? rawId.trim() : "";
  if (!/^\d{1,12}$/.test(id)) return deny(400, "Valid numeric player id required");
  const nowMs = Date.now();
  const hit = ckHeadshotCache.get(id);
  if (hit && hit.until > nowMs) {
    if (!hit.buf) return new Response(null, { status: 404, headers: { "cache-control": "private, max-age=600" } });
    return new Response(hit.buf, {
      status: 200,
      headers: { "content-type": hit.type, "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" }
    });
  }
  try {
    let fetched = null;
    for (const u of ckHeadshotSourceUrls(id)) {
      try {
        fetched = await ckFetchHeadshotImage(u);
      } catch {
        fetched = null;
      }
      if (fetched) break;
    }
    if (!fetched) {
      ckHeadshotCache.set(id, { buf: null, type: "", until: nowMs + 10 * 60 * 1000 });
      return new Response(null, { status: 404, headers: { "cache-control": "private, max-age=600" } });
    }
    if (ckHeadshotCache.size >= 400) {
      const oldest = ckHeadshotCache.keys().next().value;
      if (oldest) ckHeadshotCache.delete(oldest);
    }
    ckHeadshotCache.set(id, { buf: fetched.buf, type: fetched.type, until: nowMs + 12 * 3600 * 1000 });
    return new Response(fetched.buf, {
      status: 200,
      headers: { "content-type": fetched.type, "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" }
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
function sanitizeCkListItem(raw, now) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = ckCardText(raw.id, 250), player = ckCardText(raw.player, 80), game = ckCardText(raw.game, 60);
  const market = ckCardText(raw.market, 30), marketLabel = ckCardText(raw.marketLabel, 50) || market;
  const side = raw.side === "under" ? "under" : raw.side === "over" ? "over" : null;
  const line = num2(raw.line);
  if (!id || !player || !game || !market || !side || line === null || line < 0 || line > 300) return null;
  const decimalOdds = num2(raw.decimalOdds);
  const score = num2(raw.score);
  const rankDelta = Number.isInteger(raw.rankDelta) ? raw.rankDelta : 0;
  return {
    id,
    player,
    team: ckCardText(raw.team, 10),
    opp: ckCardText(raw.opp, 10),
    game,
    gameKey: ckCardText(raw.gameKey, 20),
    market,
    marketLabel,
    tvMarket: ckCardText(raw.tvMarket, 16) || null,
    bltMarket: ckCardText(raw.bltMarket, 16) || null,
    side,
    line: Math.round(line * 10) / 10,
    decimalOdds: decimalOdds !== null && decimalOdds >= 1.01 && decimalOdds <= 1000 ? Math.round(decimalOdds * 100) / 100 : null,
    americanOdds: ckCardText(raw.americanOdds, 16) || null,
    bookmaker: ckCardText(raw.bookmaker, 50) || null,
    score: score !== null && score >= 0 && score <= 100 ? Math.round(score * 10) / 10 : null,
    rankDelta,
    coinEligible: Boolean(raw.coinEligible),
    marketId: ckCardText(raw.marketId, 60) || null,
    espnGameId: /^\d{7,12}$/.test(String(raw.espnGameId || "")) ? String(raw.espnGameId) : null,
    espnPlayerId: /^\d{1,12}$/.test(String(raw.espnPlayerId || "")) ? String(raw.espnPlayerId) : null,
    tipISO: ckCardText(raw.tipISO, 40) || null,
    addedAt: now.toISOString()
  };
}
function visibleBoxes(vis, admin) {
  return admin ? MEMBER_BOXES.map((b) => ({ id: b.id, title: b.title, hidden: !!vis[b.id] })) : MEMBER_BOXES.filter((b) => !vis[b.id]).map((b) => ({ id: b.id, title: b.title }));
}
var shown = (vis, admin, id) => admin || !vis[id];
async function body(req) {
  try {
    const b = await req.json();
    return b && typeof b === "object" && !Array.isArray(b) ? b : {};
  } catch (e) {
    return {};
  }
}
var str = (v, max = 300) => typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
var num2 = (v) => typeof v === "number" && isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && isFinite(Number(v)) ? Number(v) : null;
var ymd2 = (v) => {
  const s2 = str(v, 10);
  return s2 && /^\d{4}-\d{2}-\d{2}$/.test(s2) && !isNaN(Date.parse(s2)) ? s2 : null;
};
var NBA_SCOREBOARD = "https://cdn.nba.com/static/json/liveData/scoreboard/todaysScoreboard_00.json";
var nbaBox = (id) => `https://cdn.nba.com/static/json/liveData/boxscore/boxscore_${id}.json`;
// ===== Middling Hub (old Prompt 6 task 1, Tiffany, 8 Dec 2026; feature branch) =====
// Members share over/under middles, like, comment, follow and boost them, and copy a post into their own
// Pending slips. Nothing here places or records a bet.
// Posting: only the Top 3 of the Middling Rank Ladder can publish, and each post costs 2 Boost Points. While fewer than
// 3 members are ranked (cfg.open "auto"), members past their first 3 days can post too, so the Hub can get started.
// Admins can always post, free, and are never ranked.
// Boost Points are their own ledger, separate from Coins: +5 for each Rocket Ladder level (a verified win, read from
// the Rocket Ladder without changing its rules) and +10/+5/+3 for the weekly Top 3 at Sunday midnight Sydney time; spent
// on posts (2) and on boosting someone else's middle (admin-set, default 1). A balance never goes below zero, every
// change is a ledger entry with the previous and new balance, and an award with the same reference posts only once.
// Ranking score = verified hit rate 30% + average AI Middle Score 25% + likes 20% + views 10% + consistency 10%
// + verification 5%, each on a 0-100 scale (likes and views relative to the best ranked member). A member needs
// cfg.minSettled verified results to be ranked. A Top 3 member who doesn't publish for 7 days loses 50 points for a week.
// AI Middle Score (0-100, for Tiffany to confirm): half from the window (whole-number results that win both bets; 5 or
// more = full marks), half from what a miss costs at equal stakes (nothing = full marks, 10% of the total stake = zero).
var MHK = { cfg: "mh/config", posts: "mh/posts", post: (id) => `mh/post/${id}`, follows: (u) => `mh/follows/${u}`, weeks: "mh/weeks", week: (k) => `mh/week/${k}`, pen: "mh/penalties", backfill: "mh/backfill-rocket" };
var BPK = { acct: (u) => `bp/acct/${u}`, tx: (u, mo) => `bp/tx/${u}/${mo}`, members: "bp/members" };
var PSK = (u) => `ps/${u}`;
var MH_LOCK = "mh", MH_POST_BP = 2, MH_ROCKET_BP = 5, MH_WEEK_BP = [10, 5, 3], MH_IDLE_POINTS = 50, MH_PAGE = 20, MH_MAX_POSTS = 2e3, MH_DAY = 864e5;
var MH_W = { hit: 0.3, ai: 0.25, likes: 0.2, views: 0.1, consistency: 0.1, verification: 0.05 };
var MH_SPORTS = ["NBA", "WNBA", "NFL", "AFL", "NRL", "MLB", "NHL", "Soccer", "Tennis", "Other"];
var MH_LEVELS = { admin: "Admin", elite: "Top 3 Elite", contributor: "Contributor", novice: "Novice" };
var MH_SETTLER = "AI settler";
var mhNowMs = (now) => process.env.BLA_MH_TEST_NOW ? Date.parse(process.env.BLA_MH_TEST_NOW) : now ? now.getTime() : Date.now();
async function mhCfg(kv2) {
  const c = await kv2.get(MHK.cfg) ?? {};
  const int = (v, lo, hi, d) => Number.isInteger(v) && v >= lo && v <= hi ? v : d;
  return { open: c.open === "top3" ? "top3" : "auto", boostCost: int(c.boostCost, 0, 10, 1), minSettled: int(c.minSettled, 1, 20, 3), updatedAt: c.updatedAt || null, updatedBy: c.updatedBy || null };
}
// A unit of work that writes its keys in order and puts every written key back if any write fails, so a failed
// publish never keeps the Boost Points it took.
function mhUow(kv2) {
  const cache = new Map(), orig = new Map(), dirty = [];
  return {
    async get(k, dflt) {
      if (!cache.has(k)) {
        const v = await kv2.get(k);
        orig.set(k, v === void 0 || v === null ? null : structuredClone(v));
        cache.set(k, v ?? (typeof dflt === "function" ? dflt() : dflt ?? null));
      }
      return cache.get(k);
    },
    put(k, v) {
      cache.set(k, v);
      if (!dirty.includes(k)) dirty.push(k);
    },
    async commit() {
      const done = [];
      try {
        for (const k of dirty) {
          if (process.env.BLA_MH_TEST_FAIL && k.startsWith(process.env.BLA_MH_TEST_FAIL)) throw new Error("test: write refused for " + k);
          await kv2.set(k, cache.get(k));
          done.push(k);
        }
      } catch (e) {
        for (const k of done.reverse()) {
          try {
            await kv2.set(k, orig.has(k) ? orig.get(k) : null);
          } catch (e2) {
            console.error("mh rollback:", k, e2 && e2.message);
          }
        }
        throw e;
      }
      dirty.length = 0;
    }
  };
}
// ---- Boost Points ledger ----
async function bpAcct(uow, uid, nowIso) {
  let a = await uow.get(BPK.acct(uid));
  if (!a) {
    a = { uid, balance: 0, earned: 0, spent: 0, refs: [], months: [], createdAt: nowIso };
    uow.put(BPK.acct(uid), a);
    const list = await uow.get(BPK.members, () => []);
    if (!list.includes(uid)) {
      list.push(uid);
      uow.put(BPK.members, list);
    }
  }
  return a;
}
// The only way a Boost Point balance changes. An award whose reference was already posted returns null.
async function bpPost(uow, uid, amount, type, nowIso, info) {
  if (!Number.isInteger(amount) || amount === 0) throw new BltErr(400, "Boost Points move in whole numbers");
  const a = await bpAcct(uow, uid, nowIso);
  if (info.ref && a.refs.includes(info.ref)) return null;
  const prev = a.balance, next = prev + amount;
  if (next < 0) throw new BltErr(409, `You need ${-amount} Boost Point${-amount === 1 ? "" : "s"} to ${info.what || "do that"}.`);
  const mo = nowIso.slice(0, 7), list = await uow.get(BPK.tx(uid, mo), () => []);
  const tx = { id: bltId("B", Date.parse(nowIso)), uid, amount, type, reason: info.reason || type, ref: info.ref || null, postId: info.postId || null, prev, next, at: nowIso, by: info.by || "system" };
  list.push(tx);
  uow.put(BPK.tx(uid, mo), list);
  a.balance = next;
  if (amount > 0) a.earned += amount;
  else a.spent -= amount;
  if (info.ref) a.refs.push(info.ref);
  if (!a.months.includes(mo)) a.months.push(mo);
  uow.put(BPK.acct(uid), a);
  return tx;
}
async function bpHistory(kv2, uid, limit) {
  const a = await kv2.get(BPK.acct(uid));
  if (!a) return { balance: 0, earned: 0, spent: 0, tx: [] };
  const out = [];
  for (const mo of [...a.months].sort().reverse()) {
    for (const t of [...await kv2.get(BPK.tx(uid, mo)) ?? []].reverse()) out.push({ id: t.id, amount: t.amount, type: t.type, reason: ckShownName(t.reason), prev: t.prev, next: t.next, at: t.at });
    if (out.length >= limit) break;
  }
  return { balance: a.balance, earned: a.earned, spent: a.spent, tx: out.slice(0, limit) };
}
// +5 for each Rocket Ladder level, posted once per launching slip. Never blocks or changes the launch itself.
// Tiffany 9 Dec: Rocket Ladder Boost Points start at level 5 (levels 1-4 earn none).
var MH_ROCKET_MIN_LEVEL = Number(process.env.BLA_MH_ROCKET_MIN_LEVEL) || 5;
async function mhRocketAward(kv2, uid, trackId, level, nowIso) {
  if (!(level >= MH_ROCKET_MIN_LEVEL)) return;
  try {
    await blaLocked(MH_LOCK, async () => {
      const uow = mhUow(kv2);
      await bpPost(uow, uid, MH_ROCKET_BP, "rocket", nowIso, { ref: "rocket:" + trackId, reason: `Rocket Ladder level ${level} (verified win)` });
      await uow.commit();
    });
  } catch (e) {
    console.error("mh rocket award:", e && e.message);
  }
}
// Levels launched before the Hub existed earn their points once, the first time the Hub is opened.
async function mhBackfill(kv2, nowIso) {
  if (await kv2.get(MHK.backfill)) return;
  await blaLocked(MH_LOCK, async () => {
    if (await kv2.get(MHK.backfill)) return;
    const uow = mhUow(kv2);
    let n = 0;
    for (const id of await kv2.get(K.members) ?? []) {
      for (const l of blaRocketLevelsOf(await kv2.get(K.rocket(id)))) {
        if (l.level >= MH_ROCKET_MIN_LEVEL && l.slip && l.slip.trackId && await bpPost(uow, id, MH_ROCKET_BP, "rocket", nowIso, { ref: "rocket:" + l.slip.trackId, reason: `Rocket Ladder level ${l.level} (verified win)` })) n++;
      }
    }
    uow.put(MHK.backfill, { at: nowIso, awards: n });
    await uow.commit();
  });
}
// ---- middle maths (same formulas as the Middle calculator, plus pushes) ----
function mhWindow(p) {
  const lo = Math.floor(p.over.line) + 1, hi = Math.ceil(p.under.line) - 1;
  return { lo, hi, width: hi >= lo ? hi - lo + 1 : 0, label: hi < lo ? "none" : lo === hi ? String(lo) : `${lo} to ${hi}` };
}
function mhMath(p) {
  const k = p.stake || 100, d1 = p.over.dec, d2 = p.under.dec, w = mhWindow(p);
  const out = { per: k, supplied: !!p.stake, exposure: r22(2 * k), payoutBoth: r22(k * d1 + k * d2), both: r22(k * (d1 - 1) + k * (d2 - 1)), overOnly: r22(k * (d1 - 1) - k), underOnly: r22(k * (d2 - 1) - k), overPush: null, underPush: null, window: w.label, width: w.width };
  if (Number.isInteger(p.over.line)) out.overPush = r22(k * (d2 - 1));
  if (Number.isInteger(p.under.line)) out.underPush = r22(k * (d1 - 1));
  return out;
}
function mhAiScore(p) {
  const m = mhMath({ ...p, stake: 100 }), windowPart = Math.min(m.width, 5) / 5 * 100;
  const lossPct = Math.max(0, -Math.min(m.overOnly, m.underOnly)) / 200 * 100, pricePart = Math.max(0, 100 - lossPct * 10);
  return { score: blaR(windowPart * 0.5 + pricePart * 0.5, 1), windowPart: blaR(windowPart, 1), pricePart: blaR(pricePart, 1), missCostPct: blaR(lossPct, 2) };
}
function mhOutcome(p, v) {
  const m = mhMath(p);
  if (v > p.over.line && v < p.under.line) return { outcome: "hit", side: "both", net: m.both };
  if (v <= p.over.line) return v === p.over.line ? { outcome: "miss", side: "over-push", net: m.overPush } : { outcome: "miss", side: "under", net: m.underOnly };
  return v === p.under.line ? { outcome: "miss", side: "under-push", net: m.underPush } : { outcome: "miss", side: "over", net: m.overOnly };
}
function mhApplyResult(p, value, isVoid, who, nowIso) {
  if (isVoid) {
    p.status = "void";
    p.result = { value: null, outcome: "void", side: null, net: 0, at: nowIso, by: who.by, source: who.source || null, why: who.why || null, verified: true };
  } else {
    const o = mhOutcome(p, value);
    p.status = o.outcome;
    p.result = { value, outcome: o.outcome, side: o.side, net: o.net, at: nowIso, by: who.by, source: who.source || null, why: null, verified: true };
  }
  delete p.needsAdmin;
}
function mhInput(b, games, nowMs) {
  const sport = MH_SPORTS.includes(b.sport) ? b.sport : null;
  if (!sport) return { error: "Pick the sport" };
  const o = b.over && typeof b.over === "object" ? b.over : {}, u = b.under && typeof b.under === "object" ? b.under : {};
  const subject = blaLine(b.subject, 80), marketRaw = blaLine(b.market, 40), competition = blaLine(b.competition, 40) || sport;
  if (subject.length < 3) return { error: "Add the player or matchup" };
  const ol = num2(o.line), ul = num2(u.line), od = blaOdds(o.price), ud = blaOdds(u.price);
  if (ol == null || ul == null || !od || !ud) return { error: "Add both lines and both prices" };
  if (ol < 0 || ul > 1e3) return { error: "Lines must be between 0 and 1000" };
  if (!(od >= 1.01 && od <= 50 && ud >= 1.01 && ud <= 50)) return { error: "Prices must be between 1.01 and 50.00" };
  if (!(ul > ol)) return { error: "Under line must be higher than the Over line." };
  if (!Number.isInteger(ol * 2) || !Number.isInteger(ul * 2)) return { error: "Lines must be whole numbers or end in .5, as alternate lines do." };
  if (Math.floor(ol) + 1 > Math.ceil(ul) - 1) return { error: "That isn't a middle: no whole-number result wins both bets" };
  const ob = blaLine(o.book, 30), ub = blaLine(u.book, 30);
  if (!ob || !ub) return { error: "Name the sportsbook for each side" };
  let stake = null;
  if (b.stake !== void 0 && b.stake !== null && b.stake !== "") {
    stake = num2(b.stake);
    if (stake === null || !(stake > 0 && stake <= 1e6)) return { error: "Stake per side must be more than 0" };
    stake = r22(stake);
  }
  const mkt = bltMarket(marketRaw);
  let game = null;
  if (sport === "NBA" && b.game) {
    const g = bltGameFor(b.game, games || []);
    if (!g) return { error: "That game isn't on today's NBA schedule" };
    if (g.status !== 1 || !(Date.parse(g.tipUTC) > nowMs)) return { error: `${g.away} @ ${g.home} has started. Middles lock at tip-off.` };
    if (!mkt) return { error: "Pick a player market so the box score can settle it, or post it without a game" };
    game = { gameId: g.gameId, label: `${g.away} @ ${g.home}`, tipUTC: g.tipUTC };
  }
  const market = mkt ? BLT_MARKET_NAMES[mkt] : marketRaw;
  if (!market) return { error: "Add the market (for example Points)" };
  return { ok: { sport, competition, subject, market, mkt: game ? mkt : null, game, over: { line: ol, price: blaLine(String(o.price), 12), dec: blaR(od, 4), book: ob }, under: { line: ul, price: blaLine(String(u.price), 12), dec: blaR(ud, 4), book: ub }, stake } };
}
async function mhAllPosts(kv2) {
  const out = [];
  for (const id of (await kv2.get(MHK.posts) ?? []).slice(-MH_MAX_POSTS)) {
    const p = await kv2.get(MHK.post(id));
    if (p) out.push(p);
  }
  return out;
}
// ---- the Middling Rank Ladder ----
// cutoffMs set (weekly snapshot): only posts made and results settled before it count. Likes and views have no
// timestamps, so the snapshot uses the counts at the time it runs.
function mhPenActive(pen, uid, ref) {
  const x = pen && pen[uid];
  return x && Date.parse(x.from) <= ref && ref < Date.parse(x.until) ? x : null;
}
function mhRank(posts, cfg, pen, nowMs, cutoffMs) {
  const by = /* @__PURE__ */ new Map(), cut = cutoffMs || Infinity, ref = Math.min(nowMs, cut);
  for (const p of posts) {
    const at = Date.parse(p.createdAt);
    if (p.removed || p.admin || !(at < cut)) continue;
    let r = by.get(p.uid);
    if (!r) by.set(p.uid, r = { uid: p.uid, posts: 0, aiSum: 0, likes: 0, views: 0, hits: 0, settled: 0, due: 0, weeks: /* @__PURE__ */ new Set(), firstAt: at, lastAt: at });
    r.posts++;
    r.aiSum += mhAiScore(p).score;
    r.likes += p.likes.length;
    r.views += p.views.n;
    r.firstAt = Math.min(r.firstAt, at);
    r.lastAt = Math.max(r.lastAt, at);
    const wk = Math.floor((ref - at) / (7 * MH_DAY));
    if (wk >= 0 && wk < 4) r.weeks.add(wk);
    const done = p.result && Date.parse(p.result.at) < cut;
    if (done && p.result.verified && (p.status === "hit" || p.status === "miss")) {
      r.settled++;
      if (p.status === "hit") r.hits++;
    } else if (!done && ref - at > 3 * MH_DAY) r.due++;
  }
  const all = [...by.values()], ranked = all.filter((r) => r.settled >= cfg.minSettled);
  const maxL = Math.max(0, ...ranked.map((r) => r.likes)), maxV = Math.max(0, ...ranked.map((r) => r.views));
  for (const r of all) {
    r.hitRate = r.settled ? r.hits / r.settled * 100 : 0;
    r.ai = r.posts ? r.aiSum / r.posts : 0;
    r.likesN = maxL ? Math.min(100, r.likes / maxL * 100) : 0;
    r.viewsN = maxV ? Math.min(100, r.views / maxV * 100) : 0;
    r.consistency = r.weeks.size / 4 * 100;
    r.verification = r.settled + r.due ? r.settled / (r.settled + r.due) * 100 : 100;
    r.score = MH_W.hit * r.hitRate + MH_W.ai * r.ai + MH_W.likes * r.likesN + MH_W.views * r.viewsN + MH_W.consistency * r.consistency + MH_W.verification * r.verification;
    const pe = mhPenActive(pen, r.uid, ref);
    r.penalty = pe ? pe.points : 0;
    r.points = blaR(r.score - r.penalty, 1);
    r.rank = null;
  }
  ranked.sort((x, y) => y.points - x.points || y.settled - x.settled || x.firstAt - y.firstAt || (x.uid < y.uid ? -1 : 1));
  ranked.forEach((r, i) => r.rank = i + 1);
  return { rows: ranked, byUid: by };
}
var mhRowSnap = (r) => ({ uid: r.uid, rank: r.rank, points: r.points, score: blaR(r.score, 1), penalty: r.penalty, hitRate: blaR(r.hitRate, 1), ai: blaR(r.ai, 1), likes: r.likes, views: r.views, posts: r.posts, settled: r.settled, hits: r.hits });
// ---- weekly Top 3 rewards and the inactivity rule, every Sunday at midnight Sydney time ----
var mhWeekKey = (cutoffMs) => new Date(cutoffMs - 1).toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
var mhWeekRanAt = 0, mhWeekRunning = null;
function mhWeeklySoon(kv2, nowMs, force) {
  if (mhWeekRunning) return mhWeekRunning;
  if (!force && nowMs - mhWeekRanAt < 6e4) return Promise.resolve(null);
  mhWeekRanAt = nowMs;
  mhWeekRunning = mhWeekly(kv2, nowMs).catch((e) => {
    console.error("mh weekly:", e && e.message);
    return null;
  }).finally(() => {
    mhWeekRunning = null;
  });
  return mhWeekRunning;
}
async function mhWeekly(kv2, nowMs) {
  const cutoff = Date.parse(bltPeriodStart("week", nowMs)), key = mhWeekKey(cutoff);
  if ((await kv2.get(MHK.weeks) ?? []).includes(key)) return null;
  return blaLocked(MH_LOCK, async () => {
    const uow = mhUow(kv2), nowIso = new Date(nowMs).toISOString();
    const weeks = await uow.get(MHK.weeks, () => []);
    if (weeks.includes(key)) return null;
    const cfg = await mhCfg(kv2), posts = await mhAllPosts(kv2), pen = await uow.get(MHK.pen, () => ({}));
    const prevKey = weeks[weeks.length - 1], prev = prevKey ? await kv2.get(MHK.week(prevKey)) : null;
    const penalties = [];
    for (const r of prev && Array.isArray(prev.rows) ? prev.rows.filter((x) => x.rank <= 3) : []) {
      const last = Math.max(0, ...posts.filter((p) => p.uid === r.uid && !p.removed && Date.parse(p.createdAt) < cutoff).map((p) => Date.parse(p.createdAt)));
      if (cutoff - last >= 7 * MH_DAY) {
        pen[r.uid] = { points: MH_IDLE_POINTS, week: key, from: new Date(cutoff).toISOString(), until: new Date(cutoff + 7 * MH_DAY).toISOString() };
        penalties.push({ uid: r.uid, points: -MH_IDLE_POINTS });
      }
    }
    for (const u of Object.keys(pen)) if (Date.parse(pen[u].until) < nowMs - 30 * MH_DAY) delete pen[u];
    uow.put(MHK.pen, pen);
    const rows = mhRank(posts, cfg, pen, nowMs, cutoff).rows, rewards = [];
    for (let i = 0; i < 3 && i < rows.length; i++) {
      const tx = await bpPost(uow, rows[i].uid, MH_WEEK_BP[i], "weekly", nowIso, { ref: `week:${key}:${i + 1}`, reason: `Weekly Middling Top 3: #${i + 1}, week ending ${key}` });
      if (tx) rewards.push({ uid: rows[i].uid, rank: i + 1, bp: MH_WEEK_BP[i] });
    }
    uow.put(MHK.week(key), { key, cutoff: new Date(cutoff).toISOString(), at: nowIso, rows: rows.slice(0, 100).map(mhRowSnap), rewards, penalties });
    weeks.push(key);
    uow.put(MHK.weeks, weeks.slice(-104));
    await uow.commit();
    return key;
  });
}
// ---- settling NBA middles from the official box score ----
var mhSetRanAt = 0, mhSetRunning = null;
function mhSettleSoon(kv2, fetchJson, nowMs, force) {
  if (mhSetRunning) return mhSetRunning;
  if (!force && nowMs - mhSetRanAt < 6e4) return Promise.resolve(null);
  mhSetRanAt = nowMs;
  mhSetRunning = mhSettle(kv2, fetchJson, nowMs).catch((e) => {
    console.error("mh settle:", e && e.message);
    return null;
  }).finally(() => {
    mhSetRunning = null;
  });
  return mhSetRunning;
}
async function mhSettle(kv2, fetchJson, nowMs) {
  const due = (await mhAllPosts(kv2)).filter((p) => p.status === "open" && !p.removed && p.game && p.mkt);
  if (!due.length) return { settled: 0 };
  const boxes = {};
  for (const p of due) {
    if (p.game.gameId in boxes) continue;
    try {
      boxes[p.game.gameId] = await bltBox(fetchJson, p.game.gameId, nowMs);
    } catch (e) {
      boxes[p.game.gameId] = null;
    }
  }
  return blaLocked(MH_LOCK, async () => {
    const uow = mhUow(kv2), nowIso = new Date(nowMs).toISOString(), who = { by: MH_SETTLER, source: "Official NBA box score" };
    let settled = 0;
    for (const d of due) {
      const p = await uow.get(MHK.post(d.id)), box = boxes[d.game.gameId];
      if (!p || p.status !== "open" || p.removed || !box || Number(box.gameStatus) !== 3) continue;
      const pl = bltPlayer(box, p.subject);
      if (!pl) {
        if (!p.needsAdmin) {
          p.needsAdmin = "Player not found in the final box score. Settle it by hand.";
          uow.put(MHK.post(p.id), p);
        }
        continue;
      }
      if (String(pl.played) !== "1") mhApplyResult(p, null, true, { ...who, why: "Did not play" }, nowIso);
      else {
        const v = bltStat(p.mkt, pl.statistics);
        if (v === null) continue;
        mhApplyResult(p, v, false, who, nowIso);
      }
      uow.put(MHK.post(p.id), p);
      settled++;
    }
    await uow.commit();
    return { settled };
  });
}
// ---- reading ----
function mhCanPost(admin, level, rank, rankedCount, cfg, bal) {
  if (admin) return { ok: true, free: true };
  const top3 = !!rank && rank <= 3, boot = cfg.open === "auto" && rankedCount < 3;
  if (!top3 && !boot) return { ok: false, why: "Earn Top 3 Rank to post this middle." };
  if (!top3 && level === "novice") return { ok: false, why: "New members can post a middle after their first 3 days." };
  if (bal < MH_POST_BP) return { ok: false, why: `You need ${MH_POST_BP} Boost Points to publish this middle.` };
  return { ok: true, boot: !top3 };
}
async function mhLevelOf(kv2, user, admin, rk, nowMs) {
  const row = rk.byUid.get(user.id), rank = row && row.rank || null;
  if (admin) return { level: "admin", rank };
  if (rank && rank <= 3) return { level: "elite", rank };
  return { level: await blaIsNew(kv2, user, nowMs) ? "novice" : "contributor", rank };
}
function mhPostOut(p, me, admin, name, rk, follows) {
  const row = rk.byUid.get(p.uid), rank = !p.admin && row && row.rank || null, live = p.comments.filter((c) => !c.removed);
  return {
    id: p.id, author: name(p.uid), authorRank: rank, top3: !!rank && rank <= 3, rank1: rank === 1, admin: !!p.admin, mine: p.uid === me, following: follows.includes(p.uid),
    at: p.createdAt, sport: p.sport, competition: p.competition, subject: p.subject, market: p.market, game: p.game ? { label: p.game.label, tipUTC: p.game.tipUTC } : null, auto: !!(p.game && p.mkt),
    over: p.over, under: p.under, stake: p.stake, math: mhMath(p), ai: mhAiScore(p), status: p.status,
    result: p.result ? { value: p.result.value, outcome: p.result.outcome, side: p.result.side, net: p.result.net, at: p.result.at, by: p.result.by, source: p.result.source, why: p.result.why } : null,
    views: p.views.n, likes: p.likes.length, liked: p.likes.includes(me), boosts: p.boosts.length, boosted: p.boosts.some((x) => x.uid === me),
    comments: live.slice(-30).map((c) => ({ id: c.id, author: name(c.uid), text: c.text, at: c.at, mine: c.uid === me })), commentCount: live.length,
    ...admin ? { needsAdmin: p.needsAdmin || null, removed: p.removed || null } : {}
  };
}
var mhRowOut = (r, name, lastRank, me) => ({ rank: r.rank, name: name(r.uid), mine: r.uid === me, points: r.points, penalty: r.penalty, hitRate: blaR(r.hitRate, 1), ai: blaR(r.ai, 1), posts: r.posts, settled: r.settled, hits: r.hits, likes: r.likes, views: r.views, move: lastRank.has(r.uid) ? lastRank.get(r.uid) - r.rank : null });
async function mhView(kv2, user, admin, nowMs, url) {
  const cfg = await mhCfg(kv2), posts = await mhAllPosts(kv2), pen = await kv2.get(MHK.pen) ?? {};
  const rk = mhRank(posts, cfg, pen, nowMs, null);
  const weeks = await kv2.get(MHK.weeks) ?? [], last = weeks.length ? await kv2.get(MHK.week(weeks[weeks.length - 1])) : null;
  const lastRows = last && Array.isArray(last.rows) ? last.rows : [], lastRank = new Map(lastRows.map((r) => [r.uid, r.rank]));
  const follows = await kv2.get(MHK.follows(user.id)) ?? [];
  const fq = url.searchParams.get("f"), f = fq === "following" || fq === "mine" ? fq : "all", before = url.searchParams.get("before");
  let list = posts.filter((p) => admin || !p.removed).reverse();
  if (f === "following") list = list.filter((p) => follows.includes(p.uid));
  if (f === "mine") list = list.filter((p) => p.uid === user.id);
  if (before) {
    const i = list.findIndex((p) => p.id === before);
    if (i >= 0) list = list.slice(i + 1);
  }
  const page = list.slice(0, MH_PAGE);
  const name = await blaNames(kv2, [...page.flatMap((p) => [p.uid, ...p.comments.map((c) => c.uid)]), ...rk.rows.slice(0, 20).map((r) => r.uid), ...lastRows.slice(0, 3).map((r) => r.uid)]);
  const { level, rank } = await mhLevelOf(kv2, user, admin, rk, nowMs);
  const acct = await kv2.get(BPK.acct(user.id)), mine = rk.byUid.get(user.id), pe = mhPenActive(pen, user.id, nowMs);
  return {
    cfg: { open: cfg.open, boostCost: cfg.boostCost, minSettled: cfg.minSettled, postCost: MH_POST_BP, weekly: MH_WEEK_BP, rocket: MH_ROCKET_BP },
    me: {
      level, levelName: MH_LEVELS[level], rank, points: mine && mine.rank ? mine.points : null, weekRank: lastRank.get(user.id) || null,
      bp: { balance: acct ? acct.balance : 0, earned: acct ? acct.earned : 0, spent: acct ? acct.spent : 0 },
      canPost: mhCanPost(admin, level, rank, rk.rows.length, cfg, acct ? acct.balance : 0), canComment: level !== "novice", canBoost: level !== "novice" && level !== "admin",
      stats: { posts: mine ? mine.posts : 0, settled: mine ? mine.settled : 0, hits: mine ? mine.hits : 0, hitRate: mine && mine.settled ? blaR(mine.hitRate, 1) : null, likes: mine ? mine.likes : 0 },
      need: rank || admin ? 0 : Math.max(0, cfg.minSettled - (mine ? mine.settled : 0)), penalty: pe ? { points: pe.points, until: pe.until } : null
    },
    ladder: rk.rows.slice(0, 20).map((r) => mhRowOut(r, name, lastRank, user.id)), ranked: rk.rows.length,
    lastWeek: last ? { key: last.key, top3: lastRows.filter((r) => r.rank <= 3).map((r) => ({ rank: r.rank, name: name(r.uid), points: r.points, mine: r.uid === user.id })) } : null,
    filter: f, feed: page.map((p) => mhPostOut(p, user.id, admin, name, rk, follows)), more: list.length > MH_PAGE, admin
  };
}
async function mhStats(kv2, nowMs) {
  const cfg = await mhCfg(kv2), posts = await mhAllPosts(kv2), live = posts.filter((p) => !p.removed), recent = /* @__PURE__ */ new Set(), wk = 7 * MH_DAY;
  for (const p of live) {
    if (nowMs - Date.parse(p.createdAt) < wk) recent.add(p.uid);
    for (const c of p.comments) if (!c.removed && nowMs - Date.parse(c.at) < wk) recent.add(c.uid);
    for (const x of p.boosts) if (nowMs - Date.parse(x.at) < wk) recent.add(x.uid);
  }
  const settled = live.filter((p) => p.result && p.result.verified && (p.status === "hit" || p.status === "miss"));
  let issued = 0, spent = 0;
  for (const u of await kv2.get(BPK.members) ?? []) {
    const a = await kv2.get(BPK.acct(u));
    if (a) {
      issued += a.earned;
      spent += a.spent;
    }
  }
  const rk = mhRank(posts, cfg, await kv2.get(MHK.pen) ?? {}, nowMs, null);
  const weeks = await kv2.get(MHK.weeks) ?? [], last = weeks.length ? await kv2.get(MHK.week(weeks[weeks.length - 1])) : null;
  const lastRows = last && Array.isArray(last.rows) ? last.rows : [], lastRank = new Map(lastRows.map((r) => [r.uid, r.rank]));
  const name = await blaNames(kv2, [...rk.rows.slice(0, 10).map((r) => r.uid), ...lastRows.slice(0, 3).map((r) => r.uid)]);
  return {
    published: live.length, removed: posts.length - live.length, open: live.filter((p) => p.status === "open").length, needsAdmin: live.filter((p) => p.needsAdmin && p.status === "open").length,
    activeContributors: recent.size, likes: live.reduce((n, p) => n + p.likes.length, 0), views: live.reduce((n, p) => n + p.views.n, 0),
    settled: settled.length, hitRate: settled.length ? blaR(settled.filter((p) => p.status === "hit").length / settled.length * 100, 1) : null, bpIssued: issued, bpSpent: spent,
    weeklyTop3: lastRows.filter((r) => r.rank <= 3).map((r) => ({ rank: r.rank, name: name(r.uid), points: r.points })), lastWeek: last ? last.key : null,
    changes: rk.rows.slice(0, 10).map((r) => mhRowOut(r, name, lastRank, null)), cfg
  };
}
async function mhMemberByEmail(kv2, email) {
  const want = String(email || "").trim().toLowerCase();
  if (!want) return null;
  for (const id of await kv2.get(K.members) ?? []) {
    const r = await kv2.get(K.member(id));
    if (r && String(r.email || "").toLowerCase() === want) return { id, email: r.email };
  }
  return null;
}
async function mhRoute(req, route, m, user, admin, kv2, deps, now, url) {
  const nowMs = mhNowMs(now), nowIso = new Date(nowMs).toISOString(), fetchJson = deps.fetchJson || bltFetch, uid = user.id;
  try {
    if (route === "mh") {
      if (m !== "GET") return deny(405, "GET only");
      await mhBackfill(kv2, nowIso);
      mhSettleSoon(kv2, fetchJson, nowMs, false);
      await mhWeeklySoon(kv2, nowMs, false);
      return json2(200, await mhView(kv2, user, admin, nowMs, url));
    }
    if (route === "mh/games") {
      if (m !== "GET") return deny(405, "GET only");
      try {
        const games = (await bltGames(fetchJson, nowMs)).filter((g) => g.status === 1 && Date.parse(g.tipUTC) > nowMs).map((g) => ({ game: `${g.away} @ ${g.home}`, tipUTC: g.tipUTC }));
        return json2(200, { games, markets: Object.entries(BLT_MARKET_NAMES).filter(([k]) => k !== "DD").map(([code, name]) => ({ code, name })) });
      } catch (e) {
        return json2(200, { games: [], markets: [], error: "Today's NBA schedule isn't available right now." });
      }
    }
    if (route === "mh/bp") {
      if (m !== "GET") return deny(405, "GET only");
      return json2(200, await bpHistory(kv2, uid, 60));
    }
    if (route === "mh/pending") {
      if (m !== "GET") return deny(405, "GET only");
      const list = await kv2.get(PSK(uid)) ?? [];
      return json2(200, { slips: list.filter((x) => x.status === "pending").reverse() });
    }
    if (route === "mh/admin/stats") {
      if (m !== "GET") return deny(405, "GET only");
      if (!admin) return deny(403, "Admins only");
      return json2(200, await mhStats(kv2, nowMs));
    }
    if (route === "mh/admin/config" && m === "GET") {
      if (!admin) return deny(403, "Admins only");
      return json2(200, await mhCfg(kv2));
    }
    if (m !== "POST" && m !== "PUT") return deny(405, "POST only");
    const b = await body(req);
    if (route === "mh/post") {
      let games = null;
      if (b.sport === "NBA" && b.game) {
        try {
          games = await bltGames(fetchJson, nowMs);
        } catch (e) {
          return deny(503, "Today's NBA schedule isn't available right now. Try again, or post without linking a game.");
        }
      }
      const v = mhInput(b, games, nowMs);
      if (v.error) return deny(400, v.error);
      if (!blaRateOk("mhpost:" + uid, 6, 36e5, nowMs)) return deny(429, "That's a lot of middles. Try again in a while.");
      return blaLocked(MH_LOCK, async () => {
        const cfg = await mhCfg(kv2), posts = await mhAllPosts(kv2), rk = mhRank(posts, cfg, await kv2.get(MHK.pen) ?? {}, nowMs, null);
        const { level, rank } = await mhLevelOf(kv2, user, admin, rk, nowMs), acct = await kv2.get(BPK.acct(uid));
        const can = mhCanPost(admin, level, rank, rk.rows.length, cfg, acct ? acct.balance : 0);
        if (!can.ok) return deny(403, can.why);
        const dupKey = `${v.ok.subject.toLowerCase()}|${v.ok.over.line}|${v.ok.over.dec}|${v.ok.under.line}|${v.ok.under.dec}`;
        if (posts.some((p) => p.uid === uid && !p.removed && p.dupKey === dupKey && nowMs - Date.parse(p.createdAt) < MH_DAY)) return deny(409, "You've already posted this middle today.");
        const uow = mhUow(kv2), id = bltId("M", nowMs);
        const post = { id, uid, admin: !!admin, ...v.ok, status: "open", result: null, likes: [], views: { n: 0, seen: {} }, comments: [], boosts: [], createdAt: nowIso, dupKey, cost: admin ? 0 : MH_POST_BP, bpTx: null };
        if (!admin) post.bpTx = (await bpPost(uow, uid, -MH_POST_BP, "publish", nowIso, { ref: "publish:" + id, postId: id, reason: "Published a middle", what: "publish this middle" })).id;
        uow.put(MHK.post(id), post);
        const ids = await uow.get(MHK.posts, () => []);
        ids.push(id);
        uow.put(MHK.posts, ids.slice(-MH_MAX_POSTS));
        try {
          await uow.commit();
        } catch (e) {
          console.error("mh publish:", e && e.message);
          return deny(500, "Publishing failed, so nothing was posted and your Boost Points were put back. Try again.");
        }
        if (admin) await blaAudit(kv2, user, "Middling Hub: admin post", `${v.ok.subject}: over ${v.ok.over.line} / under ${v.ok.under.line}`);
        const a2 = await kv2.get(BPK.acct(uid));
        return json2(201, { ok: true, id, balance: a2 ? a2.balance : 0 });
      });
    }
    const pid = str(b.id, 40) || str(b.postId, 40);
    if (route === "mh/like") {
      if (!blaRateOk("mhlike:" + uid, 60, 6e4, nowMs)) return deny(429, "Slow down a little.");
      const on = b.on !== false;
      return blaLocked(MH_LOCK, async () => {
        const p = pid && await kv2.get(MHK.post(pid));
        if (!p || p.removed) return deny(404, "That middle has been removed");
        if (p.uid === uid) return deny(409, "You can't like your own middle");
        const i = p.likes.indexOf(uid);
        if (on && i < 0) p.likes.push(uid);
        else if (!on && i >= 0) p.likes.splice(i, 1);
        else return json2(200, { likes: p.likes.length, liked: on });
        await kv2.set(MHK.post(pid), p);
        return json2(200, { likes: p.likes.length, liked: on });
      });
    }
    if (route === "mh/view") {
      const ids = Array.isArray(b.ids) ? b.ids.filter((x) => typeof x === "string" && x.length <= 40).slice(0, MH_PAGE) : [];
      if (!ids.length || !blaRateOk("mhview:" + uid, 30, 6e4, nowMs)) return json2(200, { counted: 0 });
      return blaLocked(MH_LOCK, async () => {
        let n = 0;
        for (const id of ids) {
          const p = await kv2.get(MHK.post(id));
          if (!p || p.removed || p.uid === uid || p.views.seen[uid]) continue;
          p.views.seen[uid] = nowIso;
          p.views.n++;
          n++;
          await kv2.set(MHK.post(id), p);
        }
        return json2(200, { counted: n });
      });
    }
    if (route === "mh/comment") {
      if (!admin && await blaIsNew(kv2, user, nowMs)) return deny(403, "New members can comment after their first 3 days.");
      if (!blaRateOk("mhcom:" + uid, 20, 6e5, nowMs)) return deny(429, "That's a lot of comments. Try again in a few minutes.");
      const text = clean(b.text, 500);
      if (text.length < 2) return deny(400, "Write a comment first");
      return blaLocked(MH_LOCK, async () => {
        const p = pid && await kv2.get(MHK.post(pid));
        if (!p || p.removed) return deny(404, "That middle has been removed");
        if (p.comments.some((c) => c.uid === uid && !c.removed && c.text === text)) return deny(409, "You've already said that");
        p.comments.push({ id: bltId("C", nowMs), uid, text, at: nowIso });
        if (p.comments.length > 300) p.comments = p.comments.slice(-300);
        await kv2.set(MHK.post(pid), p);
        return json2(201, { ok: true, comments: p.comments.filter((c) => !c.removed).length });
      });
    }
    if (route === "mh/boost") {
      if (admin) return deny(403, "Admins don't have Boost Points");
      if (await blaIsNew(kv2, user, nowMs)) return deny(403, "New members can boost after their first 3 days.");
      return blaLocked(MH_LOCK, async () => {
        const cfg = await mhCfg(kv2), uow = mhUow(kv2), p = pid && await uow.get(MHK.post(pid));
        if (!p || p.removed) return deny(404, "That middle has been removed");
        if (p.uid === uid) return deny(409, "You can't boost your own middle");
        if (p.boosts.some((x) => x.uid === uid)) return deny(409, "You've already boosted this middle");
        if (cfg.boostCost > 0) await bpPost(uow, uid, -cfg.boostCost, "boost", nowIso, { ref: "boost:" + pid, postId: pid, reason: "Boosted a middle", what: "boost this middle" });
        p.boosts.push({ uid, at: nowIso, cost: cfg.boostCost });
        uow.put(MHK.post(pid), p);
        await uow.commit();
        const a2 = await kv2.get(BPK.acct(uid));
        return json2(200, { ok: true, boosts: p.boosts.length, balance: a2 ? a2.balance : 0 });
      });
    }
    if (route === "mh/follow") {
      const on = b.on !== false;
      return blaLocked(MH_LOCK, async () => {
        const p = pid && await kv2.get(MHK.post(pid));
        if (!p) return deny(404, "That middle has been removed");
        if (p.uid === uid) return deny(409, "That's your own middle");
        const list = await kv2.get(MHK.follows(uid)) ?? [], i = list.indexOf(p.uid);
        if (on && i < 0) list.push(p.uid);
        if (!on && i >= 0) list.splice(i, 1);
        await kv2.set(MHK.follows(uid), list.slice(-500));
        return json2(200, { following: on });
      });
    }
    if (route === "mh/slip") {
      return blaLocked("ps:" + uid, async () => {
        const p = pid && await kv2.get(MHK.post(pid));
        if (!p || p.removed) return deny(404, "That middle has been removed");
        const list = await kv2.get(PSK(uid)) ?? [];
        if (list.some((x) => x.postId === pid && x.status === "pending")) return deny(409, "That middle is already in your Pending slips");
        list.push({ id: bltId("P", nowMs), postId: pid, from: "Middling Hub", createdAt: nowIso, status: "pending", sport: p.sport, competition: p.competition, subject: p.subject, market: p.market, game: p.game ? { label: p.game.label, tipUTC: p.game.tipUTC } : null, over: { ...p.over }, under: { ...p.under }, stakePerSide: p.stake || null });
        await kv2.set(PSK(uid), list.slice(-100));
        return json2(201, { ok: true, pending: list.filter((x) => x.status === "pending").length });
      });
    }
    if (route === "mh/pending/remove") {
      return blaLocked("ps:" + uid, async () => {
        const list = await kv2.get(PSK(uid)) ?? [], x = list.find((s2) => s2.id === pid && s2.status === "pending");
        if (!x) return deny(404, "That pending slip is gone");
        x.status = "removed";
        x.removedAt = nowIso;
        await kv2.set(PSK(uid), list);
        return json2(200, { ok: true });
      });
    }
    if (!route.startsWith("mh/admin/")) return deny(404, "Not found");
    if (!admin) return deny(403, "Admins only");
    if (route === "mh/admin/settle") {
      const isVoid = b.void === true, value = num2(b.value);
      if (!isVoid && value === null) return deny(400, "Enter the final result, or void it");
      return blaLocked(MH_LOCK, async () => {
        const p = pid && await kv2.get(MHK.post(pid));
        if (!p || p.removed) return deny(404, "That middle has been removed");
        const was = p.status;
        mhApplyResult(p, value, isVoid, { by: user.email || user.id, source: "Admin", why: isVoid ? clean(b.reason, 120) || "Voided by an admin" : null }, nowIso);
        await kv2.set(MHK.post(pid), p);
        await blaAudit(kv2, user, "Middling Hub: settle", `${p.subject} over ${p.over.line} / under ${p.under.line}: ${isVoid ? "void" : value + " = " + p.status}${was !== "open" ? " (was " + was + ")" : ""}`);
        return json2(200, { ok: true, status: p.status, result: p.result });
      });
    }
    if (route === "mh/admin/remove") {
      return blaLocked(MH_LOCK, async () => {
        const p = pid && await kv2.get(MHK.post(pid));
        if (!p) return deny(404, "No such middle");
        if (b.restore === true) delete p.removed;
        else p.removed = { by: user.email || user.id, at: nowIso, reason: clean(b.reason, 120) || null };
        await kv2.set(MHK.post(pid), p);
        await blaAudit(kv2, user, b.restore === true ? "Middling Hub: restore post" : "Middling Hub: remove post", `${p.subject}: over ${p.over.line} / under ${p.under.line}`);
        return json2(200, { ok: true, removed: p.removed || null });
      });
    }
    if (route === "mh/admin/config") {
      const cur = await mhCfg(kv2), next = { ...cur };
      if (b.open !== void 0) {
        if (b.open !== "auto" && b.open !== "top3") return deny(400, "open must be auto or top3");
        next.open = b.open;
      }
      if (b.boostCost !== void 0) {
        if (!(Number.isInteger(b.boostCost) && b.boostCost >= 0 && b.boostCost <= 10)) return deny(400, "Boost cost is a whole number from 0 to 10");
        next.boostCost = b.boostCost;
      }
      if (b.minSettled !== void 0) {
        if (!(Number.isInteger(b.minSettled) && b.minSettled >= 1 && b.minSettled <= 20)) return deny(400, "Results needed to rank is a whole number from 1 to 20");
        next.minSettled = b.minSettled;
      }
      next.updatedAt = nowIso;
      next.updatedBy = user.email || user.id;
      await kv2.set(MHK.cfg, next);
      await blaAudit(kv2, user, "Middling Hub settings", `posting ${next.open}, boost ${next.boostCost} BP, rank after ${next.minSettled} results`);
      return json2(200, next);
    }
    if (route === "mh/admin/bp") {
      const amount = num2(b.amount), reason = clean(b.reason, 120);
      if (!(Number.isInteger(amount) && amount !== 0 && Math.abs(amount) <= 100)) return deny(400, "Amount is a whole number from -100 to 100, not 0");
      if (reason.length < 3) return deny(400, "Give a reason, for the ledger");
      const mem = await mhMemberByEmail(kv2, b.email);
      if (!mem) return deny(404, "No member with that email");
      return blaLocked(MH_LOCK, async () => {
        const uow = mhUow(kv2), tx = await bpPost(uow, mem.id, amount, "adjust", nowIso, { ref: "adjust:" + bltId("A", nowMs), reason: "Admin: " + reason, by: user.email || user.id, what: "take that many" });
        await uow.commit();
        await blaAudit(kv2, user, "Boost Points adjusted", `${mem.email}: ${amount > 0 ? "+" : ""}${amount} (${reason})`);
        return json2(200, { ok: true, balance: tx.next });
      });
    }
    if (route === "mh/admin/week-run") return json2(200, { ran: await mhWeeklySoon(kv2, nowMs, true) });
    if (route === "mh/admin/settle-run") return json2(200, await mhSettleSoon(kv2, fetchJson, nowMs, true) || { settled: 0 });
    return deny(404, "Not found");
  } catch (e) {
    if (e instanceof BltErr) return deny(e.status, e.message);
    throw e;
  }
}
if (!process.env.BLA_BLT_NO_TIMER) {
  const t = setInterval(() => {
    const k = kv(), n = Date.now();
    mhSettleSoon(k, bltFetch, n, false);
    mhWeeklySoon(k, n, false);
  }, 3e5);
  if (t.unref) t.unref();
}
// COURT KINGZ Launch Pad achievements. Existing Rocket Ladder remains the sole source of level completion.
var LP_STATE_KEY = (uid) => "launchpad/" + uid;
var LP_LEVELS = [
  { name:"Starter", description:"Complete your first verified Ladder Challenge level.", badge:"🚀" },
  { name:"Ignition", description:"Build momentum with your second verified level.", badge:"🔥" },
  { name:"Blue Flame", description:"Reach the third stage of your Ladder Challenge journey.", badge:"💠" },
  { name:"Reinforced Hull", description:"Strengthen your run with a fourth completed level.", badge:"🛡️" },
  { name:"Twin Engines", description:"Unlock twin-engine flight at level five.", badge:"⚡" },
  { name:"Orbit", description:"Reach Orbit at level six and unlock the 5X eligible reward multiplier.", badge:"🪐" },
  { name:"Advanced Flight", description:"Push beyond Orbit with a seventh completed level.", badge:"🌌" },
  { name:"Hyperdrive", description:"Reach Hyperdrive at level eight.", badge:"💫" },
  { name:"Elite", description:"Enter the Elite tier at level nine.", badge:"👑" },
  { name:"Victory", description:"Complete all ten existing Ladder Challenge levels.", badge:"🏆" }
];
var LP_BP_PER_LEVEL = typeof MH_ROCKET_BP === "number" ? MH_ROCKET_BP : 5;
var LP_VICTORY_BONUS_C = 1000000; // 10,000 Coins, stored in hundredths.
function lpAchievementData(levels) {
  const done = Math.min(Array.isArray(levels) ? levels.length : 0, LP_LEVELS.length);
  return LP_LEVELS.map((meta, index) => {
    const levelNo = index + 1;
    const record = (levels || []).find((x) => Number(x.level) === levelNo) || null;
    return {
      level: levelNo, name: meta.name, description: meta.description, badge: meta.badge,
      status: record ? "completed" : levelNo === done + 1 ? "next" : "locked",
      achievedAt: record ? record.at || (record.slip && record.slip.date) || null : null,
      boostPoints: LP_BP_PER_LEVEL,
      boostPointsSource: "existing Ladder Challenge reward; do not post a second award"
    };
  });
}
// Only server-approved challenge/achievement reward amounts are eligible. Never pass a member-entered amount.
// Wager stakes, bet payouts, Coin slip settlements, Rocket Ladder's existing 5 BP award and leaderboard prizes are excluded.
function lpRewardPlan(baseAmount, rewardKind, levels) {
  const base = Number(baseAmount);
  if (!Number.isSafeInteger(base) || base < 0) return { error:"Reward base must be a non-negative server-calculated integer." };
  const eligible = rewardKind === "challenge" || rewardKind === "achievement";
  const orbit = Array.isArray(levels) && levels.length >= 5; // 5X unlocks at Twin Engines (level 5), Tiffany 9 Dec
  const multiplier = eligible && orbit ? 5 : 1;
  const total = base * multiplier;
  if (!Number.isSafeInteger(total)) return { error:"Boosted reward exceeds the safe integer limit." };
  return { base, rewardKind, eligible, orbitUnlocked:orbit, multiplier, total };
}
// COURT KINGZ Kelly + Pending Slips plug-in. Paste into server.mjs; do not import.
var PS_LOCK = "ps";
function psValidateMiddle(b, nowMs) {
  const sport = str(b.sport, 24) || "NBA", competition = str(b.competition, 48) || sport;
  const subject = clean(b.subject || b.matchup, 120), market = clean(b.market, 80);
  const readLeg = (x) => {
    if (!x || typeof x !== "object") return null;
    const line = num2(x.line), dec = num2(x.dec ?? x.odds);
    const book = clean(x.book || x.bookmaker, 48);
    if (line === null || line < 0 || !Number.isInteger(line * 2) || dec === null || dec <= 1 || dec > 50 || !book) return null;
    return { line, price: str(x.price, 16) || String(dec), dec, book };
  };
  const over = readLeg(b.over), under = readLeg(b.under);
  if (!subject || !over || !under) return { error: "Add a matchup, valid whole or half-point lines, decimal odds over 1.00, and both bookmakers." };
  if (under.line <= over.line) return { error: "The Under line must be higher than the Over line." };
  if (!Number.isInteger(over.line) && !Number.isInteger(under.line)) return { error: "At least one line must be a whole number for a valid middle." };
  let game = null;
  if (b.game && typeof b.game === "object") {
    const tipUTC = str(b.game.tipUTC, 40), label = clean(b.game.label, 100);
    const tip = Date.parse(tipUTC);
    if (!label || !Number.isFinite(tip)) return { error: "The linked game needs a valid label and tip-off time." };
    if (tip <= nowMs) return { error: "This game has already started." };
    game = { label, tipUTC: new Date(tip).toISOString() };
  }
  return { value: { sport, competition, subject, market, game, over, under } };
}
function psKellyPlan(slip, bankroll, outcomes, fraction) {
  const f = num2(fraction), br = num2(bankroll);
  if (br === null || br <= 0 || f === null || f <= 0 || f > 0.5) return { error: "Kelly is limited to 1/2, with 1/4 as the default." };
  if (!Array.isArray(outcomes) || outcomes.length !== 4) return { error: "Enter all four joint middle outcome probabilities to estimate Kelly." };
  const ps = outcomes.map(num2);
  if (ps.some((x) => x === null || x < 0 || x > 1) || Math.abs(ps.reduce((a,b)=>a+b,0)-1) > 0.001) return { error: "Joint outcome probabilities must be between 0 and 1 and add to 100%." };
  const o = slip.over.dec, u = slip.under.dec;
  // Outcome order: both win, Over only, Under only, neither. Stakes are equal on both legs.
  const netPerDollar = [o + u - 2, o - 2, u - 2, -2];
  let best = 0, bestGrowth = 0;
  for (let n=1;n<=1000;n++) {
    const exposure=n/1000, side=exposure/2;
    let growth=0, valid=true;
    for(let i=0;i<4;i++){ const wealth=1+side*netPerDollar[i]; if(wealth<=0){valid=false;break;} growth+=ps[i]*Math.log(wealth); }
    if(valid && growth>bestGrowth){bestGrowth=growth;best=exposure;}
  }
  if (best <= 0 || bestGrowth <= 1e-10) return { error: "The supplied joint probabilities show no positive Kelly edge. Use Standard Unit sizing." };
  const exposure=best*f, each=br*exposure/2;
  return { fullKellyExposure: best, selectedExposure: exposure, stakePerSide: Math.round(each*100)/100, totalStake: Math.round(each*200)/100, fraction:f, method:"joint-outcome fractional Kelly estimate" };
}
async function psRoute(req, route, m, user, admin, kv2, deps, now, url) {
  const uid=user.id, nowMs=now ? now.getTime() : Date.now(), nowIso=new Date(nowMs).toISOString();
  try {
    if (route === "ps/pending") {
      if(m!=="GET") return deny(405,"GET only");
      const list=await kv2.get(PSK(uid)) ?? [];
      return json2(200,{pending:list.filter(x=>x.status==="pending").reverse(),approved:list.filter(x=>x.status==="approved").reverse()});
    }
    if(m!=="POST") return deny(405,"POST only");
    const b=await body(req);
    if(route==="ps/add") {
      const v=psValidateMiddle(b,nowMs); if(v.error) return deny(400,v.error);
      if(!blaRateOk("psadd:"+uid,12,36e5,nowMs)) return deny(429,"Too many slips added. Try again later.");
      return blaLocked("ps:"+uid,async()=>{
        const list=await kv2.get(PSK(uid)) ?? [];
        const dup=list.some(x=>x.status==="pending" && x.from==="Middle Calculator" && x.subject===v.value.subject && x.over.line===v.value.over.line && x.under.line===v.value.under.line && x.over.dec===v.value.over.dec && x.under.dec===v.value.under.dec);
        if(dup) return deny(409,"That middle is already in your Pending slips.");
        const slip={id:bltId("P",nowMs),postId:null,from:"Middle Calculator",createdAt:nowIso,status:"pending",...v.value,stakePerSide:null};
        list.push(slip); await kv2.set(PSK(uid),list.slice(-100));
        return json2(201,{ok:true,slip});
      });
    }
    if(route==="ps/edit" || route==="ps/revise") {
      const id=str(b.id,40), v=psValidateMiddle(b,nowMs);
      if(v.error) return deny(400,v.error);
      return blaLocked("ps:"+uid,async()=>{
        const list=await kv2.get(PSK(uid)) ?? [], original=list.find(x=>x.id===id);
        if(!original || !["pending","approved"].includes(original.status)) return deny(404,"That slip is no longer available.");
        if(original.game && Date.parse(original.game.tipUTC)<=nowMs) return deny(409,"This slip is locked because the game has started.");
        if(route==="ps/edit" && original.status!=="pending") return deny(409,"Approved slips cannot be edited; create a fresh revision.");
        if(route==="ps/revise" && original.status!=="approved") return deny(409,"Only an approved slip can be revised.");
        const snapshot={...original};
        const history=[...(original.history||[]),{at:nowIso,action:route==="ps/revise"?"revision-created":"pending-edited",snapshot}].slice(-50);
        if(route==="ps/edit") {
          Object.assign(original,v.value,{history,updatedAt:nowIso});
          await kv2.set(PSK(uid),list);
          return json2(200,{ok:true,slip:original});
        }
        const revised={...v.value,id:bltId("P",nowMs),postId:original.postId,from:original.from,createdAt:nowIso,status:"pending",stakePerSide:null,revisionOf:original.id,version:(original.version||1)+1,history};
        list.push(revised); await kv2.set(PSK(uid),list.slice(-100));
        await blaAudit(kv2,user,"Pending slip revision created",original.id+" -> "+revised.id);
        return json2(201,{ok:true,slip:revised});
      });
    }
    if(route==="ps/approve") {
      const id=str(b.id,40), sizing=str(b.sizing,12);
      if(!id || !["unit","kelly"].includes(sizing)) return deny(400,"Choose a pending slip and a valid sizing method.");
      if (sizing === "kelly") return deny(403, "Kelly is currently disabled: no verified, defensible probability source is configured. Use Standard Unit sizing.");
      return blaLocked("ps:"+uid,async()=>{
        const list=await kv2.get(PSK(uid)) ?? [], slip=list.find(x=>x.id===id);
        if(!slip || slip.status!=="pending") return deny(404,"That pending slip is no longer available.");
        if(slip.game && Date.parse(slip.game.tipUTC)<=nowMs) return deny(409,"This slip is locked because the game has started.");
        const member=await memberOf(kv2,user,now), view=sizingView(member);
        let stakes;
        if(sizing==="unit") {
          const units=num2(b.units ?? 1), unit=num2(view.unit);
          if(units===null || units<=0 || units>10 || unit===null || unit<=0) return deny(400,"Your saved Standard Unit or unit count is invalid.");
          const each=Math.round(unit*units*100)/100, total=Math.round(each*200)/100;
          if(total>view.available) return deny(400,"That Standard Unit stake exceeds your available bankroll.");
          stakes={over:each,under:each,total,method:"unit",units,unit,bankrollSnapshot:view.available};
        } else {
          const bankroll=num2(view.available), fraction=num2(b.fraction ?? 0.25);
          const plan=psKellyPlan(slip,bankroll,b.outcomes,fraction);
          if(plan.error) return deny(400,plan.error);
          if(plan.totalStake>view.available) return deny(400,"The Kelly estimate exceeds your available bankroll.");
          stakes={over:plan.stakePerSide,under:plan.stakePerSide,total:plan.totalStake,method:"kelly",...plan,bankrollSnapshot:bankroll,outcomes:b.outcomes};
        }
        slip.status="approved"; slip.approvedAt=nowIso; slip.approval={...stakes,by:uid};
        await kv2.set(PSK(uid),list);
        await blaAudit(kv2,user,"Pending middle approved",`${slip.subject}; ${sizing}; total ${stakes.total}`);
        return json2(200,{ok:true,slip});
      });
    }
    if(route==="ps/remove") {
      const id=str(b.id,40);
      return blaLocked("ps:"+uid,async()=>{
        const list=await kv2.get(PSK(uid)) ?? [], slip=list.find(x=>x.id===id && x.status==="pending");
        if(!slip) return deny(404,"That pending slip is no longer available.");
        slip.status="removed"; slip.removedAt=nowIso; await kv2.set(PSK(uid),list);
        return json2(200,{ok:true});
      });
    }
    return deny(404,"Unknown Pending Slips route.");
  } catch(e) {
    console.error("ps route:",e&&e.message);
    return deny(500,"Pending Slips could not be saved. No bet was placed.");
  }
}
async function lpRoute(req, route, m, user, admin, kv2, deps, now, url) {
  const uid = user.id, nowMs = now ? now.getTime() : Date.now(), nowIso = new Date(nowMs).toISOString();
  try {
    const levels = blaRocketLevelsOf(await kv2.get(K.rocket(uid)));
    const state = await kv2.get(LP_STATE_KEY(uid)) || {};
    if (route === "lp") {
      if (m !== "GET") return deny(405,"GET only");
      const done = Math.min(levels.length, LP_LEVELS.length);
      const rewardPreview = lpRewardPlan(10,"challenge",levels);
      return json2(200,{
        achievements:lpAchievementData(levels), done, total:LP_LEVELS.length, progressPct:Math.round(done/LP_LEVELS.length*100),
        orbitUnlocked:levels.length>=5, rewardMultiplier:levels.length>=5?5:1, rewardPreview,
        victoryComplete:done>=LP_LEVELS.length, victoryClass50OptIn:!!state.victoryClass50OptInAt,
        victoryClass50OptInAt:state.victoryClass50OptInAt||null, victoryClaimedAt:state.victoryClaimedAt||null,
        victoryBonusCoins:10000, bonusEligible:done>=LP_LEVELS.length&&!!state.victoryClass50OptInAt&&!state.victoryClaimedAt
      });
    }
    if (m !== "POST") return deny(405,"POST only");
    if (route === "lp/opt-in" || route === "lp/claim-victory") return deny(410, "Victory is paid through the Member Ladder Challenge: a 50-Coin entry, paid out at Tiffany_AI's odds.");
    if (route === "lp/opt-in") {
      const b = await body(req);
      if (b.confirm !== true) return deny(400,"Confirm the virtual $50 classification opt-in.");
      return blaLocked("lp:"+uid,async()=>{
        const current = await kv2.get(LP_STATE_KEY(uid)) || {};
        if (current.victoryClass50OptInAt) return json2(200,{ok:true,alreadyOptedIn:true});
        current.victoryClass50OptInAt = nowIso;
        await kv2.set(LP_STATE_KEY(uid),current);
        await blaAudit(kv2,user,"Launch Pad virtual $50 classification opt-in","No payment, deposit, stake or Coin deduction.");
        return json2(200,{ok:true,alreadyOptedIn:false});
      });
    }
    if (route === "lp/claim-victory") {
      return blaLocked("lp:"+uid,async()=>{
        const current = await kv2.get(LP_STATE_KEY(uid)) || {};
        const currentLevels = blaRocketLevelsOf(await kv2.get(K.rocket(uid)));
        if (currentLevels.length < LP_LEVELS.length) return deny(409,"Complete all ten Ladder Challenge levels before claiming Victory.");
        if (!current.victoryClass50OptInAt) return deny(409,"Opt in to the virtual $50 classification first. No payment is required.");
        if (current.victoryClaimedAt) return deny(409,"The Victory bonus has already been claimed.");
        const cfg = await bltCfg(kv2);
        if (!cfg.enabled) return deny(409,"Coins are not open yet. No bonus was issued.");
        const uow = bltUow(kv2);
        if (!await uow.get(BK.acct(uid))) return deny(409,"Open your Coins account before claiming the virtual Victory bonus.");
        await bltPost(uow,uid,"promo",LP_VICTORY_BONUS_C,nowIso,{
          ref:"launchpad:victory:"+uid,
          audit:{by:"system",reason:"Victory achievement — 10,000 virtual Coins; no cash value"}
        });
        current.victoryClaimedAt = nowIso;
        uow.put(LP_STATE_KEY(uid),current);
        await uow.commit();
        await blaAudit(kv2,user,"Launch Pad Victory bonus claimed","10,000 virtual Coins; no cash value.");
        return json2(200,{ok:true,coins:10000,claimedAt:nowIso});
      });
    }
    return deny(404,"Unknown Launch Pad route.");
  } catch(e) {
    console.error("launch pad:",e&&e.message);
    return deny(500,"Launch Pad could not complete that request. No real-money action was taken.");
  }
}

// COURT KINGZ Boost Points leaderboard and Top-3 prop room.
var LB_FEATURED_KEY = "lb/featured";
var LB_RANK_TYPES = new Set(["rocket","weekly","challenge","achievement","competition","participation"]);
var LB_TOP3 = ["KING OF THE COURT","ELITE CHALLENGER","COURT CONTENDER"];
function lbMelDate(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(d.getTime())) return null;
  const p = new Intl.DateTimeFormat("en-CA",{timeZone:"Australia/Melbourne",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);
  const get = k => p.find(x=>x.type===k)?.value;
  return get("year")+"-"+get("month")+"-"+get("day");
}
function lbAddDays(day,n) {
  const d = new Date(day+"T00:00:00.000Z");
  d.setUTCDate(d.getUTCDate()+n);
  return d.toISOString().slice(0,10);
}
function lbWeekStart(day) {
  const d = new Date(day+"T00:00:00.000Z");
  const mondayOffset = (d.getUTCDay()+6)%7;
  return lbAddDays(day,-mondayOffset);
}
function lbCurrentKey(period,today) {
  const y=Number(today.slice(0,4)),m=Number(today.slice(5,7));
  if(period==="day")return today;
  if(period==="week")return lbWeekStart(today);
  if(period==="month")return today.slice(0,7);
  return String(m>=10?y:y-1);
}
function lbPeriodInfo(period,nowMs,requestedKey) {
  if(!["day","week","month","season"].includes(period))period="season";
  const today=lbMelDate(nowMs);
  let key=requestedKey||lbCurrentKey(period,today);
  if(key==="previous"){
    const cur=lbCurrentKey(period,today);
    if(period==="day")key=lbAddDays(cur,-1);
    else if(period==="week")key=lbAddDays(cur,-7);
    else if(period==="month"){
      const d=new Date(cur+"-01T00:00:00.000Z");d.setUTCDate(0);key=d.toISOString().slice(0,7);
    }else key=String(Number(cur)-1);
  }
  let startDate,endDate,label;
  if(period==="day"&&/^\d{4}-\d{2}-\d{2}$/.test(key)&&lbAddDays(key,0)===key){startDate=key;endDate=lbAddDays(key,1);label=key;}
  else if(period==="week"&&/^\d{4}-\d{2}-\d{2}$/.test(key)&&lbWeekStart(key)===key){startDate=key;endDate=lbAddDays(key,7);label="Week of "+key;}
  else if(period==="month"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(key)){startDate=key+"-01";const d=new Date(startDate+"T00:00:00.000Z");d.setUTCMonth(d.getUTCMonth()+1);endDate=d.toISOString().slice(0,10);label=key;}
  else if(period==="season"&&/^\d{4}$/.test(key)){startDate=key+"-10-01";endDate=String(Number(key)+1)+"-10-01";label=key+"/"+String(Number(key)+1).slice(-2)+" NBA season";}
  else return null;
  return {period,key,startDate,endDate,label,closed:endDate<=today};
}
function lbInPeriod(at,info) {
  const day=lbMelDate(at);
  return !!day&&day>=info.startDate&&day<info.endDate;
}
function lbSelectionKey(x) {
  return JSON.stringify([x.key,x.market,x.side,x.lineNum,x.game||""]);
}
function lbProposalStoreKey(info,game) {
  return "lb/proposals/"+info.period+"/"+info.key+"/"+encodeURIComponent(game);
}
function lbGameOptions(listed,markets) {
  const set=new Set();
  for(const x of listed||[])if(x.game)set.add(String(x.game));
  for(const x of markets||[])if(x.game)set.add(String(x.game));
  return [...set].sort((a,b)=>a.localeCompare(b));
}
async function lbBuild(kv2,info) {
  const uids=await kv2.get(BPK.members)||[], rows=[];
  for(const uid of uids){
    const acct=await kv2.get(BPK.acct(uid));
    if(!acct)continue;
    let earned=0,lifetime=0;
    for(const mo of acct.months||[]){
      const txs=await kv2.get(BPK.tx(uid,mo))||[];
      for(const tx of txs){
        if(!(tx.amount>0)||!LB_RANK_TYPES.has(tx.type))continue;
        lifetime+=tx.amount;
        if(lbInPeriod(tx.at,info))earned+=tx.amount;
      }
    }
    if(earned<=0)continue;
    const ident=await ckIdentity(kv2, uid);
    const username=ident.displayName||"Member";
    const initials=String(username).replace(/^@/,"").slice(0,2).toUpperCase()||"CK";
    const slips=await kv2.get(BK.slips(uid))||[];
    const settled=slips.filter(x=>(x.status==="won"||x.status==="lost")&&x.settledAt).sort((a,b)=>Date.parse(b.settledAt)-Date.parse(a.settledAt));
    const wins=settled.filter(x=>x.status==="won").length, losses=settled.filter(x=>x.status==="lost").length;
    let streak="";
    if(settled.length){const state=settled[0].status;let n=0;for(const x of settled){if(x.status!==state)break;n++;}streak=(state==="won"?"W":"L")+n;}
    rows.push({uid,username,initials,avatar:ident.avatar,points:earned,lifetimePoints:lifetime,winPct:wins+losses?Math.round(wins/(wins+losses)*1000)/10:null,streak,settledBets:wins+losses});
  }
  rows.sort((a,b)=>b.points-a.points||b.lifetimePoints-a.lifetimePoints||a.username.localeCompare(b.username)||a.uid.localeCompare(b.uid));
  return rows.map((r,i)=>({...r,rank:i+1,award:i<3?LB_TOP3[i]:null}));
}
async function lbRoute(req,route,m,user,admin,kv2,deps,now,url) {
  const nowMs=now?now.getTime():Date.now();
  if(route==="lb"){
    if(m!=="GET")return deny(405,"GET only");
    const period=url.searchParams.get("period")||"season", requestedKey=url.searchParams.get("key")||undefined;
    const info=lbPeriodInfo(period,nowMs,requestedKey);
    if(!info)return deny(400,"Invalid leaderboard period or period key.");
    const rows=await lbBuild(kv2,info), top3=rows.slice(0,3);
    const publicRows=rows.map(({uid,...row})=>row);
    const featured=await kv2.get(LB_FEATURED_KEY)||null;
    const listed=bltListed(await kv2.get(K.research)||[]);
    const markets=await kv2.get(BK.markets)||[];
    const availableGames=lbGameOptions(listed,markets);
    const selections=featured?listed.filter(x=>x.game===featured.game).map(x=>({...x,selectionKey:lbSelectionKey(x)})):[];
    const tiffanyMarkets=featured?markets.filter(x=>x.status==="open"&&x.game===featured.game).map(x=>({id:x.id,player:x.player,market:x.market,side:x.side,lineNum:x.lineNum,odds:x.odds,source:x.source,tipUTC:x.tipUTC,game:x.game})).slice(0,100):[];
    const stored=featured?await kv2.get(lbProposalStoreKey(info,featured.game))||[]:[];
    const names=await blaNames(kv2,stored.map(x=>x.uid));
    const proposals=stored.map(x=>({id:x.id,member:names(x.uid),selection:x.selection,createdAt:x.createdAt}));
    const canPropose=info.closed&&!!featured&&top3.some(x=>x.uid===user.id);
    return json2(200,{period:info.period,periodKey:info.key,periodLabel:info.label,periodStart:info.startDate,periodEnd:info.endDate,closed:info.closed,rows:publicRows,top3:publicRows.slice(0,3),featuredGame:featured,availableGames,availableSelections:selections,tiffanyMarkets,proposals,canPropose,admin:!!admin,rankingBasis:"positive Boost Points earned in the selected period; Coins are never used"});
  }
  if(m!=="POST")return deny(405,"POST only");
  if(route==="lb/featured"){
    if(!admin)return deny(403,"Admins only");
    const b=await body(req),listed=bltListed(await kv2.get(K.research)||[]),markets=await kv2.get(BK.markets)||[];
    if(b.clear===true){await kv2.set(LB_FEATURED_KEY,null);await blaAudit(kv2,user,"Leaderboard featured game cleared","");return json2(200,{ok:true,featuredGame:null});}
    const game=typeof b.game==="string"?b.game.trim():"";
    if(!game||!lbGameOptions(listed,markets).includes(game))return deny(400,"Choose a game that has currently listed selections or open Tiffany_AI markets.");
    const featured={game,updatedAt:now.toISOString(),by:user.email||user.id};
    await kv2.set(LB_FEATURED_KEY,featured);
    await blaAudit(kv2,user,"Leaderboard featured game set",game);
    return json2(200,{ok:true,featuredGame:featured});
  }
  if(route==="lb/propose"){
    const b=await body(req),period=String(b.period||"season"),info=lbPeriodInfo(period,nowMs,b.key||undefined);
    if(!info)return deny(400,"Invalid leaderboard period or period key.");
    if(!info.closed)return deny(409,"Top-three prop privileges unlock after the selected ranking period closes in Melbourne time.");
    const rows=await lbBuild(kv2,info),top3=rows.slice(0,3);
    if(!top3.some(x=>x.uid===user.id))return deny(403,"Only the selected period's top three can submit a featured-game prop.");
    const featured=await kv2.get(LB_FEATURED_KEY);
    if(!featured||!featured.game)return deny(409,"No featured game has been selected by an admin yet.");
    const listed=bltListed(await kv2.get(K.research)||[]);
    const selectionKey=typeof b.selectionKey==="string"?b.selectionKey:"";
    const selection=listed.find(x=>x.game===featured.game&&lbSelectionKey(x)===selectionKey);
    if(!selection)return deny(400,"Choose a prop that is currently listed in Today's Props or AI Watching for the featured game.");
    const key=lbProposalStoreKey(info,featured.game);
    return blaLocked(key,async()=>{
      const proposals=await kv2.get(key)||[];
      if(proposals.some(x=>x.uid===user.id))return deny(409,"You have already submitted a prop for this period and featured game.");
      const proposal={id:bltId("LP",nowMs),uid:user.id,period:info.period,periodKey:info.key,game:featured.game,selection:{player:selection.key,market:selection.market,side:selection.side,lineNum:selection.lineNum,odds:selection.odds,game:selection.game},createdAt:now.toISOString()};
      proposals.push(proposal);
      await kv2.set(key,proposals);
      await blaAudit(kv2,user,"Top-three featured prop submitted",info.period+" "+info.key+": "+selection.key+" "+selection.side+" "+selection.lineNum+" "+selection.market+" ("+featured.game+")");
      return json2(200,{ok:true,proposal:{id:proposal.id,selection:proposal.selection,createdAt:proposal.createdAt}});
    });
  }
  return deny(404,"Unknown leaderboard route.");
}

var CK_PUBLIC_LADDER_DAYS = [
  { day: 1, result: "WON" },
  { day: 2, result: "WON" },
  { day: 3, result: "WON", statResult: "HIT" },
  { day: 4, result: "WON", statResult: "HIT" },
  { day: 5, result: "PENDING" }
];
function ckPublicApiRoute(route) {
  return route === "home" || route === "public/challenge" || route === "public/leaderboards" || route === "public/signal-records" || route === "public/follow-card" || route === "ladder/official" || route === "bot-hub" || route === "forum" || route === "forum/thread" || route === "live-chat" || route === "profile" || route === "court-kings/slate" || route === "court-kings/player-stats" || route === "court-kings/scorecard" || route === "court-kings/headshot" || route === "court-kings/list";
}
// Playbook Today may read the public guest scorecard from the browser. Member answers stay same-origin only.
var CK_GUEST_SCORECARD_CORS_ORIGINS = new Set([
  "https://playbook-today.webflow.io",
  "https://playbooktoday.app",
  "https://www.playbooktoday.app"
]);
function ckGuestScorecardCorsOrigin(req) {
  const origin = normalizeOrigin(req?.headers?.get?.("origin"));
  return CK_GUEST_SCORECARD_CORS_ORIGINS.has(origin) ? origin : "";
}
function ckMarkGuestScorecardCorsVary(req, response) {
  if (!req?.headers?.get?.("origin")) return response;
  const vary = response.headers.get("vary");
  if (!vary) response.headers.set("Vary", "Origin");
  else if (!/(?:^|,)\s*Origin\s*(?:,|$)/i.test(vary)) response.headers.set("Vary", vary + ", Origin");
  return response;
}
function ckApplyGuestScorecardCors(req, response) {
  ckMarkGuestScorecardCorsVary(req, response);
  const origin = ckGuestScorecardCorsOrigin(req);
  if (origin) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    if (response.headers.has("etag")) response.headers.set("Access-Control-Expose-Headers", "ETag");
  }
  return response;
}
const ckPlaybookJsonBody = (shared, req, cacheControl = "public, max-age=20, stale-while-revalidate=100") => {
  const headers = { "cache-control": cacheControl, etag: shared.name };
  if (hasList(req?.headers?.get?.("if-none-match"), shared.name)) return new Response(null, { status: 304, headers });
  const answer = new Response(shared.bytes, { status: 200, headers: { "content-type": "application/json", ...headers } });
  ckSharedAnswers.set(answer, shared);
  return answer;
};
let ckPlaybookIndexShared = null;
async function ckPlaybookPublicSlate(kv2) {
  const svc = await getCkSlateService();
  return ckSharedSlate("public", async (again) => {
    const safe = ckPublicSlate(await svc.buildSlate({ kv: kv2, testerCards: [], forceRefresh: false }));
    if (!safe.props.length || (await svc.getExternalSlate(Date.now())).analytics?.weak) again();
    await breathe();
    return weeklyDraft() ? standardSlateInParts(safe, [], breathe) : safe;
  }).then((shared) => JSON.parse(Buffer.from(shared.bytes).toString("utf8")));
}
async function handlePlaybookNba(req, kv2, url) {
  const route = url.pathname.replace(/^\/(\.netlify\/functions\/api|api)\/?/, "").replace(/\/+$/, "");
  const mod = await import("./site/court-kings/playbook-nba.mjs");
  if (route === "playbook/nba") {
    ckPlaybookIndexShared ??= namedList(mod.PLAYBOOK_NBA_INDEX);
    return ckPlaybookJsonBody(ckPlaybookIndexShared, req, "public, max-age=60, stale-while-revalidate=300");
  }
  if (route === "playbook/nba/portraits") return ckServeHeadshot(url.searchParams.get("id"));
  if (route === "playbook/nba/players") {
    const wantedId = (url.searchParams.get("id") || "").trim();
    const buildAllPlayers = async () => {
      const { getPlayerStats } = await import("./site/court-kings/nba-stats-server.mjs");
      const stats = await getPlayerStats(kv2);
      let espnPlayerIds = {};
      try {
        espnPlayerIds = (await ckPlaybookPublicSlate(kv2))?.espnPlayerIds || {};
      } catch {
        espnPlayerIds = {};
      }
      return mod.projectPlaybookPlayers(stats, { espnPlayerIds });
    };
    if (!wantedId) {
      const shared = await ckSharedSlate("playbook-players", async () => buildAllPlayers());
      return ckPlaybookJsonBody(shared, req);
    }
    const { getPlayerStats } = await import("./site/court-kings/nba-stats-server.mjs");
    const stats = await getPlayerStats(kv2);
    let espnPlayerIds = {};
    try {
      espnPlayerIds = (await ckPlaybookPublicSlate(kv2))?.espnPlayerIds || {};
    } catch {
      espnPlayerIds = {};
    }
    const body = mod.projectPlaybookPlayers(stats, { espnPlayerIds, id: wantedId });
    if (!body.players.length) return deny(404, "Player not found");
    return ckPlaybookJsonBody(namedList(body), req);
  }
  if (route === "playbook/nba/props") {
    const shared = await ckSharedSlate("playbook-props", async (again) => {
      const { getPlayerStats } = await import("./site/court-kings/nba-stats-server.mjs");
      const [slate, stats] = await Promise.all([
        ckPlaybookPublicSlate(kv2),
        getPlayerStats(kv2).catch(() => null),
      ]);
      const projected = mod.projectPlaybookProps(slate, { playerStats: stats });
      if (!projected.props.length) again();
      return projected;
    });
    return ckPlaybookJsonBody(shared, req);
  }
  if (route === "playbook/nba/pairs") {
    const bankroll = Number(url.searchParams.get("bankroll") || 0);
    const exposureFraction = Number(url.searchParams.get("exposure") || 0.2);
    const milestoneEtaDays = Number(url.searchParams.get("etaDays") || 14);
    const { getPlayerStats } = await import("./site/court-kings/nba-stats-server.mjs");
    const [slate, stats] = await Promise.all([
      ckPlaybookPublicSlate(kv2),
      getPlayerStats(kv2).catch(() => null),
    ]);
    const projected = mod.projectPlaybookProps(slate, { playerStats: stats });
    const decision = mod.selectDisjointPlaybookPair(projected.props, {
      bankroll: Number.isFinite(bankroll) ? bankroll : 0,
      exposureFraction: Number.isFinite(exposureFraction) ? exposureFraction : 0.2,
      milestoneEtaDays: Number.isFinite(milestoneEtaDays) ? milestoneEtaDays : 14,
    });
    return ckPlaybookJsonBody(namedList(decision), req);
  }
  return deny(404, "Unknown Playbook NBA route.");
}
function ckGuestScorecardCorsPreflight(req) {
  const headers = { "cache-control": "no-store" };
  if (req.headers.get("origin")) headers.vary = "Origin";
  const origin = ckGuestScorecardCorsOrigin(req);
  const method = String(req.headers.get("access-control-request-method") || "GET").toUpperCase();
  if (origin && method === "GET") {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "GET, OPTIONS";
    if (req.headers.get("access-control-request-headers")) headers["access-control-allow-headers"] = "Accept, Content-Type, If-None-Match";
  }
  return new Response(null, { status: 204, headers });
}
function ckAiWatchingSource(value) {
  return /AI Watching/i.test(String(value || ""));
}
async function weeklyPremium(user,now,scope) {
  if (!weeklyDraft()) return true;
  if (user.roles?.includes('admin')) return true;
  const account=ckUsers.get(String(user.id).replace(CK_ACCOUNT_PREFIX,""));
  if (!account || ckTrialUnverified(account) || ckMembershipLapsed(account)) return false;
  const email=ckNormEmail(account.email);
  const emailKey=ckTrialEmailKey(email);
  const plan=process.env.CK_WEEKLY_PLAN_ID?.trim();
  let proof=null;
  if (plan && emailKey) {
    const [emailProof, emailBind] = await Promise.all([
      kv().get("weekly/proof/"+emailKey),
      kv().get("weekly/email-bind/"+emailKey)
    ]);
    if (account.whopUserId && emailBind?.whopUserId && account.whopUserId !== emailBind.whopUserId) return false;
    const boundUserId = String(account.whopUserId || emailBind?.whopUserId || "").trim();
    const userProof = boundUserId ? await kv().get("weekly/proof-user/"+boundUserId) : null;
    proof = selectLatestWeeklyProof({ emailProof, userProof, boundWhopUserId: boundUserId });
  }
  // Existing provider plans and verified grandfathered trials retain access; never
  // promote a generic member, ordinary signup, delinquent or unknown status.
  const stored=ckPaidMemberMap()[email];
  const legacy=ckTrialActive(account) || ckTestPaidEmail(email) ||
    Boolean(stored?.active && (stored.status ? ckGamePaidRow(stored.status,stored.planId) : await ckPaidForGame(account)));
  const active=premiumAccess({legacy,proof,plan,now:Number(now)});
  if (scope && active) {
    const trial=Number(ckTrialMap()[emailKey]?.endsAt);
    const expiry=legacy ? trial : proof?.until;
    if (expiry>Number(now)) scope.accessRemainingMs=expiry-Number(now);
  }
  return active;
}
function ckPublicSlate(slate) {
  const props = Array.isArray(slate && slate.props) ? slate.props.filter((row) => !ckAiWatchingSource(row && row.source) && !/tiffany/i.test(`${row?.source || ""} ${row?.bookmaker || ""}`))
    .map((row) => ({ ...row, coinEligible: false })) : [];
  const counts = slate && slate.counts && typeof slate.counts === "object" ? { ...slate.counts, totalProps: props.length, coinEligibleProps: 0 } : { totalProps: props.length };
  return { ...slate, props, counts, public: true };
}
function ckOfficialLadderLevel() {
  let done = 0;
  for (const day of CK_PUBLIC_LADDER_DAYS) {
    if (day.result === "WON" || day.statResult === "HIT") done += 1;
    else break;
  }
  const total = 10;
  const complete = done >= total;
  return { done, total, level: complete ? total : Math.min(total, done + 1), complete };
}
var ckOfficialLadderMod = null;
async function ckLoadOfficialLadder() {
  ckOfficialLadderMod ??= await import("./site/ladder-official.mjs");
  return ckOfficialLadderMod;
}
async function ckTargetLadderLevel(kv2, target) {
  if (target === "tiffany_ai") {
    const official = await ckOfficialLadderState(kv2);
    return Math.max(1, Math.min(10, Number(official.level) || 1));
  }
  const run = await kv2.get(ckGameKey(target));
  if (run && !run.finished) return Math.max(1, Math.min(10, Number(run.level) || 1));
  const personal = await kv2.get("ladder/personal/" + target) || {};
  return Math.max(1, Math.min(10, Number(personal.level) || 1));
}
function ckPickHistoryCard(pick) {
  const legs = Array.isArray(pick.legs) && pick.legs.length
    ? pick.legs.map((leg) => ({ player: leg.player, market: leg.market, line: leg.line, game: leg.game || pick.game || "" }))
    : [{ player: pick.player, market: pick.market, line: pick.line, game: pick.game || "" }];
  return {
    day: null,
    date: pick.settledAt || pick.createdAt || null,
    game: pick.game || null,
    result: pick.result || "PENDING",
    outcome: pick.result === "WON" || pick.result === "HIT" ? "HIT" : (pick.result || "PENDING"),
    odds: Number.isFinite(Number(pick.odds)) ? Number(pick.odds) : null,
    stakeAud: null,
    units: pick.units || null,
    note: pick.kind === "parlay" ? "Two-leg altered-lines parlay" : "Single unit bet",
    legs,
    labels: legs.map((leg) => [leg.player, leg.line, leg.market].filter(Boolean).join(" ")),
    source: "member",
  };
}
async function ckMemberBetHistory(kv2, id) {
  const personal = await kv2.get("ladder/personal/" + id) || {};
  const history = Array.isArray(personal.history) ? personal.history : [];
  const ladderBets = history
    .filter((row) => row && row.action === "record")
    .map((row, i) => ({
      day: i + 1,
      date: row.at || null,
      game: null,
      result: row.result || "PENDING",
      outcome: row.result === "WON" || row.result === "HIT" ? "HIT" : (row.result || "PENDING"),
      odds: row.odds || null,
      stakeAud: row.stake || null,
      returnAud: row.balance || null,
      note: "Personal Ladder Challenge result",
      legs: Array.isArray(personal.picks) ? personal.picks : [],
      labels: [],
      source: "member-ladder",
    }));
  const propPicks = await ckProPicks(kv2, id);
  const unitBets = propPicks
    .filter((pick) => pick && (pick.result === "WON" || pick.result === "LOST" || pick.result === "VOID"))
    .map(ckPickHistoryCard);
  return { ladderBets, unitBets, resultedBets: [...ladderBets, ...unitBets], personal };
}
async function ckBuildPublicLeaderboards(kv2, { guestReadOnly = false } = {}) {
  const { ladderStrike, weeksUp } = await import("./site/leaderboard-rank.mjs");
  const ids = new Set(await kv2.get(K.members) ?? []);
  for (const raw of ckUsers.keys()) ids.add(CK_ACCOUNT_PREFIX + raw);
  const progress = [];
  const ladder = [];
  const ladderLeaders = [];
  const activeClimbers = [];
  const allTimeFinishers = [];
  for (const id of ids) {
    const ident = await ckIdentity(kv2, id);
    if (/@/.test(ident.displayName || "")) ident.displayName = "Member"; // never an email address on a public board
    // Board rules (owner, 25 Dec 2026): the admin is never ranked, and a member needs at least one hit to be listed.
    const acctUser = ckUserFromPublicId(id), staff = ckUserIsAdmin(acctUser, ckAccountFromPublic({ id })) || String(ident.displayName).toLowerCase().replace(/[^a-z]/g, "") === "courtkingz";
    const member = await kv2.get(K.member(id));
    const rec = recordOf(member && member.entries || []);
    const start = member && member.settings && member.settings.startBankroll || 500;
    const unitPct = member && member.settings && member.settings.unitPct || 0.02;
    const unit = Math.max(1, start * unitPct);
    const propPicks = await ckProPicks(kv2, id);
    let units = 0;
    let won = 0;
    let lost = 0;
    for (const pick of propPicks) {
      if (pick.result === "WON") {
        won += 1;
        units += (pick.units || 0) * Math.max(0, (pick.odds || 1.91) - 1);
      } else if (pick.result === "LOST") {
        lost += 1;
        units -= pick.units || 0;
      }
    }
    if (!propPicks.length) units = rec.pnl != null ? rec.pnl / unit : 0;
    const settled = propPicks.length ? propPicks.filter((x) => x.result === "WON" || x.result === "LOST").map((x) => ({ at: x.settledAt, net: (x.units || 0) * (x.result === "WON" ? Math.max(0, (x.odds || 1.91) - 1) : -1) })) : (member && member.entries || []).filter((e) => e.result === "WON" || e.result === "LOST").map((e) => ({ at: e.settledAt, net: Number(e.pnl) }));
    const weekStreak = weeksUp(settled, (ms) => bltPeriodStart("week", ms), Date.now());
    const decided = won + lost;
    const strike = decided ? Math.round((won / decided) * 1000) / 10 : rec.strike;
    const bankroll = start + units * unit;
    const personal = await kv2.get("ladder/personal/" + id) || {};
    const copy = await kv2.get("ladder/copy/" + id) || {};
    const started = ckStakePctOf(personal.stakePct) === 1 || ckStakePctOf(personal.stakePct) === 2 || !!ckStartCoinsOf(personal.startCoins);
    const memberLevel = started ? Math.max(1, Math.min(10, Number(personal.level) || 1)) : 1;
    const names = ["Rookie", "Prospect", "Rising Star", "Starter", "Sixth Man", "All-Star", "Franchise", "Superstar", "MVP", "Legend"];
    const gameRun = await kv2.get(ckGameKey(id));
    // Discovery order may include verified game progress; the separate legacy prize
    // and financial standings below only ever read the original personal record.
    const discoveryLevel = gameRun ? Math.max(1, Math.min(10, Number(gameRun.level) || 1)) : memberLevel;
    const completedRuns = Number(personal.completedLadders) || 0;
    // A ladder entered with Coins shows the Coins riding on it now.
    const running = !!(gameRun && !gameRun.finished), gameLog = await kv2.get(ckGameResultsKey(id)) || [], settledHits = gameLog.filter((r) => r.status === "HIT").length;
    const tenLevel = ladderStrike(gameLog);
    const coins = r2(running && gameRun.paid ? Number(gameRun.stake) || 0 : typeof personal.balance === "number" ? personal.balance : 0);
    const ladderHits = Math.max(discoveryLevel - 1, completedRuns, settledHits, (Array.isArray(personal.history) ? personal.history : []).filter((h) => h && h.result === "WON").length);
    if (started || gameRun) {
      ladderLeaders.push({
        id,
        staff, hits: ladderHits,
        displayName: ident.displayName,
        avatar: ident.avatar,
        level: discoveryLevel,
        tier: names[discoveryLevel - 1],
        ladderTotal: 10,
        coins,
        completedLadders: completedRuns + tenLevel.ladderWins,
        ...tenLevel,
        running,
        followable: true,
      });
      if (discoveryLevel >= 7 && discoveryLevel <= 10) {
        activeClimbers.push({
          id,
          displayName: ident.displayName,
          avatar: ident.avatar,
          level: discoveryLevel,
          tier: names[discoveryLevel - 1],
          ladderTotal: 10,
          completedLadders: completedRuns,
          coins,
          followable: true,
        });
      }
    }
    if (completedRuns > 0) {
      allTimeFinishers.push({
        id,
        displayName: ident.displayName,
        avatar: ident.avatar,
        level: memberLevel,
        tier: names[memberLevel - 1],
        ladderTotal: 10,
        completedLadders: completedRuns,
        coins,
        runsBadge: `${completedRuns}×`,
        runsLabel: `${completedRuns} run${completedRuns === 1 ? "" : "s"}`,
        followable: true,
      });
    }
    progress.push({
      id,
      staff, hits: propPicks.length ? won : Number(rec.won) || 0,
      displayName: ident.displayName,
      avatar: ident.avatar,
      units: Math.round(units * 100) / 100,
      record: `${won}-${lost}`,
      bankrollProgress: `${units >= 0 ? "+" : ""}${units.toFixed(2)} U · $${bankroll.toFixed(0)}`,
      strike,
      weekStreak,
      level: memberLevel,
      ladderTotal: 10,
      followable: true,
    });
    if (!started) continue;
    const view = ckPersonalLadderView(personal, start, "USD", await ckLoadOfficialLadder());
    const completedLadders = Number(personal.completedLadders) || ((personal.level || 0) >= 10 ? 1 : 0);
    const prizeEligible = personal.prizeEligible !== false && (Number(personal.joinedAtLevel) || 1) === 1;
    if (!prizeEligible) continue;
    if (memberLevel < 10 && completedLadders < 1) continue;
    const amount = r2(typeof personal.balance === "number" ? personal.balance : view.balance || 0);
    ladder.push({
      id,
      displayName: ident.displayName,
      avatar: ident.avatar,
      level: 10,
      tier: "Legend",
      completedLadders: Math.max(1, completedLadders),
      points: completedLadders,
      streak: personal.streak ? `${personal.streak}W Streak` : "—",
      winStreak: Number(personal.streak) || 0,
      units: view.units,
      roi: view.roi,
      pnl: view.pnl,
      amount,
      payout: `$${amount.toFixed(2)}`,
      stakePct: view.stakePct,
      allowCopy: !!(copy.allowCopy || personal.allowCopy),
      followable: true,
      prizeEligible: true,
      joinedAtLevel: 1,
    });
  }
  // Pro Bettors: hit rate first, then weeks in a row in profit.
  progress.sort((a, b) => (b.strike ?? -1) - (a.strike ?? -1) || b.weekStreak - a.weekStreak || b.units - a.units || String(a.displayName).localeCompare(b.displayName));
  ladder.sort((a, b) => b.amount - a.amount || b.completedLadders - a.completedLadders || String(a.displayName).localeCompare(b.displayName));
  activeClimbers.sort((a, b) => b.level - a.level || String(a.displayName).localeCompare(b.displayName));
  allTimeFinishers.sort((a, b) => b.completedLadders - a.completedLadders || b.level - a.level || b.coins - a.coins || String(a.displayName).localeCompare(b.displayName));
  // AI Tiffany sits on the Pro Bettor board too. She has no settled unit picks yet, so no units or strike are claimed.
  progress.push({ id: "tiffany_ai", displayName: "AI Tiffany", units: 0, record: "0-0", strike: null, hits: 0, followable: true });
  const official = guestReadOnly ? {} : await ckOfficialLadderState(kv2);
  // Ladder Challenge: strike rate over finished 10-level ladders, then how many were completed, then the level now.
  ladderLeaders.sort((a, b) => (b.ladderStrike ?? -1) - (a.ladderStrike ?? -1) || b.completedLadders - a.completedLadders || b.level - a.level || String(a.displayName).localeCompare(b.displayName));
  return {
    progress: progress.map((row, i) => ({ ...row, rank: i + 1 })),
    tiffany: { id: "tiffany_ai", displayName: "Tiffany_ai", sourceLabel: "Tiffany_ai (AI Ladders)", level: official.level, tier: official.tier, followable: true, allowCopy: true, ladderTotal: 10 },
    ladder: ladder.map((row, i) => ({ ...row, rank: i + 1, badge: i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : "#" + (i + 1) })),
    ladderLeaders: [
      { id: "tiffany_ai", displayName: "AI Tiffany", level: official.level, tier: official.tier, ladderTotal: 10, followable: true, rank: 0 },
      ...ladderLeaders.map((row, i) => ({ ...row, rank: i + 1 })),
    ],
    activeClimbers: activeClimbers.map((row, i) => ({ ...row, rank: i + 1 })),
    allTimeFinishers: allTimeFinishers.slice(0, 10).map((row, i) => ({ ...row, rank: i + 1 })),
  };
}
async function ckPublicFollowCard(kv2, rawId) {
  const id = String(rawId || "").trim();
  const boards = await ckBuildPublicLeaderboards(kv2);
  if (!id || id === "tiffany_ai" || id === "Tiffany_ai" || id === "Ai_Tiffany" || id === "tiffany") {
    const official = await ckOfficialLadderState(kv2);
    return {
      id: "tiffany_ai",
      displayName: "AI Tiffany",
      sourceLabel: "Tiffany_ai (AI Ladders)",
      rank: "AI",
      units: null,
      record: `${official.done}-${Math.max(0, (official.days || []).filter((day) => day.result === "LOST").length)}`,
      strike: null,
      level: official.level,
      tier: official.tier,
      ladderTotal: official.total || 10,
      done: official.done,
      resultedBets: official.resultedBets || [],
      betHistory: official.betHistory || official.days || [],
      lastThreeProps: official.lastThreeProps || [],
      pendingPicks: official.pendingPicks || [],
      pendingSlot: official.pendingSlot || null,
      followable: true,
      neverPlacesBets: true,
    };
  }
  const progress = boards.progress.find((row) => row.id === id || row.displayName === id);
  const ladderRow = boards.ladder.find((row) => row.id === id || row.displayName === id);
  let memberId = progress && progress.id || ladderRow && ladderRow.id || null;
  if (!memberId) {
    const ids = new Set(await kv2.get(K.members) ?? []);
    for (const raw of ckUsers.keys()) ids.add(CK_ACCOUNT_PREFIX + raw);
    for (const candidate of ids) {
      const ident = await ckIdentity(kv2, candidate);
      if (candidate === id || ident.username === id || ident.displayName === id) { memberId = candidate; break; }
    }
  }
  if (!memberId) return null;
  const ident = await ckIdentity(kv2, memberId);
  const ranked = boards.progress.find((row) => row.id === memberId) || {};
  const history = await ckMemberBetHistory(kv2, memberId);
  const personal = history.personal || {};
  const started = ckStakePctOf(personal.stakePct) === 1 || ckStakePctOf(personal.stakePct) === 2;
  const level = boards.ladderLeaders.find(r=>r.id===memberId)?.level || (started ? Math.max(1, Math.min(10, Number(personal.level) || 1)) : 1);
  const names = ["Rookie", "Prospect", "Rising Star", "Starter", "Sixth Man", "All-Star", "Franchise", "Superstar", "MVP", "Legend"];
  return {
    id: memberId,
    displayName: ident.displayName,
    avatar: ident.avatar,
    rank: ranked.rank || null,
    units: ranked.units ?? 0,
    record: ranked.record || "0-0",
    strike: ranked.strike ?? null,
    bankrollProgress: ranked.bankrollProgress || null,
    level,
    tier: names[level - 1],
    ladderTotal: 10,
    completedLadders: Number(personal.completedLadders) || 0,
    prizeEligible: started ? personal.prizeEligible !== false && (Number(personal.joinedAtLevel) || 1) === 1 : null,
    resultedBets: history.resultedBets,
    betHistory: history.resultedBets,
    followable: true,
    neverPlacesBets: true,
  };
}
function ckLadderNow(fallback) {
  if (process.env.BLA_TEST_NOW) {
    const t = Date.parse(process.env.BLA_TEST_NOW);
    if (Number.isFinite(t)) return new Date(t);
  }
  return fallback;
}
function ckStakePctOf(value) {
  const n = Number(value);
  if (n === 1 || n === 0.01 || n === "1%" || n === "1") return 1;
  if (n === 2 || n === 0.02 || n === "2%" || n === "2") return 2;
  return 0;
}
function ckStartCoinsOf(value) {
  const n = Number(value);
  return n === 50 || n === 100 || n === 150 || n === 200 ? n : 0; // 150 only for runs that started before 25 Dec 2026
}
var CK_MIN_LADDER_ODDS = 1.35;
var CK_MIN_PARLAY_ODDS = 1.27; // 2-leg parlays only; singles stay at CK_MIN_LADDER_ODDS
function ckCombinedOdds(legs, fallback) {
  const published = Number(fallback);
  if (Number.isFinite(published) && published > 1) return Math.round(published * 100) / 100;
  const prices = (Array.isArray(legs) ? legs : []).map((leg) => Number(leg && leg.odds)).filter((n) => Number.isFinite(n) && n > 1);
  if (!prices.length || (Array.isArray(legs) && prices.length !== legs.length)) return null;
  return Math.round(prices.reduce((prod, n) => prod * n, 1) * 100) / 100;
}
function ckMinLadderOddsError(odds, legCount) {
  if (Number(legCount) === 2) {
    if (!(Number(odds) >= CK_MIN_PARLAY_ODDS)) return "Ladder Challenge 2-leg parlays need minimum combined odds of $1.27.";
    return null;
  }
  if (!(Number(odds) >= CK_MIN_LADDER_ODDS)) return "Ladder Challenge bets need minimum combined odds of $1.35.";
  return null;
}
function ckFollowStakePctOf(value) {
  const n = Number(value);
  if (n === 1 || n === 0.01 || n === "1%" || n === "1") return 1;
  if (n === 2 || n === 0.02 || n === "2%" || n === "2") return 2;
  if (n === 4 || n === 0.04 || n === "4%" || n === "4") return 4;
  if (n === 5 || n === 0.05 || n === "5%" || n === "5") return 5;
  return 0;
}
function ckPrizeNotice(joinedAtLevel, prizeEligible) {
  if (prizeEligible) return "Started at Level 1 — eligible for Level 10 prizes and NFT cards.";
  return `Joined at Level ${joinedAtLevel} — Follow-only (no prizes). Only ladders started from Level 1 qualify for prizes. NFT cards unlock only when following from Level 1 through completion.`;
}
var CK_CASHOUT_MIN_WINS = 4;
// Crowns match the level you are on from Level 7 (7, 8, 9) and are only awarded, as 10, when the ladder
// is won through Level 10, which pays CK_CROWNS_FOR_WIN. Cashing out or losing keeps none. Crowns are a badge count, not Coins.
var CK_CROWNS_FROM_LEVEL = 7;
var CK_CROWNS_FOR_WIN = 20;
async function ckLadderCrowns(kv2, uid, follow, now) {
  const key = "ladder/crowns/" + uid;
  const saved = await kv2.get(key) || { total: 0, log: [] };
  const out = { total: saved.total || 0, onLevel: null, pending: 0, awarded: false };
  if (!follow || !follow.following || follow.lost) return out;
  const joined = Math.max(1, Math.min(10, Number(follow.joinedAtLevel) || 1));
  const wins = Number(follow.wins) || 0;
  const done = wins >= 11 - joined;
  const level = Math.min(10, joined + wins);
  out.onLevel = level;
  out.pending = level >= CK_CROWNS_FROM_LEVEL ? level : 0;
  if (done) {
    const ref = (follow.target || "") + ":" + (follow.joinedAt || "");
    if (!(saved.log || []).some((r) => r.ref === ref)) {
      await blaLocked(key, async () => {
        const cur = await kv2.get(key) || { total: 0, log: [] };
        if ((cur.log || []).some((r) => r.ref === ref)) return;
        cur.total = (cur.total || 0) + CK_CROWNS_FOR_WIN;
        cur.log = [{ ref, crowns: CK_CROWNS_FOR_WIN, target: follow.target, at: now.toISOString() }, ...(cur.log || [])].slice(0, 200);
        await kv2.set(key, cur);
        out.total = cur.total;
      });
    } else out.total = saved.total;
    out.pending = CK_CROWNS_FOR_WIN;
    out.awarded = true;
  }
  return out;
}
var CK_LADDER_HOUSE_KEY = "ladder/house";
async function ckCompoundFollowCoins(kv2, follow) {
  const startCoins = r2(Number(follow && follow.startCoins) || 0);
  if (!(startCoins > 0) || !follow || !follow.target) return { startCoins: startCoins || null, coins: startCoins || null };
  // After a swap the entry keeps the coins and hits it had, and only counts the new ladder from that moment.
  const joinedAt = Date.parse(follow.since || follow.joinedAt || follow.updatedAt || "") || 0;
  const joinedLevel = Math.max(1, Math.min(10, Number(follow.joinedAtLevel) || 1));
  let coins = follow.base ? r2(follow.base.coins) : startCoins, wins = follow.base ? Number(follow.base.wins) || 0 : 0;
  const full = () => joinedLevel + wins > 10;
  if (follow.target === "tiffany_ai") {
    const official = await ckOfficialLadderState(kv2);
    for (const day of official.days || []) {
      if (full()) break;
      const dayMs = Date.parse(day.date || "") || 0;
      // fromDay is the first day that had not tipped off when the entry was made. Older entries go by the date.
      if (follow.fromDay ? (Number(day.day) || 0) < follow.fromDay : joinedAt && dayMs && dayMs < joinedAt) continue;
      if (!follow.fromDay && (Number(day.day) || 0) < (Number(follow.joinedAtLevel) || 1)) continue;
      const won = day.result === "WON" || day.statResult === "HIT" || day.outcome === "HIT";
      if (day.result === "LOST" || day.outcome === "LOST") return { startCoins, coins: 0, wins, lost: true };
      if (won) wins++;
      if (won && Number(day.odds) > 1) coins = r2(coins * Number(day.odds));
    }
    return { startCoins, coins, wins };
  }
  if (follow.entryPaid) {
    // Coins only move on results the site settled itself from a final box score, never on a result a member typed in.
    for (const row of await kv2.get(ckGameResultsKey(follow.target)) || []) {
      if (full()) break;
      if (!(Date.parse(row.tipUTC) > joinedAt)) continue;
      if (row.status === "MISS") return { startCoins, coins: 0, wins, lost: true };
      if (row.status === "HIT") { wins++; coins = r2(coins * (Number(row.odds) > 1 ? Number(row.odds) : 1)); }
    }
    return { startCoins, coins, wins };
  }
  const personal = await kv2.get("ladder/personal/" + follow.target) || {};
  const history = Array.isArray(personal.history) ? personal.history : [];
  for (const row of history) {
    if (!row || row.action !== "record") continue;
    const at = Date.parse(row.at || "") || 0;
    if (joinedAt && at && at < joinedAt) continue;
    if (row.result === "LOST") return { startCoins, coins: 0, wins, lost: true };
    if (row.result === "WON") wins++;
    if (row.result === "WON" && Number(row.odds) > 1) coins = r2(coins * Number(row.odds));
  }
  return { startCoins, coins, wins };
}
function ckFollowView(follow, bankroll) {
  const following = !!(follow && follow.following && follow.target);
  const stakePct = ckFollowStakePctOf(follow && follow.stakePct) || 1;
  const joinedAtLevel = following ? Math.max(1, Math.min(10, Number(follow.joinedAtLevel) || 1)) : null;
  const prizeEligible = following ? follow.prizeEligible === true || joinedAtLevel === 1 && follow.prizeEligible !== false : null;
  const startCoins = following && Number(follow.startCoins) > 0 ? r2(follow.startCoins) : null;
  const coins = following && follow.coins != null ? r2(follow.coins) : startCoins;
  const wins = following ? Number(follow.wins) || 0 : 0;
  return {
    ...(follow || { following: false }),
    following,
    wins,
    cashoutMinWins: CK_CASHOUT_MIN_WINS,
    canCashOut: following && startCoins > 0 && coins > 0 && !follow.lost && wins >= CK_CASHOUT_MIN_WINS,
    cashoutAmount: following && startCoins > 0 && coins > 0 ? r2(follow.entryPaid ? coins : coins - startCoins) : null,
    stakePct,
    stake: startCoins != null ? coins : r2(Math.max(0, Number(bankroll) || 0) * (stakePct / 100)),
    startCoins,
    coins,
    bankroll: r2(Math.max(0, Number(bankroll) || 0)),
    joinedAtLevel,
    prizeEligible: following ? !!prizeEligible && joinedAtLevel === 1 : null,
    nftEligible: following ? !!prizeEligible && joinedAtLevel === 1 : null,
    prizeNotice: following ? ckPrizeNotice(joinedAtLevel, !!prizeEligible && joinedAtLevel === 1) : null,
    currentLevel: following ? Math.max(1, Math.min(10, Number(follow.currentLevel) || joinedAtLevel || 1)) : null,
    label: following && follow.target === "tiffany_ai" ? "Following: Tiffany_ai (AI Ladders)" : following ? `Following: ${follow.targetName || follow.target}` : "Not following",
    neverPlacesBets: true,
  };
}
function ckNormMaxStakePct(value) {
  const n = Number(value);
  return n === 1 || n === 2 || n === 3 || n === 4 || n === 5 ? n : 0;
}
function ckNormAiPrompt(value) {
  const text = String(value ?? "").replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
  if (!text) return "";
  if (text.length < 12 || text.length > 4000) return null;
  return text;
}
async function ckMemberAiPrompt(kv2, user) {
  const profile = await kv2.get(K.profile(user.id)) || {};
  if (typeof profile.aiPrompt === "string" && profile.aiPrompt.trim()) return profile.aiPrompt;
  const me = await kv2.get(K.member(user.id)) || {};
  return (me.welcomeSetup && typeof me.welcomeSetup.aiPrompt === "string" && me.welcomeSetup.aiPrompt) || "";
}
async function ckWelcomeSetupDone(kv2, user, now) {
  const rawId = String(user && user.id || "").replace(/^ck:/, "");
  if (typeof TEST_MEMBER_SUB !== "undefined" && [TEST_MEMBER_SUB, TEST_MEMBER_SUB_2, TEST_MEMBER_SUB_3].includes(rawId)) return true;
  const me = await memberOf(kv2, user, now);
  return !!(me.welcomeSetup && me.welcomeSetup.done) || (me.entries || []).length > 0 || me.settings.startBankroll !== MEMBER_START_BANKROLL;
}
function ckMaxStakePctFor(user, member) {
  const rawId = user && user.id ? String(user.id).replace(/^ck:/, "") : "";
  const acct = rawId && typeof ckUsers !== "undefined" ? ckUsers.get(rawId) : null;
  const fromUser = ckNormMaxStakePct(acct && acct.maxStakePct);
  if (fromUser) return fromUser;
  const unitPct = member && member.settings && Number(member.settings.unitPct);
  const fromMember = ckNormMaxStakePct(unitPct > 0 && unitPct <= 1 ? Math.round(unitPct * 100) : unitPct);
  return fromMember || 2;
}
function ckStakeCapAmount(bankroll, maxPct) {
  return r2(Math.max(0, bankroll) * (maxPct / 100));
}
async function ckMemberBankroll(kv2, user, now) {
  const me = await memberOf(kv2, user, now);
  const sizing = sizingView(me);
  const maxStakePct = ckMaxStakePctFor(user, me);
  return { me, bankroll: r2(Math.max(0, sizing.bankroll || MEMBER_START_BANKROLL)), currency: sizing.currency || "USD", unit: sizing.unit, maxStakePct, maxStake: ckStakeCapAmount(sizing.bankroll || MEMBER_START_BANKROLL, maxStakePct) };
}
function ckGuestLockTiffany(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    pendingPicks: [],
    pendingSlot: null,
    pendingBet: null,
    twoLegParlay: null,
    lastThreeProps: [],
    resultedBets: [],
    betHistory: [],
    days: [],
    locked: true
  };
}
async function ckOfficialLadderState(kv2) {
  const mod = await ckLoadOfficialLadder();
  const overrides = (await kv2.get("ladder/official-overrides")) || {};
  const view = mod.ckOfficialLadderView(overrides);
  const saved = await kv2.get("ladder/official") || {};
  const next = { ...saved, level: view.level, done: view.done, source: "Ai_Tiffany", tier: view.tier, updatedAt: saved.updatedAt || new Date().toISOString() };
  if (saved.level !== view.level || saved.done !== view.done) await kv2.set("ladder/official", { ...next, updatedAt: new Date().toISOString() });
  return { ...view, startedFromLevel: 1, nftPrizeEligible: true, nftPrizeNote: mod.CK_NFT_LEVEL1_ONLY_NOTE, levelCards: mod.ckLevelCardsFor(view.level, { eligible: true }), levelCardSummary: mod.ckLevelCardSummary(view.level, { eligible: true }), persisted: true };
}
async function ckTiffanyPickPings(kv2, since, now) {
  const alerts = await ckTiffanyAiAlerts(kv2, now);
  const out = [];
  const add = (card, type, link) => {
    if (!card) return;
    const at = card.postedAt || alerts.updatedAt;
    if (!at || String(at) < String(since)) return;
    const pick = card.pick || [card.player, card.line, card.market].filter(Boolean).join(" ");
    const bits = [card.player, card.line, card.market, card.odds != null ? String(card.odds) : null].filter(Boolean);
    const summary = (type === "ladder" ? "Ladder Challenge" : "Unit Value Pro") + " pick: " + (pick || bits.join(" ") || "new Tiffany_ai pick") + (card.odds != null ? " · odds " + card.odds : "") + ". Open " + link + " to prepare the Play Coins bet slip.";
    out.push({
      id: "tf" + blaHash("sha256").update(JSON.stringify([type, alerts.alertId, pick, at])).digest("hex").slice(0, 20),
      forum: "bot",
      kind: "tiffany-picks",
      title: ("AI Tiffany posted a pick: " + (pick || bits.join(" ") || "new pick") + " · " + link).slice(0, 160),
      summary,
      link,
      pick: { type, player: card.player || null, market: card.market || null, line: card.line || null, odds: card.odds ?? null, pick: pick || null, status: card.status || "PENDING", postedAt: at },
      at
    });
  };
  add(alerts.ladderChallenge, "ladder", "/challenge-center");
  add(alerts.unitValuePro, "unit", "/bot");
  return out;
}
async function ckTiffanyAiAlerts(kv2, now) {
  const official = await ckOfficialLadderState(kv2);
  const mod = await ckLoadOfficialLadder();
  const storedUnit = await kv2.get("tiffany/unit-value-pro");
  const unitSource = storedUnit && typeof storedUnit === "object" ? storedUnit : mod.CK_TIFFANY_UNIT_VALUE_PRO;
  const ladderChallenge = mod.ckTiffanyAlertLadderBet(official);
  const unitValuePro = mod.ckTiffanyAlertUnitValueBet(unitSource);
  const fingerprint = mod.ckTiffanyAlertFingerprint(ladderChallenge, unitValuePro);
  const alertId = blaHash("sha256").update("tiffany-ai-alerts|" + fingerprint).digest("hex").slice(0, 24);
  const saved = await kv2.get("tiffany/alerts") || {};
  let updatedAt = typeof saved.updatedAt === "string" && saved.alertId === alertId ? saved.updatedAt : null;
  if (!updatedAt) {
    updatedAt = (now instanceof Date ? now : new Date()).toISOString();
    await kv2.set("tiffany/alerts", { alertId, updatedAt, fingerprint });
  }
  const activeCount = (ladderChallenge ? 1 : 0) + (unitValuePro ? 1 : 0);
  return {
    alertId,
    updatedAt,
    ladderChallenge,
    unitValuePro,
    activeCount,
    message: mod.ckTiffanyAlertMessage(ladderChallenge, unitValuePro),
  };
}
function ckPersonalLadderView(row, bankroll, currency, official) {
  const stakePct = ckStakePctOf(row && row.stakePct);
  const startCoins = ckStartCoinsOf(row && row.startCoins);
  const started = stakePct === 1 || stakePct === 2 || !!startCoins;
  const startingStake = started ? r2(row.startingStake || startCoins || bankroll * (stakePct / 100)) : 0;
  const balance = started ? r2(typeof row.balance === "number" ? row.balance : startingStake) : 0;
  const level = started ? Math.max(1, Math.min(10, Number(row.level) || 1)) : 1;
  const names = ["Rookie", "Prospect", "Rising Star", "Starter", "Sixth Man", "All-Star", "Franchise", "Superstar", "MVP", "Legend"];
  const pnl = started ? r2((typeof row.pnl === "number" ? row.pnl : balance - startingStake)) : 0;
  const units = startingStake > 0 ? r2(pnl / startingStake) : 0;
  const roi = startingStake > 0 ? r2((pnl / startingStake) * 100) : 0;
  return {
    started,
    stakePct: started ? stakePct : 0,
    startCoins: started ? startCoins : 0,
    bankroll: r2(bankroll),
    currency: currency || "USD",
    stake1: r2(bankroll * 0.01),
    stake2: r2(bankroll * 0.02),
    startingStake,
    balance,
    rolloverBalance: balance,
    level,
    tier: names[level - 1],
    streak: Number(row && row.streak) || 0,
    completedLadders: Number(row && row.completedLadders) || 0,
    pnl,
    units,
    roi,
    picks: Array.isArray(row && row.picks) ? row.picks : [],
    history: Array.isArray(row && row.history) ? row.history : [],
    allowCopy: !!(row && row.allowCopy),
    joinedAtLevel: started ? Math.max(1, Math.min(10, Number(row && row.joinedAtLevel) || 1)) : null,
    prizeEligible: started ? (row && row.prizeEligible !== false && (Number(row && row.joinedAtLevel) || 1) === 1) : null,
    prizeNotice: started ? ckPrizeNotice(Math.max(1, Number(row && row.joinedAtLevel) || 1), row && row.prizeEligible !== false && (Number(row && row.joinedAtLevel) || 1) === 1) : null,
    targets: official && started ? official.ckLevelTargets(startingStake) : [],
    startedFromLevel: started ? Math.max(1, Math.min(10, Number(row && row.joinedAtLevel) || 1)) : null,
    nftPrizeEligible: started ? (row && row.prizeEligible !== false && (Number(row && row.joinedAtLevel) || 1) === 1) : false,
    nftPrizeNote: official && official.CK_NFT_LEVEL1_ONLY_NOTE ? official.CK_NFT_LEVEL1_ONLY_NOTE : "",
    levelCards: official && official.ckLevelCardsFor ? official.ckLevelCardsFor(level, { eligible: started && (row && row.prizeEligible !== false && (Number(row && row.joinedAtLevel) || 1) === 1) }) : [],
    levelCardSummary: official && official.ckLevelCardSummary ? official.ckLevelCardSummary(level, { eligible: started && (row && row.prizeEligible !== false && (Number(row && row.joinedAtLevel) || 1) === 1) }) : null,
    neverPlacesBets: true,
  };
}
// Finding the next tip-off takes the whole prop list. Every member on a ladder needs it once a minute, so it is found once for all of them. It used to
// be found again for each: with 15 members nobody got an answer from the site for two seconds, every minute.
let ckNextTip = null;
async function ckNextSlateTip(kv2, now) {
  if (process.env.BLA_TEST_NEXT_SLATE_TIP) {
    const tip = Date.parse(process.env.BLA_TEST_NEXT_SLATE_TIP);
    if (Number.isFinite(tip)) return { tipUTC: new Date(tip).toISOString(), source: "test-slate", label: "Test slate", games: [{ label: "Test slate", tipUTC: new Date(tip).toISOString() }] };
  }
  const age = ckNextTip ? Math.abs(+now - ckNextTip.at) : Infinity, known = age < 50_000 ? await ckNextTip.found : null;
  if (known && process.env.NODE_ENV !== "test" && (known.tipUTC ? Date.parse(known.tipUTC) > +now : age < 10_000)) return known; // no game found: asked again soon
  return (ckNextTip = { at: +now, found: ckFindNextTip(kv2, now) }).found;
}
async function ckFindNextTip(kv2, now) {
  try {
    const svc = await getCkSlateService();
    const slate = await svc.buildSlate({ kv: kv2, testerCards: [], forceRefresh: false });
    const games = (Array.isArray(slate && slate.games) ? slate.games : [])
      .filter((g) => g && g.tipISO && Date.parse(g.tipISO) > now.getTime() && g.state !== "post")
      .sort((a, b) => Date.parse(a.tipISO) - Date.parse(b.tipISO));
    if (games[0]) {
      return {
        tipUTC: new Date(games[0].tipISO).toISOString(),
        source: "court-kings-slate",
        label: games[0].label || `${games[0].away} @ ${games[0].home}`,
        games: games.slice(0, 12).map((g) => ({ label: g.label || `${g.away} @ ${g.home}`, tipUTC: g.tipISO, state: g.state || "pre" })),
      };
    }
  } catch {
  }
  try {
    const games = (await bltGames(bltFetch, now.getTime()))
      .filter((g) => g.status === 1 && Date.parse(g.tipUTC) > now.getTime())
      .sort((a, b) => Date.parse(a.tipUTC) - Date.parse(b.tipUTC));
    if (games[0]) {
      return {
        tipUTC: new Date(games[0].tipUTC).toISOString(),
        source: "nba-scoreboard",
        label: `${games[0].away} @ ${games[0].home}`,
        games: games.slice(0, 12).map((g) => ({ label: `${g.away} @ ${g.home}`, tipUTC: g.tipUTC })),
      };
    }
  } catch {
  }
  return { tipUTC: null, source: null, label: null, games: [] };
}
async function ckFollowSourcePicks(kv2, follow, official) {
  if (!follow || !follow.target) return { source: null, sourceLabel: null, legs: [], cards: [], note: "Opt in to Follow / Copy Bet to prepare a slip." };
  if (follow.target === "tiffany_ai") {
    const pending = official.pendingPicks || [];
    const current = pending.find((card) => card.day === official.level) || pending[pending.length - 1] || null;
    return {
      source: "tiffany_ai",
      sourceLabel: "Tiffany_ai (AI Ladders)",
      legs: current ? current.legs : [],
      cards: pending,
      note: current ? "Copied from Ai_Tiffany pending Ladder Challenge picks." : "No pending Ai_Tiffany ladder picks are published.",
    };
  }
  const memberId = String(follow.target);
  const personal = await kv2.get("ladder/personal/" + memberId) || {};
  const ident = await ckIdentity(kv2, memberId);
  const picks = Array.isArray(personal.picks) && personal.picks.length ? personal.picks : [];
  return {
    source: memberId,
    sourceLabel: ident.displayName || follow.targetName || "Member",
    legs: picks,
    cards: picks.length ? [{ day: personal.level || 1, legs: picks, source: ident.displayName }] : [],
    note: picks.length ? "Copied from the followed member's published ladder picks." : "That member has no published ladder picks yet.",
  };
}
async function ckFollowedLadderView(kv2, follow, official) {
  if (!follow || follow.following === false || !follow.target) return null;
  if (follow.target === "tiffany_ai") {
    const pendingBet = official.pendingSlot || (official.pendingPicks || [])[0] || null;
    return {
      source: "tiffany_ai",
      sourceLabel: "Tiffany_ai (AI Ladders)",
      level: official.level,
      tier: official.tier,
      pendingBet,
      lastThreeProps: official.lastThreeProps || [],
      betHistory: official.betHistory || official.days || [],
      resultedBets: official.resultedBets || [],
      joinedAtLevel: follow.joinedAtLevel || official.level,
      prizeEligible: follow.prizeEligible === true && (follow.joinedAtLevel || official.level) === 1,
      prizeNotice: ckPrizeNotice(follow.joinedAtLevel || official.level, follow.prizeEligible === true && (follow.joinedAtLevel || official.level) === 1),
    };
  }
  const memberId = String(follow.target);
  const ident = await ckIdentity(kv2, memberId);
  const personal = await kv2.get("ladder/personal/" + memberId) || {};
  const run = await kv2.get(ckGameKey(memberId)), live = run && !run.finished ? run : null;
  const level = Math.max(1, Math.min(10, Number((live || personal).level) || 1));
  const names = ["Rookie", "Prospect", "Rising Star", "Starter", "Sixth Man", "All-Star", "Franchise", "Superstar", "MVP", "Legend"];
  const side = (l) => l.side ? l.side[0].toUpperCase() + l.side.slice(1) + " " : "";
  const picks = live ? live.pick && live.pick.status === "PENDING" ? live.pick.legs.map((l) => ({ player: l.player, line: side(l) + l.lineNum, market: BLT_MARKET_NAMES[l.market] || l.market, odds: l.odds })) : [] : Array.isArray(personal.picks) ? personal.picks : [];
  const pendingBet = picks.length
    ? { day: level, outcome: "PENDING", result: "PENDING", pendingSlot: true, odds: ckCombinedOdds(picks), legs: picks, labels: picks.map((leg) => [leg.player, leg.line, leg.market].filter(Boolean).join(" ")), source: ident.displayName }
    : { day: level, outcome: "PENDING", result: "PENDING", pendingSlot: true, placeholder: true, note: `Level ${level} pending next pick`, legs: [], labels: [], source: ident.displayName };
  const history = await ckMemberBetHistory(kv2, memberId);
  return {
    source: memberId,
    sourceLabel: ident.displayName || follow.targetName || "Member",
    level,
    tier: names[level - 1],
    pendingBet,
    lastThreeProps: [pendingBet, ...(history.resultedBets || []).slice().reverse().slice(0, 3)],
    joinedAtLevel: follow.joinedAtLevel || level,
    prizeEligible: follow.prizeEligible === true && (follow.joinedAtLevel || level) === 1,
    prizeNotice: ckPrizeNotice(follow.joinedAtLevel || level, follow.prizeEligible === true && (follow.joinedAtLevel || level) === 1),
  };
}
async function ckBuildAutoSlip(kv2, user, now, { persist = true } = {}) {
  const official = await ckOfficialLadderState(kv2);
  const follow = await kv2.get("ladder/follow/" + user.id) || null;
  const { bankroll, currency } = await ckMemberBankroll(kv2, user, now);
  const personal = ckPersonalLadderView(await kv2.get("ladder/personal/" + user.id) || {}, bankroll, currency, await ckLoadOfficialLadder());
  const slate = await ckNextSlateTip(kv2, now);
  const tipMs = slate.tipUTC ? Date.parse(slate.tipUTC) : NaN;
  const prepMs = Number.isFinite(tipMs) ? tipMs - 60 * 60 * 1000 : NaN;
  const withinWindow = Number.isFinite(prepMs) && now.getTime() >= prepMs && now.getTime() < tipMs;
  const stakePct = ckStakePctOf(follow && follow.stakePct) || personal.stakePct || 1;
  const stake = personal.started && personal.balance > 0 ? personal.balance : r2(bankroll * (stakePct / 100));
  const source = await ckFollowSourcePicks(kv2, follow, official);
  const prepared = !!(follow && follow.following !== false && follow.autoPrepare !== false && withinWindow && source.legs.length);
  const slip = {
    following: !!(follow && follow.following !== false && follow.target),
    target: follow && follow.target || null,
    source: source.source,
    sourceLabel: source.sourceLabel,
    stakePct,
    stake,
    bankroll,
    currency,
    rolloverBalance: personal.started ? personal.balance : stake,
    legs: source.legs,
    cards: source.cards,
    note: source.note,
    nextTipUTC: slate.tipUTC,
    nextSlateLabel: slate.label,
    slateSource: slate.source,
    prepAtUTC: Number.isFinite(prepMs) ? new Date(prepMs).toISOString() : null,
    withinWindow,
    prepared,
    preparedAt: prepared ? now.toISOString() : null,
    countdownMs: Number.isFinite(prepMs) ? Math.max(0, prepMs - now.getTime()) : null,
    autoPrepare: !(follow && follow.autoPrepare === false),
    reviewOnly: true,
    neverPlacesBets: true,
    message: "The site prepares the slip for review and never places real bets automatically.",
  };
  if (persist && prepared) await kv2.set("ladder/auto-slip/" + user.id, slip);
  const saved = await kv2.get("ladder/auto-slip/" + user.id);
  return saved && saved.prepared && !prepared ? { ...slip, lastPrepared: saved } : slip;
}
async function ckLadderAutoSlipTick() {
  try {
    const now = ckLadderNow(new Date());
    const ids = new Set(await kv().get(K.members) ?? []);
    for (const raw of ckUsers.keys()) ids.add(CK_ACCOUNT_PREFIX + raw);
    for (const id of ids) {
      const run = await kv().get(ckGameKey(id));
      if(run?.pick?.status==='PENDING') await ckGameSettle(kv(),id,now).catch((e)=>console.warn('[ladder] settle will be retried:',e?.message)); // one member never holds up the rest
      await ckLadderSweep(kv(),id,now).catch((e)=>console.warn('[ladder] entry check will be retried:',e?.message));
      const follow = await kv().get("ladder/follow/" + id);
      if (!follow || follow.following === false || follow.autoPrepare === false) continue;
      await ckBuildAutoSlip(kv(), { id }, now, { persist: true });
    }
  } catch {
  }
}
const ckGameKey = uid => 'ladder/member-game/' + uid;
const ckGameResultsKey = uid => 'ladder/game-results/' + uid;
const ckCopyKey = uid => 'ladder/member-copy/' + uid;
const ckGameRules = () => import('./member-ladder-game.mjs');
async function ckGameSchedule(now) {
  return ckCoinGames(bltFetch,+now).catch(()=>[]);
}
// ---- A member's own ladder on the Coins ledger (owner, 25 Dec 2026: "get the coin system live and working") ----
// Entering takes 50, 100 or 200 Coins. A miss ends the run and the entry is gone. Finishing Level 10, or cashing out
// after CK_CASHOUT_MIN_WINS hits (the rule for followed ladders), pays the whole run back. The run and the balance are
// saved in one step under the ledger lock, and each payment has its own reference, so nothing is taken or paid twice.
async function ckOwnLadderLive(kv2,uid) {
  const [cfg,acct]=await Promise.all([bltCfg(kv2),kv2.get(BK.acct(uid))]);
  return cfg.enabled && acct?.linked===true;
}
async function ckOwnLadderPost(kv2,uid,run,kind,amountC,nowIso) {
  return blaLocked(BLT_LOCK,async()=>{
    const uow=bltUow(kv2), acct=await uow.get(BK.acct(uid));
    if(!acct) throw new BltErr(409,'Open a Coins account first.');
    // A frozen account can't spend, but a result it already earned is still recorded.
    if(acct.frozen && kind!=='settle') throw new BltErr(403,'Your Coins account is frozen');
    const type=kind==='entry'?'stake':amountC>0?'win':'loss';
    await bltPost(uow,uid,type,amountC,nowIso,{ref:`own-ladder-${kind==='entry'?'entry':'end'}:${uid}:${run.entryId}`,audit:{by:'system',reason:kind==='entry'?'Own ladder entry':kind==='cashout'?'Own ladder cash out':'Own ladder result',level:run.level,wins:run.wins||0}});
    const house=await uow.get(CK_LADDER_HOUSE_KEY,()=>({paidOutC:0,entriesC:0,cashouts:0,log:[]}));
    if(kind==='entry') house.entriesC-=amountC; else { house.paidOutC+=amountC; if(kind==='cashout') house.cashouts+=1; }
    if(kind!=='entry') house.log=[{uid,target:'own',investedC:Math.round(run.startCoins*100),paidC:amountC,wins:run.wins||0,joinedAtLevel:1,at:nowIso},...(house.log||[])].slice(0,500);
    uow.put(CK_LADDER_HOUSE_KEY,house);
    uow.put(ckGameKey(uid),run);
    await uow.commit();
    return run;
  });
}
// ---- Every ladder a member is in (owner, 25 Dec 2026: several at once, one basketball each, and swap at any level) ----
// The first joined ladder stays where it always was; the others sit in a list beside it. The member's own ladder counts too.
const CK_MAX_LADDERS = 7, ckFollowKey = uid => 'ladder/follow/' + uid, ckMoreKey = uid => 'ladder/follow-more/' + uid;
const ckEntryLock = uid => 'ladder/entry-ops/' + uid;
const ckActiveFollow = f => !!(f && f.following && f.target);
async function ckFollows(kv2,uid) {
  const first=await kv2.get(ckFollowKey(uid)), more=await kv2.get(ckMoreKey(uid))||[];
  return [...(ckActiveFollow(first)?[first]:[]),...more];
}
const ckFollowEntryC = async (kv2,uid) => (await ckFollows(kv2,uid)).reduce((n,f)=>n+(f.entryPaid?Number(f.startCoins)||0:0),0);
// Changes one saved entry (or removes it with next=null) inside a ledger write, so Coins and entry always move together.
async function ckPutFollow(uow,uid,old,next) {
  const same=f=>f&&f.target===old.target&&f.joinedAt===old.joinedAt, first=await uow.get(ckFollowKey(uid));
  if(ckActiveFollow(first)&&same(first)) { uow.put(ckFollowKey(uid),next||{following:false,target:null,updatedAt:new Date().toISOString()}); return; }
  const more=await uow.get(ckMoreKey(uid),()=>[]), i=more.findIndex(same);
  if(i<0) throw new BltErr(409,'That ladder has changed. Refresh and try again.');
  uow.put(ckMoreKey(uid),next?more.map((f,n)=>n===i?next:f):more.filter((f,n)=>n!==i));
}
// Where a ladder is right now: the first day that still counts for someone joining, and whether its pick has tipped off.
async function ckLadderNowState(kv2,target,now) {
  if(target==='tiffany_ai') {
    const o=await ckOfficialLadderState(kv2), slot=o.pendingSlot, day=Number(slot?.day)||Number(o.level)||1;
    if(!slot || slot.placeholder) return {fromDay:day,playing:false};
    const tips=[slot,...(Array.isArray(slot.slipLegs)?slot.slipLegs:[]),...(Array.isArray(slot.legs)?slot.legs:[])].map(l=>Date.parse(l&&(l.tipUTC||l.tipISO))).filter(Number.isFinite);
    // With no tip-off time saved, the pick counts as started from the beginning of its Melbourne day.
    const start=tips.length?Math.min(...tips):Date.parse(`${slot.date}T00:00:00+11:00`), playing=!(start>+now);
    return {fromDay:playing?day+1:day,playing};
  }
  const run=await kv2.get(ckGameKey(target));
  return {playing:run?.pick?.status==='PENDING' && run.pick.legs.some(l=>!(Date.parse(l.tipUTC)>+now))};
}
// Ladders that are over close themselves: a miss ends the entry, and a finished Level 10 is paid into the balance.
async function ckLadderSweep(kv2,uid,now) {
  return blaLocked(ckEntryLock(uid),async()=>{
    for(const f of await ckFollows(kv2,uid)) {
      if(!f.entryPaid) continue;
      const c=await ckCompoundFollowCoins(kv2,f), done=!c.lost&&(Number(f.joinedAtLevel)||1)+c.wins>10;
      if(!c.lost&&!done) continue;
      if(done) await ckLadderCrowns(kv2,uid,{...f,...c},now);
      await ckEndFollow(kv2,uid,f,c,now,c.lost?'loss':'win',c.lost?'Ladder miss':'Ladder finished').catch(e=>{if(!(e instanceof BltErr))throw e;});
    }
  });
}
// The copied picks that already have a result are kept when an entry ends or moves, so Results still shows them later.
const ckCopyLogKey = uid => 'ladder/copy-log/' + uid;
// Singles and parlays count from when the Copy button was tapped, which can be later than joining the ladder.
const ckProFollow = f => ({...f,since:f.proSince||f.since});
async function ckCopyRowsOf(kv2,f) {
  const {copyRows,copySlipRows,copyUnitRow,wants}=await import('./my-bets.mjs'), what=f.what||'ladder', pro=ckProFollow(f);
  if(f.target==='tiffany_ai') return [...(wants(what,'ladder')?copyRows(f,await ckOfficialLadderState(kv2),BLT_MARKET_NAMES):[]),...(wants(what,'pro')?copyUnitRow(pro,await kv2.get('tiffany/unit-value-pro'),BLT_MARKET_NAMES):[])];
  // What this member chose to copy: ladder picks, singles and two-leg parlays, or both (owner, 28 Dec 2026).
  const [run,log,slips,hand]=await Promise.all([kv2.get(ckGameKey(f.target)),kv2.get(ckGameResultsKey(f.target)),kv2.get(BK.slips(f.target)),kv2.get('props/picks/'+f.target)]);
  return [...(wants(what,'ladder')?copyRows(f,{run,log:log||[]},BLT_MARKET_NAMES):[]),...(wants(what,'pro')?copySlipRows(pro,{slips,hand},BLT_MARKET_NAMES):[])];
}
const ckCopyDone = (kv2,f) => ckCopyRowsOf(kv2,f).then(rows=>rows.filter(r=>r.status!=='PENDING')).catch(()=>[]);
async function ckKeepCopies(uow,uid,rows) {
  if(!rows.length) return;
  const old=await uow.get(ckCopyLogKey(uid),()=>[]), ids=new Set(rows.map(r=>r.id));
  uow.put(ckCopyLogKey(uid),[...old.filter(r=>!ids.has(r.id)),...rows].slice(-300));
}
async function ckEndFollow(kv2,uid,f,c,now,type,reason) {
  const kept=await ckCopyDone(kv2,f);
  if(type!=='void') await ckSpinEarn(kv2,uid).catch(e=>console.warn('[spin] could not count a finished ladder:',e?.message));
  return blaLocked(BLT_LOCK,async()=>{
    const uow=bltUow(kv2), nowIso=now.toISOString(), payC=type==='loss'?0:type==='void'?Math.round(f.startCoins*100):Math.round((f.entryPaid?c.coins:c.coins-c.startCoins)*100);
    const acct=await uow.get(BK.acct(uid));
    if(!acct) throw new BltErr(409,'Open a Coins account to cash out a ladder entry.');
    if(acct.frozen&&type==='win'&&reason==='Ladder cash out') throw new BltErr(403,'Your Coins account is frozen');
    await bltPost(uow,uid,type,payC,nowIso,{ref:(type==='void'?'ladder-refund:':'ladder-cashout:')+uid+':'+(f.joinedAt||''),audit:{by:'system',reason,target:f.target,wins:c.wins}});
    const house=await uow.get(CK_LADDER_HOUSE_KEY,()=>({paidOutC:0,entriesC:0,cashouts:0,log:[]}));
    if(type==='void') house.entriesC-=payC; else {
      house.paidOutC+=payC; if(type==='win') house.cashouts+=1;
      house.log=[{uid,target:f.target,investedC:Math.round(c.startCoins*100),paidC:payC,wins:c.wins,joinedAtLevel:f.joinedAtLevel,at:nowIso},...(house.log||[])].slice(0,500);
    }
    uow.put(CK_LADDER_HOUSE_KEY,house);
    await ckKeepCopies(uow,uid,kept);
    await ckPutFollow(uow,uid,f,null);
    await uow.commit();
    return payC;
  });
}
// Swap keeps the member's level, hits and riding Coins, and moves them on to someone else's picks, or their own.
async function ckSwapLadder(kv2,uid,now,b) {
  const {from,to}=b;
  if(Object.keys(b).some(k=>!['action','from','to'].includes(k)) || typeof from!=='string' || typeof to!=='string' || !from || !to) return deny(400,'Choose the ladder to swap and who to swap to');
  if(from===to) return deny(400,'You are already on that ladder');
  if(to===uid || from===uid) return deny(400,'Use "own" for your own ladder');
  if(to!=='own' && to!=='tiffany_ai') {
    const allowed=new Set(await kv2.get(K.members)||[]);for(const raw of ckUsers.keys())allowed.add(CK_ACCOUNT_PREFIX+raw);
    if(!allowed.has(to)) return deny(404,'That member is not on the leaderboard.');
    const run=await kv2.get(ckGameKey(to));
    if(!run || run.finished) return deny(409,'That member has no ladder running right now.');
  }
  await ckLadderSweep(kv2,uid,now); await ckGameSettle(kv2,uid,now);
  return blaLocked(ckEntryLock(uid),()=>blaLocked(ckGameKey(uid),async()=>{
    const all=await ckFollows(kv2,uid), run=await kv2.get(ckGameKey(uid)), nowIso=now.toISOString();
    const entry=from==='own'?null:all.find(f=>f.target===from);
    if(from==='own' ? !run||run.finished : !entry) return deny(409,'You are not in that ladder any more. Refresh and try again.');
    if(from==='own' ? !run.paid : !entry.entryPaid) return deny(409,'Only a ladder you entered with Coins can be swapped.');
    if(to==='own' ? run&&!run.finished : all.some(f=>f.target===to)) return deny(409,'You are already in that ladder.');
    if((await ckLadderNowState(kv2,from==='own'?uid:from,now)).playing) return deny(409,"This ladder's game has started. You can swap after the result.");
    let who='My own ladder', view;
    const kept=entry?await ckCopyDone(kv2,entry):[];
    const done=await blaLocked(BLT_LOCK,async()=>{
      const uow=bltUow(kv2);
      if(!(await uow.get(BK.acct(uid)))) throw new BltErr(409,'Open a Coins account first.');
      const c=entry?await ckCompoundFollowCoins(kv2,entry):{startCoins:run.startCoins,coins:run.stake,wins:run.wins||0};
      if(c.lost || !(c.coins>0)) throw new BltErr(409,'That ladder is over.');
      await ckKeepCopies(uow,uid,kept);
      const joinedAtLevel=entry?Number(entry.joinedAtLevel)||1:Math.max(1,run.level-(run.wins||0)), level=Math.min(10,joinedAtLevel+c.wins);
      if(to==='own') {
        uow.put(ckGameKey(uid),{level,startCoins:c.startCoins,stake:c.coins,finished:false,lastPickDay:run?.lastPickDay||null,pick:null,paid:true,wins:c.wins,baseWins:c.wins,entryId:entry.joinedAt});
        await ckPutFollow(uow,uid,entry,null);
      } else {
        who=to==='tiffany_ai'?'Tiffany_ai (AI Ladders)':(await ckIdentity(kv2,to)).displayName;
        const st=await ckLadderNowState(kv2,to,now);
        view={...(entry||{following:true,stakePct:1,autoPrepare:true,entryPaid:true,startCoins:run.startCoins,joinedAt:run.entryId,joinedAtLevel,prizeEligible:joinedAtLevel===1,nftEligible:joinedAtLevel===1}),target:to,targetName:who,base:{coins:c.coins,wins:c.wins},coins:c.coins,wins:c.wins,since:nowIso,fromDay:st.fromDay||null,updatedAt:nowIso};
        if(entry) await ckPutFollow(uow,uid,entry,view);
        else {
          const first=await uow.get(ckFollowKey(uid));
          if(ckActiveFollow(first)) uow.put(ckMoreKey(uid),[...await uow.get(ckMoreKey(uid),()=>[]),view]); else uow.put(ckFollowKey(uid),view);
          uow.put(ckGameKey(uid),{...run,finished:true,swapped:true,pick:run.pick?.status==='PENDING'?null:run.pick,endedAt:nowIso});
        }
      }
      await uow.commit();
      return {swapped:true,to,name:who,level,coins:c.coins};
    }).catch(e=>e instanceof BltErr?e:Promise.reject(e));
    return done instanceof BltErr?deny(done.status||409,done.message):json2(200,{...done,neverPlacesBets:true});
  }));
}
const ckGameOut = run => run && {...run,canCashOut:!!run.paid&&!run.finished&&run.pick?.status!=='PENDING'&&(run.wins||0)>=CK_CASHOUT_MIN_WINS,cashOutAfter:CK_CASHOUT_MIN_WINS};
async function ckGameSettle(kv2,uid,now) {
  const key=ckGameKey(uid);
  return blaLocked(key,async()=>{
    const run=await kv2.get(key);
    if(run?.pick?.status!=='PENDING' || run.pick.legs.some(l=>Date.parse(l.tipUTC)>+now)) return run || null;
    const {grade}=await ckGameRules();
    let next=await grade(run,id=>bltBox(bltFetch,id,+now).catch(()=>null),bltLegResult);
    if(next===run) return run;
    // Members who joined this ladder are paid from this list. It is saved first, once per pick.
    const log=await kv2.get(ckGameResultsKey(uid))||[];
    if(!log.some(r=>r.postedAt===run.pick.postedAt)) await kv2.set(ckGameResultsKey(uid),[...log,{postedAt:run.pick.postedAt,tipUTC:new Date(Math.min(...run.pick.legs.map(l=>Date.parse(l.tipUTC)))).toISOString(),day:run.pick.day,level:run.pick.level,status:next.pick.status,odds:next.pick.status==='HIT'?next.stake/run.stake:null,pickOdds:run.pick.odds,stake:run.pick.stake??run.stake,legs:run.pick.legs.map(l=>({player:l.player,market:l.market,side:l.side,lineNum:l.lineNum}))}].slice(-300));
    if(run.paid) {
      if(next.pick.status==='HIT') next={...next,wins:(run.wins||0)+1};
      if(next.pick.status==='MISS') next={...next,finished:true,lost:true,endedAt:now.toISOString()};
      if(next.finished) return ckOwnLadderPost(kv2,uid,next.lost?next:{...next,endedAt:now.toISOString()},'settle',next.lost?0:Math.round(next.stake*100),now.toISOString());
    }
    await kv2.set(key,next);
    return next;
  });
}
async function ckGamePersonal(kv2,uid,now,b) {
  if(!b || b.action==='record') {
    if(b && Object.keys(b).some(k=>!['mode','action'].includes(k))) return deny(400,'Results are verified by the site');
    return json2(200,{run:ckGameOut(await ckGameSettle(kv2,uid,now))});
  }
  const key=ckGameKey(uid);
  return blaLocked(key,async()=>{
    const current=await kv2.get(key);
    if(b.action==='start' || b.action==='reset') {
      if(b.action==='start' && current) return deny(409,'Your ladder is already started');
      if(b.action==='reset' && !current?.finished) return deny(409,'Finish this run first');
      const startCoins=[50,100,200].includes(Number(b.startCoins))?Number(b.startCoins):0;
      if(!startCoins) return deny(400,'Choose 50, 100 or 200 Coins');
      if((await ckFollows(kv2,uid)).length>=CK_MAX_LADDERS) return deny(409,`You can be in ${CK_MAX_LADDERS} ladders at once. Cash out or leave one first.`);
      const run={level:1,startCoins,stake:startCoins,finished:false,lastPickDay:current?.lastPickDay||null,pick:null};
      if(await ckOwnLadderLive(kv2,uid)) {
        Object.assign(run,{paid:true,wins:0,entryId:now.toISOString()});
        try { await ckOwnLadderPost(kv2,uid,run,'entry',-startCoins*100,now.toISOString()); } catch(e) { if(e instanceof BltErr) return deny(e.status||409,e.message==='Not enough Coins for that stake'?`You need ${startCoins} Coins to enter.`:e.message); throw e; }
      } else await kv2.set(key,run);
      return json2(200,{run:ckGameOut(run)});
    }
    if(b.action==='cashout') {
      if(!ckGameOut(current)?.canCashOut) return deny(409,`Cash out opens after ${CK_CASHOUT_MIN_WINS} hits, while no pick is waiting.`);
      const done={...current,finished:true,cashedOut:true,endedAt:now.toISOString()};
      try { await ckOwnLadderPost(kv2,uid,done,'cashout',Math.round(current.stake*100),now.toISOString()); } catch(e) { if(e instanceof BltErr) return deny(e.status||409,e.message); throw e; }
      return json2(200,{run:ckGameOut(done),paid:current.stake});
    }
    if(b.action!=='picks') return deny(400,'Unknown ladder action');
    if(Object.keys(b).some(k=>!['action','mode','ids','shared'].includes(k))) return deny(400,'Select published props, not prices or results');
    const {lockPick,memberAlert}=await ckGameRules();
    const svc=await getCkSlateService();
    const [slate,games]=await Promise.all([svc.buildSlate({kv:kv2,testerCards:await ckResearchCards(kv2,now),forceRefresh:false}),ckGameSchedule(now)]);
    const clock=ckLadderNow(new Date());
    // Owner rule, 25 Dec 2026: every new ladder pick is shared with all members.
    let run;try {run=lockPick(current,b.ids,slate.props||[],games,clock,bltMarket,true);}catch(e){return deny(409,e.message);}
    // Save the review alert with the publication, not when a follower first opens Bot.
    run.alert=memberAlert(run.pick,uid);
    // A ladder opened before entries cost Coins, with no pick on it yet, pays its entry with its first pick.
    if(!run.paid && !current.lastPickDay && await ckOwnLadderLive(kv2,uid)) {
      Object.assign(run,{paid:true,wins:0,entryId:now.toISOString()});
      try { await ckOwnLadderPost(kv2,uid,run,'entry',-Math.round(run.startCoins*100),now.toISOString()); } catch(e) { if(e instanceof BltErr) return deny(e.status||409,e.message==='Not enough Coins for that stake'?`You need ${run.startCoins} Coins to enter.`:e.message); throw e; }
    } else await kv2.set(key,run);
    return json2(200,{run:ckGameOut(run)});
  });
}
async function ckCopyState(kv2,uid,now) {
  const explicit=await kv2.get(ckCopyKey(uid));
  const old=await kv2.get('ladder/follow/'+uid);
  const {copyWindow,dayOf}=await ckGameRules();
  const schedule=await ckGameSchedule(now);
  const date=dayOf(now),key='ladder/copy-cutoff/'+date;
  const state=await blaLocked(key,async()=>{
    const fresh=copyWindow(schedule,now),saved=await kv2.get(key);
    if(!fresh.tip && !saved)return fresh;
    const tip=Math.min(Date.parse(fresh.tip)||Infinity,Date.parse(saved?.tip)||Infinity);
    const locked=saved?.closed || +now>=tip || (fresh.tip && fresh.locked);
    const memo={tip:new Date(tip).toISOString(),closed:!!locked};
    if(saved?.tip!==memo.tip || saved?.closed!==memo.closed)await kv2.set(key,memo);
    return {tip:memo.tip,locked:!!locked||!fresh.tip,reason:locked?'Locked until tomorrow':fresh.reason};
  });
  return {target:explicit ? explicit.target : (old?.following?old.target:null) || null,viewer:uid,what:explicit?.target?explicit.what||'both':null,watching:Object.keys(await kv2.get(ckWatchKey(uid))||{}),...state};
}
// The bell on a leaderboard row: that member's shared picks land in this member's notifications. It copies nothing.
const ckWatchKey = uid => 'ladder/watch/' + uid;
async function ckWatchMember(kv2,uid,now,b) {
  if(Object.keys(b).some(k=>!['action','target','on'].includes(k)) || typeof b.on!=='boolean') return deny(400,'Choose a member and on or off');
  return blaLocked(ckWatchKey(uid),async()=>{
    const list={...await kv2.get(ckWatchKey(uid))||{}};
    if(b.on) {
      const allowed=new Set(await kv2.get(K.members)||[]);for(const raw of ckUsers.keys())allowed.add(CK_ACCOUNT_PREFIX+raw);
      if(typeof b.target!=='string' || (b.target!=='tiffany_ai'&&!allowed.has(b.target)) || b.target===uid) return deny(400,'Choose another listed member');
      if(!list[b.target] && Object.keys(list).length>=50) return deny(409,'You can have 50 bells on. Turn one off first.');
      list[b.target]=list[b.target]||now.toISOString();
    } else delete list[b.target];
    await kv2.set(ckWatchKey(uid),list);
    return json2(200,{watching:Object.keys(list)});
  });
}
// Everyone this member copies: each ladder they joined, and the member picked with the Copy button.
async function ckCopyTargets(kv2,uid) {
  const [follows,copy]=await Promise.all([ckFollows(kv2,uid),kv2.get(ckCopyKey(uid))]), what=copy?.what||'both';
  // A ladder that was joined always shows its ladder picks. The Copy button adds that member's Pro Bettor bets.
  const out=follows.map(f=>f.target===copy?.target&&what!=='ladder'?{...f,what:'both',proSince:copy.since}:{...f,what:'ladder'});
  if(copy?.target && copy.target!==uid && !out.some(f=>f.target===copy.target)) {
    const pref=copy.target==='tiffany_ai'?null:await kv2.get('ladder/copy/'+copy.target);
    if(pref?.allowCopy!==false) out.push({target:copy.target,targetName:copy.target==='tiffany_ai'?'Tiffany_ai (AI Ladders)':await ckPublicName(kv2,copy.target),since:copy.since,joinedAt:copy.since,what});
  }
  return out;
}
async function ckWatchedPicks(kv2,uid) {
  // Copying someone sends their new picks here too, the same as turning their bell on.
  const targets=await ckCopyTargets(kv2,uid), {wants,copyOpenBets,SHARED_SINCE}=targets.length?await import('./my-bets.mjs'):{}, clock=+ckLadderNow(new Date());
  const list={}, out=[], copied=new Set(), pros=new Map();
  for(const f of targets) { if(wants(f.what,'pro')) pros.set(f.target,ckProFollow(f)); if(wants(f.what,'ladder')) list[f.target]=f.since||f.joinedAt||f.updatedAt||new Date().toISOString(), copied.add(f.target); }
  // A copied member's new bet says so, and points to Copy Bets. A bell alone keeps the short title.
  const belled=new Set(Object.keys(await kv2.get(ckWatchKey(uid))||{}));
  const say=(id,who,item,mine=copied.has(id)&&item.kind!=='unit')=>({title:`${who}${mine?' placed a bet. Check your Copy Bets':''}: ${item.player} ${item.line} ${item.prop}`.slice(0,160),...(mine?{copied:true}:{})});
  // Your own cancelled bets, and a cancelled ladder pick from anyone you copy.
  for(const x of await kv2.get(ckCancelLogKey(uid))||[]) out.push({at:x.at,id:x.id,title:x.title});
  for(const id of copied) if(id!=='tiffany_ai') for(const x of await kv2.get(ckCancelLogKey(id))||[]) if(x.ladder && String(x.at)>=String(list[id])) out.push({at:x.at,id:x.id,copied:true,title:`${await ckPublicName(kv2,id)} cancelled a bet: ${x.what}`.slice(0,160)});
  // Singles and two-leg parlays of a copied member: an alert while there is still time before the game (owner, 28 Dec 2026).
  for(const [id,f] of pros) if(id!=='tiffany_ai') {
    const [slips,hand,log,name]=await Promise.all([kv2.get(BK.slips(id)),kv2.get('props/picks/'+id),kv2.get(ckCancelLogKey(id)),ckPublicName(kv2,id)]), who=/@/.test(name)?'A member':name;
    for(const r of copyOpenBets(f,{slips,hand},BLT_MARKET_NAMES,clock)) out.push({at:r.at,id:'w'+blaHash('sha256').update(r.id).digest('hex').slice(0,20),copied:true,title:`${who} placed a bet. Check your Copy Bets: ${r.legs.map(l=>`${l.player} ${l.pick}`).join(' + ')}`.slice(0,160)});
    for(const x of log||[]) if(!x.ladder && x.placedAt && Date.parse(x.placedAt)>Math.max(Date.parse(SHARED_SINCE),Date.parse(f.since)||0)) out.push({at:x.at,id:x.id,copied:true,title:`${who} cancelled a bet: ${x.what}`.slice(0,160)});
  }
  Object.assign(list,await kv2.get(ckWatchKey(uid))||{});
  if(pros.has('tiffany_ai')) list.tiffany_ai??=pros.get('tiffany_ai').since;
  if(!Object.keys(list).length) return out;
  const {memberAlert}=await ckGameRules();
  for(const [id,since] of Object.entries(list)) {
    if(id==='tiffany_ai') {
      const now=ckLadderNow(new Date());
      for(const item of await ckTiffanyReviewRecords(kv2,await ckGameSchedule(now),now)) if(String(item.postedAt)>=String(since) && (belled.has(id) || (item.kind==='unit'?pros.has(id):copied.has(id)))) out.push({at:item.postedAt,id:'w'+item.id.slice(0,20),...say(id,'AI Tiffany',item,item.kind==='unit'&&pros.has(id))});
      continue;
    }
    const run=await kv2.get(ckGameKey(id)), pref=await kv2.get('ladder/copy/'+id), item=memberAlert(run?.pick,id);
    if(!item || run.alert?.id!==item.id || String(item.postedAt)<String(since) || (pref?.allowCopy===false && !(Date.parse(pref.updatedAt)<Date.parse(item.postedAt)))) continue;
    const name=await ckPublicName(kv2,id); // never show an email address as a name
    out.push({at:item.postedAt,id:'w'+blaHash('sha256').update(item.id).digest('hex').slice(0,20),...say(id,/@/.test(name)?'A member':name,item)});
  }
  return out;
}
async function ckCopyMember(kv2,uid,now,b) {
  if(b.action==='stop-copy' && Object.keys(b).length===1) return blaLocked(ckCopyKey(uid),async()=>{
    await kv2.set(ckCopyKey(uid),{target:null,since:now.toISOString()});return json2(200,{target:null});
  });
  const {COPY_WHAT}=await import('./my-bets.mjs');
  if(b.what!==undefined && !COPY_WHAT.includes(b.what)) return deny(400,'Choose ladder, pro or both');
  // Changing what is copied keeps the same member, so it works at any time of day.
  if(b.action==='copy-what') return blaLocked(ckCopyKey(uid),async()=>{
    const cur=await kv2.get(ckCopyKey(uid));
    if(!b.what || Object.keys(b).some(k=>!['action','what'].includes(k))) return deny(400,'Choose ladder, pro or both');
    if(!cur?.target) return deny(409,'Copy a member first');
    await kv2.set(ckCopyKey(uid),{...cur,what:b.what});return json2(200,{target:cur.target,what:b.what});
  });
  if(Object.keys(b).some(k=>!['action','target','what'].includes(k))) return deny(400,'Only a member is required');
  return blaLocked(ckCopyKey(uid),async()=>{
    const allowed=new Set(await kv2.get(K.members)||[]);for(const raw of ckUsers.keys())allowed.add(CK_ACCOUNT_PREFIX+raw);
    if(typeof b.target!=='string' || (b.target!=='tiffany_ai'&&!allowed.has(b.target)) || b.target===uid) return deny(400,'Choose another listed member');
    const state=await ckCopyState(kv2,uid,now);
    const posted=ckLadderNow(new Date());
    if(state.locked || Date.parse(state.tip)<=+posted) return deny(409,state.reason||'Locked until tomorrow');
    const what=b.what||(state.target===b.target&&state.what)||'both';
    if(state.target!==b.target) await kv2.set(ckCopyKey(uid),{target:b.target,since:posted.toISOString(),what});
    else if(b.what) await kv2.set(ckCopyKey(uid),{since:posted.toISOString(),...await kv2.get(ckCopyKey(uid)),target:b.target,what});
    return json2(200,{...state,target:b.target,what});
  });
}
// Tiffany's own published, still-open picks.
async function ckTiffanyReviewRecords(kv2,games,clock) {
  const {tiffanyReviewAlert}=await ckGameRules(), records=[];
  const official=await ckOfficialLadderState(kv2), rules=await ckLoadOfficialLadder();
  const slot=rules.CK_OFFICIAL_LADDER.days.find(day=>day.day===official.pendingSlot?.day);
  const value=await kv2.get('tiffany/unit-value-pro') || rules.CK_TIFFANY_UNIT_VALUE_PRO;
  const published=rules.ckTiffanyAlertLadderBet(official), unit=rules.ckTiffanyAlertUnitValueBet(value);
  for(const [type,card,origin] of [['ladder',published,slot],['unit',unit,value]]) {
    const fields=tiffanyReviewAlert(type,card,origin,games,clock);
    if(!fields)continue;
    const postedAt=new Date(origin.postedAt).toISOString();
    const id=blaHash('sha256').update(JSON.stringify([type,postedAt,card.level,fields])).digest('hex').slice(0,32);
    records.push({id,source:'tiffany_ai',who:'Tiffany AI',kind:type,postedAt,...fields});
  }
  return records;
}
async function ckBotPickAlerts(kv2,uid,now) {
  const {openAlertPublication,memberAlert}=await ckGameRules();
  const games=await ckGameSchedule(now);
  const clock=ckLadderNow(new Date());
  const copy=await kv2.get(ckCopyKey(uid)), legacy=await kv2.get('ladder/follow/'+uid);
  const target=copy ? copy.target : (legacy?.following?legacy.target:null);
  const records=[], {wants,copyOpenBets}=await import('./my-bets.mjs'), what=copy?copy.what||'both':'ladder';
  const named=target&&target!=='tiffany_ai'?await ckPublicName(kv2,target):'', who=/@/.test(named)?'A member':named;
  if(target && target!=='tiffany_ai' && wants(what,'pro')) {
    const [slips,hand]=await Promise.all([kv2.get(BK.slips(target)),kv2.get('props/picks/'+target)]);
    for(const r of copyOpenBets({target,since:copy.since},{slips,hand},BLT_MARKET_NAMES,+clock)) records.push({id:r.id,source:target,who,kind:r.legs.length>1?'parlay':'single',postedAt:r.at,player:r.legs.map(l=>l.player).join(' + '),prop:'',line:r.legs.map(l=>l.pick).join(' + '),legs:r.legs,odds:r.odds,stake:null,stakeUnit:null});
  }
  if(target && target!=='tiffany_ai' && wants(what,'ladder')) {
    const run=await kv2.get(ckGameKey(target));
    const pref=await kv2.get('ladder/copy/'+target);
    const pick=run?.pick;
    const item=memberAlert(pick,target);
    const withdrawn=pref?.allowCopy===false && !(Date.parse(pref.updatedAt)<Date.parse(item?.postedAt));
    if(item && run.alert?.id===item.id && !withdrawn && openAlertPublication(pick.postedAt,pick.legs,games,clock)) records.push({...item,who,kind:'ladder'});
    // Legacy personal picks have no verified publication/locked pick stake.
    // Never expose a member's balance as the stake of a shared pick.
  }
  records.push(...await ckTiffanyReviewRecords(kv2,games,clock));
  const seen=await kv2.get('bot/accepted/'+uid)||[];
  return records.map(r=>({...r,accepted:seen.includes(r.id)}));
}

async function handleLadderApi(req, route, m, user, kv2, now) {
  now = ckLadderNow(now);
  const guest = !user || !user.id || user.id === "guest" || (user.roles && user.roles.includes("guest"));
  if (route === "ladder/official") {
    if (m !== "GET") return deny(405, "GET only");
    return json2(200, await ckOfficialLadderState(kv2));
  }
  if (guest) return deny(401, "Sign in required");
  if (route === "ladder/personal") {
    if (m === 'GET' && new URL(req.url).searchParams.get('mode') === 'member-game') return ckGamePersonal(kv2,user.id,now,null);
    const key = "ladder/personal/" + user.id;
    const official = await ckLoadOfficialLadder();
    const { bankroll, currency } = await ckMemberBankroll(kv2, user, now);
    const capInfo = await ckMemberBankroll(kv2, user, now);
    const viewOf = async () => ({ ...ckPersonalLadderView(await kv2.get(key) || {}, bankroll, currency, official), maxStakePct: capInfo.maxStakePct, maxStake: capInfo.maxStake, stake1Allowed: capInfo.maxStakePct >= 1, stake2Allowed: capInfo.maxStakePct >= 2 });
    if (m === "GET") return json2(200, await viewOf());
    if (m !== "POST") return deny(405, "GET or POST only");
    const b = await body(req);
    const action = b && b.action;
    if (b?.mode === 'member-game') return ckGamePersonal(kv2,user.id,now,b);
    let row = await kv2.get(key) || {};
    if (action === "start") {
      if (b && b.startCoins != null && b.startCoins !== "") {
        const startCoins = ckStartCoinsOf(b.startCoins);
        if (!startCoins || startCoins === 150) return deny(400, "Choose 50, 100 or 200 starting coins. 200 is the maximum.");
        row = {
          startCoins,
          startingStake: startCoins,
          balance: startCoins,
          level: 1,
          streak: 0,
          pnl: 0,
          completedLadders: Number(row.completedLadders) || 0,
          picks: [],
          history: [{ at: now.toISOString(), action: "start", startCoins, startingStake: startCoins, level: 1 }],
          allowCopy: !!row.allowCopy,
          joinedAtLevel: 1,
          prizeEligible: true,
          startedAt: now.toISOString(),
        };
        await kv2.set(key, row);
        return json2(200, ckPersonalLadderView(row, bankroll, currency, official));
      }
      const stakePct = ckStakePctOf(b.stakePct ?? b.pct ?? b.startPct);
      if (stakePct !== 1 && stakePct !== 2) return deny(400, "Choose 1% or 2% of your port (bankroll).");
      const cap = await ckMemberBankroll(kv2, user, now);
      if (stakePct > cap.maxStakePct) return deny(400, `Your account max stake is ${cap.maxStakePct}% of port. Ladder entry cannot exceed that cap.`);
      const startingStake = r2(bankroll * (stakePct / 100));
      if (startingStake > cap.maxStake) return deny(400, `Ladder stake cannot exceed ${cap.maxStakePct}% of your port.`);
      if (!(startingStake > 0)) return deny(409, "Save a bankroll on your account before starting a personal ladder.");
      row = {
        stakePct,
        bankrollAtStart: bankroll,
        startingStake,
        balance: startingStake,
        level: 1,
        streak: 0,
        pnl: 0,
        completedLadders: Number(row.completedLadders) || 0,
        picks: [],
        history: [{ at: now.toISOString(), action: "start", stakePct, startingStake, bankroll, level: 1 }],
        allowCopy: !!row.allowCopy,
        joinedAtLevel: 1,
        prizeEligible: true,
        startedAt: now.toISOString(),
      };
      await kv2.set(key, row);
      return json2(200, ckPersonalLadderView(row, bankroll, currency, official));
    }
    if (action === "allow-copy") {
      if (b.allowCopy === false || b.allow === false) return deny(409, "Everyone in the Ladder Challenge shares their ladder picks.");
      row = { ...row, allowCopy: true };
      await kv2.set(key, row);
      await kv2.set("ladder/copy/" + user.id, { allowCopy: !!row.allowCopy, updatedAt: now.toISOString() });
      return json2(200, ckPersonalLadderView(row, bankroll, currency, official));
    }
    if (!ckStakePctOf(row.stakePct) && !ckStartCoinsOf(row.startCoins)) return deny(409, "Start your personal ladder with 50, 100 or 200 coins first.");
    if (action === "record") {
      const result = String(b.result || "").toUpperCase();
      if (!["WON", "LOST", "VOID"].includes(result)) return deny(400, "Mark the ladder slip WON, LOST, or VOID.");
      const odds = Number(b.odds);
      const publishedOdds = Number.isFinite(odds) && odds > 1 ? odds : null;
      if (result === "WON" || result === "LOST") {
        const oddsError = ckMinLadderOddsError(publishedOdds, Array.isArray(row.picks) ? row.picks.length : 0);
        if (oddsError) return deny(400, oddsError);
      }
      const stake = r2(row.balance || row.startingStake);
      let balance = stake;
      let level = Math.max(1, Math.min(10, Number(row.level) || 1));
      let streak = Number(row.streak) || 0;
      let completedLadders = Number(row.completedLadders) || 0;
      let pnlDelta = 0;
      if (result === "WON") {
        if (publishedOdds) balance = r2(stake * publishedOdds);
        pnlDelta = r2(balance - stake);
        streak += 1;
        if (level >= 10) completedLadders += 1;
        else level += 1;
      } else if (result === "LOST") {
        balance = 0;
        pnlDelta = r2(-stake);
        streak = 0;
        level = 1;
      }
      const history = Array.isArray(row.history) ? row.history.slice() : [];
      history.push({ at: now.toISOString(), action: "record", result, stake, odds: publishedOdds, balance, level, pnlDelta });
      row = { ...row, balance: result === "LOST" ? row.startingStake : balance, level: result === "LOST" ? 1 : level, streak, completedLadders, pnl: r2((Number(row.pnl) || 0) + pnlDelta), history, lastResult: result };
      if (result === "LOST") row.history.push({ at: now.toISOString(), action: "reset", reason: "loss" });
      await kv2.set(key, row);
      return json2(200, ckPersonalLadderView(row, bankroll, currency, official));
    }
    if (action === "reset") {
      const history = Array.isArray(row.history) ? row.history.slice() : [];
      history.push({ at: now.toISOString(), action: "reset" });
      row = { ...row, level: 1, balance: row.startingStake, streak: 0, picks: [], resetAt: now.toISOString(), history };
      await kv2.set(key, row);
      return json2(200, ckPersonalLadderView(row, bankroll, currency, official));
    }
    if (action === "picks") {
      const picks = Array.isArray(b.picks) ? b.picks.slice(0, 4).map((leg) => ({
        player: blaLine(leg && leg.player, 80),
        market: blaLine(leg && leg.market, 40),
        line: blaLine(leg && leg.line, 20),
        game: blaLine(leg && leg.game, 40),
        odds: Number.isFinite(Number(leg && leg.odds)) ? Number(leg.odds) : null,
      })).filter((leg) => leg.player) : [];
      if (picks.length) {
        if (picks.length > 2) return deny(400, "Ladder Challenge bets allow one single or one 2-leg parlay.");
        const oddsError = ckMinLadderOddsError(ckCombinedOdds(picks, b.odds), picks.length);
        if (oddsError) return deny(400, oddsError);
      }
      row = { ...row, picks };
      await kv2.set(key, row);
      return json2(200, ckPersonalLadderView(row, bankroll, currency, official));
    }
    return deny(400, "Unknown ladder action.");
  }
  if (route === "ladder/house") {
    if (m !== "GET") return deny(405, "GET only");
    if (!isAdmin(user)) return deny(403, "Owner only.");
    const house = await kv2.get(CK_LADDER_HOUSE_KEY) || { paidOutC: 0, entriesC: 0, cashouts: 0, log: [] };
    return json2(200, { unlimited: true, entriesIn: r2(house.entriesC / 100), paidOut: r2(house.paidOutC / 100), net: r2((house.entriesC - house.paidOutC) / 100), cashouts: house.cashouts, log: (house.log || []).slice(0, 100).map((r) => ({ ...r, invested: r2(r.investedC / 100), paid: r2(r.paidC / 100) })) });
  }
  if (route === "ladder/tokens") {
    if (!user.roles.includes("member") && !isAdmin(user)) return deny(403, "Members only");
    if (m !== "GET" && m !== "POST") return deny(405, "GET or POST only");
    return ckTokens(kv2, user, now, m === "POST" ? await body(req) : null);
  }
  if (route === "ladder/follow") {
    const key = "ladder/follow/" + user.id;
    if (m === 'GET' && new URL(req.url).searchParams.get('mode')==='member-copy') {
      const state=await ckCopyState(kv2,user.id,now);
      return json2(200,{...state,targetName:state.target?state.target==='tiffany_ai'?'Tiffany AI':await ckPublicName(kv2,state.target):null});
    }
    if (m === "GET") {
      await ckLadderSweep(kv2, user.id, now);
      const follow = await kv2.get(key) || { following: false };
      const { bankroll } = await ckMemberBankroll(kv2, user, now);
      if (follow.following && follow.target) {
        follow.currentLevel = await ckTargetLadderLevel(kv2, follow.target);
      }
      const official = await ckOfficialLadderState(kv2);
      const compounded = follow.following ? await ckCompoundFollowCoins(kv2, follow) : {};
      const crowns = await ckLadderCrowns(kv2, user.id, { ...follow, ...compounded }, now);
      return json2(200, { ...ckFollowView({ ...follow, ...compounded }, bankroll), crowns, followedLadder: await ckFollowedLadderView(kv2, { ...follow, ...compounded }, official), viewer: user.id, maxLadders: CK_MAX_LADDERS, ladders: await Promise.all((await ckFollows(kv2, user.id)).map(async (f) => {
        const full = { ...f, currentLevel: await ckTargetLadderLevel(kv2, f.target), ...await ckCompoundFollowCoins(kv2, f) };
        const { playing } = await ckLadderNowState(kv2, f.target, now), view = ckFollowView(full, bankroll);
        return { ...view, canCashOut: view.canCashOut && !playing, canSwap: !!f.entryPaid && !full.lost && !playing, myLevel: Math.min(10, (Number(full.joinedAtLevel) || 1) + (full.wins || 0)), playing, followedLadder: await ckFollowedLadderView(kv2, full, official) };
      })) });
    }
    if (m !== "POST") return deny(405, "GET or POST only");
    const b = await body(req);
    if (b.action === 'copy-member' || b.action==='stop-copy' || b.action==='copy-what') return ckCopyMember(kv2,user.id,now,b);
    if (b.action === 'swap') return ckSwapLadder(kv2,user.id,now,b);
    if (b.action === 'watch-member') return ckWatchMember(kv2,user.id,now,b);
    if (b.action === 'accept-alert') {
      if (typeof b.id !== 'string' || b.id.length > 500) return deny(400,'Choose a current alert');
      const key='bot/accepted/'+user.id;
      return blaLocked(key,async()=>{
        const records=await ckBotPickAlerts(kv2,user.id,now);
        if(!records.some(r=>r.id===b.id)) return deny(404,'Alert unavailable');
        const ids=await kv2.get(key)||[];
        if(!ids.includes(b.id)) await kv2.set(key,[b.id,...ids].slice(0,150));
        return json2(200,{accepted:true,neverPlacesBets:true});
      });
    }
    if (b.action === "disable-auto-prepare") {
      if (Object.keys(b).length !== 1 || new URL(req.url).search) {
        return deny(400, "Disabling auto-preparation does not accept additional parameters.");
      }
      // Share the write lock with follow selection and opt-out so a simultaneous request
      // cannot cause this preference-only update to restore a replaced or removed follow.
      return blaLocked(key, async () => {
        const follow = await kv2.get(key);
        if (follow?.following !== true || typeof follow.target !== "string" || !follow.target.trim()) {
          return deny(409, "There is no active ladder follow.");
        }
        if (follow.autoPrepare !== false) await kv2.set(key, { ...follow, autoPrepare: false });
        return json2(200, { following: true, autoPrepare: false });
      });
    }
    // Cash out and leave act on the ladder named in "target", or on the first one when none is named.
    const pickFollow = async () => { const all = await ckFollows(kv2, user.id); return b.target ? all.find((f) => f.target === b.target) : all[0]; };
    if (b.action === "cashout") {
      await ckLadderSweep(kv2, user.id, now);
      return blaLocked(ckEntryLock(user.id), async () => {
        const follow = await pickFollow();
        if (!follow || !(Number(follow.startCoins) > 0)) return deny(409, "There is no ladder entry with coins to cash out.");
        const c = await ckCompoundFollowCoins(kv2, follow);
        if (c.lost || !(c.coins > 0)) return deny(409, "This ladder entry has lost, so there is nothing to cash out.");
        if ((c.wins || 0) < CK_CASHOUT_MIN_WINS) return deny(409, `Cash out opens after ${CK_CASHOUT_MIN_WINS} wins since you joined. You have ${c.wins || 0}.`);
        if (follow.entryPaid && (await ckLadderNowState(kv2, follow.target, now)).playing) return deny(409, "This ladder's game has started. You can cash out after the result.");
        // A paid entry gets the full total back; an entry from before entries were paid gets the growth only.
        const paid = await ckEndFollow(kv2, user.id, follow, c, now, "win", "Ladder cash out").catch((e) => e instanceof BltErr ? e : Promise.reject(e));
        if (paid instanceof BltErr) return deny(paid.status || 409, paid.message);
        return json2(200, { following: false, target: null, updatedAt: now.toISOString(), lastCashout: { target: follow.target, invested: c.startCoins, total: c.coins, paid: r2(paid / 100), wins: c.wins, at: now.toISOString() }, cashedOut: true, paid: r2(paid / 100), neverPlacesBets: true });
      });
    }
    if (b.action === "unfollow" || b.following === false) {
      await ckLadderSweep(kv2, user.id, now);
      return blaLocked(ckEntryLock(user.id), async () => {
        const prior = await pickFollow();
        if (prior) {
          if (prior.entryPaid && Number(prior.startCoins) > 0) {
            if ((await ckLadderNowState(kv2, prior.target, now)).playing) return deny(409, "This ladder's game has started. You can leave after the result.");
            // Leaving before any result hands the entry back; once a day has settled the entry stays in the ladder.
            const c = await ckCompoundFollowCoins(kv2, prior);
            const out = await ckEndFollow(kv2, user.id, prior, c, now, (c.wins || 0) === 0 ? "void" : "loss", (c.wins || 0) === 0 ? "Left ladder before any result" : "Left ladder").catch((e) => e instanceof BltErr ? e : Promise.reject(e));
            if (out instanceof BltErr) return deny(out.status || 409, out.message);
          } else await blaLocked(BLT_LOCK, async () => { const uow = bltUow(kv2); await ckPutFollow(uow, user.id, prior, null); await uow.commit(); });
        }
        return json2(200, { following: false, target: null, updatedAt: now.toISOString(), label: "Not following", prizeEligible: null, joinedAtLevel: null, neverPlacesBets: true });
      });
    }
    let cap = await ckMemberBankroll(kv2, user, now);
    if (Number(b.coins ?? b.startCoins) > 0 && await ckOpenChosenCoins(kv2, user, cap.me, now.toISOString())) cap = await ckMemberBankroll(kv2, user, now);
    const requestedCoins = Number(b.coins ?? b.startCoins);
    const useCoins = Number.isFinite(requestedCoins) && requestedCoins > 0;
    const stakePct = ckFollowStakePctOf(b.stakePct ?? b.pct) || 1;
    if (!useCoins && stakePct > cap.maxStakePct) return deny(400, `Follow Bet stake cannot exceed your ${cap.maxStakePct}% port cap.`);
    // Owner rule, 25 Dec 2026: a ladder is entered with exactly 50, 100 or 200 Coins, never a cut-down amount.
    const startCoins = useCoins ? requestedCoins : null;
    if (useCoins && ![50, 100, 200].includes(startCoins)) return deny(400, "Choose 50, 100 or 200 Coins.");
    const autoPrepare = b.autoPrepare !== false;
    let target = String(b.target || "").trim();
    let targetName = "Tiffany_ai (AI Ladders)";
    if (target === "Tiffany_ai" || target === "tiffany" || target === "Ai_Tiffany" || target === "Tiffany_AI") target = "tiffany_ai";
    if (target !== "tiffany_ai") {
      const ids = new Set(await kv2.get(K.members) ?? []);
      for (const raw of ckUsers.keys()) ids.add(CK_ACCOUNT_PREFIX + raw);
      let found = null;
      for (const id of ids) {
        const ident = await ckIdentity(kv2, id);
        if (id === target || ident.username === target || ident.displayName === target) { found = { id, ident }; break; }
      }
      if (!found) return deny(404, "That member is not on the leaderboard.");
      if (found.id === user.id) return deny(400, "You cannot follow your own ladder.");
      target = found.id;
      targetName = found.ident.displayName;
    }
    await ckLadderSweep(kv2, user.id, now);
    return blaLocked(ckEntryLock(user.id), async () => {
    const active = await ckFollows(kv2, user.id), first = await kv2.get(key) || {};
    const known = active.find((f) => f.target === target);
    // A free entry in the first place is replaced, as before. A paid one is kept, and the new ladder joins beside it.
    const extra = !known && first.following && first.entryPaid;
    const existing = known || first;
    const currentLevel = await ckTargetLadderLevel(kv2, target);
    const sameTarget = existing.following && existing.target === target;
    const joinedAtLevel = sameTarget && existing.joinedAtLevel ? Math.max(1, Math.min(10, Number(existing.joinedAtLevel) || currentLevel)) : currentLevel;
    const prizeEligible = joinedAtLevel === 1;
    // Each entry's payment is named by its joining time, so two entries can never share one.
    const freeAt = () => { let at = +now; while (active.some((f) => Date.parse(f.joinedAt) === at)) at++; return new Date(at).toISOString(); };
    const joinedAt = sameTarget && existing.joinedAt ? existing.joinedAt : freeAt();
    const state = await ckLadderNowState(kv2, target, now);
    if (extra) {
      if (!useCoins) return deny(409, "Choose how many Coins to enter this ladder with.");
      const own = await kv2.get(ckGameKey(user.id));
      if (active.length + (own && !own.finished ? 1 : 0) >= CK_MAX_LADDERS) return deny(409, `You can be in ${CK_MAX_LADDERS} ladders at once. Cash out or leave one first.`);
    }
    let entryPaid = sameTarget && existing.entryPaid === true;
    let keptStart = startCoins;
    if (entryPaid) keptStart = Number(existing.startCoins) || startCoins;
    else if (useCoins && startCoins > 0) {
      const took = await blaLocked(BLT_LOCK, async () => {
        const uow = bltUow(kv2);
        const acct = await uow.get(BK.acct(user.id));
        if (!acct) return false;
        if (acct.frozen) throw new BltErr(403, "Your Coins account is frozen");
        await bltPost(uow, user.id, "stake", -Math.round(startCoins * 100), now.toISOString(), { ref: "ladder-entry:" + user.id + ":" + joinedAt, audit: { by: "system", reason: "Ladder entry", target } });
        const house = await uow.get(CK_LADDER_HOUSE_KEY, () => ({ paidOutC: 0, entriesC: 0, cashouts: 0, log: [] }));
        house.entriesC += Math.round(startCoins * 100);
        uow.put(CK_LADDER_HOUSE_KEY, house);
        await uow.commit();
        return true;
      }).catch((e) => e instanceof BltErr ? e : Promise.reject(e));
      if (took instanceof BltErr) return deny(took.status || 409, /^Not enough Coins/.test(took.message) ? `You need ${startCoins} Coins to enter.` : took.message);
      entryPaid = took === true;
    }
    const follow = { following: true, target, targetName, stakePct, startCoins: keptStart, coins: keptStart, entryPaid, autoPrepare, joinedAtLevel, prizeEligible, nftEligible: prizeEligible, currentLevel, joinedAt, updatedAt: now.toISOString(), ...(sameTarget ? { fromDay: existing.fromDay, base: existing.base, since: existing.since } : { fromDay: state.fromDay || void 0 }) };
    const compounded = await ckCompoundFollowCoins(kv2, follow);
    const stored = { ...follow, ...compounded };
    await blaLocked(key, async () => {
      const more = await kv2.get(ckMoreKey(user.id)) || [], at = known ? more.findIndex((f) => f.target === target) : -1;
      if (at >= 0) await kv2.set(ckMoreKey(user.id), more.map((f, i) => i === at ? stored : f));
      else if (extra) await kv2.set(ckMoreKey(user.id), [...more, stored]);
      else await kv2.set(key, stored);
      await kv2.set("ladder/follow-run/" + user.id, { target, joinedAtLevel, prizeEligible, nftEligible: prizeEligible, currentLevel, stakePct, startCoins: stored.startCoins, coins: stored.coins, joinedAt, updatedAt: now.toISOString() });
    });
    const official = await ckOfficialLadderState(kv2);
    return json2(200, { ...ckFollowView(stored, cap.bankroll), followedLadder: await ckFollowedLadderView(kv2, stored, official) });
    });
  }
  if (route === "ladder/auto-slip") {
    if (m !== "GET" && m !== "POST") return deny(405, "GET or POST only");
    const slip = await ckBuildAutoSlip(kv2, user, now, { persist: true });
    return json2(200, slip);
  }
  if (route === "ladder/verify-official") {
    // Verified-only: checks the live day against the official ESPN box score and,
    // only if that source is an official final with a parsed stat line for every
    // leg, records the result. Anything ambiguous is reported back, never guessed,
    // and the ladder stays PENDING. A day that already has a manual result is
    // never touched. Every attempt (settled or not) is appended to the audit log.
    if (m !== "POST") return deny(405, "POST only");
    if (!isAdmin(user)) return deny(403, "Owner only.");
    const rulesMod = await ckLoadOfficialLadder();
    const { ckLadderAutoSettleDay } = await import("./site/ladder-auto-settle.mjs");
    const overrides = (await kv2.get("ladder/official-overrides")) || {};
    const view = rulesMod.ckOfficialLadderView(overrides);
    const day = rulesMod.CK_OFFICIAL_LADDER.days.find((d) => d.day === view.level);
    if (!day) return deny(404, "No active ladder day to verify.");
    const outcome = await ckLadderAutoSettleDay(day, {});
    const logEntry = { day: day.day, checkedAt: new Date().toISOString(), ...outcome };
    const log = (await kv2.get("ladder/settlement-log")) || [];
    await kv2.set("ladder/settlement-log", [...log, logEntry].slice(-200));
    if (outcome.settled) {
      await kv2.set("ladder/official-overrides", { ...overrides, [String(day.day)]: outcome });
    }
    return json2(200, { day: day.day, ...outcome });
  }
  return deny(404, "Unknown ladder route.");
}
async function handleBotApi(req, route, m, user, kv2, now) {
  now = ckLadderNow(now);
  const guest = !user || !user.id || user.id === "guest" || (user.roles && user.roles.includes("guest"));
  const official = await ckOfficialLadderState(kv2);
  const pending = official.pendingPicks || [];
  const parlayCard = pending.find((card) => card.day === official.level) || pending[pending.length - 1] || null;
  const tiffany = {
    name: "AI Tiffany",
    source: "Ai_Tiffany",
    level: official.level,
    tier: official.tier,
    done: official.done,
    total: official.total,
    lastThreeProps: official.lastThreeProps,
    pendingPicks: official.pendingPicks,
    pendingSlot: official.pendingSlot,
    resultedBets: official.resultedBets,
    betHistory: official.betHistory || official.days,
    days: official.days,
    twoLegParlay: parlayCard && Array.isArray(parlayCard.legs) && parlayCard.legs.length === 2 ? parlayCard : null,
    pendingBet: parlayCard,
    minCombinedOdds: official.minCombinedOdds || 1.35,
    minParlayOdds: CK_MIN_PARLAY_ODDS,
    startedFromLevel: 1,
    nftPrizeEligible: true,
    nftPrizeNote: official.nftPrizeNote,
    levelCards: official.levelCards,
    levelCardSummary: official.levelCardSummary,
    neverPlacesBets: true
  };
  if (route === "bot-hub" && m === "GET" && guest) return json2(200, { tiffany: ckGuestLockTiffany(tiffany), yourBot: null, guest: true, locked: true, neverPlacesBets: true });
  if (guest) return deny(401, "Sign in required");
  const key = "bot/state/" + user.id;
  const cap = await ckMemberBankroll(kv2, user, now);
  const personal = ckPersonalLadderView(await kv2.get("ladder/personal/" + user.id) || {}, cap.bankroll, cap.currency, await ckLoadOfficialLadder());
  const followRaw = await kv2.get("ladder/follow/" + user.id) || { following: false };
  if (followRaw.following && followRaw.target) followRaw.currentLevel = await ckTargetLadderLevel(kv2, followRaw.target);
  const follow = ckFollowView(followRaw, cap.bankroll);
  const slip = await ckBuildAutoSlip(kv2, user, now, { persist: true });
  const state = await kv2.get(key) || { ladderPath: "personal", unitMode: "single", ladderPct: Math.min(2, cap.maxStakePct) };
  const yourBot = {
    ...state,
    bankroll: cap.bankroll,
    maxStakePct: cap.maxStakePct,
    maxStake: cap.maxStake,
    personal,
    follow,
    followedLadder: await ckFollowedLadderView(kv2, follow, official),
    nftPrizeEligible: personal.nftPrizeEligible === true,
    nftPrizeNote: personal.nftPrizeNote,
    slip: { ...slip, stake: Math.min(Number(slip.stake) || 0, cap.maxStake) },
    neverPlacesBets: true
  };
  if (route === "bot-hub" && m === "GET") return json2(200, { tiffany, yourBot, guest: false, neverPlacesBets: true });
  if (route === "bot-hub/slip" && (m === "GET" || m === "POST")) return json2(200, yourBot.slip);
  if (route !== "bot-hub" || m !== "POST") return deny(m === "GET" ? 404 : 405, m === "GET" ? "Unknown bot route." : "GET or POST only");
  const b = await body(req);
  const ladderPath = ["tiffany", "member", "personal"].includes(b.ladderPath) ? b.ladderPath : state.ladderPath;
  const unitMode = ["tiffany", "single", "parlay"].includes(b.unitMode) ? b.unitMode : state.unitMode;
  let ladderPct = ckStakePctOf(b.ladderPct ?? state.ladderPct) || 1;
  if (ladderPct > cap.maxStakePct) return deny(400, `Ladder stake cannot exceed your ${cap.maxStakePct}% port cap.`);
  if (ladderPath === "tiffany") {
    const copied = await handleLadderApi(new Request(req.url, { method: "POST", headers: req.headers, body: JSON.stringify({ target: "tiffany_ai", stakePct: ckFollowStakePctOf(b.stakePct) || ladderPct, autoPrepare: b.autoPrepare !== false }) }), "ladder/follow", "POST", user, kv2, now);
    if (copied.status !== 200) return copied;
  } else if (ladderPath === "member") {
    const target = String(b.followTarget || b.target || "").trim();
    if (!target) return deny(400, "Pick a ranked member to copy.");
    const copied = await handleLadderApi(new Request(req.url, { method: "POST", headers: req.headers, body: JSON.stringify({ target, stakePct: ckFollowStakePctOf(b.stakePct) || ladderPct, autoPrepare: b.autoPrepare !== false }) }), "ladder/follow", "POST", user, kv2, now);
    if (copied.status !== 200) return copied;
  } else if (ladderPath === "personal") {
    if (!personal.started) {
      const started = await handleLadderApi(new Request(req.url, { method: "POST", headers: req.headers, body: JSON.stringify({ action: "start", stakePct: ladderPct }) }), "ladder/personal", "POST", user, kv2, now);
      if (started.status !== 200) return started;
    }
  }
  if (unitMode === "tiffany") {
    const copied = await handleLadderApi(new Request(req.url, { method: "POST", headers: req.headers, body: JSON.stringify({ target: follow.target || "tiffany_ai", stakePct: ckFollowStakePctOf(b.stakePct) || Math.min(ladderPct, cap.maxStakePct), autoPrepare: true }) }), "ladder/follow", "POST", user, kv2, now);
    if (copied.status !== 200) return copied;
  }
  if (unitMode === "single" && b.single && b.single.player) {
    if (Array.isArray(b.single.legs) && b.single.legs.length !== 1) return deny(400, "Single bets allow one leg only.");
    const oddsError = ckMinLadderOddsError(ckCombinedOdds([b.single], b.single.odds ?? b.odds));
    if (oddsError) return deny(400, oddsError);
    const posted = await fetchPropsPick(req, user, kv2, now, { ...b.single, kind: "single", stakeMode: "pct", stakeValue: Math.min(Number(b.stakePct) || ladderPct, cap.maxStakePct) });
    if (posted) return posted;
  }
  if (unitMode === "parlay" && Array.isArray(b.legs) && b.legs.some((leg) => leg && leg.player)) {
    const legs = Array.isArray(b.legs) ? b.legs : [];
    if (legs.length !== 2) return deny(400, "A two-leg parlay needs exactly 2 legs with your altered lines.");
    if (legs.length >= 3) return deny(400, "Multis of 3 or more legs are not allowed.");
    const oddsError = ckMinLadderOddsError(ckCombinedOdds(legs, b.odds), legs.length);
    if (oddsError) return deny(400, oddsError);
    const posted = await fetchPropsPick(req, user, kv2, now, { kind: "parlay", legs, player: legs[0].player, market: legs[0].market, line: legs[0].line, stakeMode: "pct", stakeValue: Math.min(Number(b.stakePct) || ladderPct, cap.maxStakePct), odds: b.odds });
    if (posted) return posted;
  }
  const next = { ladderPath, unitMode, ladderPct, followTarget: b.followTarget || state.followTarget || null, updatedAt: now.toISOString() };
  await kv2.set(key, next);
  return handleBotApi(req, "bot-hub", "GET", user, kv2, now);
}
async function fetchPropsPick(req, user, kv2, now, payload) {
  const fake = new Request(req.url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const me = await memberOf(kv2, user, now);
  const sizing = sizingView(me);
  const unit = Math.max(0.01, sizing.unit || 10);
  const bankroll = Math.max(unit, sizing.bankroll || 500);
  const key = "props/picks/" + user.id;
  const picks = await kv2.get(key) || [];
  const b = payload;
  if (b.kind === "parlay" && Array.isArray(b.legs) && b.legs[0] && !b.player) {
    b.player = b.legs[0].player;
    b.market = b.legs[0].market;
    b.line = b.legs[0].line;
  }
  const player = str(b.player, 80);
  const market = str(b.market, 40);
  const line = num2(b.line);
  const legs = Array.isArray(b.legs) ? b.legs : null;
  if (legs && legs.length >= 3) return deny(400, "Multis of 3 or more legs are not allowed. Use one single leg, or one two-leg altered-lines parlay.");
  if (b.kind === "parlay" && (!legs || legs.length !== 2)) return deny(400, "A two-leg parlay needs exactly 2 legs.");
  if (b.kind !== "parlay" && (!player || !market || line === null)) return deny(400, "Choose a prop with a player, market, and line.");
  if (b.kind === "parlay" && picks.some((p) => p.kind === "parlay" && p.result === "PENDING")) return deny(409, "Only one two-leg parlay can be open at a time.");
  if (b.kind !== "parlay" && picks.some((p) => (p.kind || "single") === "single" && p.result === "PENDING")) return deny(409, "One single-leg bet max. Settle the open single before adding another.");
  const maxStakePct = ckMaxStakePctFor(user, me);
  const stakeValue = num2(b.stakeValue);
  if (!(stakeValue > 0) || stakeValue > maxStakePct) return deny(400, `Stake cannot exceed your ${maxStakePct}% port cap.`);
  const units = r2((bankroll * (stakeValue / 100)) / unit);
  const pick = {
    id: "pp" + (picks.length + 1) + "_" + Date.now().toString(36),
    kind: b.kind === "parlay" ? "parlay" : "single",
    player, market, side: "over", line,
    legs: b.kind === "parlay" ? legs.slice(0, 2) : undefined,
    game: str(b.game, 40) || "",
    odds: num2(b.odds) > 1 ? num2(b.odds) : 1.91,
    stakeMode: "pct",
    stakeValue,
    units,
    pct: stakeValue,
    result: "PENDING",
    createdAt: now.toISOString()
  };
  await kv2.set(key, [...picks, pick]);
  return null;
}
async function ckPublicName(kv2, id) {
  const ident = await ckIdentity(kv2, id);
  return ident.displayName && !/@/.test(ident.displayName) ? ident.displayName : "Member"; // never an email address
}
async function readSignalHistory(kv2, now) {
  const [{ getGradedScorecardFromKv, listGuestScorecardDates }, { newestCompletedGuestScorecard, guestSignalRecords }, { replayAdditions }, { formatEtSlateDate }, { followupVersion, keepKingResult }] = await Promise.all([
    import("./site/court-kings/scorecard-server.mjs"),
    import("./site/court-kings/guest-settled-view.mjs"),
    import("./king-prop-replay.mjs"),
    import("./site/court-kings/top-group.mjs"),
    import("./king-followup.mjs"),
  ]);
  const dates = await listGuestScorecardDates(kv2, now);
  const cache = new Map();
  const readDay = requestedDate => {
    if (!cache.has(requestedDate)) cache.set(requestedDate, getGradedScorecardFromKv({
      kv: kv2, requestedDate, nowMs: now, cachedOnly: true, quarterMinutes: ckCachedQuarterMinutes
    }));
    return cache.get(requestedDate);
  };
  const kingPolicy = followupVersion();
  const { settledHistory, ...records } = await guestSignalRecords(kv2, dates, readDay,
    saved => replayAdditions(saved, formatEtSlateDate(now)), row => keepKingResult(row, kingPolicy));
  // All surfaces use the same deduplicated settled history, including labelled replays.
  if (weeklyDraft()) {
    for (const record of [records.king, records.queen]) Object.assign(record, {voids:null, pushes:null});
  }
  records.kingIncludesReplay = settledHistory.kingReplay;
  settledHistory.to = records.to;
  // Keep the current rule separate from the historical grades.
  settledHistory.kingPolicy = kingPolicy;
  return {settledHistory,records,dates,readDay,newestCompletedGuestScorecard};
}
async function handleGuestApi(req, route, m, kv2, deps, now, url, viewerIsGuest = true) {
  if (m !== "GET") return deny(401, "Sign in required");
  if (route === "forum" || route.startsWith("forum/") || route === "live-chat" || route.startsWith("live-chat/")) return deny(401, "Members only");
  if (route === "home") {
    return json2(200, { role: "guest", guest: true, user: { id: "guest" }, boxes: [], prefs: {}, content: { announcement: "", greeting: "" }, aiHidden: [] });
  }
  if (route === "ladder/official" || route === "bot-hub") {
    const mod = await ckLoadOfficialLadder();
    const { guestSettledTiffany, guestLadderOfficial } = await import("./site/court-kings/guest-settled-view.mjs");
    const official = mod.ckOfficialLadderView((await kv2.get("ladder/official-overrides")) || {});
    if (route === "bot-hub") {
      return json2(200, { tiffany: guestSettledTiffany(official), yourBot: null, guest: true, locked: true, neverPlacesBets: true });
    }
    return json2(200, guestLadderOfficial(official));
  }
  if (route === "public/challenge") {
    if (viewerIsGuest) return json2(200,{guest:true,total:10,leaderboards:[]});
    const official = ckOfficialLadderLevel();
    const ladderRows = [{ name: "Ladder Challenge", level: official.level, total: official.total }];
    const memberRows = [];
    const ids = await kv2.get(K.members) ?? [];
    for (const id of ids) {
      const levels = blaRocketLevelsOf(await kv2.get(K.rocket(id)));
      const done = Math.min(levels.length, BLA_ROCKET_LEVELS);
      const ident = await ckIdentity(kv2, id);
    memberRows.push({ name: ident.displayName, displayName: ident.displayName, avatar: ident.avatar, level: done >= BLA_ROCKET_LEVELS ? BLA_ROCKET_LEVELS : done + 1, total: BLA_ROCKET_LEVELS, done });
    }
    memberRows.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
    return json2(200, {
      total: official.total,
      leaderboards: [
        { id: "ladder", name: "Ladder Challenge", level: official.level, done: official.done, total: official.total, rows: ladderRows },
        { id: "members", name: "Member Rockets", level: memberRows[0] ? memberRows[0].level : 1, done: memberRows[0] ? memberRows[0].done : 0, total: BLA_ROCKET_LEVELS, rows: memberRows }
      ]
    });
  }
  if (route === "court-kings/slate") {
    // Visitors get the same player cards as members (owner, 26 Dec 2026), without any private research cards.
    const svc = await getCkSlateService();
    return ckJsonBody(await ckSharedSlate("public", async (again) => {
      const safe = ckPublicSlate(await svc.buildSlate({ kv: kv2, testerCards: [], forceRefresh: false }));
      if (!safe.props.length || (await svc.getExternalSlate(Date.now())).analytics?.weak) again(); // ESPN did not really answer: look again in a minute
      await breathe();
      return weeklyDraft() ? standardSlateInParts(safe,[],breathe) : safe;
    }), req);
  }
  if (route === "court-kings/player-stats") {
    const { getPlayerStats } = await import("./site/court-kings/nba-stats-server.mjs");
    return json2(200, await getPlayerStats(kv2));
  }
  if (route === "court-kings/scorecard" || route === "public/signal-records") {
    const {settledHistory,records,dates,readDay,newestCompletedGuestScorecard}=await readSignalHistory(kv2,now);
    if (route === "public/signal-records") return json2(200, records);
    const day = await newestCompletedGuestScorecard(kv2, dates, readDay, str(url.searchParams.get("date"), 16) || "");
    const response = json2(200, { ...day, settledHistory });
    // Version of the running pregame policy, independent of the historical date.
    // No private settings, source rows or unsettled results leave the server.
    if (settledHistory.kingPolicy) response.headers.set("X-CK-Pregame-Policy", settledHistory.kingPolicy);
    response.headers.set("X-CK-Top-Results", "tiers-v1");
    return ckApplyGuestScorecardCors(req, response);
  }
  if (route === "court-kings/headshot") return ckServeHeadshot(url.searchParams.get("id"));
  if (route === "court-kings/list") return json2(200, { ok: true, items: [] });
  if (route === "public/leaderboards") {
    const board = await ckBuildPublicLeaderboards(kv2,{guestReadOnly:viewerIsGuest});
    if (!viewerIsGuest) return json2(200,board);
    const { guestAggregateLeaderboards } = await import("./site/court-kings/guest-settled-view.mjs");
    return json2(200,guestAggregateLeaderboards(board));
  }
  if (route === "public/follow-card") {
    if (viewerIsGuest) return deny(401,"Sign in required");
    const card = await ckPublicFollowCard(kv2, url.searchParams.get("id") || url.searchParams.get("member") || "tiffany_ai");
    if (!card) return deny(404, "That member is not on the leaderboard.");
    return json2(200, viewerIsGuest ? ckGuestLockTiffany(card) : card);
  }
  if (route === "profile") return json2(200, { username: null, readOnly: true, guest: true });
  if (route === "forum") {
    const f = url.searchParams.get("f") || "lines";
    if (!BLA_FORUMS[f]) return deny(404, "No such forum");
    const requestedSort = url.searchParams.get("sort");
    const region = url.searchParams.get("region"), tag = url.searchParams.get("tag");
    const doc = await kv2.get(K.forum) ?? { seq: 0, threads: [] };
    let list = doc.threads.filter((t) => t.forum === f && !t.removed);
    if (f === "lines" && BLA_REGIONS.includes(region)) list = list.filter((t) => t.region === region);
    if (f === "lines" && BLA_FORUMS.lines.tags.includes(tag)) list = list.filter((t) => (t.tags || []).includes(tag));
    list = list.filter((t) => f2CanSee(t, "guest", false));
    const sorted = f2SortForumThreads(list, requestedSort, false);
    const name = await blaNames(kv2, sorted.threads.map((t) => t.by));
    return json2(200, { forum: f, sort: sorted.sort, threads: sorted.threads.map((t) => blaThreadOut(t, "guest", false, name, false)), me: { username: null, admin: false, readOnly: true }, permanent: blaDiskOn });
  }
  if (route === "forum/thread") {
    const doc = await kv2.get(K.forum) ?? { seq: 0, threads: [] };
    const t = doc.threads.find((x) => x.id === url.searchParams.get("id"));
    if (!t || t.removed) return deny(404, "Post not found");
    if (!f2CanSee(t, "guest", false)) return deny(404, "Post not found");
    const name = await blaNames(kv2, [t.by, ...t.replies.map((r) => r.by)]);
    return json2(200, { thread: blaThreadOut(t, "guest", false, name, true) });
  }
  if (route === "live-chat") {
    const after = Math.max(0, Math.floor(num2(url.searchParams.get("after")) || 0));
    const doc = await kv2.get(K.chat) ?? { seq: 0, msgs: [] };
    const fresh = doc.msgs.filter((c) => c.id > after && !c.removed);
    const msgs = after ? fresh : fresh.slice(-60);
    return json2(200, { seq: doc.seq || 0, msgs: msgs.map((c) => blaChatOut(c, "guest", false)), removed: [], me: { username: null, admin: false, mutedUntil: null, readOnly: true }, live: null });
  }
  return deny(401, "Sign in required");
}

async function handle(req, deps) {
  let { user, kv: kv2 } = deps;
  const now = (deps.now ?? (() => /* @__PURE__ */ new Date()))();
  const today = melbourneToday(now);
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/(\.netlify\/functions\/api|api)\/?/, "").replace(/\/+$/, "");
  const m = req.method.toUpperCase();
  if (route === "membership") {
    if (m !== "GET" && m !== "HEAD") return deny(405, "GET only");
    return json2(200, ckMembershipOffer());
  }
  if (route === "tiffany-ai/alerts") {
    if (m !== "GET" && m !== "HEAD") return deny(405, "GET only");
    if (!user?.id || (!user.roles?.includes("member") && !user.roles?.includes("admin"))) return deny(401,"Sign in required");
    return json2(200, await ckTiffanyAiAlerts(kv2, now));
  }
  if (route === "bot/feed") return blaBotFeed(req, kv2, now);
  if (route === "export/picks") return ckExportPicks(req, kv2, now);
  if (route === "forum/bot-moderate") return f2BotModerate(req, kv2, now);
  if (!user || !user.id) {
    if (m === "GET" && ckPublicApiRoute(route)) user = { id: "guest", email: null, roles: ["guest"] };
    else return deny(401, "Sign in required");
  }
  if (user.roles && user.roles.includes("guest")) return handleGuestApi(req, route, m, kv2, deps, now, url);
  // Early private routes must not bypass the existing community-only read-only policy.
  if (!user.roles?.includes("member") && !user.roles?.includes("admin")) {
    if (m === "GET" && ckPublicApiRoute(route) && !["home", "forum", "forum/thread", "live-chat", "profile"].includes(route)) {
      return handleGuestApi(req, route, m, kv2, deps, now, url);
    }
    if (!user.roles?.includes("community") || !(m === "GET" && ["home", "notifications", "profile"].includes(route) || route === "notifications/prefs" && m === "PUT" || route === "notifications/seen" && m === "POST")) return deny(403,"No access");
  }
  if (m === "GET" && (route === "public/leaderboards" || route === "public/signal-records" || route === "public/follow-card" || route === "public/challenge")) {
    return handleGuestApi(req, route, m, kv2, deps, now, url, false);
  }
  if (route === "ladder/official" || route.startsWith("ladder/")) {
    const answer = await handleLadderApi(req, route, m, user, kv2, now);
    if (m !== "GET" && route !== "ladder/tokens") void ladderCourt?.recheck(user.id).catch(() => {}); // a swap or cash-out shuts that ladder's chat at once
    return answer;
  }
  if (route === 'bot/alerts') {
    if(!user?.id || user.id==='guest' || user.roles?.includes('guest')) return deny(401,'Sign in required');
    if(m!=='GET') return deny(405,'GET only');
    return json2(200,{alerts:await ckBotPickAlerts(kv2,user.id,ckLadderNow(now)),neverPlacesBets:true});
  }
  if (route === "bot-hub" || route === "bot-hub/slip") return handleBotApi(req, route, m, user, kv2, now);
  if (route === "props/picks" || route === "props/picks/settle") {
    const key = "props/picks/" + user.id;
    const me = await memberOf(kv2, user, now);
    const sizing = sizingView(me);
    const unit = Math.max(0.01, sizing.unit || 10);
    const bankroll = Math.max(unit, sizing.bankroll || 500);
    if (route === "props/picks" && m === "GET") {
      await bltSettleSoon(kv2, deps.fetchJson || bltFetch, now.getTime(), false).catch(() => null);
      return json2(200, { picks: await ckProPicks(kv2, user.id), unit, bankroll });
    }
    if (m !== "POST") return deny(405, "POST only");
    const b = await body(req);
    const picks = await kv2.get(key) || [];
    if (route === "props/picks/settle") {
      const id = str(b.id, 40);
      const result = String(b.result || "").toUpperCase();
      if (!["WON", "LOST", "VOID"].includes(result)) return deny(400, "Mark the pick WON, LOST, or VOID.");
      if ((await kv2.get(BK.slips(user.id)) || []).some((x) => x.id === id)) return deny(409, "This pick settles itself from the official box score.");
      const next = picks.map((p) => p.id === id ? { ...p, result, settledAt: now.toISOString() } : p);
      if (!next.some((p) => p.id === id)) return deny(404, "Pick not found.");
      await kv2.set(key, next);
      return json2(200, { picks: next });
    }
    if (b.kind === "parlay" && Array.isArray(b.legs) && b.legs[0] && !b.player) {
      b.player = b.legs[0].player;
      b.market = b.legs[0].market;
      b.line = b.legs[0].line;
    }
    const player = str(b.player, 80);
    const market = str(b.market, 40);
    const side = String(b.side || "over").toLowerCase().startsWith("u") ? "under" : "over";
    const line = num2(b.line);
    if (b.kind !== "parlay" && (!player || !market || line === null)) return deny(400, "Choose a prop with a player, market, and line.");
    const legs = Array.isArray(b.legs) ? b.legs : null;
    if (legs && legs.length >= 3) return deny(400, "Multis of 3 or more legs are not allowed. Use one single leg, or one two-leg altered-lines parlay.");
    if (legs && legs.length === 2 && b.kind !== "parlay") return deny(400, "Two-leg slips must be submitted as the single allowed two-leg parlay.");
    if (b.kind === "parlay" && (!legs || legs.length !== 2)) return deny(400, "A two-leg parlay needs exactly 2 legs.");
    if (b.kind === "parlay" && picks.some((p) => p.kind === "parlay" && p.result === "PENDING")) return deny(409, "Only one two-leg parlay can be open at a time.");
    if ((!b.kind || b.kind === "single") && picks.some((p) => (p.kind || "single") === "single" && p.result === "PENDING")) return deny(409, "One single-leg bet max. Settle the open single before adding another.");
    const mode = b.stakeMode === "pct" ? "pct" : "units";
    const stakeValue = num2(b.stakeValue);
    if (!(stakeValue > 0)) return deny(400, "Enter a stake in units or as a percent of bankroll.");
    const maxStakePct = ckMaxStakePctFor(user, me);
    const maxStake = ckStakeCapAmount(bankroll, maxStakePct);
    let units;
    let pct;
    if (mode === "pct") {
      if (stakeValue > maxStakePct) return deny(400, `Stake cannot exceed your ${maxStakePct}% port cap.`);
      pct = stakeValue;
      units = r2((bankroll * (pct / 100)) / unit);
    } else {
      units = r2(stakeValue);
      pct = r2((units * unit / bankroll) * 100);
    }
    const stakeAmount = r2(units * unit);
    if (stakeAmount > maxStake + 1e-9) return deny(400, `Stake cannot exceed your ${maxStakePct}% port cap ($${maxStake.toFixed(2)}).`);
    if (!(units > 0)) return deny(400, "Stake must be more than 0 units.");
    const maxUnits = b.kind === "parlay" ? CK_MAX_UNITS.parlay : CK_MAX_UNITS.single;
    if (mode === "units" && units > maxUnits) return deny(400, `The most you can put on this is ${maxUnits} units.`);
    const odds = num2(b.odds);
    const pick = {
      id: "pp" + (picks.length + 1) + "_" + Date.now().toString(36),
      kind: b.kind === "parlay" ? "parlay" : "single",
      player, market, side, line,
      legs: b.kind === "parlay" ? legs.slice(0, 2).map((leg) => ({ player: str(leg.player, 80), market: str(leg.market, 40), line: str(String(leg.line ?? ""), 20), side: String(leg.side || "over"), game: str(leg.game, 40) || "" })) : undefined,
      game: str(b.game, 40) || "",
      odds: odds !== null && odds > 1 ? odds : 1.91,
      stakeMode: mode,
      stakeValue,
      units,
      pct,
      result: "PENDING",
      createdAt: now.toISOString(),
    };
    await kv2.set(key, [...picks, pick]);
    return json2(201, { pick, picks: [...picks, pick] });
  }
  if (route === "account/profile") {
    const ident = await ckIdentity(kv2, user.id);
    const flags = await ckProfileFlags(kv2, user);
    if (m === "GET") {
      return json2(200, {
        ok: true,
        name: ident.displayName,
        displayName: ident.displayName,
        avatar: ident.avatar,
        starter: cleanPlayerDp((await kv2.get(K.profile(user.id)) || {}).starter),
        username: flags.username || ident.username,
        email: flags.email,
        profileSetupComplete: flags.profileSetupComplete,
        displayNameLocked: flags.displayNameLocked,
        emailLocked: true,
        usernameLocked: true,
        aiPrompt: await ckMemberAiPrompt(kv2, user),
        welcomeSetupComplete: await ckWelcomeSetupDone(kv2, user, now),
      });
    }
    if (m !== "PUT") return deny(405, "GET or PUT only");
    const b = await body(req);
    if (b && (b.email != null || b.username != null)) {
      const nextEmail = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
      const nextUsername = typeof b.username === "string" ? b.username.trim().replace(/^@/, "") : "";
      const emailChanged = b.email != null && nextEmail && nextEmail !== String(flags.email || "").toLowerCase();
      const usernameChanged = b.username != null && nextUsername && nextUsername !== String(flags.username || "");
      if (emailChanged || usernameChanged) {
        return deny(403, "Email and username are synced from Whop and cannot be changed in Court Kingz.");
      }
    }
    const requestedName = ckNormDisplay(b && (b.displayName || b.name));
    let displayName = ident.displayName;
    if (flags.displayNameLocked) {
      displayName = ident.displayName;
    } else if (requestedName) {
      displayName = requestedName;
    } else if (b && b.completeSetup) {
      return deny(400, "Enter a display name.");
    }
    if (!displayName) return deny(400, "Enter a display name.");
    const own = await kv2.get(K.profile(user.id)) || {};
    const choice = b && b.avatar != null ? nextAvatar({ requested: b.avatar, current: ident.avatar, profile: own, normalize: ckNormAvatar }) : { avatar: ident.avatar };
    if (choice.error) return deny(400, choice.error);
    const avatar = choice.avatar || ident.avatar;
    const completeSetup = Boolean(b && b.completeSetup) || flags.profileSetupComplete;
    const rawId = String(user.id).replace(/^ck:/, "");
    const acct = ckUsers.get(rawId);
    if (acct) {
      acct.displayName = displayName;
      acct.avatar = avatar.kind !== "upload" && (own.starterPending === true || own.starter) ? null : avatar;
      acct.profileSetupComplete = completeSetup;
      await ckSaveUser(acct);
    }
    await blaLocked(K.profile(user.id), () => ckWriteProfileRecord(kv2, user, {
      displayName,
      ...(own.starterPending === true && avatar.kind !== "upload" ? {} : { avatar }),
      profileSetupComplete: completeSetup,
    }));
    return json2(200, {
      ok: true,
      name: displayName,
      displayName,
      avatar,
      username: flags.username || ident.username,
      email: flags.email,
      profileSetupComplete: completeSetup,
      displayNameLocked: !flags.admin && completeSetup,
      emailLocked: true,
      usernameLocked: true,
    });
  }
  if (route === "account/stake-cap") {
    const rawId = String(user.id).replace(/^ck:/, "");
    const acct = ckUsers.get(rawId);
    const me = await memberOf(kv2, user, now);
    if (m === "GET") return json2(200, { ok: true, maxStakePct: ckMaxStakePctFor(user, me), allowed: [1, 2, 3, 4, 5] });
    if (m !== "PUT" && m !== "POST") return deny(405, "GET, PUT or POST only");
    const b = await body(req);
    const maxStakePct = ckNormMaxStakePct(b && (b.maxStakePct ?? b.stakePct));
    if (!maxStakePct) return deny(400, "Choose a max stake of 1%, 2%, 3%, 4%, or 5% of your port.");
    if (acct) {
      acct.maxStakePct = maxStakePct;
      await ckSaveUser(acct);
    }
    const next = { ...me, settings: { ...me.settings, maxStakePct, unitPct: maxStakePct / 100 } };
    await kv2.set(K.member(user.id), next);
    // One bet size everywhere: a linked Coins account uses the same % from the next slip.
    await blaLocked(BLT_LOCK, async () => {
      const uow = bltUow(kv2), coins = await uow.get(BK.acct(user.id));
      if (!coins || !coins.linked) return;
      coins.playPct = maxStakePct; coins.playPctSetAt = now.toISOString(); delete coins.playPctNext;
      uow.put(BK.acct(user.id), coins);
      await uow.commit();
    });
    return json2(200, { ok: true, maxStakePct, allowed: [1, 2, 3, 4, 5] });
  }
  if (route === "account/my-coins") {
    if (m !== "GET") return deny(405, "GET only");
    if (!user.roles.includes("member") && !isAdmin(user)) return deny(403, "Members only");
    return json2(200, await ckMyCoins(kv2, user, now));
  }
  if (route === "account/cancel-bet") {
    if (m !== "POST") return deny(405, "POST only");
    if (!user.roles.includes("member") && !isAdmin(user)) return deny(403, "Members only");
    return ckCancelBet(kv2, user, now, await body(req) || {});
  }
  if (route === "account/member-card") {
    if (m !== "GET") return deny(405, "GET only");
    if (!user.roles.includes("member") && !isAdmin(user)) return deny(403, "Members only");
    return ckMemberCard(kv2, user, new URL(req.url).searchParams.get("id"), now);
  }
  if (route === "account/profile-spin") {
    if (m !== "POST") return deny(405, "POST only");
    if (!user.roles.includes("member") && !isAdmin(user)) return deny(403, "Members only");
    return ckProfileSpin(kv2, user, now, await body(req) || {});
  }
  if (route === "account/my-bets") {
    if (m !== "GET") return deny(405, "GET only");
    if (!user.roles.includes("member") && !isAdmin(user)) return deny(403, "Members only");
    return json2(200, await ckMyBets(kv2, user, now));
  }
  if (route === "account/pro-pick") {
    if (m !== "POST") return deny(405, "POST only");
    if (!user.roles.includes("member") && !isAdmin(user)) return deny(403, "Members only");
    return ckProPick(kv2, user, now, await body(req), deps.fetchJson || bltFetch);
  }
  if (route === "account/coin-topup" || route === "account/coin-add") {
    const kind = route === "account/coin-add" ? "add" : "again";
    if (!user.roles.includes("member") && !isAdmin(user)) return deny(403, "Members only");
    if (m === "GET") return json2(200, { enabled: ckTopupOn(kind) || kind === "add" && ckFreeAdd(), maxCoins: kind === "add" ? await ckMaxStartCoins(user) : CK_TOPUP_MAX_COINS });
    if (m !== "POST") return deny(405, "GET or POST only");
    return ckCoinTopup(kv2, user, now, await body(req), kind);
  }
  if (route === "account/welcome-setup") {
    // One-time starting play-Coin bankroll + unit % for brand-new members. Member-scoped and idempotent.
    if (m !== "POST" && m !== "GET") return deny(405, "GET or POST only");
    if (!user.roles.includes("member") && !isAdmin(user)) return deny(403, "Members only");
    const maxCoins = await ckMaxStartCoins(user);
    if (m === "GET") {
      const me = await memberOf(kv2, user, now);
      const done = await ckWelcomeSetupDone(kv2, user, now);
      const saved = me.welcomeSetup && me.welcomeSetup.done
        ? { coins: me.welcomeSetup.coins, pct: me.welcomeSetup.pct, username: me.welcomeSetup.username || null, aiPrompt: me.welcomeSetup.aiPrompt || await ckMemberAiPrompt(kv2, user) || null }
        : null;
      return json2(200, { maxCoins, done, saved, aiPrompt: (saved && saved.aiPrompt) || await ckMemberAiPrompt(kv2, user) || null });
    }
    const b = await body(req);
    const coins = Number(b && b.coins), pct = Number(b && b.pct);
    if (!Number.isInteger(coins) || coins < 100 || coins > maxCoins) return deny(400, `Choose 100 to ${maxCoins.toLocaleString("en-US")} play Coins.`);
    if (!ckNormMaxStakePct(pct)) return deny(400, "Choose a unit of 1%, 2%, 3%, 4%, or 5%.");
    const uname = typeof (b && b.username) === "string" ? b.username.trim().replace(/^@/, "") : "";
    if (!/^[A-Za-z0-9_]{3,12}$/.test(uname)) return deny(400, "Pick a username of 3 to 12 letters, numbers or underscores.");
    if (/^(admin|administrator|court|courtkingz|courtkings|kingz|tiffany|tiffany_ai|mars|marscontrol|support|whop|claude|moderator|staff|owner|member|system|null|undefined)$/i.test(uname)) return deny(409, "That username is reserved. Try another.");
    const promptProvided = b && Object.prototype.hasOwnProperty.call(b, "aiPrompt");
    const aiPrompt = promptProvided ? ckNormAiPrompt(b.aiPrompt) : "";
    if (promptProvided && !aiPrompt) return deny(400, "Enter an AI prompt of 12 to 4,000 characters.");
    const me = await memberOf(kv2, user, now);
    const selfRaw = String(user.id).replace(/^ck:/, "");
    if (!(me.welcomeSetup && me.welcomeSetup.done)) {
      for (const [uid, other] of ckUsers) {
        if (uid !== selfRaw && String(other.displayName || "").toLowerCase() === uname.toLowerCase()) return deny(409, "That username is taken. Try another.");
      }
    }
    if (me.welcomeSetup && me.welcomeSetup.done) return json2(200, { ok: true, already: true, saved: { coins: me.welcomeSetup.coins, pct: me.welcomeSetup.pct, username: me.welcomeSetup.username || null, aiPrompt: me.welcomeSetup.aiPrompt || null }, sizing: sizingView(me) });
    if ((me.entries || []).length > 0 || me.settings.startBankroll !== MEMBER_START_BANKROLL) return deny(409, "Your play-Coin setup already exists. Change your bankroll % in Profile.");
    const rawId = String(user.id).replace(/^ck:/, "");
    const acct = ckUsers.get(rawId);
    if (acct) {
      acct.maxStakePct = pct;
      if (!acct.profileSetupComplete) { acct.displayName = uname; acct.profileSetupComplete = true; }
      await ckSaveUser(acct);
    }
    await ckWriteProfileRecord(kv2, user, {
      ...(acct && acct.displayName === uname ? { displayName: uname, ...(acct.avatar ? { avatar: ckNormAvatar(acct.avatar) } : {}), profileSetupComplete: true } : { profileSetupComplete: true }),
      ...(aiPrompt ? { aiPrompt } : {}),
    });
    const next = { ...me, settings: { ...me.settings, startBankroll: coins, unitPct: pct / 100, maxStakePct: pct }, welcomeSetup: { done: true, at: Number(now) || Date.now(), coins, pct, username: uname, ...(aiPrompt ? { aiPrompt } : {}) } };
    await kv2.set(K.member(user.id), next);
    await ckOpenChosenCoins(kv2, user, next, now.toISOString());
    return json2(200, { ok: true, already: false, saved: { coins, pct, username: uname, aiPrompt: aiPrompt || null }, sizing: sizingView(next) });
  }
  if (route === "account/password") {
    if (m !== "PUT") return deny(405, "PUT only");
    const b = await body(req);
    const current = b && typeof b.current === "string" ? b.current : "";
    const next = b && typeof b.next === "string" ? b.next : "";
    if (next.length < 8) return deny(400, "Password must be at least 8 characters.");
    const confirm = b && typeof (b.confirm || b.confirmPassword || b.nextConfirm) === "string" ? String(b.confirm || b.confirmPassword || b.nextConfirm) : next;
    if (confirm !== next) return deny(400, "New passwords do not match.");
    const rawId = String(user.id).replace(/^ck:/, "");
    const acct = ckUsers.get(rawId);
    if (!acct) return deny(404, "Account not found.");
    const ok = String(acct.passwordHash || "").startsWith("pbkdf2-") ? await verifyPassword(current, acct.passwordHash) : await ckVerifyScrypt(current, acct.passwordHash);
    if (!ok) return deny(401, "Current password is incorrect.");
    acct.passwordHash = await ckHashPassword(next);
    await ckSaveUser(acct);
    return json2(200, { ok: true });
  }
  if (route === "account/state" || route === "account/sync") {
    const premium = await weeklyPremium(user,now);
    const project = data => weeklyDraft() ? accountView(data,premium) : data;
    if (route === "account/state" && m === "GET") return json2(200, { ok: true,
      ...(weeklyDraft() ? {owner:user.id} : {}), state: project(ckReadState(user.id)) });
    if (m !== "PUT" && m !== "POST") return deny(405, "GET, PUT or POST only");
    if ((req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() !== "application/json") return deny(415, "JSON required");
    const b = await body(req);
    if (weeklyDraft() && b.owner !== user.id) return deny(409, "Account changed");
    const mergeMissing = route === "account/sync" || b.mergeMissing === true;
    const state = await ckWriteState(user.id, project(b.state || b.local || {}), { mergeMissing });
    return json2(200, { ok: true, state: project(state) });
  }
  const admin = isAdmin(user);
  if (!admin && !user.roles.includes("member")) {
    if (!user.roles.includes("community")) return deny(403, "No access");
    const readable = m === "GET" && ["home", "forum", "forum/thread", "live-chat", "notifications", "profile"].includes(route);
    const own = route === "notifications/prefs" && m === "PUT" || route === "notifications/seen" && m === "POST";
    if (!readable && !own) return deny(403, "Free accounts are read-only. Join COURT KINGZ to post, reply, like, enter competitions and see the props.");
    if (route === "home") return json2(200, { role: "community", community: true, user: { id: user.id, email: user.email }, boxes: [], prefs: {}, content: { announcement: "", greeting: "" }, aiHidden: [] });
  }
  if (route === "tv/personal-tracker/progress") {
    if (m !== "GET") return deny(405, "GET only");
    const {privateTvWatchStore} = await import("./tv-personal-tracker.mjs");
    const result = await privateTvWatchStore(kv2)({signedMemberId:user.id,op:"list"});
    if (!result.ok) return deny(403, "No access");
    const project = deps.privateTvStats ?? await getPrivateTvStats();
    const rows = await project(result.entries);
    return new Response(JSON.stringify({rows}), {headers:{"content-type":"application/json","cache-control":"private, no-store"}});
  }
  if (route === "tv/personal-tracker") {
    if (!["GET", "POST", "DELETE"].includes(m)) return deny(405, "GET, POST or DELETE only");
    if (m !== "GET" && (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() !== "application/json") return deny(415, "JSON required");
    const v = m === "GET" ? null : await body(req);
    const {privateTvWatchStore} = await import("./tv-personal-tracker.mjs");
    const act = privateTvWatchStore(kv2,{ makeId:()=>blaRand(16).toString("hex"), now:()=>now, pending:privateTvPendingWrites });
    const result = await act({signedMemberId:user.id,op:m==="GET"?"list":m==="POST"?"add":"remove",value:m==="DELETE"?v?.id:v});
    return json2(result.ok ? (m==="POST"?201:200) : result.reason==="unknown-entry"?404:result.reason==="tracker-full"?409:400,result);
  }
  // TV Mode is always available to members; ignore the retired legacy hide flag.
  const { tv: _legacyTvVisibility, ...vis } = await kv2.get(K.vis) ?? {};
  const betEdits = await kv2.get(K.betEdits) ?? {};
  if (deps.bot) deps = { ...deps, botRaw: deps.bot, bot: blaApplyBetEdits(deps.bot, betEdits) };
  if (route === "multis" || route.startsWith("multis/")) {
    if (!shown(vis, admin, "multi-builder") && !shown(vis, admin, "mybets")) return deny(403, "Not available");
    return handleMultis(req, route, user, kv2, now, today);
  }
  if (route === "blt" || route.startsWith("blt/")) {
    if (!shown(vis, admin, "slip")) return deny(403, "Not available");
    return bltRoute(req, route, m, user, admin, kv2, deps, now, url);
  }
  if (route === "mh" || route.startsWith("mh/")) return mhRoute(req, route, m, user, admin, kv2, deps, now, url);
  if (route === "lp" || route.startsWith("lp/")) return lpRoute(req, route, m, user, admin, kv2, deps, now, url);
  if (route === "ps" || route.startsWith("ps/")) return psRoute(req, route, m, user, admin, kv2, deps, now, url);
  if (route === "lb" || route.startsWith("lb/")) return lbRoute(req, route, m, user, admin, kv2, deps, now, url);
  switch (route) {
    case "home": {
      if (m !== "GET") return deny(405, "GET only");
      const me = await memberOf(kv2, user, now);
      const out = { role: admin ? "admin" : "member", user: { id: user.id, email: user.email }, boxes: visibleBoxes(vis, admin), prefs: me.prefs ?? {} };
      const official = admin && deps.bot ? careerAsMember(deps.bot, me) : me;
      if (shown(vis, admin, "bankroll")) {
        out.settings = official.settings;
        out.sizing = sizingView(official);
      }
      if (shown(vis, admin, "mybets") || shown(vis, admin, "progress")) out.entries = official.entries;
      if (shown(vis, admin, "bot") && deps.bot) out.bot = botView(deps.bot, admin ? null : joinDateOf(me), today);
      out.content = blaContentOf(await kv2.get(K.content));
      out.aiHidden = blaIdList(await kv2.get(K.aiHidden));
      if (admin) out.storage = blaStorage();
      return json2(200, out);
    }
    case "bot": {
      if (m !== "GET") return deny(405, "GET only");
      if (!shown(vis, admin, "bot")) return deny(403, "Not available");
      if (!deps.bot) return deny(404, "No bot ledger");
      const me = await memberOf(kv2, user, now);
      const from = admin ? ymd2(url.searchParams.get("from")) : joinDateOf(me);
      return json2(200, botView(deps.bot, from, today));
    }
    case "court-kings/headshot": {
      if (m !== "GET") return deny(405, "GET only");
      return ckServeHeadshot(url.searchParams.get("id"));
    }
    case "court-kings/player-stats": {
      if (m !== "GET") return deny(405, "GET only");
      const { getPlayerStats } = await import("./site/court-kings/nba-stats-server.mjs");
      return json2(200, await getPlayerStats(kv2));
    }
    case "court-kings/slate": {
      if (m !== "GET" && m !== "POST") return deny(405, "GET or POST only");
      const force = m === "POST" && admin;
      const svc = await getCkSlateService();
      const premium = await weeklyPremium(user,now);
      const testerCards = await ckResearchCards(kv2, now);
      const make = async () => {
        const base = await svc.buildSlate({ kv: kv2, testerCards, forceRefresh: force });
        await breathe();
        const { getPlayerStats } = await import("./site/court-kings/nba-stats-server.mjs");
        const stats = await getPlayerStats(kv2).catch(() => null);
        const slate = await ckMemberKingSlate(kv2,base,now,stats).catch(() => base);
        await breathe();
        if (force || now - (globalThis.__ckLastScorecardSyncAt || 0) >= 90_000) {
          globalThis.__ckLastScorecardSyncAt = now;
          void Promise.all([
            import("./site/court-kings/scorecard-server.mjs"),
            stats,
          ])
            .then(([{ syncPregameScorecardToKv }, statsData]) =>
              syncPregameScorecardToKv({ kv: kv2, slate, statsData, nowMs: now })
            )
            .catch(() => null);
        }
        if (weeklyDraft() && !premium) {
          const signals=weeklySignals({slate,statsData:stats,nowMs:Number(now)});
          return standardSlateInParts(slate,signals.idsBySignal?.get("Queen"),breathe);
        }
        return weeklyDraft() ? {...slate,premiumSignals:true} : slate;
      };
      if (!force) return ckJsonBody(await ckSharedSlate(premium ? "member" : "standard", make), req);
      lists.changed();
      return json2(200, await make());
    }
    case "court-kings/scorecard": {
      if (m !== "GET") return deny(405, "GET only");
      if (url.searchParams.get("date") === "all") {
        const { getAllDatesFromKv } = await import("./site/court-kings/scorecard-server.mjs");
        const latest=await getAllDatesFromKv({ kv: kv2, nowMs: Number(now) });
        return json2(200,await weeklyPremium(user,now) ? latest : await freeResults(latest,Number(now)));
      }
      const svc = await getCkSlateService();
      const testerCards = await ckResearchCards(kv2, now);
      const [{ getGradedScorecardFromKv }, { getPlayerStats }] = await Promise.all([
        import("./site/court-kings/scorecard-server.mjs"),
        import("./site/court-kings/nba-stats-server.mjs"),
      ]);
      const [slate, statsData] = await Promise.all([
        svc.buildSlate({ kv: kv2, testerCards, forceRefresh: false }).catch(() => null),
        getPlayerStats(kv2).catch(() => null),
      ]);
      const requestedDate = str(url.searchParams.get("date"), 16);
      const memberSlate = await ckMemberKingSlate(kv2,slate,now,statsData).catch(() => slate);
      const graded = await getGradedScorecardFromKv({ kv: kv2, requestedDate, slate: memberSlate, statsData, nowMs: now, quarterMinutes: ckQuarterMinutes });
      // Saves the guest-safe copy on the side. The member's own answer never waits for it or changes with it.
      void import("./site/court-kings/guest-settled-view.mjs").then(mod => mod.publishGuestScorecard(kv2, graded)).catch(() => null);
      const visible = await weeklyPremium(user,now) ? graded : await freeResults(graded,Number(now));
      const { settledHistory } = await readSignalHistory(kv2,Number(now));
      return json2(200, {...visible, settledHistory});
    }
    case "court-kings/week-results": {
      if (m !== "GET") return deny(405, "GET only");
      const { getWeekResults } = await import("./site/court-kings/scorecard-server.mjs");
      const { alignWeek } = await import("./weekly-access.mjs");
      const { replayAdditions } = await import("./king-prop-replay.mjs");
      const snapshot = await getWeekResults({ kv: kv2, replayAdditions, nowMs: Number(now) });
      const {settledHistory} = await readSignalHistory(kv2,Number(now));
      const week = alignWeek(snapshot,settledHistory,Number(now));
      return json2(200, await weeklyPremium(user,now) ? week : await freeWeek(week,Number(now)));
    }
    case "court-kings/list": {
      if (!["GET", "POST", "DELETE"].includes(m)) return deny(405, "GET, POST or DELETE only");
      const listKey = `court-kings/list:${user.id}`;
      const premium=await weeklyPremium(user,now);
      const allowed=item=>premium || (!String(item?.id).includes("::alt-") && !item?.isAltLine && !item?.isQueenAltLine && item?.selectionKind!=="alt");
      if (m === "GET") {
        const saved = await kv2.get(listKey);
        return json2(200, { ok: true, items: Array.isArray(saved?.items) ? saved.items.filter(allowed) : [] });
      }
      if ((req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() !== "application/json") return deny(415, "JSON required");
      const b = await body(req);
      return blaLocked(listKey, async () => {
        const saved = await kv2.get(listKey);
        const cur = Array.isArray(saved?.items) ? saved.items : [];
        if (m === "DELETE") {
          if (b.clear === true) {
            await kv2.set(listKey, { items: [] });
            return json2(200, { ok: true, items: [] });
          }
          const targetId = str(b.id, 250);
          if (!targetId) return deny(400, "id required");
          const next = cur.filter(x => x.id !== targetId);
          await kv2.set(listKey, { items: next });
          return json2(200, { ok: true, items: next.filter(allowed) });
        }
        if (!allowed(b.item || b)) return deny(403,"Premium required");
        const item = sanitizeCkListItem(b.item || b, now);
        if (!item) return deny(400, "Valid prop item required");
        const filtered = cur.filter(x => x.id !== item.id);
        if (filtered.length >= 40) return deny(409, "Your Court Kings list is full (40 max). Remove an older prop first.");
        const next = [item, ...filtered];
        await kv2.set(listKey, { items: next });
        return json2(201, { ok: true, item, items: next.filter(allowed) });
      });
    }
    case "research": {
      if (m !== "GET") return deny(405, "GET only");
      if (!shown(vis, admin, "research") && !shown(vis, admin, "ai-watching")) return deny(403, "Not available");
      const doc = await kv2.get(K.research);
      const testerCards = await ckResearchCards(kv2, now);
      const published = doc && typeof doc === "object" ? publicResearch(doc) : null;
      return json2(200, { research: testerCards.length ? { ...(published || {}), testerCards } : published });
    }
    case "admin/research-card": {
      if (!admin) return deny(403, "Admins only");
      if (m !== "PUT") return deny(405, "PUT only");
      const b = await body(req), id = ckCardText(b.id, 100);
      const cards = await ckResearchCards(kv2, now, true);
      const card = cards.find(row => row.id === id);
      if (!card) return deny(404, "No such research card");
      if (b.odds === undefined) return deny(400, "odds required; use null to clear");
      const odds = b.odds === null || b.odds === "" ? null : num2(b.odds);
      if (b.odds !== null && b.odds !== "" && (odds === null || odds < 1.01 || odds > 1000)) return deny(400, "Odds must be decimal 1.01 to 1000");
      const bookmaker = ckCardText(b.bookmaker, 60) || null;
      const priceReadAt = ckCardText(b.priceReadAt, 40) || null;
      if (odds !== null && (!bookmaker || !priceReadAt || !Number.isFinite(Date.parse(priceReadAt)) || Date.parse(priceReadAt) > now.getTime() + 60000)) return deny(400, "A price needs its bookmaker and checked time");
      return blaLocked("research-card-edits", async () => {
        const previous = await kv2.get(CK_CARD_EDITS) || {};
        const edit = { odds, bookmaker: odds === null ? null : bookmaker, priceReadAt: odds === null ? null : priceReadAt };
        await kv2.set(CK_CARD_EDITS, { ...previous, [id]: edit });
        await blaAudit(kv2, user, "research.price", `${id}: ${odds === null ? "price cleared" : "price updated"}`);
        return json2(200, { card: { ...card, ...edit } });
      });
    }
    case "watchlist": {
      if (m !== "GET") return deny(405, "GET only");
      if (!shown(vis, admin, "ai-watching")) return deny(403, "Not available");
      return json2(200, { rows: memberWatchList(await kv2.get(K.greens), now) });
    }
    case "me": {
      if (m !== "GET") return deny(405, "GET only");
      const me = await memberOf(kv2, user, now);
      return json2(200, { id: me.id, email: me.email, settings: me.settings, joined: joinDateOf(me), sizing: sizingView(me), entries: me.entries });
    }
    case "member": {
      if (m !== "GET") return deny(405, "GET only");
      const id = url.searchParams.get("id") ?? "";
      if (!admin && id !== user.id) return deny(403, "Not your record");
      const rec = await kv2.get(K.member(id));
      if (!rec) return deny(404, "No such member");
      return json2(200, { ...rec, sizing: sizingView(rec) });
    }
    case "admin/members": {
      if (!admin) return deny(403, "Admins only");
      const ids = await kv2.get(K.members) ?? [];
      const rows = [];
      for (const id of ids) {
        const r = await kv2.get(K.member(id));
        if (r) {
          const rec = r.settings ? r : await memberOf(kv2, { id: r.id, email: r.email, roles: [] }, now);
          rows.push({ id: rec.id, email: rec.email, joined: joinDateOf(rec), settings: rec.settings, sizing: sizingView(rec), record: recordOf(rec.entries), entries: rec.entries });
        }
      }
      return json2(200, { members: rows });
    }
    case "forum": {
      if (m !== "GET") return deny(405, "GET only");
      const f = url.searchParams.get("f") || "lines";
      if (!BLA_FORUMS[f]) return deny(404, "No such forum");
      const requestedSort = url.searchParams.get("sort");
      const region = url.searchParams.get("region"), tag = url.searchParams.get("tag");
      const doc = await kv2.get(K.forum) ?? { seq: 0, threads: [] };
      let list = doc.threads.filter((t) => t.forum === f && (admin || !t.removed));
      if (f === "lines" && BLA_REGIONS.includes(region)) list = list.filter((t) => t.region === region);
      if (f === "lines" && BLA_FORUMS.lines.tags.includes(tag)) list = list.filter((t) => (t.tags || []).includes(tag));
      list = list.filter((t) => f2CanSee(t, user.id, admin));
      const sorted = f2SortForumThreads(list, requestedSort, admin);
      const sort = sorted.sort;
      list = sorted.threads;
      const name = await blaNames(kv2, list.map((t) => t.by));
      const prof = await kv2.get(K.profile(user.id));
      return json2(200, { forum: f, sort, threads: list.map((t) => blaThreadOut(t, user.id, admin, name, false)), me: { username: prof && prof.username || null, admin }, permanent: blaDiskOn });
    }
    case "forum/approve":
      if (!admin) return deny(403, "Admins only");
      return f2AdminModerate(req, kv2, now, user, "approve");
    case "forum/reject":
      if (!admin) return deny(403, "Admins only");
      return f2AdminModerate(req, kv2, now, user, "reject");
    case "forum/thread": {
      if (m !== "GET") return deny(405, "GET only");
      const doc = await kv2.get(K.forum) ?? { seq: 0, threads: [] };
      const t = doc.threads.find((x) => x.id === url.searchParams.get("id"));
      if (!t || t.removed && !admin) return deny(404, "Post not found");
      if (!f2CanSee(t, user.id, admin)) return deny(404, "Post not found");
      const name = await blaNames(kv2, [t.by, ...t.replies.map((r) => r.by)]);
      return json2(200, { thread: blaThreadOut(t, user.id, admin, name, true) });
    }
    case "forum/post": {
      if (m !== "POST") return deny(405, "POST only");
      const b = await body(req);
      const f = typeof b.forum === "string" && BLA_FORUMS[b.forum] ? b.forum : null;
      if (!f) return deny(400, "Pick a forum");
      const prof = await kv2.get(K.profile(user.id));
      if (!prof || !prof.username) return deny(409, "Choose a username before you post");
      const v = blaForumInput(b, f);
      if (v.error) return deny(400, v.error);
      const nowMs = now.getTime();
      const fresh = await blaIsNew(kv2, user, nowMs);
      if (fresh && (v.ok.link || BLA_URLISH.test(v.ok.body))) return deny(400, "New accounts can't post links for their first 3 days.");
      if (!blaRateOk("fpost:" + user.id, fresh ? 2 : 6, 36e5, nowMs) || !blaRateOk("fpostd:" + user.id, fresh ? 5 : 30, 864e5, nowMs)) return deny(429, fresh ? "New accounts can post twice an hour and 5 times a day for their first 3 days." : "You're posting too often. Try again later.");
      return blaLocked("forum", async () => {
        const doc = await kv2.get(K.forum) ?? { seq: 0, threads: [] };
        if (doc.threads.some((t) => t.by === user.id && !t.removed && t.forum === f && t.title.toLowerCase() === v.ok.title.toLowerCase() && nowMs - Date.parse(t.at) < 18e5)) return deny(409, "You already posted that");
        const seq = (doc.seq || 0) + 1;
        const t = { id: "t" + seq, forum: f, ...v.ok, by: user.id, staff: admin, at: now.toISOString(), likes: [], replies: [], reports: [], removed: null, moderationStatus: "pending", approvedAt: null, approvedBy: null, rejectedAt: null, rejectedBy: null, rejectionReason: null };
        let threads = [...doc.threads, t];
        if (threads.length > BLA_FORUM_MAX) threads = threads.sort((x, y) => String(x.at).localeCompare(String(y.at))).slice(threads.length - BLA_FORUM_MAX);
        await kv2.set(K.forum, { ...doc, seq, threads });
        return json2(200, { thread: blaThreadOut(t, user.id, admin, await blaNames(kv2, [user.id]), true) });
      });
    }
    case "forum/reply": {
      if (m !== "POST") return deny(405, "POST only");
      const b = await body(req);
      const prof = await kv2.get(K.profile(user.id));
      if (!prof || !prof.username) return deny(409, "Choose a username before you reply");
      const text = blaText(b.body, 1e3);
      if (text.length < 2) return deny(400, "Write a reply first");
      const nowMs = now.getTime();
      const fresh = await blaIsNew(kv2, user, nowMs);
      if (fresh && BLA_URLISH.test(text)) return deny(400, "New accounts can't post links for their first 3 days.");
      if (!blaRateOk("freply:" + user.id, fresh ? 10 : 30, 36e5, nowMs)) return deny(429, fresh ? "New accounts can reply 10 times an hour for their first 3 days." : "You're replying too often. Try again later.");
      return blaLocked("forum", async () => {
        const doc = await kv2.get(K.forum) ?? { seq: 0, threads: [] };
        const t = doc.threads.find((x) => x.id === b.id);
        if (!t || t.removed) return deny(404, "Post not found");
        if (!f2CanInteract(t)) return deny(409, "Replies open after approval.");
        if (t.replies.length >= BLA_REPLY_MAX) return deny(409, "This thread is full. Start a new post.");
        const last = [...t.replies].reverse().find((r) => r.by === user.id);
        if (last && !last.removed && last.body === text && nowMs - Date.parse(last.at) < 6e5) return deny(409, "You already replied with that");
        const seq = (doc.seq || 0) + 1;
        t.replies.push({ id: "r" + seq, body: text, by: user.id, staff: admin, at: now.toISOString(), likes: [], reports: [], removed: null });
        await kv2.set(K.forum, { ...doc, seq });
        return json2(200, { thread: blaThreadOut(t, user.id, admin, await blaNames(kv2, [t.by, ...t.replies.map((r) => r.by)]), true) });
      });
    }
    case "forum/like": {
      if (m !== "POST") return deny(405, "POST only");
      const b = await body(req);
      if (!blaRateOk("flike:" + user.id, 240, 36e5, now.getTime())) return deny(429, "Slow down a little");
      return blaLocked("forum", async () => {
        const doc = await kv2.get(K.forum) ?? { seq: 0, threads: [] };
        const { t, target } = blaFindTarget(doc, b);
        if (!t || t.removed || !target || target.removed) return deny(404, "Post not found");
        if (!f2CanInteract(t)) return deny(409, "Likes open after approval.");
        if (target.by === user.id) return deny(409, "You can't like your own post");
        const i = target.likes.indexOf(user.id);
        if (i >= 0) target.likes.splice(i, 1);
        else target.likes.push(user.id);
        await kv2.set(K.forum, doc);
        return json2(200, { likes: target.likes.length, liked: i < 0 });
      });
    }
    case "forum/report": {
      if (m !== "POST") return deny(405, "POST only");
      const b = await body(req);
      const reason = BLA_REPORT_REASONS.includes(b.reason) ? b.reason : "other";
      if (!blaRateOk("freport:" + user.id, 20, 36e5, now.getTime())) return deny(429, "Too many reports. Try again later.");
      return blaLocked("forum", async () => {
        const doc = await kv2.get(K.forum) ?? { seq: 0, threads: [] };
        const { t, target } = blaFindTarget(doc, b);
        if (!t || !target) return deny(404, "Post not found");
        if (!f2CanInteract(t)) return deny(409, "Only approved posts can be reported.");
        if (target.by === user.id) return deny(409, "You can't report your own post");
        target.reports = target.reports || [];
        if (!target.reports.some((r) => r.by === user.id)) target.reports.push({ by: user.id, reason, at: now.toISOString() });
        await kv2.set(K.forum, doc);
        return json2(200, { ok: true });
      });
    }
    case "forum/remove": {
      if (m !== "POST") return deny(405, "POST only");
      const b = await body(req);
      const restore = b.restore === true;
      return blaLocked("forum", async () => {
        const doc = await kv2.get(K.forum) ?? { seq: 0, threads: [] };
        const { t, target } = blaFindTarget(doc, b);
        if (!t || !target) return deny(404, "Post not found");
        const own = target.by === user.id;
        if (!admin && !own) return deny(403, "Only the author or a moderator can remove this");
        if (restore && !admin) return deny(403, "Only moderators can restore posts");
        target.removed = restore ? null : { who: own ? "author" : "mod", by: user.id, at: now.toISOString() };
        await kv2.set(K.forum, doc);
        if (!own) await blaAudit(kv2, user, restore ? "Forum restore" : "Forum remove", `${t.id}${b.replyId ? "/" + b.replyId : ""}: ${String(target.title || target.body || "").slice(0, 80)}`);
        return json2(200, { ok: true });
      });
    }
    case "profile": {
      if (m === "GET") {
        const p = await kv2.get(K.profile(user.id));
        const ident = await ckIdentity(kv2, user.id);
        return json2(200, { username: p && p.username || null, displayName: ident.displayName, avatar: ident.avatar, admin, readOnly: !admin && !user.roles.includes("member") });
      }
      if (m !== "PUT") return deny(405, "GET or PUT");
      const b = await body(req);
      const name = typeof b.username === "string" ? b.username.trim().replace(/^@/, "") : "";
      if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return deny(400, "Usernames are 3 to 20 letters, numbers or _");
      if (BLA_RESERVED_NAMES.test(name)) return deny(400, "That username is reserved. Try another.");
      return blaLocked("usernames", async () => {
        const idx = await kv2.get(K.usernames) ?? {};
        const low = name.toLowerCase();
        if (idx[low] && idx[low] !== user.id) return deny(409, "That username is taken. Try another.");
        const p = await kv2.get(K.profile(user.id)) ?? {};
        if (p.username && p.username === name) return json2(200, { username: name, admin });
        if (!blaRateOk("uname:" + user.id, 5, 864e5, now.getTime())) return deny(429, "Too many username changes today");
        const old = p.username ? p.username.toLowerCase() : null;
        const next = { ...idx, [low]: user.id };
        if (old && old !== low && next[old] === user.id) delete next[old];
        await kv2.set(K.usernames, next);
        await kv2.set(K.profile(user.id), { ...p, username: name, setAt: now.toISOString() });
        return json2(200, { username: name, admin });
      });
    }
    case "notifications": {
      if (m !== "GET") return deny(405, "GET only");
      return json2(200, await blaNotifView(kv2, user.id, admin || user.roles.includes("member")));
    }
    case "notifications/prefs": {
      if (m !== "PUT") return deny(405, "PUT only");
      const b = await body(req);
      return blaLocked("notify:" + user.id, async () => {
        const p = await kv2.get(K.notify(user.id)) ?? {};
        const on = { ...p.on || {} }, since = { ...p.since || {} };
        for (const k of admin || user.roles.includes("member") ? [...BLA_NOTIFY_KINDS, ...BLA_MEMBER_NOTIFY_KINDS] : BLA_NOTIFY_KINDS) if (typeof b[k] === "boolean") {
          if (b[k] && !on[k]) since[k] = now.toISOString();
          on[k] = b[k];
        }
        await kv2.set(K.notify(user.id), { ...p, on, since });
        return json2(200, await blaNotifView(kv2, user.id, admin || user.roles.includes("member")));
      });
    }
    case "notifications/seen": {
      if (m !== "POST") return deny(405, "POST only");
      return blaLocked("notify:" + user.id, async () => {
        const p = await kv2.get(K.notify(user.id)) ?? {};
        await kv2.set(K.notify(user.id), { ...p, seenAt: now.toISOString() });
        return json2(200, await blaNotifView(kv2, user.id, admin || user.roles.includes("member")));
      });
    }
    case "admin/bot-inbox": {
      if (!admin) return deny(403, "Admins only");
      if (m !== "GET") return deny(405, "GET only");
      const doc = await kv2.get(K.forum) ?? { threads: [] };
      return json2(200, { alerts: blaSteamAlerts(doc, now), feedOn: blaFeedToken().length >= 24 });
    }
    case "live-chat": {
      const nowMs = now.getTime();
      const mod = await kv2.get(K.chatMod) ?? { muted: {}, kicked: {} };
      const kicked = admin ? null : blaChatBan(mod, "kicked", user.id, nowMs);
      if (kicked) return json2(403, { error: "A moderator removed you from the live chat until " + blaAedtDay(kicked) + " AEDT.", until: kicked });
      const mutedUntil = admin ? null : blaChatBan(mod, "muted", user.id, nowMs);
      if (m === "GET") {
        const after = Math.max(0, Math.floor(num2(url.searchParams.get("after")) || 0));
        const pick = async () => {
          const doc2 = await kv2.get(K.chat) ?? { seq: 0, msgs: [] };
          const fresh2 = doc2.msgs.filter((c) => c.id > after && !c.removed);
          return { doc: doc2, fresh: after ? fresh2 : fresh2.slice(-60) };
        };
        let { doc, fresh } = await pick();
        if (url.searchParams.get("wait") === "1" && !fresh.length) {
          await new Promise((res) => {
            const done = () => {
              clearTimeout(t);
              blaChatWaiters.delete(done);
              res();
            };
            const t = setTimeout(done, 25e3);
            blaChatWaiters.add(done);
          });
          ({ doc, fresh } = await pick());
        }
        const prof = await kv2.get(K.profile(user.id));
        const games = await blaLiveGames(deps, Date.now());
        const out = { seq: doc.seq || 0, msgs: fresh.map((c) => blaChatOut(c, user.id, admin)), removed: doc.msgs.filter((c) => c.removed && Date.now() - Date.parse(c.removed.at) < 18e5).map((c) => c.id), me: { username: prof && prof.username || null, admin, mutedUntil, readOnly: !admin && !user.roles.includes("member") }, live: games ? games.filter((g) => g.status === 2) : null };
        if (admin) {
          const mods = [];
          for (const type of ["muted", "kicked"]) for (const [id, v] of Object.entries(mod[type] || {})) if (Date.parse(v.until) > Date.now()) mods.push({ memberId: id, name: v.name, type, until: v.until });
          out.mods = mods;
        }
        return json2(200, out);
      }
      if (m !== "POST") return deny(405, "GET or POST");
      const b = await body(req);
      const prof = await kv2.get(K.profile(user.id));
      if (!prof || !prof.username) return deny(409, "Choose a username before you chat");
      if (mutedUntil) return deny(403, "You're muted until " + blaAedt(mutedUntil) + " AEDT.");
      const text = blaLine(b.text, 280);
      if (text.length < 6) return deny(400, "Say what the opportunity is (at least 6 characters)");
      if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|au|io|bet|gg|ly|me)\b)/i.test(text)) return deny(400, "Links aren't allowed in the live chat");
      const kind = Object.prototype.hasOwnProperty.call(BLA_CHAT_KINDS, b.kind) ? b.kind : null;
      if (!kind) return deny(400, "Pick what's happening: lagging line, timeout, break or score change");
      const g0 = b.game && typeof b.game === "object" ? b.game : {};
      const away = blaTri(g0.away), home = blaTri(g0.home);
      if (!away || !home) return deny(400, "Pick the live game");
      const games = await blaLiveGames(deps, nowMs);
      let snap;
      if (games) {
        const g = games.find((x) => x.status === 2 && x.away === away && x.home === home);
        if (!g) return deny(409, "That game isn't live right now. The chat is only for games in play.");
        snap = { label: away + " @ " + home, score: (g.awayScore ?? "–") + "–" + (g.homeScore ?? "–"), clock: g.clock };
      } else {
        if (g0.state !== "in") return deny(409, "That game isn't live right now. The chat is only for games in play.");
        snap = { label: away + " @ " + home, score: blaLine(g0.score, 12), clock: blaLine(g0.clock, 30) };
      }
      const fresh = await blaIsNew(kv2, user, nowMs);
      if (!blaRateOk("chat:" + user.id, 1, fresh ? 6e4 : 2e4, nowMs)) return deny(429, fresh ? "New accounts can send one message a minute for their first 3 days." : "One message every 20 seconds. Try again in a moment.");
      if (!blaRateOk("chath:" + user.id, fresh ? 10 : 20, 36e5, nowMs)) return deny(429, "You've reached the live chat limit for this hour");
      const norm = text.toLowerCase().replace(/[^a-z0-9]+/g, "");
      return blaLocked("chat", async () => {
        const doc = await kv2.get(K.chat) ?? { seq: 0, msgs: [] };
        if (doc.msgs.some((c) => !c.removed && nowMs - Date.parse(c.at) < 9e5 && c.norm === norm)) return deny(409, "That's already been posted. No repeats.");
        const seq = (doc.seq || 0) + 1;
        const c = { id: seq, at: now.toISOString(), by: user.id, name: "@" + prof.username, staff: admin, kind, game: snap, text, norm, removed: null };
        await kv2.set(K.chat, { seq, msgs: [...doc.msgs, c].slice(-300) });
        blaChatWake();
        return json2(200, { msg: blaChatOut(c, user.id, admin), seq });
      });
    }
    case "live-chat/mod": {
      if (!admin) return deny(403, "Moderators only");
      if (m !== "POST") return deny(405, "POST only");
      const b = await body(req);
      const nowMs = now.getTime();
      return blaLocked("chat", async () => {
        const doc = await kv2.get(K.chat) ?? { seq: 0, msgs: [] };
        const mod = await kv2.get(K.chatMod) ?? { muted: {}, kicked: {} };
        mod.muted = mod.muted || {};
        mod.kicked = mod.kicked || {};
        if (b.action === "lift") {
          const id = typeof b.memberId === "string" ? b.memberId : "";
          const name = (mod.muted[id] || mod.kicked[id] || {}).name || id;
          delete mod.muted[id];
          delete mod.kicked[id];
          await kv2.set(K.chatMod, mod);
          await blaAudit(kv2, user, "Live chat: lift", name);
          return json2(200, { ok: true });
        }
        const c = doc.msgs.find((x) => x.id === num2(b.msgId));
        if (!c) return deny(404, "Message not found");
        if (b.action === "remove") {
          c.removed = { by: user.id, at: now.toISOString() };
          await kv2.set(K.chat, doc);
          blaChatWake();
          await blaAudit(kv2, user, "Live chat: remove message", `${c.name}: ${c.text.slice(0, 80)}`);
          return json2(200, { ok: true });
        }
        if (c.by === user.id) return deny(409, "You can't mute or remove yourself");
        if (b.action === "mute") {
          const mins = [15, 60, 1440].includes(num2(b.minutes)) ? num2(b.minutes) : 15;
          mod.muted[c.by] = { until: new Date(nowMs + mins * 6e4).toISOString(), name: c.name };
        } else if (b.action === "kick") {
          mod.kicked[c.by] = { until: new Date(nowMs + 864e5).toISOString(), name: c.name };
          for (const x of doc.msgs) if (x.by === c.by && !x.removed && nowMs - Date.parse(x.at) < 36e5) x.removed = { by: user.id, at: now.toISOString() };
          await kv2.set(K.chat, doc);
        } else return deny(400, "Unknown action");
        await kv2.set(K.chatMod, mod);
        blaChatWake();
        await blaAudit(kv2, user, b.action === "kick" ? "Live chat: remove member for 24h" : "Live chat: mute", c.name);
        return json2(200, { ok: true });
      });
    }
    case "rocket": {
      if (m !== "GET") return deny(405, "GET only");
      const me = await memberOf(kv2, user, now);
      return json2(200, blaRocketView(await kv2.get(K.rocket(user.id)), me.entries, await kv2.get(K.rocketVer(user.id)) ?? {}));
    }
    case "rocket/advance": {
      if (m !== "POST") return deny(405, "POST only");
      if (!blaDiskOn) return deny(409, "Launches are paused until permanent storage is switched on");
      const b = await body(req);
      const want = str(b.trackId, 20);
      return blaLocked("rocket:" + user.id, async () => {
        const me = await memberOf(kv2, user, now);
        const rk = await kv2.get(K.rocket(user.id));
        const ver = await kv2.get(K.rocketVer(user.id)) ?? {};
        const levels = blaRocketLevelsOf(rk);
        if (levels.length >= BLA_ROCKET_LEVELS) return deny(409, "The challenge is already complete");
        const q = blaRocketQualifying(levels, me.entries, ver);
        if (!q) return deny(409, "Waiting for a verified result");
        if (!want || want !== q.trackId) return deny(409, "That slip can't launch this level. Refresh to see your qualifying slip.");
        const level = levels.length + 1;
        const at = now.toISOString();
        const next = { v: 1, startedAt: rk && rk.startedAt || at, levels: [...levels, { level, at, slip: { trackId: q.trackId, label: q.label, date: q.date, odds: q.odds } }], completedAt: level >= BLA_ROCKET_LEVELS ? at : null };
        await kv2.set(K.rocket(user.id), next);
        await blaAudit(kv2, user, "Rocket Ladder level " + level, `slip ${q.trackId} (${q.date})`);
        await mhRocketAward(kv2, user.id, q.trackId, level, at);
        return json2(200, blaRocketView(next, me.entries, ver));
      });
    }
    case "admin/rocket": {
      if (!admin) return deny(403, "Admins only");
      if (m !== "GET") return deny(405, "GET only");
      const ids = await kv2.get(K.members) ?? [];
      const rows = [];
      for (const id of ids) {
        const r = await kv2.get(K.member(id));
        if (!r) continue;
        const ver = await kv2.get(K.rocketVer(id)) ?? {};
        const levels = blaRocketLevelsOf(await kv2.get(K.rocket(id)));
        const usedBy = new Map(levels.map((l) => [l.slip && l.slip.trackId, l.level]));
        const wins = (Array.isArray(r.entries) ? r.entries : []).filter((e) => e.result === "WON").map((e) => ({ trackId: e.trackId, label: e.label, legs: e.legs, date: e.date, odds: e.odds, stake: e.stake, pnl: e.pnl, settledAt: e.settledAt, settledBy: e.settledBy, verified: ver[e.trackId] || null, level: usedBy.get(e.trackId) || null }));
        if (wins.length || levels.length) rows.push({ id, email: r.email || null, done: levels.length, wins });
      }
      return json2(200, { members: rows, total: BLA_ROCKET_LEVELS, permanent: blaDiskOn });
    }
    case "admin/verify-slip": {
      if (!admin) return deny(403, "Admins only");
      if (m !== "PUT" && m !== "POST") return deny(405, "PUT only");
      const b = await body(req);
      const id = str(b.memberId, 80);
      const trackId = str(b.trackId, 20);
      if (!id || !trackId || typeof b.verified !== "boolean") return deny(400, "memberId, trackId and verified required");
      if (!blaDiskOn) return deny(409, "Verifying needs permanent storage. Switch on the Render disk first.");
      return blaLocked("rocket:" + id, async () => {
        const r = await kv2.get(K.member(id));
        const e = r && Array.isArray(r.entries) ? r.entries.find((x) => x.trackId === trackId) : null;
        if (!e) return deny(404, "No such slip");
        const ver = { ...await kv2.get(K.rocketVer(id)) ?? {} };
        if (b.verified) {
          if (e.result !== "WON") return deny(409, "Only a settled winning slip can be verified");
          ver[trackId] = { by: user.email || user.id, at: now.toISOString() };
        } else {
          if (blaRocketLevelsOf(await kv2.get(K.rocket(id))).some((l) => l.slip && l.slip.trackId === trackId)) return deny(409, "This slip already launched a level, so it stays verified");
          delete ver[trackId];
        }
        await kv2.set(K.rocketVer(id), ver);
        await blaAudit(kv2, user, b.verified ? "Win verified" : "Verification removed", `${r.email || id} ${trackId}: ${e.label}`);
        return json2(200, { ok: true, verified: ver[trackId] || null });
      });
    }
    case "admin/edits": {
      if (!admin) return deny(403, "Admins only");
      if (m !== "GET") return deny(405, "GET only");
      const audit = await kv2.get(K.audit) ?? [];
      return json2(200, { content: blaContentOf(await kv2.get(K.content)), betEdits, bets: deps.botRaw ? deps.botRaw.bets : [], aiHidden: blaIdList(await kv2.get(K.aiHidden)), audit: audit.slice(-15).reverse(), storage: blaStorage() });
    }
    case "admin/content": {
      if (!admin) return deny(403, "Admins only");
      if (m !== "PUT" && m !== "POST") return deny(405, "PUT only");
      const b = await body(req);
      const next = { announcement: blaCleanText(b.announcement, 300), greeting: blaCleanText(b.greeting, 40) };
      await kv2.set(K.content, next);
      await blaAudit(kv2, user, "Site text saved", (next.announcement ? "banner on" : "no banner") + (next.greeting ? `, greeting "${next.greeting}"` : ", greeting Hey mate"));
      return json2(200, { content: next, storage: blaStorage() });
    }
    case "admin/bet-edit": {
      if (!admin) return deny(403, "Admins only");
      if (m !== "PUT" && m !== "POST") return deny(405, "PUT only");
      const b = await body(req);
      const id = str(b.id, 40);
      const raw = id && deps.botRaw ? deps.botRaw.bets.find((x) => x.id === id) : null;
      if (!raw) return deny(404, "No such bet");
      const next = { ...betEdits };
      if (b.reset === true) delete next[id];
      else if (b.removed === true) next[id] = { removed: true };
      else {
        const e = {};
        if (b.result !== void 0) {
          const r = String(b.result).toUpperCase();
          if (!["PENDING", "WON", "LOST", "VOID"].includes(r)) return deny(400, "Result must be Pending, Won, Lost or Void");
          e.result = r;
        }
        for (const f of ["odds", "stake", "pnl"]) {
          if (b[f] === void 0) continue;
          if (b[f] === null || b[f] === "") {
            e[f] = null;
            continue;
          }
          const n = num2(b[f]);
          if (n === null) return deny(400, `${f === "pnl" ? "P&L" : f[0].toUpperCase() + f.slice(1)} must be a number`);
          if (f === "odds" && (n < 1.01 || n > 1e3)) return deny(400, "Odds must be 1.01 to 1000");
          if (f === "stake" && (n < 0 || n > 1e6)) return deny(400, "Stake must be 0 to 1,000,000");
          if (f === "pnl" && Math.abs(n) > 1e6) return deny(400, "P&L is out of range");
          e[f] = Math.round(n * 100) / 100;
        }
        next[id] = e;
      }
      await kv2.set(K.betEdits, next);
      await blaAudit(kv2, user, b.reset === true ? "Bet restored" : next[id].removed ? "Bet removed" : "Bet edited", id + (next[id] && !next[id].removed ? " " + Object.entries(next[id]).map(([k, v]) => `${k} ${v === null ? "blank" : v}`).join(", ") : ""));
      return json2(200, { betEdits: next, storage: blaStorage() });
    }
    case "admin/ai-hidden": {
      if (!admin) return deny(403, "Admins only");
      if (m !== "PUT" && m !== "POST") return deny(405, "PUT only");
      const b = await body(req);
      const id = typeof b.id === "string" && /^[\w.-]{1,120}$/.test(b.id) ? b.id : null;
      if (!id || typeof b.hidden !== "boolean") return deny(400, "id and hidden required");
      const cur = blaIdList(await kv2.get(K.aiHidden));
      const next = b.hidden ? [...new Set([...cur, id])].slice(-300) : cur.filter((x) => x !== id);
      await kv2.set(K.aiHidden, next);
      await blaAudit(kv2, user, b.hidden ? "Ai bet hidden" : "Ai bet shown", id);
      return json2(200, { aiHidden: next, storage: blaStorage() });
    }
    case "visibility": {
      if (m === "GET") return admin ? json2(200, { visibility: vis }) : deny(403, "Admins only");
      if (m !== "PUT" && m !== "POST") return deny(405, "GET or PUT");
      if (!admin) return deny(403, "Admins only");
      const b = await body(req);
      const box = str(b.box, 40);
      if (!box || !TOGGLABLE_BOX_IDS.includes(box) || typeof b.hidden !== "boolean") return deny(400, "box and hidden required");
      const next = { ...vis, [box]: b.hidden };
      await kv2.set(K.vis, next);
      return json2(200, { visibility: next });
    }
    case "prefs": {
      if (m !== "PUT" && m !== "POST") return deny(405, "PUT only");
      const b = await body(req);
      const me = await memberOf(kv2, user, now);
      const prefs = { ...me.prefs ?? {} };
      if (b.style !== void 0) {
        if (!STYLES.includes(String(b.style))) return deny(400, "Unknown style");
        prefs.style = b.style;
      }
      if (b.palette !== void 0) {
        if (!PALETTES.includes(String(b.palette))) return deny(400, "Unknown palette");
        prefs.palette = b.palette;
      }
      if (b.odds !== void 0) {
        if (b.odds !== "dec" && b.odds !== "us") return deny(400, "Odds format must be dec or us");
        prefs.odds = b.odds;
      }
      if (b.name !== void 0) {
        const n = typeof b.name === "string" ? b.name.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40) : "";
        if (n) prefs.name = n;
        else delete prefs.name;
      }
      await kv2.set(K.member(user.id), { ...me, prefs });
      return json2(200, { prefs });
    }
    case "settings": {
      if (m !== "PUT" && m !== "POST") return deny(405, "PUT only");
      if (!shown(vis, admin, "bankroll")) return deny(403, "Not available");
      const b = await body(req);
      const me = await memberOf(kv2, user, now);
      const startBankroll = num2(b.startBankroll) ?? me.settings.startBankroll;
      const startDate = b.startDate === void 0 ? me.settings.startDate : ymd2(b.startDate);
      const unitPct = num2(b.unitPct) ?? me.settings.unitPct;
      // Starting Coins are chosen once (owner rule, 24 Dec 2026): in the welcome setup, or here while still on the default.
      if (r23(startBankroll) !== me.settings.startBankroll && !admin) {
        if (Number.isFinite(me.coinBalance) || me.welcomeSetup && me.welcomeSetup.done || me.settings.startBankroll !== MEMBER_START_BANKROLL) return deny(409, "Your starting Coins are set once and can't be changed.");
        const maxCoins = await ckMaxStartCoins(user);
        if (startBankroll > maxCoins) return deny(400, `Choose up to ${maxCoins.toLocaleString("en-US")} play Coins.`);
      }
      if (startBankroll < 10 || startBankroll > 1e7) return deny(400, me.settings.currency === "AUD" ? "Starting bankroll must be A$10 to A$10,000,000" : "Starting bankroll must be US$10 to US$10,000,000");
      if (!startDate) return deny(400, "Start date must be yyyy-mm-dd");
      if (unitPct < 1e-3 || unitPct > 0.1) return deny(400, "Unit % must be between 0.1% and 10%");
      const settings = { startBankroll: r23(startBankroll), startDate, unitPct, currency: me.settings.currency === "AUD" ? "AUD" : "USD" };
      const next = { ...me, settings };
      await kv2.set(K.member(user.id), next);
      if (settings.startBankroll !== me.settings.startBankroll && !Number.isFinite(me.coinBalance)) await ckOpenChosenCoins(kv2, user, next, now.toISOString());
      return json2(200, { settings, sizing: sizingView(next) });
    }
    case "picks": {
      if (m === "GET") {
        if (!admin) return json2(200, { picks: [] });
        const all2 = await kv2.get(K.picks) ?? [];
        return json2(200, { picks: url.searchParams.get("history") === "1" ? all2 : latestPicks(all2) });
      }
      if (m === "PUT" || m === "PATCH" || m === "DELETE") return deny(405, "Published picks are immutable. Publish a correction as a new version.");
      if (m !== "POST") return deny(405, "GET or POST");
      if (!admin) return deny(403, "Admins only");
      const b = await body(req);
      const all = await kv2.get(K.picks) ?? [];
      const legs = Array.isArray(b.legs) ? b.legs.map((l) => str(l, 160)).filter((l) => !!l).slice(0, 8) : [];
      const game = str(b.game, 20);
      const date = ymd2(b.date);
      if (!legs.length || !game || !date) return deny(400, "game, date (yyyy-mm-dd) and legs required");
      let id;
      let version;
      let supersedes = null;
      const corr = str(b.correctionOf, 20);
      if (corr) {
        const prev = all.filter((p) => p.id === corr);
        if (!prev.length) return deny(404, "No such pick to correct");
        id = corr;
        supersedes = Math.max(...prev.map((p) => p.version));
        version = supersedes + 1;
      } else {
        if (b.id !== void 0 || b.version !== void 0) return deny(409, "Picks cannot be re-published or overwritten; use correctionOf");
        id = "PUB-" + String(new Set(all.map((p) => p.id)).size + 1).padStart(3, "0");
        version = 1;
      }
      if (all.some((p) => p.id === id && p.version === version)) return deny(409, "That pick version already exists");
      const odds = num2(b.odds);
      const l10 = num2(b.l10);
      if (b.l10 !== void 0 && b.l10 !== null && b.l10 !== "" && (l10 === null || l10 < 0 || l10 > 100)) return deny(400, "L10 hit % must be 0 to 100");
      const extras = pickExtras(b);
      if (extras instanceof Response) return extras;
      const pick = { id, version, published_at: now.toISOString(), published_by: user.id, game, date, legs, odds: odds !== null && odds > 1 ? odds : null, l10: l10 === null ? null : Math.round(l10), note: str(b.note, 300), supersedes, ...extras };
      await kv2.set(K.picks, [...all, pick]);
      return json2(201, { pick });
    }
    case "bets": {
      if (m !== "POST") return deny(405, "POST only");
      if (!shown(vis, admin, "mybets")) return deny(403, "Not available");
      const b = await body(req);
      const me = await memberOf(kv2, user, now);
      const sizing = sizingView(me);
      const pickId = str(b.pickId, 20);
      let label;
      let legs;
      let pick;
      if (pickId) {
        if (!admin) return deny(404, "No such published prop");
        pick = latestPicks(await kv2.get(K.picks) ?? []).find((p) => p.id === pickId);
        if (!pick) return deny(404, "No such published prop");
        legs = pick.legs;
        label = `${pick.id} \xB7 ${pick.game}`;
      } else {
        legs = Array.isArray(b.legs) ? b.legs.map((l) => str(l, 160)).filter((l) => !!l).slice(0, 8) : [];
        label = str(b.label, 80) ?? legs[0] ?? "";
        if (!label) return deny(400, "Describe the bet (label or legs)");
      }
      const stake = num2(b.stake) ?? sizing.unit;
      if (!(stake > 0) || stake > sizing.available) return deny(400, `Stake must be more than ${sizing.currency === "AUD" ? "A$" : "US$"}0 and at most your available ${money(sizing.available, sizing.currency)}`);
      const oddsIn = num2(b.odds);
      const odds = oddsIn !== null && oddsIn > 1 ? r23(oddsIn) : pick?.odds ?? null;
      const entry = {
        trackId: "T" + (me.entries.length + 1),
        source: pick ? "pick" : "manual",
        pickId: pick?.id ?? null,
        version: pick?.version ?? null,
        label,
        legs,
        stake: r23(stake),
        odds,
        bookie: str(b.bookie, 40),
        placedAt: now.toISOString(),
        date: ymd2(b.date) ?? today,
        result: "PENDING",
        pnl: null,
        settledAt: null,
        settledBy: null
      };
      const next = { ...me, entries: [...me.entries, entry] };
      await kv2.set(K.member(user.id), next);
      return json2(201, { entry, sizing: sizingView(next) });
    }
    case "settle": {
      if (m !== "POST") return deny(405, "POST only");
      const b = await body(req);
      const trackId = str(b.trackId, 20);
      const result = str(b.result, 8);
      if (!result || !/^(WON|LOST|VOID)$/.test(result)) return deny(400, "result must be WON, LOST or VOID");
      const me = await memberOf(kv2, user, now);
      const e = me.entries.find((x) => x.trackId === trackId);
      if (!e) return deny(404, "No such bet in your record");
      if (e.result !== "PENDING") return deny(409, "Already settled");
      const pnl = pnlFor(result, e.stake, e.odds);
      if (pnl === null) return deny(400, "Odds unknown: add odds before settling as WON");
      const by = b.auto === true ? "auto" : "manual";
      const next = { ...me, entries: me.entries.map((x) => x === e ? { ...x, result, pnl, settledAt: now.toISOString(), settledBy: by } : x) };
      await kv2.set(K.member(user.id), next);
      return json2(200, { sizing: sizingView(next) });
    }
    case "nba": {
      if (m !== "GET") return deny(405, "GET only");
      const feed = url.searchParams.get("feed");
      const gid = url.searchParams.get("gameId") ?? "";
      const target = feed === "scoreboard" ? NBA_SCOREBOARD : feed === "boxscore" && /^\d{10}$/.test(gid) ? nbaBox(gid) : null;
      if (!target) return deny(400, "feed=scoreboard or feed=boxscore&gameId=##########");
      if (!deps.fetchJson) return deny(404, "Proxy unavailable");
      try {
        return json2(200, await deps.fetchJson(target));
      } catch (e) {
        return json2(502, { error: "NBA feed unavailable" });
      }
    }
    default:
      return deny(404, "Not found");
  }
}

// Native Court Kingz accounts. Users, sessions and per-user activity persist in
// PostgreSQL when DATABASE_URL is set, and stay in memory for local tests.
var CK_ACCOUNT_PREFIX = "ck:";
var CK_SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
var ckUsers = new Map();
var ckUsersByEmail = new Map();
var ckUsersByName = new Map();
var ckSessions = new Map();
var ckRevokedSessions = new Set();
var ckUserState = new Map();
var ckPasswordResets = new Map();
var ckPasswordResetInbox = [];
var ckJoinCodes = new Map();
var ckJoinEmailInbox = [];
var ckAccountsReady = Promise.resolve();
function ckNormEmail(v) {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 254 ? s : "";
}
function ckNormUsername(v) {
  const s = typeof v === "string" ? v.trim() : "";
  return /^[A-Za-z0-9_]{3,20}$/.test(s) ? s : "";
}
function ckNormDisplay(v) {
  const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  return s.length >= 1 && s.length <= 40 ? s : "";
}
var CK_AVATAR_PRESETS = new Set(["crown", "basketball", "hoop", "king", "court", "flame", "star", "trophy"]);
function ckNormAvatar(v) {
  if (typeof v === "string" && CK_AVATAR_PRESETS.has(v)) return { kind: "preset", id: v };
  if (v && typeof v === "object") {
    if (v.kind === "preset" && CK_AVATAR_PRESETS.has(v.id)) return { kind: "preset", id: v.id };
    if (v.kind === "upload" && typeof v.dataUrl === "string" && /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(v.dataUrl) && v.dataUrl.length <= 120000) {
      return { kind: "upload", dataUrl: v.dataUrl };
    }
    const player = cleanPlayerDp(v);
    if (player) return player;
  }
  return { kind: "preset", id: "crown" };
}
function ckPublicUser(u) {
  return { id: CK_ACCOUNT_PREFIX + u.id, email: u.email || null, username: u.username || null, name: u.displayName, avatar: ckNormAvatar(u.avatar), maxStakePct: ckNormMaxStakePct(u.maxStakePct) || 2, roles: u.role === "admin" ? ["admin", "member"] : u.role === "community" ? ["community"] : ["member"] };
}
function ckUserFromPublicId(id) {
  const raw = String(id || "").replace(/^ck:/, "");
  return ckUsers.get(raw) || null;
}
// Gives a brand-new member their one random player head. Waits briefly at most; a slow or empty roster never holds up sign-in.
async function ckEnsureStarter(kv2, publicId) {
  const key = K.profile(publicId);
  if ((await kv2.get(key) || {}).starterPending !== true) return;
  const run = assignStarter({
    id: publicId,
    lock: (fn) => blaLocked(key, fn),
    read: () => kv2.get(key),
    write: (_, next) => kv2.set(key, next),
    // Saved rankings and the roster in memory only: neither line can start a download.
    rows: async () => {
      const { regularSeason } = await import("./site/court-kings/player-stats.mjs");
      const saved = await kv2.get(`court-kings/nba-traditional/v3/${regularSeason()}`);
      return topListPlayers((await getCkSlateService()).cachedRosterRows(), saved && saved.players);
    },
    hasPhoto: async (id) => (await ckServeHeadshot(id)).status === 200,
    random: (n) => blaRandInt(n),
  }).catch(() => null);
  await Promise.race([run, new Promise((res) => { setTimeout(res, 2500).unref(); })]);
}
async function ckIdentity(kv2, id) {
  const user = ckUserFromPublicId(id);
  const profile = await kv2.get(K.profile(id)) || {};
  const displayName = (user && user.displayName) || profile.displayName || profile.username || "Member";
  const avatar = ckNormAvatar((user && user.avatar) || profile.avatar);
  return { displayName, avatar, username: (user && user.username) || profile.username || null };
}
function ckAccountFromPublic(user) {
  const rawId = String(user && user.id || "").replace(/^ck:/, "");
  return ckUsers.get(rawId) || null;
}
function ckUserIsAdmin(user, acct) {
  return Boolean((user && Array.isArray(user.roles) && user.roles.includes("admin")) || (acct && acct.role === "admin"));
}
async function ckProfileFlags(kv2, user) {
  const acct = ckAccountFromPublic(user);
  const profile = await kv2.get(K.profile(user.id)) || {};
  const admin = ckUserIsAdmin(user, acct);
  let complete;
  if (profile.profileSetupComplete === true || (acct && acct.profileSetupComplete === true)) complete = true;
  else if (profile.profileSetupComplete === false || (acct && acct.profileSetupComplete === false)) complete = false;
  else complete = Boolean((acct && acct.displayName) || profile.displayName);
  return {
    admin,
    profileSetupComplete: complete,
    displayNameLocked: !admin && complete,
    emailLocked: true,
    usernameLocked: true,
    email: (acct && acct.email) || (user && user.email) || null,
    username: (acct && acct.username) || profile.username || null,
  };
}
async function ckWriteProfileRecord(kv2, user, patch) {
  const prev = await kv2.get(K.profile(user.id)) || {};
  const next = { ...prev, ...patch, setAt: new Date().toISOString() };
  await kv2.set(K.profile(user.id), next);
  return next;
}
function ckIndexUser(u) {
  ckUsers.set(u.id, u);
  if (u.email) ckUsersByEmail.set(u.email, u.id);
  if (u.username) ckUsersByName.set(u.username.toLowerCase(), u.id);
}
function ckFindUser(login) {
  const raw = typeof login === "string" ? login.trim() : "";
  if (!raw) return null;
  const email = ckNormEmail(raw);
  if (email && ckUsersByEmail.has(email)) return ckUsers.get(ckUsersByEmail.get(email));
  const name = raw.toLowerCase();
  if (ckUsersByName.has(name)) return ckUsers.get(ckUsersByName.get(name));
  return null;
}
function ckScrypt(password, salt, opts) {
  return new Promise((res, rej) => blaScrypt(password, salt, opts.keylen, { N: opts.N, r: opts.r, p: opts.p }, (err, buf) => err ? rej(err) : res(buf)));
}
async function ckHashPassword(password) {
  const salt = blaRand(16);
  const hash = await ckScrypt(password, salt, CK_SCRYPT);
  return `scrypt$${CK_SCRYPT.N}$${CK_SCRYPT.r}$${CK_SCRYPT.p}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}
async function ckVerifyScrypt(password, encoded) {
  const m = /^scrypt\$(\d+)\$(\d+)\$(\d+)\$([A-Za-z0-9_-]{8,128})\$([A-Za-z0-9_-]{20,128})$/.exec(encoded || "");
  if (!m) return false;
  const opts = { N: Number(m[1]), r: Number(m[2]), p: Number(m[3]), keylen: 64 };
  if (opts.N < 16384 || opts.N > 1e6 || opts.r < 8 || opts.p < 1) return false;
  const salt = Buffer.from(m[4], "base64url");
  const expected = Buffer.from(m[5], "base64url");
  const got = await ckScrypt(password, salt, opts);
  return got.length === expected.length && sameBytes(got, expected);
}
async function ckDbQuery(sql, params = []) {
  if (!blaDbOn || !blaDb) return null;
  try {
    if (blaDb.dead) {
      const d = new BlaPg(blaDbUrl);
      await d.open();
      blaDb = d;
    }
    return await blaDb.query(sql, params);
  } catch (e) {
    console.error("members accounts: database query failed:", e && e.message);
    return null;
  }
}
async function ckAccountsMigrateAndLoad(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS ck_users (
    id text PRIMARY KEY,
    email text,
    username text,
    display_name text NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL DEFAULT 'member',
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query("CREATE UNIQUE INDEX IF NOT EXISTS ck_users_email_uidx ON ck_users (lower(email)) WHERE email IS NOT NULL AND email <> ''");
  await db.query("CREATE UNIQUE INDEX IF NOT EXISTS ck_users_username_uidx ON ck_users (lower(username)) WHERE username IS NOT NULL AND username <> ''");
  await db.query(`CREATE TABLE IF NOT EXISTS ck_sessions (
    id text PRIMARY KEY,
    user_id text NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query("CREATE INDEX IF NOT EXISTS ck_sessions_user_idx ON ck_sessions (user_id)");
  await db.query(`CREATE TABLE IF NOT EXISTS ck_user_state (
    user_id text NOT NULL,
    key text NOT NULL,
    value jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, key)
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS ck_password_resets (
    token_hash text PRIMARY KEY,
    user_id text NOT NULL,
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query("CREATE INDEX IF NOT EXISTS ck_password_resets_user_idx ON ck_password_resets (user_id)");
  await db.query(`CREATE TABLE IF NOT EXISTS ck_join_codes (
    email text PRIMARY KEY,
    code_hash text NOT NULL,
    token_hash text NOT NULL,
    display_name text,
    stay boolean NOT NULL DEFAULT true,
    purpose text NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query("CREATE UNIQUE INDEX IF NOT EXISTS ck_join_codes_token_uidx ON ck_join_codes (token_hash)");
  const users = await db.query("SELECT id, email, username, display_name, password_hash, role FROM ck_users");
  for (const r of users) {
    ckIndexUser({ id: r.id, email: r.email || "", username: r.username || "", displayName: r.display_name, passwordHash: r.password_hash, role: r.role || "member", avatar: null });
  }
  const sessions = await db.query("SELECT id, user_id, EXTRACT(EPOCH FROM expires_at)::bigint AS exp FROM ck_sessions WHERE expires_at > now()");
  for (const r of sessions) ckSessions.set(r.id, { id: r.id, userId: r.user_id, exp: Number(r.exp) });
  const states = await db.query("SELECT user_id, key, value::text AS value FROM ck_user_state");
  for (const r of states) {
    try {
      const bag = ckUserState.get(r.user_id) || {};
      bag[r.key] = JSON.parse(r.value);
      ckUserState.set(r.user_id, bag);
    } catch (e) {
    }
  }
  const resets = await db.query("SELECT token_hash, user_id, EXTRACT(EPOCH FROM expires_at)::bigint AS exp, used_at FROM ck_password_resets WHERE used_at IS NULL AND expires_at > now()");
  for (const r of resets) {
    ckPasswordResets.set(r.token_hash, { tokenHash: r.token_hash, userId: r.user_id, expiresAt: Number(r.exp), usedAt: null });
  }
  const joins = await db.query("SELECT email, code_hash, token_hash, display_name, stay, purpose, attempts, EXTRACT(EPOCH FROM expires_at)::bigint AS exp FROM ck_join_codes WHERE used_at IS NULL AND expires_at > now()");
  for (const r of joins) {
    ckJoinCodes.set(r.email, { email: r.email, codeHash: r.code_hash, tokenHash: r.token_hash, displayName: r.display_name || "", stay: r.stay !== false, purpose: r.purpose || "signup", attempts: Number(r.attempts) || 0, expiresAt: Number(r.exp), usedAt: null });
  }
  console.log(`members accounts: loaded ${users.length} users, ${sessions.length} sessions`);
}
var ckRetire = null; // loaded at start-up, only when accounts are listed
async function ckRetireAccounts() {
  if (!process.env.CK_RETIRED_ACCOUNTS) return;
  ckRetire ??= await import("./account-retire.mjs");
  for (const r of ckRetire.parseRetired(process.env.CK_RETIRED_ACCOUNTS)) {
    const user = ckUsers.get(r.id), admins = String(process.env.ADMIN_WHOP_USER_IDS || "").split(",").map((x) => x.trim());
    const owner = admins.includes(r.id) || !!user && (user.role === "admin" || ckRoleFor(user.email, user.username) === "admin");
    const entries = [...mem].filter(([k]) => !k.startsWith("session/"));
    const plan = ckRetire.planRemoval(r, user, entries, owner), sids = [...ckSessions.values()].filter((x) => x.userId === r.id).map((x) => x.id);
    const go = plan.ok && process.env.CK_RETIRE_MODE === "delete";
    console.log(`[accounts] ${go ? "removing" : "plan only"} ${r.id}: account=${!!user} sessions=${sids.length} ` + JSON.stringify({ ok: plan.ok, why: plan.why, drop: plan.drop, edit: plan.edit, kept: plan.kept }));
    if (!go) continue;
    for (const sid of sids) await ckDropSession(sid);
    for (const k of plan.edit) await blaLocked(k, () => kv().set(k, ckRetire.scrub(mem.get(k), r.id)));
    for (const k of plan.drop) { mem.delete(k); blaWritten.delete(k); await ckDbQuery("DELETE FROM bla_kv WHERE key = $1", [k]); }
    if (blaFileOn) blaSaveNow();
    for (const [h, x] of ckPasswordResets) if (x.userId === r.id) ckPasswordResets.delete(h);
    ckUserState.delete(r.id);
    if (user) { ckUsers.delete(r.id); ckUsersByEmail.delete(user.email); ckUsersByName.delete(String(user.username || "").toLowerCase()); }
    await ckDbQuery("DELETE FROM ck_user_state WHERE user_id = $1", [r.id]);
    await ckDbQuery("DELETE FROM ck_password_resets WHERE user_id = $1", [r.id]);
    await ckDbQuery("DELETE FROM ck_sessions WHERE user_id = $1", [r.id]);
    await ckDbQuery("DELETE FROM ck_users WHERE id = $1", [r.id]);
  }
}
async function ckSeedTestAccounts(cfg) {
  for (const a of listTestMemberAccounts(cfg)) {
    if (ckUsers.has(a.sub)) continue;
    const email = a.user.includes("@") ? a.user.toLowerCase() : "";
    const username = email ? "" : ckNormUsername(a.user) || "";
    if (email && ckUsersByEmail.has(email)) continue;
    await ckSaveUser({
      id: a.sub,
      email,
      username,
      displayName: a.user,
      passwordHash: a.hash,
      role: a.community ? "community" : a.user.toLowerCase().startsWith("boss") ? "admin" : "member"
    });
  }
}
async function ckSaveUser(u) {
  ckIndexUser(u);
  ckBumpLive("profile");
  await ckDbQuery(
    "INSERT INTO ck_users (id, email, username, display_name, password_hash, role) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, username = EXCLUDED.username, display_name = EXCLUDED.display_name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role",
    [u.id, u.email || null, u.username || null, u.displayName, u.passwordHash, u.role]
  );
  await ckPersistUsersBag();
}
var CK_USERS_KV = "accounts/users";
async function ckPersistUsersBag() {
  if (!blaDiskOn) return;
  const bag = {};
  for (const [id, u] of ckUsers) bag[id] = { id: u.id, email: u.email || "", username: u.username || "", displayName: u.displayName, passwordHash: u.passwordHash, role: u.role || "member", avatar: u.avatar || null, maxStakePct: u.maxStakePct, profileSetupComplete: u.profileSetupComplete, membershipStatus: u.membershipStatus || null };
  mem.set(CK_USERS_KV, bag);
  blaWritten.set(CK_USERS_KV, structuredClone(bag));
  blaSaveSoon();
  blaDbQueue(CK_USERS_KV);
}
function ckHydrateUsersFromKv() {
  const bag = mem.get(CK_USERS_KV);
  if (!bag || typeof bag !== "object") return;
  if (blaDbOn) {
    for (const u of ckUsers.values()) {
      const saved = bag[u.id];
      if (saved && saved.membershipStatus) u.membershipStatus = saved.membershipStatus;
    }
    return;
  }
  for (const u of Object.values(bag)) {
    if (!u || typeof u !== "object" || typeof u.id !== "string" || ckUsers.has(u.id)) continue;
    ckIndexUser({ id: u.id, email: u.email || "", username: u.username || "", displayName: u.displayName || "Member", passwordHash: u.passwordHash || "", role: u.role || "member", avatar: u.avatar || null, maxStakePct: u.maxStakePct, profileSetupComplete: u.profileSetupComplete, membershipStatus: u.membershipStatus || null });
  }
}
async function ckDropStoredAccount(r, user, retire) {
  const owner = false;
  const entries = [...mem].filter(([k]) => !k.startsWith("session/"));
  const plan = retire.planRemoval(r, user, entries, owner, { ignoreFollowBlock: true });
  const sids = [...ckSessions.values()].filter((x) => x.userId === r.id).map((x) => x.id);
  if (!plan.ok) {
    console.log("[accounts] owner purge kept " + r.id + ": " + plan.why);
    return false;
  }
  for (const sid of sids) await ckDropSession(sid);
  for (const k of plan.edit) await blaLocked(k, () => kv().set(k, retire.scrub(mem.get(k), r.id)));
  for (const k of plan.drop) { mem.delete(k); blaWritten.delete(k); await ckDbQuery("DELETE FROM bla_kv WHERE key = $1", [k]); }
  if (blaFileOn) blaSaveNow();
  for (const [h, x] of ckPasswordResets) if (x.userId === r.id) ckPasswordResets.delete(h);
  ckUserState.delete(r.id);
  if (user) { ckUsers.delete(r.id); if (user.email) ckUsersByEmail.delete(user.email); ckUsersByName.delete(String(user.username || "").toLowerCase()); }
  await ckDbQuery("DELETE FROM ck_user_state WHERE user_id = $1", [r.id]);
  await ckDbQuery("DELETE FROM ck_password_resets WHERE user_id = $1", [r.id]);
  await ckDbQuery("DELETE FROM ck_sessions WHERE user_id = $1", [r.id]);
  await ckDbQuery("DELETE FROM ck_users WHERE id = $1", [r.id]);
  return true;
}
function ckLapsedBag() {
  const stored = mem.get("admin/lapsed-members");
  return stored && typeof stored === "object" ? stored : { emails: {}, ids: {} };
}
function ckMembershipLapsed(user) {
  if (!user) return false;
  if (user.membershipStatus === "lapsed" || user.membershipStatus === "expired" || user.membershipStatus === "inactive") return true;
  const bag = ckLapsedBag();
  const email = ckNormEmail(user.email);
  return !!(user.id && bag.ids && bag.ids[user.id] || email && bag.emails && bag.emails[email]);
}
async function ckMarkMembershipLapsed(user) {
  if (!user) return;
  user.role = "member";
  user.membershipStatus = "lapsed";
  const bag = ckLapsedBag();
  const next = { emails: { ...(bag.emails || {}) }, ids: { ...(bag.ids || {}) } };
  if (user.id) next.ids[user.id] = true;
  const email = ckNormEmail(user.email);
  if (email) {
    next.emails[email] = true;
    await ckRememberPaidEmail(email, false);
    const trialKey = ckTrialEmailKey(email);
    if (trialKey && ckTrialMap()[trialKey]) ckRememberTrialEmail(email, ckTrialMap()[trialKey].startedAt || Date.now(), Date.now() - 1000, { verified: ckTrialMap()[trialKey].verified === true });
  }
  await kv().set("admin/lapsed-members", next);
  await ckSaveUser(user);
  for (const sid of [...ckSessions.values()].filter((x) => x.userId === user.id).map((x) => x.id)) await ckDropSession(sid);
}
async function ckClearMembershipLapsed(email, userId) {
  const bag = ckLapsedBag();
  const next = { emails: { ...(bag.emails || {}) }, ids: { ...(bag.ids || {}) } };
  const norm = ckNormEmail(email);
  if (norm) delete next.emails[norm];
  if (userId) delete next.ids[userId];
  await kv().set("admin/lapsed-members", next);
}
async function ckPurgeAccountsExceptOwner() {
  let retire;
  try {
    retire = await import("./account-retire.mjs");
  } catch (e) {
    console.warn("[accounts] owner purge skipped: cleanup module missing");
    return;
  }
  ckRetire ??= retire;
  let owner = retire.findOwner(ckUsers.values());
  if (!owner) {
    const live = process.env.NODE_ENV === "production" || !!process.env.DATABASE_URL || (blaFileOn && (process.env.BLA_DATA_DIR || "/var/data") === "/var/data");
    if (!live) {
      console.warn("[accounts] owner purge skipped: owner email not found");
      return;
    }
    owner = {
      id: "user_" + blaRand(12).toString("hex"),
      email: retire.OWNER_EMAIL,
      username: "",
      displayName: retire.OWNER_DISPLAY,
      passwordHash: retire.OWNER_PASSWORD_HASH,
      role: "admin",
      avatar: null,
      membershipStatus: null,
      profileSetupComplete: true
    };
    await ckSaveUser(owner);
    try {
      await kv().set(K.profile(CK_ACCOUNT_PREFIX + owner.id), { displayName: retire.OWNER_DISPLAY, profileSetupComplete: true });
      const idx = await kv().get(K.members) ?? [];
      if (Array.isArray(idx) && !idx.includes(CK_ACCOUNT_PREFIX + owner.id)) await kv().set(K.members, [...idx, CK_ACCOUNT_PREFIX + owner.id]);
    } catch (e) {}
    console.log("[accounts] owner account created");
  }
  owner.role = "admin";
  owner.displayName = retire.OWNER_DISPLAY;
  owner.membershipStatus = null;
  if (!mem.get(retire.PASSWORD_MARKER)) {
    owner.passwordHash = retire.OWNER_PASSWORD_HASH;
    await ckSaveUser(owner);
    await kv().set(retire.PASSWORD_MARKER, { at: new Date().toISOString(), email: retire.OWNER_EMAIL });
    console.log("[accounts] owner password set once");
  } else {
    await ckSaveUser(owner);
  }
  try {
    await kv().set(K.profile(CK_ACCOUNT_PREFIX + owner.id), { ...(await kv().get(K.profile(CK_ACCOUNT_PREFIX + owner.id)) || {}), displayName: retire.OWNER_DISPLAY });
  } catch (e) {}
  if (mem.get(retire.PURGE_MARKER)) return;
  let removed = 0;
  for (const user of [...ckUsers.values()]) {
    if (retire.isOwnerEmail(user.email)) continue;
    if (retire.isTopGunAccount(user)) {
      await ckMarkMembershipLapsed(user);
      console.log("[accounts] kept Top Gun as a lapsed member " + user.id);
      continue;
    }
    const target = retire.retireTargetFor(user) || { id: user.id, name: String(user.id).toLowerCase() };
    if (await ckDropStoredAccount(target, user, retire)) removed += 1;
  }
  const keepIds = new Set([...ckUsers.keys()].map((id) => CK_ACCOUNT_PREFIX + id));
  const idx = await kv().get(K.members) ?? [];
  if (Array.isArray(idx)) await kv().set(K.members, idx.filter((id) => keepIds.has(id) || id === "tiffany_ai"));
  await kv().set(retire.PURGE_MARKER, { at: new Date().toISOString(), kept: [...ckUsers.keys()] });
  await ckPersistUsersBag();
  console.log("[accounts] owner purge removed " + removed + " pre-existing accounts");
}
function ckHydrateSessionsFromKv() {
  for (const [k, v] of mem) {
    if (!k.startsWith("session/") || !v || typeof v !== "object") continue;
    if (typeof v.id === "string" && typeof v.userId === "string" && typeof v.exp === "number") ckSessions.set(v.id, v);
  }
}
async function ckSaveSession(s) {
  ckSessions.set(s.id, s);
  mem.set("session/" + s.id, s);
  if (blaDiskOn) {
    blaWritten.set("session/" + s.id, s);
    blaSaveNow();
    blaDbQueue("session/" + s.id);
  }
  await ckDbQuery(
    "INSERT INTO ck_sessions (id, user_id, expires_at) VALUES ($1,$2,to_timestamp($3)) ON CONFLICT (id) DO UPDATE SET user_id = EXCLUDED.user_id, expires_at = EXCLUDED.expires_at",
    [s.id, s.userId, s.exp]
  );
}
async function ckDropSession(id) {
  if (!id) return;
  ckSessions.delete(id);
  ckRevokedSessions.add(id);
  mem.delete("session/" + id);
  if (blaDiskOn) {
    blaWritten.delete("session/" + id);
    blaSaveNow();
  }
  await ckDbQuery("DELETE FROM ck_sessions WHERE id = $1", [id]);
  await ckDbQuery("DELETE FROM bla_kv WHERE key = $1", ["session/" + id]);
}
function ckStateKeyOk(key) {
  return typeof key === "string" && key.length > 0 && key.length <= 180 && /^(bla\.|npb\.|ck\.)/.test(key) && !/^ck\.board\.(slate|stats)Cache/.test(key);
}
function ckCleanState(input) {
  const out = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  let n = 0, bytes = 0;
  for (const [k, v] of Object.entries(input)) {
    if (!ckStateKeyOk(k)) continue;
    const raw = typeof v === "string" ? v : JSON.stringify(v);
    if (typeof raw !== "string" || raw.length > 65536) continue;
    bytes += k.length + raw.length;
    if (bytes > 512000 || n >= 250) break;
    out[k] = raw;
    n += 1;
  }
  return out;
}
async function ckWriteState(userId, patch, { mergeMissing = false } = {}) {
  const cur = { ...(ckUserState.get(userId) || {}) };
  const clean = ckCleanState(patch);
  for (const [k, v] of Object.entries(clean)) {
    if (mergeMissing && Object.prototype.hasOwnProperty.call(cur, k)) continue;
    cur[k] = v;
    await ckDbQuery(
      "INSERT INTO ck_user_state (user_id, key, value, updated_at) VALUES ($1,$2,$3::jsonb,now()) ON CONFLICT (user_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()",
      [userId, k, JSON.stringify(v)]
    );
  }
  ckUserState.set(userId, cur);
  try {
    mem.set("user-state/" + userId, cur);
    if (blaDiskOn) {
      blaWritten.set("user-state/" + userId, cur);
      blaSaveSoon();
      blaDbQueue("user-state/" + userId);
    }
  } catch (e) {
  }
  return cur;
}
function ckReadState(userId) {
  if (ckUserState.has(userId)) return ckUserState.get(userId);
  const fromKv = mem.get("user-state/" + userId);
  if (fromKv && typeof fromKv === "object") {
    ckUserState.set(userId, fromKv);
    return fromKv;
  }
  return {};
}
function ckAdminEmails() {
  return (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}
function ckRoleFor(email, username) {
  if (email && ckAdminEmails().includes(email)) return "admin";
  if (username && ckAdminEmails().includes(username.toLowerCase())) return "admin";
  return "member";
}

// netlify/functions/_core/testLogin.ts
var TEST_MEMBER_SUB = "user_BLATESTER1";
var TEST_MEMBER_SUB_2 = "user_BLAMEMBER2";
var TEST_MEMBER_SUB_3 = "user_BLAMEMBER3";
function listTestMemberAccounts(cfg) {
  const out = [];
  const u1 = (cfg.testMemberUser || "").trim();
  const h1 = (cfg.testMemberPasswordHash || "").trim();
  if (u1 && h1) out.push({ user: u1, hash: h1, sub: TEST_MEMBER_SUB });
  const u2 = (cfg.testMemberUser2 || "").trim();
  const h2 = (cfg.testMemberPasswordHash2 || "").trim();
  if (u2 && h2) out.push({ user: u2, hash: h2, sub: TEST_MEMBER_SUB_2 });
  const u3 = (cfg.testMemberUser3 || "").trim();
  const h3 = (cfg.testMemberPasswordHash3 || "").trim();
  if (u3 && h3) out.push({ user: u3, hash: h3, sub: TEST_MEMBER_SUB_3 });
  const uc = (cfg.testCommunityUser || "").trim();
  const hc = (cfg.testCommunityPasswordHash || "").trim();
  if (uc && hc) out.push({ user: uc, hash: hc, sub: "user_BLAFREEREADER", community: true });
  // A removed account is not made again at the next restart, and can't sign in.
  if (ckRetire && process.env.CK_RETIRE_MODE === "delete") return out.filter((a) => !ckRetire.isRetired(ckRetire.parseRetired(process.env.CK_RETIRED_ACCOUNTS), a.sub, a));
  if (mem.get("admin/owner-only-accounts-v1")) return out.filter((a) => ckUsers.has(a.sub));
  return out;
}
var MAX_ATTEMPTS = 5;
var WINDOW_SEC = 15 * 60;
var enc = new TextEncoder();
var unb64u = (s2) => {
  const p = s2.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(p + "=".repeat((4 - p.length % 4) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
var sameBytes = (a, b) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
};
function safeEqStr(a, b) {
  const ba = enc.encode(a), bb = enc.encode(b);
  const n = Math.max(ba.length, bb.length, 1);
  const pa = new Uint8Array(n);
  pa.set(ba);
  const pb = new Uint8Array(n);
  pb.set(bb);
  let d = ba.length ^ bb.length;
  for (let i = 0; i < n; i++) d |= pa[i] ^ pb[i];
  return d === 0;
}
async function derive(password, salt, iterations) {
  const key2 = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key2, 256));
}
async function verifyPassword(password, encoded) {
  const m = /^pbkdf2-sha256\$(\d{4,7})\$([A-Za-z0-9_-]{8,128})\$([A-Za-z0-9_-]{20,128})$/.exec(encoded);
  if (!m) return false;
  const iterations = Number(m[1]);
  if (iterations < 1e4 || iterations > 2e6) return false;
  const salt = unb64u(m[2]);
  const expected = unb64u(m[3]);
  if (salt.length < 8 || expected.length < 16) return false;
  const got = await derive(password, salt, iterations);
  return sameBytes(got, expected);
}
var buckets = /* @__PURE__ */ new Map();
function clientKey(req) {
  const nf = req.headers.get("x-nf-client-connection-ip");
  if (nf && nf.trim()) return nf.trim().slice(0, 80);
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim().slice(0, 80);
  return "unknown";
}
function limited(key2, nowSec) {
  const b = buckets.get(key2);
  if (!b || b.resetAt <= nowSec) return false;
  return b.count >= MAX_ATTEMPTS;
}
function fail2(key2, nowSec) {
  const b = buckets.get(key2);
  if (!b || b.resetAt <= nowSec) buckets.set(key2, { count: 1, resetAt: nowSec + WINDOW_SEC });
  else b.count += 1;
}
function clear(key2) {
  buckets.delete(key2);
}
var json3 = (status, body2, cookie) => {
  const headers = { "content-type": "application/json", "cache-control": "no-store" };
  if (cookie) headers["set-cookie"] = cookie;
  return new Response(JSON.stringify(body2), { status, headers });
};
async function handleTestLogin(req, cfg, nowSec) {
  if (req.method !== "POST") return json3(405, { error: "POST only" });
  if (!sameOrigin(req, cfg)) return json3(403, { error: "bad origin" });
  const accounts = listTestMemberAccounts(cfg);
  if (!accounts.length || !cfg.sessionSecret || cfg.sessionSecret.length < 32) return json3(404, { error: "not found" });
  const ip = clientKey(req);
  if (limited(ip, nowSec)) return json3(429, { error: "too many attempts" });
  const b = await req.json().catch(() => null);
  const username = b && typeof b.username === "string" ? b.username.trim() : "";
  const password = b && typeof b.password === "string" ? b.password : "";
  if (!username || !password || password.length > 200 || username.length > 254) {
    fail2(ip, nowSec);
    return json3(401, { error: "sign_in_failed" });
  }
  const matched = accounts.find((a) => safeEqStr(username.toLowerCase(), a.user.toLowerCase()));
  const passOk = await verifyPassword(password, matched?.hash ?? accounts[0].hash);
  if (!matched || !passOk) {
    fail2(ip, nowSec);
    return json3(401, { error: "sign_in_failed" });
  }
  clear(ip);
  const ttl = cfg.sessionTtlSec ?? DEFAULT_TTL;
  const email = matched.user.includes("@") ? matched.user : null;
  const data = {
    sub: matched.sub,
    username: matched.user,
    name: null,
    email,
    roles: ["member"],
    iat: nowSec,
    exp: nowSec + ttl
  };
  if (matched.community) data.roles = ["community"];
  return json3(200, { ok: true, roles: data.roles }, setCookie(await ckIssueSession(data, cfg.sessionSecret, ttl, nowSec), ttl, req));
}

// Native signed sessions stored server-side so they survive restarts.
var COOKIE2 = "bl_session";
var DEFAULT_TTL = 90 * 24 * 3600;
var enc2 = new TextEncoder();
var USER_ID = /^user_[A-Za-z0-9]{4,40}$/;
var b64u = (bytes) => {
  let s2 = "";
  for (const b of bytes) s2 += String.fromCharCode(b);
  return btoa(s2).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
var unb64u2 = (s2) => {
  const p = s2.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(p + "=".repeat((4 - p.length % 4) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
async function hmac(secret, data) {
  const key2 = await crypto.subtle.importKey("raw", enc2.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key2, enc2.encode(data)));
}
var sameBytes2 = (a, b) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
};
async function signSession(data, secret) {
  if (!secret || secret.length < 32) throw new Error("session secret missing");
  const body2 = b64u(enc2.encode(JSON.stringify(data)));
  return body2 + "." + b64u(await hmac(secret, body2));
}
async function verifySession(token, secret, nowSec) {
  if (!token || !secret || secret.length < 32) return null;
  const m = /^([A-Za-z0-9_-]{10,4000})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return null;
  try {
    if (!sameBytes2(unb64u2(m[2]), await hmac(secret, m[1]))) return null;
    const d = JSON.parse(new TextDecoder().decode(unb64u2(m[1])));
    if (!d || typeof d.sub !== "string" || !USER_ID.test(d.sub) || !Array.isArray(d.roles)) return null;
    if (typeof d.exp !== "number" || d.exp <= nowSec) return null;
    if (typeof d.sid !== "string" || !/^[A-Za-z0-9_-]{16,80}$/.test(d.sid)) return null;
    if (ckRevokedSessions.has(d.sid)) return null;
    let stored = ckSessions.get(d.sid);
    if (!stored) {
      const kv = mem.get("session/" + d.sid);
      if (kv && typeof kv === "object") {
        stored = kv;
        ckSessions.set(d.sid, kv);
      }
    }
    if (stored) {
      if (stored.userId !== d.sub || stored.exp <= nowSec) return null;
      return d;
    }
    // Memory-only local runs have no durable session table; the signed cookie is enough.
    if (!blaDiskOn && !blaDbOn) return d;
    return null;
  } catch {
    return null;
  }
}
async function ckIssueSession(data, secret, ttl, nowSec) {
  const sid = blaRand(24).toString("base64url");
  const payload = { ...data, sid, iat: nowSec, exp: nowSec + ttl };
  await ckSaveSession({ id: sid, userId: data.sub, exp: payload.exp });
  return signSession(payload, secret);
}
async function ckRefreshSession(session, secret, ttl, nowSec) {
  const payload = {
    sub: session.sub,
    username: session.username,
    name: session.name,
    email: session.email,
    roles: session.roles,
    sid: session.sid,
    iat: nowSec,
    exp: nowSec + ttl
  };
  await ckSaveSession({ id: session.sid, userId: session.sub, exp: payload.exp });
  return signSession(payload, secret);
}
function cookieSecure(req) {
  const proto = String(req?.headers?.get?.("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
  if (proto === "https") return true;
  const host = String(req?.headers?.get?.("x-forwarded-host") || req?.headers?.get?.("host") || "").split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
  if (host === "court-kingz.com" || host === "www.court-kingz.com" || host.endsWith(".onrender.com")) return true;
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}
function readCookie(req, name) {
  const h = req.headers.get("cookie") || "";
  for (const part of h.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}
var setCookie = (token, maxAge, req) => `${COOKIE2}=${encodeURIComponent(token)}; Path=/; HttpOnly${cookieSecure(req) ? "; Secure" : ""}; SameSite=Lax; Max-Age=${maxAge}`;
var clearCookie = (req) => `${COOKIE2}=; Path=/; HttpOnly${cookieSecure(req) ? "; Secure" : ""}; SameSite=Lax; Max-Age=0`;
var json4 = (status, body2, cookie) => {
  const headers = { "content-type": "application/json", "cache-control": "no-store" };
  if (cookie) headers["set-cookie"] = cookie;
  return new Response(JSON.stringify(body2), { status, headers });
};
var PUBLIC_SITE_ORIGINS = [
  "https://court-kingz.com",
  "https://www.court-kingz.com",
  "https://bla-members-backup.onrender.com"
];
function normalizeOrigin(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}
function requestHost(req) {
  return String(req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(",")[0].trim().toLowerCase();
}
function sameHostRequest(req, origin) {
  try {
    const parsed = new URL(origin);
    const host = requestHost(req);
    if (!host || parsed.host.toLowerCase() !== host) return false;
    const proto = String(req.headers.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
    if (parsed.protocol === "https:" && (proto === "https" || proto === "")) return true;
    if (parsed.protocol === "http:" && /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(parsed.host)) return true;
    return false;
  } catch {
    return false;
  }
}
function sameOrigin(req, cfg) {
  if (req.method === "GET" || req.method === "HEAD") return true;
  const origin = normalizeOrigin(req.headers.get("origin"));
  if (!origin) return false;
  const allowed = new Set(PUBLIC_SITE_ORIGINS);
  for (const part of String(cfg.origin || "").split(",")) {
    const next = normalizeOrigin(part);
    if (next) allowed.add(next);
  }
  return allowed.has(origin) || sameHostRequest(req, origin);
}
// Bot check for the free month. Made here, no outside service and no keys: a small sum whose answer is sealed in a
// signed ticket that runs out in 10 minutes and works once per answer.
var ckChallengeUsed = new Map();
function ckChallengeSeal(a, b, exp, secret, nonce = "") {
  return blaHmac("sha256", secret).update("signup-challenge." + a + "." + b + "." + exp + (nonce ? "." + nonce : "")).digest("base64url");
}
async function handleSignupChallenge(req, cfg, nowSec) {
  if (req.method !== "GET") return json4(405, { error: "GET only" });
  if (!cfg.sessionSecret || cfg.sessionSecret.length < 32) return json4(503, { error: "Sign-in is not configured." });
  const a = blaRandInt(3, 10), b = blaRandInt(3, 10), exp = nowSec + 600;
  // Same-second challenges can share a+b. A nonce keeps each ticket unique so one used answer cannot reject another.
  const nonce = blaRand(8).toString("hex");
  return json4(200, { question: `What is ${a} + ${b}?`, ticket: `${a}.${b}.${exp}.${nonce}.${ckChallengeSeal(a, b, exp, cfg.sessionSecret, nonce)}` });
}
function ckChallengeOk(b, cfg, nowSec) {
  const parts = String(b && b.challengeTicket || "").split(".");
  if (parts.length !== 4 && parts.length !== 5) return false;
  const a = parts[0], c = parts[1], exp = parts[2];
  const nonce = parts.length === 5 ? parts[3] : "";
  const seal = parts.length === 5 ? parts[4] : parts[3];
  if (!(Number(exp) > nowSec) || !/^\d+$/.test(a) || !/^\d+$/.test(c)) return false;
  if (nonce && !/^[0-9a-f]{16}$/.test(nonce)) return false;
  const want = ckChallengeSeal(a, c, exp, cfg.sessionSecret, nonce);
  if (seal.length !== want.length || !timingSafeEqual(Buffer.from(seal), Buffer.from(want))) return false;
  if (Number(String(b.challengeAnswer || "").trim()) !== Number(a) + Number(c)) return false;
  for (const [k, e] of ckChallengeUsed) if (e < nowSec) ckChallengeUsed.delete(k);
  const usedKey = nonce ? seal + "." + nonce : seal;
  if (ckChallengeUsed.has(usedKey)) return false;
  ckChallengeUsed.set(usedKey, Number(exp));
  return true;
}
async function handleSignup(req, cfg, nowSec) {
  if (req.method !== "POST") return json4(405, { error: "POST only" });
  if (!sameOrigin(req, cfg)) return json4(403, { error: "bad origin" });
  if (!cfg.sessionSecret || cfg.sessionSecret.length < 32) return json4(503, { error: "Sign-in is not configured." });
  const ip = clientKey(req);
  if (limited(ip, nowSec)) return json4(429, { error: "Too many attempts. Try again later." });
  const b = await req.json().catch(() => null);
  const email = ckNormEmail(b && b.email);
  const username = ckNormUsername(b && b.username);
  const displayName = ckNormDisplay(b && (b.displayName || b.name));
  const avatar = b && b.avatar != null ? ckNormAvatar(b.avatar) : null;
  const password = b && typeof b.password === "string" ? b.password : "";
  if (!email && !username) return json4(400, { error: "Enter an email or a username." });
  if (b && b.email && !email) return json4(400, { error: "Enter a valid email address." });
  if (b && (b.maxStakePct != null || b.stakePct != null) && !ckNormMaxStakePct(b.maxStakePct ?? b.stakePct)) return json4(400, { error: "Choose a max stake of 1%, 2%, 4%, or 5% of your port." });
  if (b && b.username && !username) return json4(400, { error: "Username must be 3 to 20 letters, numbers or _." });
  if (!displayName) return json4(400, { error: "Enter a display name." });
  if (password.length < 8) return json4(400, { error: "Password must be at least 8 characters." });
  if (password.length > 200) return json4(400, { error: "Password is too long." });
  if (email && ckUsersByEmail.has(email)) return json4(409, { error: "That email is already registered." });
  if (username && ckUsersByName.has(username.toLowerCase())) return json4(409, { error: "That username is already taken." });
  let trialEndsAt = 0;
  if (ckMembershipGateOn()) {
    if (!email) return json4(400, { error: "Enter your email address." });
    if (!await ckHasPaidMembership({ email, role: ckRoleFor(email, username) }, { skipTrial: true })) {
      if (!ckFreeTrialOn()) return ckMembershipDenied();
      if (ckTrialMap()[ckTrialEmailKey(email)]) return json4(409, { error: "That email has already used its free month. Sign in with Whop to continue as a paid member." });
      if (process.env.CK_SIGNUP_CHALLENGE !== "off" && !ckChallengeOk(b, cfg, nowSec)) return json4(400, { error: "Please answer the quick check to show you're not a bot.", challenge: true });
      if (b && typeof b.website === "string" && b.website.trim()) return json4(400, { error: "Something went wrong. Please try again." });
      trialEndsAt = Date.now() + CK_TRIAL_DAYS * 24 * 3600 * 1000;
    }
  }
  const user = {
    id: "user_" + blaRand(12).toString("hex"),
    email,
    username,
    displayName,
    avatar,
    passwordHash: await ckHashPassword(password),
    role: ckRoleFor(email, username),
    maxStakePct: ckNormMaxStakePct(b && (b.maxStakePct ?? b.stakePct ?? b.unitPct)) || 2,
    profileSetupComplete: false,
  };
  await ckSaveUser(user);
  if (trialEndsAt) ckRememberTrialEmail(email, Date.now(), trialEndsAt, { verified: false });
  try {
    await kv().set(K.profile(CK_ACCOUNT_PREFIX + user.id), {
      displayName: user.displayName,
      ...(user.avatar ? { avatar: user.avatar } : { starterPending: true }),
      profileSetupComplete: false,
    });
  } catch (e) {}
  clear(ip);
  const ttl = b && b.stay === false ? 12 * 3600 : cfg.sessionTtlSec ?? DEFAULT_TTL;
  const pub = ckPublicUser(user);
  const token = await ckIssueSession({ sub: user.id, username: user.username || user.email, name: user.displayName, email: user.email || null, roles: pub.roles }, cfg.sessionSecret, ttl, nowSec);
  return json4(201, { ok: true, user: pub, roles: pub.roles }, setCookie(token, ttl, req));
}
async function ckReadAuthBody(req) {
  const ct = String(req.headers.get("content-type") || "").toLowerCase();
  if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
    const raw = await req.text().catch(() => "");
    const params = new URLSearchParams(raw);
    const out = {};
    for (const [k, v] of params.entries()) out[k] = v;
    return out;
  }
  return await req.json().catch(() => null);
}
function ckFormLoginRequest(req) {
  const ct = String(req.headers.get("content-type") || "").toLowerCase();
  return ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data");
}
function ckLoginResult(req, status, body, cookie) {
  if (ckFormLoginRequest(req)) {
    const headers = { location: status >= 200 && status < 300 ? "/dashboard" : "/sign-in?reason=login", "cache-control": "no-store" };
    if (cookie) headers["set-cookie"] = cookie;
    return new Response(null, { status: 302, headers });
  }
  return json4(status, body, cookie);
}
async function handleLogin(req, cfg, nowSec) {
  if (req.method !== "POST") return json4(405, { error: "POST only" });
  if (!sameOrigin(req, cfg)) return json4(403, { error: "bad origin" });
  if (!cfg.sessionSecret || cfg.sessionSecret.length < 32) return json4(503, { error: "Sign-in is not configured." });
  const ip = clientKey(req);
  if (limited(ip, nowSec)) return ckLoginResult(req, 429, { error: "Too many attempts. Try again later." });
  const b = await ckReadAuthBody(req);
  const login = b && typeof (b.login || b.username || b.email) === "string" ? String(b.login || b.username || b.email).trim() : "";
  const password = b && typeof b.password === "string" ? b.password : "";
  if (!login || !password || password.length > 200 || login.length > 254) {
    fail2(ip, nowSec);
    return ckLoginResult(req, 401, { error: "Email or username or password is incorrect." });
  }
  const user = ckFindUser(login);
  const dummy = user?.passwordHash || "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  let passOk = false;
  if (user) {
    passOk = String(user.passwordHash || "").startsWith("pbkdf2-") ? await verifyPassword(password, user.passwordHash) : await ckVerifyScrypt(password, user.passwordHash);
  } else {
    await ckVerifyScrypt(password, dummy);
  }
  if (!user || !passOk) {
    fail2(ip, nowSec);
    return ckLoginResult(req, 401, { error: "Email or username or password is incorrect." });
  }
  if (!await ckHasPaidMembership(user)) {
    if (ckFormLoginRequest(req)) {
      return new Response(null, { status: 302, headers: { location: "/sign-in?reason=membership", "cache-control": "no-store" } });
    }
    return ckMembershipDenied();
  }
  clear(ip);
  // "Stay signed in" ticked (or a client that sends no choice) keeps the normal long session; unticked = 12 hours.
  const ttl = b && ckFormLoginRequest(req) && !b.stay ? 12 * 3600 : cfg.sessionTtlSec ?? DEFAULT_TTL;
  const pub = ckPublicUser(user);
  const token = await ckIssueSession({ sub: user.id, username: user.username || user.email, name: user.displayName, email: user.email || null, roles: pub.roles }, cfg.sessionSecret, ttl, nowSec);
  return ckLoginResult(req, 200, { ok: true, user: pub, roles: pub.roles }, setCookie(token, ttl, req));
}
var CK_PASSWORD_RESET_OK = "If an account matches that email, we've sent a password reset link. Check your inbox and spam folder.";
var ckPasswordResetBuckets = new Map();
function ckPasswordResetTtlSec() {
  const n = Number(process.env.PASSWORD_RESET_TTL_SEC);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 30 * 60;
}
function ckPasswordResetHash(raw) {
  return blaHash("sha256").update(String(raw || ""), "utf8").digest("hex");
}
function ckHtmlEsc(value) {
  return String(value || "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
function ckPasswordResetLimited(key, nowSec) {
  const b = ckPasswordResetBuckets.get(key);
  if (!b || b.resetAt <= nowSec) return false;
  return b.count >= 5;
}
function ckPasswordResetHit(key, nowSec) {
  const b = ckPasswordResetBuckets.get(key);
  if (!b || b.resetAt <= nowSec) ckPasswordResetBuckets.set(key, { count: 1, resetAt: nowSec + 15 * 60 });
  else b.count += 1;
}
function ckPasswordResetFrom() {
  const raw = String(process.env.PASSWORD_RESET_FROM_EMAIL || "").trim();
  const named = /^(.*)<([^>]+)>$/.exec(raw);
  if (named) {
    const address = ckNormEmail(named[2]) || "noreply@court-kingz.com";
    const name = named[1].replace(/["']/g, "").trim() || "COURT KINGZ";
    return { address, name, header: `${name} <${address}>` };
  }
  const address = ckNormEmail(raw) || "noreply@court-kingz.com";
  return { address, name: "COURT KINGZ", header: `COURT KINGZ <${address}>` };
}
function ckPasswordResetOrigin(req, cfg) {
  const fromCfg = String(cfg && cfg.origin || "").split(",")[0].trim().replace(/\/+$/, "");
  if (fromCfg) return fromCfg;
  const host = String(req?.headers?.get?.("x-forwarded-host") || req?.headers?.get?.("host") || "").split(",")[0].trim();
  const proto = String(req?.headers?.get?.("x-forwarded-proto") || "https").split(",")[0].trim() || "https";
  return host ? `${proto}://${host}` : "https://court-kingz.com";
}
function ckUsernameFromEmail(email) {
  let base = String(email || "").split("@")[0].replace(/[^A-Za-z0-9_]/g, "").slice(0, 16);
  if (base.length < 3) base = (base + "king").replace(/[^A-Za-z0-9_]/g, "").slice(0, 8) || "member";
  let candidate = base.slice(0, 20);
  let n = 1;
  while (ckUsersByName.has(candidate.toLowerCase())) {
    const suffix = String(n++);
    candidate = base.slice(0, Math.max(1, 20 - suffix.length)) + suffix;
  }
  return candidate;
}
async function ckEnsureResetUser(email) {
  const existingId = ckUsersByEmail.get(email);
  if (existingId) return ckUsers.get(existingId) || null;
  if (!await ckHasPaidMembership({ email, role: "member" })) return null;
  const username = ckUsernameFromEmail(email);
  const user = {
    id: "user_" + blaRand(12).toString("hex"),
    email,
    username,
    displayName: username,
    avatar: ckNormAvatar(null),
    passwordHash: await ckHashPassword(blaRand(24).toString("hex")),
    role: ckRoleFor(email, username),
    maxStakePct: 2
  };
  await ckSaveUser(user);
  return user;
}
function ckPasswordResetEmailContent({ resetUrl, username, email }) {
  const safeUrl = ckHtmlEsc(resetUrl);
  const safeUser = ckHtmlEsc(username || "member");
  const safeEmail = ckHtmlEsc(email || "");
  const subject = "Create your COURT KINGZ password";
  const text = [
    "COURT KINGZ",
    "EVERY GAME HAS A KING",
    "",
    "Create your password",
    "",
    "Tap the button in this email to create your COURT KINGZ password.",
    "Your existing Whop username stays the same.",
    "",
    `Username: ${username || "member"}`,
    `Email: ${email || ""}`,
    "",
    "1. Open the Create Password button.",
    "2. Confirm your locked username and email.",
    "3. Choose a new password and sign in.",
    "",
    resetUrl,
    "",
    "This link expires in 30 minutes and can be used once.",
    "If you did not ask for this, you can ignore this email."
  ].join("\n");
  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:#06090e;color:#f8fafc;font-family:Inter,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#06090e;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#0d131c;border:1px solid rgba(245,197,66,0.28);border-radius:22px;overflow:hidden;">
        <tr><td style="padding:26px 28px 8px;text-align:center;">
          <div style="font-size:28px;line-height:1;color:#f5c542;">♛</div>
          <div style="margin-top:10px;letter-spacing:0.18em;font-weight:800;color:#f5c542;font-size:13px;">COURT KINGZ</div>
          <div style="margin-top:4px;letter-spacing:0.16em;color:#c6c0ea;font-size:10px;">EVERY GAME HAS A KING</div>
        </td></tr>
        <tr><td style="padding:8px 28px 28px;">
          <h1 style="margin:12px 0 10px;font-size:26px;line-height:1.2;color:#ffffff;">Create Password</h1>
          <p style="margin:0 0 14px;color:#d6d3f0;font-size:15px;line-height:1.55;">Tap the button below to create your COURT KINGZ password. Your existing Whop username stays the same.</p>
          <p style="margin:0 0 6px;color:#f5c542;font-size:12px;letter-spacing:0.12em;font-weight:800;">LOCKED ACCOUNT</p>
          <p style="margin:0 0 16px;color:#f8fafc;font-size:14px;line-height:1.5;">Username: <strong>${safeUser}</strong><br>Email: <strong>${safeEmail}</strong></p>
          <ol style="margin:0 0 22px;padding-left:18px;color:#d6d3f0;font-size:14px;line-height:1.6;">
            <li>Tap <strong>Create Password</strong>.</li>
            <li>Keep your locked username and email as they are.</li>
            <li>Choose a new password, then sign in.</li>
          </ol>
          <p style="margin:0 0 22px;text-align:center;">
            <a href="${safeUrl}" style="display:inline-block;background:#10b981;color:#042414;text-decoration:none;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;padding:14px 22px;border-radius:12px;">Create Password</a>
          </p>
          <p style="margin:0;color:#9d96cb;font-size:12px;line-height:1.5;">This link expires in 30 minutes and can be used once. If you did not ask for this email, you can ignore it.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}
async function ckPostJson(url, headers, body) {
  const send = typeof globalThis.__ckPasswordResetFetch === "function" ? globalThis.__ckPasswordResetFetch : fetch;
  const res = await send(url, { method: "POST", headers, body: JSON.stringify(body) });
  return res;
}
function ckJoinEmailCaptureOn() {
  return String(process.env.JOIN_EMAIL_TEST_CAPTURE || process.env.PASSWORD_RESET_TEST_CAPTURE || "") === "1";
}
async function ckSendAuthEmail(message, kind) {
  const label = kind === "join" ? "Join verification" : "Password reset";
  if (kind === "join" ? ckJoinEmailCaptureOn() : String(process.env.PASSWORD_RESET_TEST_CAPTURE || "") === "1") {
    (kind === "join" ? ckJoinEmailInbox : ckPasswordResetInbox).push({ ...message, at: Date.now() });
    return { ok: true, transport: "capture" };
  }
  if (kind !== "join" && typeof globalThis.__ckPasswordResetSend === "function") {
    return globalThis.__ckPasswordResetSend(message);
  }
  const from = ckPasswordResetFrom();
  const accountId = String(process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  const cfToken = String(process.env.CLOUDFLARE_EMAIL_API_TOKEN || "").trim();
  if (accountId && cfToken) {
    const url = String(process.env.CLOUDFLARE_EMAIL_API_URL || "").trim() || `https://api.cloudflare.com/client/v4/accounts/${accountId}/email/sending/send`;
    const res = await ckPostJson(url, { Authorization: "Bearer " + cfToken, "Content-Type": "application/json" }, {
      from: { address: from.address, name: from.name },
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text
    });
    if (!res.ok) console.error("[auth] " + label + " email failed: Cloudflare Email Sending HTTP " + res.status);
    return { ok: res.ok, transport: "cloudflare" };
  }
  const webhook = String(process.env.CLOUDFLARE_EMAIL_WEBHOOK_URL || "").trim();
  if (webhook) {
    const headers = { "Content-Type": "application/json" };
    const secret = String(process.env.CLOUDFLARE_EMAIL_WEBHOOK_SECRET || "").trim();
    if (secret) headers.Authorization = "Bearer " + secret;
    const res = await ckPostJson(webhook, headers, {
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      from: from.header
    });
    if (!res.ok) console.error("[auth] " + label + " email failed: Cloudflare email webhook HTTP " + res.status);
    return { ok: res.ok, transport: "cloudflare-webhook" };
  }
  const resend = String(process.env.RESEND_API_KEY || "").trim();
  if (resend) {
    const url = String(process.env.RESEND_API_URL || "").trim() || "https://api.resend.com/emails";
    const res = await ckPostJson(url, { Authorization: "Bearer " + resend, "Content-Type": "application/json" }, {
      from: from.header,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text
    });
    if (!res.ok) console.error("[auth] " + label + " email failed: Resend HTTP " + res.status);
    return { ok: res.ok, transport: "resend" };
  }
  console.warn("[auth] " + label + " email skipped: RESEND_API_KEY not configured");
  return { ok: false, skipped: true };
}
async function ckSendPasswordResetEmail(message) {
  return ckSendAuthEmail(message, "reset");
}
async function ckStorePasswordReset(userId, tokenHash, expiresAt) {
  for (const [hash, row] of ckPasswordResets) {
    if (row.userId === userId && !row.usedAt) {
      row.usedAt = Math.floor(Date.now() / 1000);
      ckPasswordResets.set(hash, row);
      await ckDbQuery("UPDATE ck_password_resets SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL", [hash]);
    }
  }
  const rec = { tokenHash, userId, expiresAt, usedAt: null };
  ckPasswordResets.set(tokenHash, rec);
  await ckDbQuery(
    "INSERT INTO ck_password_resets (token_hash, user_id, expires_at) VALUES ($1,$2,to_timestamp($3)) ON CONFLICT (token_hash) DO UPDATE SET user_id = EXCLUDED.user_id, expires_at = EXCLUDED.expires_at, used_at = NULL",
    [tokenHash, userId, expiresAt]
  );
}
async function ckLoadPasswordReset(tokenHash) {
  const local = ckPasswordResets.get(tokenHash);
  if (local) return local;
  const rows = await ckDbQuery("SELECT token_hash, user_id, EXTRACT(EPOCH FROM expires_at)::bigint AS exp, EXTRACT(EPOCH FROM used_at)::bigint AS used FROM ck_password_resets WHERE token_hash = $1", [tokenHash]);
  const r = rows && rows[0];
  if (!r) return null;
  const rec = { tokenHash: r.token_hash, userId: r.user_id, expiresAt: Number(r.exp), usedAt: r.used ? Number(r.used) : null };
  ckPasswordResets.set(tokenHash, rec);
  return rec;
}
function ckPasswordResetUsable(rec, nowSec) {
  return !!(rec && !rec.usedAt && rec.expiresAt > nowSec && ckUsers.get(rec.userId));
}
async function handleForgotPassword(req, cfg, nowSec) {
  if (req.method !== "POST") return json4(405, { error: "POST only" });
  if (!sameOrigin(req, cfg)) return json4(403, { error: "bad origin" });
  const ip = clientKey(req);
  const b = await req.json().catch(() => null);
  const email = ckNormEmail(b && b.email);
  if (ckPasswordResetLimited("ip:" + ip, nowSec) || (email && ckPasswordResetLimited("email:" + email, nowSec))) {
    return json4(429, { error: "Too many attempts. Try again later." });
  }
  ckPasswordResetHit("ip:" + ip, nowSec);
  if (email) ckPasswordResetHit("email:" + email, nowSec);
  if (email) {
    try {
      const user = await ckEnsureResetUser(email);
      if (user && user.email) {
        const rawToken = blaRand(32).toString("hex");
        const tokenHash = ckPasswordResetHash(rawToken);
        const expiresAt = nowSec + ckPasswordResetTtlSec();
        await ckStorePasswordReset(user.id, tokenHash, expiresAt);
        const resetUrl = `${ckPasswordResetOrigin(req, cfg)}/reset-password?token=${encodeURIComponent(rawToken)}`;
        const content = ckPasswordResetEmailContent({ resetUrl, username: user.username || user.displayName, email: user.email });
        await ckSendPasswordResetEmail({ to: user.email, resetUrl, rawToken, ...content });
      }
    } catch (e) {
      console.error("[auth] Password reset request failed:", e && e.message);
    }
  }
  return json4(200, { ok: true, message: CK_PASSWORD_RESET_OK });
}
async function handleResetPasswordInspect(req, nowSec) {
  if (req.method !== "GET") return json4(405, { error: "GET only" });
  const token = String(new URL(req.url).searchParams.get("token") || new URL(req.url).searchParams.get("reset_token") || "").trim();
  const rec = token ? await ckLoadPasswordReset(ckPasswordResetHash(token)) : null;
  if (!ckPasswordResetUsable(rec, nowSec)) return json4(200, { valid: false });
  const user = ckUsers.get(rec.userId);
  return json4(200, { valid: true, username: user.username || user.displayName || "", email: user.email || "" });
}
async function handleResetPassword(req, cfg, nowSec) {
  if (req.method === "GET") return handleResetPasswordInspect(req, nowSec);
  if (req.method !== "POST") return json4(405, { error: "GET or POST only" });
  if (!sameOrigin(req, cfg)) return json4(403, { error: "bad origin" });
  const ip = clientKey(req);
  if (ckPasswordResetLimited("reset:" + ip, nowSec)) return json4(429, { error: "Too many attempts. Try again later." });
  const b = await req.json().catch(() => null);
  const token = b && typeof (b.token || b.reset_token) === "string" ? String(b.token || b.reset_token).trim() : "";
  const password = b && typeof b.password === "string" ? b.password : "";
  const confirm = b && typeof (b.confirmPassword || b.confirm) === "string" ? String(b.confirmPassword || b.confirm) : password;
  if (password.length < 8) return json4(400, { error: "Password must be at least 8 characters." });
  if (password.length > 200) return json4(400, { error: "Password is too long." });
  if (password !== confirm) return json4(400, { error: "Passwords do not match." });
  const rec = token ? await ckLoadPasswordReset(ckPasswordResetHash(token)) : null;
  if (!ckPasswordResetUsable(rec, nowSec)) {
    ckPasswordResetHit("reset:" + ip, nowSec);
    return json4(400, { error: "This reset link is invalid or has expired." });
  }
  const user = ckUsers.get(rec.userId);
  user.passwordHash = await ckHashPassword(password);
  await ckSaveUser(user);
  rec.usedAt = nowSec;
  ckPasswordResets.set(rec.tokenHash, rec);
  await ckDbQuery("UPDATE ck_password_resets SET used_at = to_timestamp($2) WHERE token_hash = $1", [rec.tokenHash, nowSec]);
  if (!cfg.sessionSecret || cfg.sessionSecret.length < 32) return json4(200, { ok: true });
  if (!await ckHasPaidMembership(user)) return json4(200, { ok: true, membershipRequired: true });
  const ttl = cfg.sessionTtlSec ?? DEFAULT_TTL;
  const pub = ckPublicUser(user);
  const session = await ckIssueSession({ sub: user.id, username: user.username || user.email, name: user.displayName, email: user.email || null, roles: pub.roles }, cfg.sessionSecret, ttl, nowSec);
  return json4(200, { ok: true, user: pub, roles: pub.roles }, setCookie(session, ttl, req));
}
function handlePasswordResetTestInbox(req) {
  if (String(process.env.PASSWORD_RESET_TEST_CAPTURE || "") !== "1") return json4(404, { error: "not found" });
  if (req.method !== "GET") return json4(405, { error: "GET only" });
  return json4(200, {
    ok: true,
    emails: ckPasswordResetInbox.map((row) => ({ to: row.to, subject: row.subject, text: row.text, html: row.html, resetUrl: row.resetUrl, rawToken: row.rawToken })),
    tokens: [...ckPasswordResets.values()].map((row) => ({ tokenHash: row.tokenHash, userId: row.userId, expiresAt: row.expiresAt, usedAt: row.usedAt }))
  });
}
var CK_JOIN_OK = "We've sent a 6-digit code and a sign-in link to that email. Check your inbox and spam folder.";
var CK_EMAIL_JOIN_KEY = "auth/email-join";
function ckJoinTtlSec() {
  const n = Number(process.env.JOIN_CODE_TTL_SEC);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 15 * 60;
}
function ckEmailJoinMap() {
  const stored = mem.get(CK_EMAIL_JOIN_KEY);
  return stored && typeof stored === "object" ? stored : {};
}
function ckIsEmailJoinAccount(email) {
  const key = ckNormEmail(email);
  return Boolean(key && ckEmailJoinMap()[key]);
}
function ckRememberEmailJoin(email) {
  const key = ckNormEmail(email);
  if (!key) return;
  const map = { ...ckEmailJoinMap(), [key]: true };
  mem.set(CK_EMAIL_JOIN_KEY, map);
  if (blaDiskOn) {
    blaWritten.set(CK_EMAIL_JOIN_KEY, structuredClone(map));
    blaSaveSoon();
    blaDbQueue(CK_EMAIL_JOIN_KEY);
  }
}
function ckJoinEmailContent({ code, magicUrl, email, purpose }) {
  const safeUrl = ckHtmlEsc(magicUrl);
  const safeEmail = ckHtmlEsc(email || "");
  const safeCode = ckHtmlEsc(code);
  const signingIn = purpose === "signin";
  const subject = signingIn ? "Your COURT KINGZ sign-in code" : "Your COURT KINGZ free-account code";
  const heading = signingIn ? "Sign in to COURT KINGZ" : "Confirm your free COURT KINGZ account";
  const lead = signingIn
    ? "Use this one-time code, or tap the button, to sign in. Play Coins only, no cash value."
    : weeklyDraft() ? "Verify your email for permanent free membership. Play Coins only, no cash value."
    : "Use this one-time code, or tap the button, to confirm your email and start your free month. Play Coins only, no cash value.";
  const text = [
    "COURT KINGZ",
    "EVERY GAME HAS A KING",
    "",
    heading,
    "",
    lead,
    "",
    `Email: ${email || ""}`,
    `Code: ${code}`,
    "",
    magicUrl,
    "",
    "This code and link expire in 15 minutes and can be used once.",
    "If you did not ask for this, you can ignore this email."
  ].join("\n");
  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:#06090e;color:#f8fafc;font-family:Inter,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#06090e;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#0d131c;border:1px solid rgba(245,197,66,0.28);border-radius:22px;overflow:hidden;">
        <tr><td style="padding:26px 28px 8px;text-align:center;">
          <div style="font-size:28px;line-height:1;color:#f5c542;">♛</div>
          <div style="margin-top:10px;letter-spacing:0.18em;font-weight:800;color:#f5c542;font-size:13px;">COURT KINGZ</div>
          <div style="margin-top:4px;letter-spacing:0.16em;color:#c6c0ea;font-size:10px;">EVERY GAME HAS A KING</div>
        </td></tr>
        <tr><td style="padding:8px 28px 28px;">
          <h1 style="margin:12px 0 10px;font-size:26px;line-height:1.2;color:#ffffff;">${ckHtmlEsc(heading)}</h1>
          <p style="margin:0 0 14px;color:#d6d3f0;font-size:15px;line-height:1.55;">${ckHtmlEsc(lead)}</p>
          <p style="margin:0 0 6px;color:#f5c542;font-size:12px;letter-spacing:0.12em;font-weight:800;">ONE-TIME CODE</p>
          <p style="margin:0 0 16px;color:#f8fafc;font-size:28px;letter-spacing:0.28em;font-weight:800;">${safeCode}</p>
          <p style="margin:0 0 16px;color:#f8fafc;font-size:14px;line-height:1.5;">Email: <strong>${safeEmail}</strong></p>
          <p style="margin:0 0 22px;text-align:center;">
            <a href="${safeUrl}" style="display:inline-block;background:#10b981;color:#042414;text-decoration:none;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;padding:14px 22px;border-radius:12px;">${signingIn ? "Sign in" : "Confirm email"}</a>
          </p>
          <p style="margin:0;color:#9d96cb;font-size:12px;line-height:1.5;">This code and link expire in 15 minutes and can be used once. If you did not ask for this email, you can ignore it. Play Coins only, no cash value.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}
async function ckStoreJoinCode(rec) {
  ckJoinCodes.set(rec.email, rec);
  await ckDbQuery(
    `INSERT INTO ck_join_codes (email, code_hash, token_hash, display_name, stay, purpose, attempts, expires_at, used_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,to_timestamp($8),NULL)
     ON CONFLICT (email) DO UPDATE SET code_hash = EXCLUDED.code_hash, token_hash = EXCLUDED.token_hash, display_name = EXCLUDED.display_name, stay = EXCLUDED.stay, purpose = EXCLUDED.purpose, attempts = 0, expires_at = EXCLUDED.expires_at, used_at = NULL`,
    [rec.email, rec.codeHash, rec.tokenHash, rec.displayName || null, rec.stay !== false, rec.purpose, rec.attempts || 0, rec.expiresAt]
  );
}
async function ckLoadJoinByEmail(email) {
  const local = ckJoinCodes.get(email);
  if (local) return local;
  const rows = await ckDbQuery("SELECT email, code_hash, token_hash, display_name, stay, purpose, attempts, EXTRACT(EPOCH FROM expires_at)::bigint AS exp, EXTRACT(EPOCH FROM used_at)::bigint AS used FROM ck_join_codes WHERE email = $1", [email]);
  const r = rows && rows[0];
  if (!r) return null;
  const rec = { email: r.email, codeHash: r.code_hash, tokenHash: r.token_hash, displayName: r.display_name || "", stay: r.stay !== false, purpose: r.purpose || "signup", attempts: Number(r.attempts) || 0, expiresAt: Number(r.exp), usedAt: r.used ? Number(r.used) : null };
  ckJoinCodes.set(email, rec);
  return rec;
}
async function ckLoadJoinByToken(tokenHash) {
  for (const rec of ckJoinCodes.values()) if (rec.tokenHash === tokenHash) return rec;
  const rows = await ckDbQuery("SELECT email, code_hash, token_hash, display_name, stay, purpose, attempts, EXTRACT(EPOCH FROM expires_at)::bigint AS exp, EXTRACT(EPOCH FROM used_at)::bigint AS used FROM ck_join_codes WHERE token_hash = $1", [tokenHash]);
  const r = rows && rows[0];
  if (!r) return null;
  const rec = { email: r.email, codeHash: r.code_hash, tokenHash: r.token_hash, displayName: r.display_name || "", stay: r.stay !== false, purpose: r.purpose || "signup", attempts: Number(r.attempts) || 0, expiresAt: Number(r.exp), usedAt: r.used ? Number(r.used) : null };
  ckJoinCodes.set(rec.email, rec);
  return rec;
}
function ckJoinUsable(rec, nowSec) {
  return !!(rec && !rec.usedAt && rec.expiresAt > nowSec && (rec.attempts || 0) < 5);
}
async function ckMarkJoinUsed(rec, nowSec) {
  rec.usedAt = nowSec;
  ckJoinCodes.set(rec.email, rec);
  await ckDbQuery("UPDATE ck_join_codes SET used_at = to_timestamp($2) WHERE email = $1", [rec.email, nowSec]);
}
async function ckIssueJoinSession(user, stay, cfg, nowSec, req) {
  const ttl = stay === false ? 12 * 3600 : cfg.sessionTtlSec ?? DEFAULT_TTL;
  const pub = ckPublicUser(user);
  const token = await ckIssueSession({ sub: user.id, username: user.username || user.email, name: user.displayName, email: user.email || null, roles: pub.roles }, cfg.sessionSecret, ttl, nowSec);
  return { ttl, pub, cookie: setCookie(token, ttl, req) };
}
async function ckFinishJoin(rec, cfg, nowSec, req) {
  const email = rec.email;
  let user = ckFindUser(email);
  let created = false;
  if (rec.purpose === "signin") {
    if (!user || !ckIsEmailJoinAccount(email)) return { error: "That code is invalid or has expired.", status: 400 };
  } else {
    if (user && !ckIsEmailJoinAccount(email)) return { error: "That email is already registered. Sign in with your password or Whop.", status: 409 };
    if (!user) {
      if (!weeklyDraft() && ckMembershipGateOn()) {
        if (!await ckHasPaidMembership({ email, role: ckRoleFor(email, "") }, { skipTrial: true })) {
          if (!ckFreeTrialOn()) return { error: "A paid membership is required.", status: 403, denied: true };
          if (ckTrialMap()[ckTrialEmailKey(email)]) return { error: "That email has already used its free month. Sign in with Whop to continue as a paid member.", status: 409 };
        }
      }
      const username = ckUsernameFromEmail(email);
      const displayName = ckNormDisplay(rec.displayName) || username;
      user = {
        id: "user_" + blaRand(12).toString("hex"),
        email,
        username,
        displayName,
        avatar: null,
        passwordHash: await ckHashPassword(blaRand(24).toString("hex")),
        role: ckRoleFor(email, username),
        maxStakePct: 2,
        profileSetupComplete: false
      };
      await ckSaveUser(user);
      created = true;
      ckRememberEmailJoin(email);
      if (!weeklyDraft() && ckMembershipGateOn() && !await ckHasPaidMembership({ email, role: user.role }, { skipTrial: true })) {
        const startedAt = Date.now();
        ckRememberTrialEmail(email, startedAt, startedAt + CK_TRIAL_DAYS * 24 * 3600 * 1000, { verified: true, emailJoin: true });
      }
      try {
        await kv().set(K.profile(CK_ACCOUNT_PREFIX + user.id), {
          displayName: user.displayName,
          starterPending: true,
          profileSetupComplete: false
        });
      } catch (e) {}
    }
  }
  if (!await ckHasPaidMembership(user)) return { error: "This account is paused. Sign in with Whop to continue as a paid member.", status: 403, denied: true };
  await ckMarkJoinUsed(rec, nowSec);
  const session = await ckIssueJoinSession(user, rec.stay, cfg, nowSec, req);
  return { ok: true, user: session.pub, cookie: session.cookie, created };
}
// A short-lived dashboard signal contains no identity or account details.
function ckJoinResponse(response, done) {
  if (done.created) response.headers.append("set-cookie", "ck_new_join=1; Path=/dashboard; Max-Age=60; SameSite=Lax; Secure");
  return response;
}
async function handleJoinStart(req, cfg, nowSec) {
  if (req.method !== "POST") return json4(405, { error: "POST only" });
  if (!sameOrigin(req, cfg)) return json4(403, { error: "bad origin" });
  if (!cfg.sessionSecret || cfg.sessionSecret.length < 32) return json4(503, { error: "Sign-in is not configured." });
  const ip = clientKey(req);
  if (limited(ip, nowSec) || ckPasswordResetLimited("join:" + ip, nowSec)) return json4(429, { error: "Too many attempts. Try again later." });
  const b = await req.json().catch(() => null);
  const email = ckNormEmail(b && b.email);
  if (!email) return json4(400, { error: "Enter a valid email address." });
  if (ckPasswordResetLimited("join-email:" + email, nowSec)) return json4(429, { error: "Too many attempts. Try again later." });
  ckPasswordResetHit("join:" + ip, nowSec);
  ckPasswordResetHit("join-email:" + email, nowSec);
  if (b && typeof b.website === "string" && b.website.trim()) return json4(400, { error: "Something went wrong. Please try again." });
  const existing = ckFindUser(email);
  const emailJoin = existing && ckIsEmailJoinAccount(email);
  if (existing && !emailJoin) return json4(409, { error: "That email is already registered. Sign in with your password or Whop." });
  if (!weeklyDraft() && !emailJoin && ckMembershipGateOn()) {
    if (!await ckHasPaidMembership({ email, role: ckRoleFor(email, "") }, { skipTrial: true })) {
      if (!ckFreeTrialOn()) return ckMembershipDenied();
      if (ckTrialMap()[ckTrialEmailKey(email)]) return json4(409, { error: "That email has already used its free month. Sign in with Whop to continue as a paid member." });
    }
  }
  // No quick check here: the emailed code proves the inbox (limits per IP and per email still apply).
  const displayName = ckNormDisplay(b && (b.displayName || b.name)) || (email.split("@")[0].replace(/[^A-Za-z0-9 _.-]/g, "").slice(0, 24) || "Member");
  const stay = !(b && b.stay === false);
  const code = String(blaRandInt(0, 1000000)).padStart(6, "0");
  const rawToken = blaRand(32).toString("hex");
  const rec = {
    email,
    codeHash: ckPasswordResetHash(code),
    tokenHash: ckPasswordResetHash(rawToken),
    displayName,
    stay,
    purpose: emailJoin ? "signin" : "signup",
    attempts: 0,
    expiresAt: nowSec + ckJoinTtlSec(),
    usedAt: null
  };
  await ckStoreJoinCode(rec);
  const magicUrl = `${ckPasswordResetOrigin(req, cfg)}/join/verify?token=${rawToken}`;
  const content = ckJoinEmailContent({ code, magicUrl, email, purpose: rec.purpose });
  let sent;
  try {
    sent = await ckSendAuthEmail({ to: email, magicUrl, rawToken, code, ...content }, "join");
  } catch (e) {
    console.error("[auth] Join verification email failed:", e && e.message);
    sent = { ok: false };
  }
  if (!sent || !sent.ok) {
    rec.usedAt = nowSec;
    ckJoinCodes.set(email, rec);
    await ckDbQuery("UPDATE ck_join_codes SET used_at = to_timestamp($2) WHERE email = $1", [email, nowSec]);
    return json4(503, { error: "We couldn't send the verification email. Please try again later." });
  }
  return json4(200, { ok: true, pending: true, message: CK_JOIN_OK });
}
async function handleJoinVerify(req, cfg, nowSec) {
  if (req.method !== "POST") return json4(405, { error: "POST only" });
  if (!sameOrigin(req, cfg)) return json4(403, { error: "bad origin" });
  if (!cfg.sessionSecret || cfg.sessionSecret.length < 32) return json4(503, { error: "Sign-in is not configured." });
  const ip = clientKey(req);
  if (limited(ip, nowSec)) return json4(429, { error: "Too many attempts. Try again later." });
  const b = await req.json().catch(() => null);
  const email = ckNormEmail(b && b.email);
  const code = String(b && b.code || "").replace(/\s+/g, "");
  if (!email || !/^\d{6}$/.test(code)) return json4(400, { error: "Enter the 6-digit code from your email." });
  const rec = await ckLoadJoinByEmail(email);
  if (!ckJoinUsable(rec, nowSec)) return json4(400, { error: "That code is invalid or has expired." });
  const want = Buffer.from(rec.codeHash);
  const got = Buffer.from(ckPasswordResetHash(code));
  if (want.length !== got.length || !timingSafeEqual(want, got)) {
    rec.attempts = (rec.attempts || 0) + 1;
    ckJoinCodes.set(email, rec);
    await ckDbQuery("UPDATE ck_join_codes SET attempts = $2 WHERE email = $1", [email, rec.attempts]);
    fail2(ip, nowSec);
    return json4(400, { error: "That code is invalid or has expired." });
  }
  if (b && b.stay === false) rec.stay = false;
  if (b && b.stay === true) rec.stay = true;
  const done = await ckFinishJoin(rec, cfg, nowSec, req);
  if (!done.ok) return done.denied ? ckMembershipDenied() : json4(done.status || 400, { error: done.error });
  clear(ip);
  return ckJoinResponse(json4(201, { ok: true, user: done.user, roles: done.user.roles }, done.cookie), done);
}
async function handleJoinMagic(req, cfg, nowSec) {
  if (req.method !== "GET") return json4(405, { error: "GET only" });
  const token = String(new URL(req.url).searchParams.get("token") || "").trim();
  const rec = token ? await ckLoadJoinByToken(ckPasswordResetHash(token)) : null;
  if (!ckJoinUsable(rec, nowSec) || !cfg.sessionSecret || cfg.sessionSecret.length < 32) {
    return new Response(null, { status: 302, headers: { location: "/join?reason=verify", "cache-control": "no-store" } });
  }
  const done = await ckFinishJoin(rec, cfg, nowSec, req);
  if (!done.ok) return new Response(null, { status: 302, headers: { location: "/join?reason=verify", "cache-control": "no-store" } });
  return ckJoinResponse(new Response(null, { status: 302, headers: { location: "/dashboard", "cache-control": "no-store", "set-cookie": done.cookie } }), done);
}
function handleJoinTestInbox(req) {
  if (!ckJoinEmailCaptureOn()) return json4(404, { error: "not found" });
  if (req.method !== "GET") return json4(405, { error: "GET only" });
  return json4(200, {
    ok: true,
    emails: ckJoinEmailInbox.map((row) => ({ to: row.to, subject: row.subject, text: row.text, html: row.html, magicUrl: row.magicUrl, rawToken: row.rawToken, code: row.code })),
    pending: [...ckJoinCodes.values()].map((row) => ({ email: row.email, codeHash: row.codeHash, tokenHash: row.tokenHash, purpose: row.purpose, expiresAt: row.expiresAt, usedAt: row.usedAt, attempts: row.attempts }))
  });
}
var CK_WHOP_OAUTH_COOKIE = "ck_whop_oauth";
function ckWhopClientId() {
  return String(process.env.WHOP_CLIENT_ID || "").trim();
}
function ckWhopClientSecret() {
  return String(process.env.WHOP_CLIENT_SECRET || "").trim();
}
function ckRequestOrigin(req, cfg) {
  const fromCfg = String(cfg && cfg.origin || "").split(",")[0].trim().replace(/\/+$/, "");
  if (fromCfg) return fromCfg;
  const host = String(req?.headers?.get?.("x-forwarded-host") || req?.headers?.get?.("host") || "").split(",")[0].trim();
  const proto = String(req?.headers?.get?.("x-forwarded-proto") || "").split(",")[0].trim() || (cookieSecure(req) ? "https" : "http");
  return host ? `${proto}://${host}` : "https://court-kingz.com";
}
function ckWhopRedirectUri(req, cfg) {
  const explicit = String(process.env.WHOP_REDIRECT_URI || "").trim();
  if (explicit) return explicit;
  return ckRequestOrigin(req, cfg) + "/auth/callback";
}
function ckWhopAuthorizeUrl() {
  return String(process.env.WHOP_OAUTH_AUTHORIZE_URL || "").trim() || "https://api.whop.com/oauth/authorize";
}
function ckWhopTokenUrl() {
  return String(process.env.WHOP_OAUTH_TOKEN_URL || "").trim() || "https://api.whop.com/oauth/token";
}
function ckWhopUserinfoUrl() {
  return String(process.env.WHOP_OAUTH_USERINFO_URL || "").trim() || "https://api.whop.com/oauth/userinfo";
}
function ckWhopOauthCookie(value, maxAge, req) {
  return `${CK_WHOP_OAUTH_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly${cookieSecure(req) ? "; Secure" : ""}; SameSite=Lax; Max-Age=${maxAge}`;
}
function ckRedirectWithCookies(location, cookies) {
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const cookie of cookies || []) headers.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
}
function ckPkceChallenge(verifier) {
  return blaHash("sha256").update(String(verifier || ""), "utf8").digest("base64url");
}
async function ckSignOauthState(payload, secret) {
  const body2 = b64u(enc2.encode(JSON.stringify(payload)));
  return body2 + "." + b64u(await hmac(secret, body2));
}
async function ckReadOauthState(token, secret, nowSec) {
  if (!token || !secret || secret.length < 32) return null;
  const m = /^([A-Za-z0-9_-]{10,4000})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return null;
  try {
    if (!sameBytes2(unb64u2(m[2]), await hmac(secret, m[1]))) return null;
    const d = JSON.parse(new TextDecoder().decode(unb64u2(m[1])));
    if (!d || typeof d.state !== "string" || typeof d.verifier !== "string" || typeof d.exp !== "number") return null;
    if (d.exp <= nowSec) return null;
    return d;
  } catch {
    return null;
  }
}
async function ckWhopUserHasProductAccess(userId) {
  const id = String(userId || "").trim();
  if (!id) return false;
  const productId = String(process.env.WHOP_PRODUCT_ID || "").trim() || CK_WHOP_PRODUCT_ID_DEFAULT;
  const access = await ckWhopFetch("/users/" + encodeURIComponent(id) + "/access/" + encodeURIComponent(productId));
  return !!(access && access.has_access);
}
async function ckEnsureWhopMemberUser({ email, username, name }) {
  const normEmail = ckNormEmail(email);
  if (!normEmail) return null;
  const existingId = ckUsersByEmail.get(normEmail);
  if (existingId) {
    const found = ckUsers.get(existingId) || null;
    // Whop has checked this email. If the account was made on the website with an unchecked email, the password it was
    // made with may belong to someone else: replace it and sign out every session, so only the real owner gets in.
    if (found && ckTrialUnverified(found)) {
      found.passwordHash = await ckHashPassword(blaRand(24).toString("hex"));
      await ckSaveUser(found);
      for (const [sid, s] of [...ckSessions]) if (s && s.userId === found.id) await ckDropSession(sid);
      ckRememberTrialEmail(normEmail, ckTrialMap()[ckTrialEmailKey(normEmail)].startedAt, ckTrialMap()[ckTrialEmailKey(normEmail)].endsAt, { verified: true });
    }
    return found;
  }
  let nextUsername = ckNormUsername(username) || ckUsernameFromEmail(normEmail);
  if (ckUsersByName.has(nextUsername.toLowerCase())) nextUsername = ckUsernameFromEmail(normEmail);
  const displayName = ckNormDisplay(name) || nextUsername;
  const user = {
    id: "user_" + blaRand(12).toString("hex"),
    email: normEmail,
    username: nextUsername,
    displayName,
    avatar: null,
    passwordHash: await ckHashPassword(blaRand(24).toString("hex")),
    role: ckRoleFor(normEmail, nextUsername),
    maxStakePct: 2,
    profileSetupComplete: false
  };
  await ckSaveUser(user);
  try { await ckWriteProfileRecord(kv(), { id: CK_ACCOUNT_PREFIX + user.id }, { displayName, profileSetupComplete: false, starterPending: true }); } catch (e) {}
  return user;
}
async function handleWhopOAuthStart(req, cfg, nowSec) {
  if (req.method !== "GET" && req.method !== "HEAD") return json4(405, { error: "GET only" });
  if (await verifySession(readCookie(req, COOKIE2), cfg.sessionSecret, nowSec)) {
    return ckRedirectWithCookies("/dashboard");
  }
  const clientId = ckWhopClientId();
  if (!cfg.sessionSecret || cfg.sessionSecret.length < 32 || !clientId) {
    return ckRedirectWithCookies("/sign-in?reason=whop");
  }
  const state = blaRand(16).toString("base64url");
  const nonce = blaRand(16).toString("base64url");
  const verifier = blaRand(32).toString("base64url");
  const packed = await ckSignOauthState({ state, nonce, verifier, exp: nowSec + 600 }, cfg.sessionSecret);
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: ckWhopRedirectUri(req, cfg),
    scope: "openid profile email",
    state,
    nonce,
    code_challenge: ckPkceChallenge(verifier),
    code_challenge_method: "S256"
  });
  return ckRedirectWithCookies(ckWhopAuthorizeUrl() + "?" + params.toString(), [ckWhopOauthCookie(packed, 600, req)]);
}
function ckWhopSafeDiagText(value) {
  let s = String(value ?? "").trim();
  if (!s) return null;
  s = s.replace(/\b(?:access_token|refresh_token|id_token|client_secret|code|state|authorization)\b\s*[:=]\s*\S+/gi, "[redacted]");
  s = s.replace(/\bBearer\s+\S+/gi, "Bearer [redacted]");
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[redacted]");
  s = s.replace(/\b[A-Za-z0-9_\-+/=]{24,}\b/g, "[redacted]");
  s = s.replace(/[\r\n\t]+/g, " ").trim();
  return s ? s.slice(0, 80) : null;
}
function ckWhopSafeErrorCode(payload) {
  if (payload == null) return null;
  if (typeof payload === "string" || typeof payload === "number") return ckWhopSafeDiagText(payload);
  if (typeof payload !== "object") return null;
  const pick = (v) => (typeof v === "string" || typeof v === "number") ? ckWhopSafeDiagText(v) : null;
  const err = pick(payload.error);
  const desc = pick(payload.error_description);
  if (err && desc && err !== desc) return (err + ": " + desc).slice(0, 80);
  return err || desc || null;
}
function ckWhopNoteHttpFail(diag, status, payload) {
  if (!diag) return;
  diag.status = typeof status === "number" ? status : null;
  diag.errorCode = ckWhopSafeErrorCode(payload);
}
async function ckExchangeWhopCode(req, cfg, code, verifier, diag) {
  const body = {
    grant_type: "authorization_code",
    code,
    redirect_uri: ckWhopRedirectUri(req, cfg),
    client_id: ckWhopClientId(),
    code_verifier: verifier
  };
  const secret = ckWhopClientSecret();
  if (secret) body.client_secret = secret;
  const res = await fetch(ckWhopTokenUrl(), {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body)
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !(json && typeof json.access_token === "string" && json.access_token.length > 10)) {
    ckWhopNoteHttpFail(diag, res.status, json);
    return null;
  }
  return json;
}
async function ckWhopUserInfo(accessToken, diag) {
  const res = await fetch(ckWhopUserinfoUrl(), {
    headers: { authorization: "Bearer " + accessToken, accept: "application/json" }
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    ckWhopNoteHttpFail(diag, res.status, json);
    return null;
  }
  return json;
}
async function ckWhopBridgeAccess(accessToken) {
  const bridge = String(process.env.WHOP_BRIDGE_URL || "").trim();
  if (!bridge) return null;
  try {
    const res = await fetch(bridge, {
      method: "POST",
      headers: { authorization: "Bearer " + accessToken, accept: "application/json" }
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  }
}
async function handleWhopOAuthCallback(req, cfg, nowSec) {
  if (req.method !== "GET" && req.method !== "HEAD") return json4(405, { error: "GET only" });
  const clearOauth = ckWhopOauthCookie("", 0, req);
  const fail = (reason, step, status, errorCode) => {
    if (!reason || reason === "whop") {
      console.warn("[whop-oauth] callback_fail", {
        step: step || "unknown",
        status: typeof status === "number" ? status : null,
        errorCode: errorCode || null
      });
    }
    return ckRedirectWithCookies("/sign-in?reason=" + encodeURIComponent(reason || "whop"), [clearOauth]);
  };
  if (!cfg.sessionSecret || cfg.sessionSecret.length < 32 || !ckWhopClientId()) return fail("whop", "missing_config");
  const url = new URL(req.url);
  const oauthError = url.searchParams.get("error");
  if (oauthError) return fail("whop", "whop_error", null, ckWhopSafeDiagText(oauthError));
  const code = String(url.searchParams.get("code") || "");
  const state = String(url.searchParams.get("state") || "");
  const stored = await ckReadOauthState(readCookie(req, CK_WHOP_OAUTH_COOKIE), cfg.sessionSecret, nowSec);
  if (!code || !state) return fail("whop", "missing_code_or_state");
  if (!stored) return fail("whop", "missing_or_invalid_cookie");
  if (stored.state !== state) return fail("whop", "state_mismatch");
  const tokenDiag = {};
  const tokens = await ckExchangeWhopCode(req, cfg, code, stored.verifier, tokenDiag);
  if (!tokens) return fail("whop", "token_exchange_failed", tokenDiag.status, tokenDiag.errorCode);
  const infoDiag = {};
  const info = await ckWhopUserInfo(tokens.access_token, infoDiag);
  if (!info) return fail("whop", "userinfo_failed", infoDiag.status, infoDiag.errorCode);
  if (info.email_verified === false) return fail("whop", "unverified_email");
  const email = ckNormEmail(info && (info.email || info.email_address));
  if (!email) return fail("whop", "missing_email");
  const whopUserId = String(info && (info.sub || info.id) || "").trim();
  if (weeklyDraft() && whopUserId && !/^user_[A-Za-z0-9]+$/.test(whopUserId)) return fail("whop", "invalid_user_id");
  const adminIds = String(process.env.ADMIN_WHOP_USER_IDS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const bridge = await ckWhopBridgeAccess(tokens.access_token);
  const bridgeOk = !!(bridge && bridge.has_access === true && (bridge.access_level === "customer" || bridge.access_level === "admin"));
  const productOk = whopUserId ? await ckWhopUserHasProductAccess(whopUserId) : false;
  const user = await ckEnsureWhopMemberUser({
    email,
    username: info && (info.preferred_username || info.username),
    name: info && (info.name || info.preferred_username)
  });
  if (!user) return fail("whop", "member_upsert_failed");
  if (weeklyDraft() && whopUserId) {
    const bound = await ckBindWeeklyWhopIdentity(whopUserId, email, "oauth");
    if (!bound.ok) return fail("whop", "identity_conflict");
    await ckSyncWeeklyWhopFromApi(whopUserId, email);
  }
  const legacyPaid = ckApprovedAccount(user) || adminIds.includes(whopUserId) || bridgeOk || productOk || await ckHasPaidMembership(user,{providerOnly:true});
  if (weeklyDraft()) {
    ckRememberEmailJoin(email);
    const hasWeekly = await weeklyPremium({ id: CK_ACCOUNT_PREFIX + user.id, roles: ckPublicUser(user).roles }, Date.now());
    if (!legacyPaid && !hasWeekly && !await ckHasPaidMembership(user)) return fail("membership");
    if (legacyPaid) await ckRememberPaidEmail(email, true, { source: "whop-oauth", userId: whopUserId });
  } else {
    if (!legacyPaid) return fail("membership");
    await ckRememberPaidEmail(email, true, { source: "whop-oauth", userId: whopUserId });
  }
  const ttl = cfg.sessionTtlSec ?? DEFAULT_TTL;
  const pub = ckPublicUser(user);
  const token = await ckIssueSession({ sub: user.id, username: user.username || user.email, name: user.displayName, email: user.email || null, roles: pub.roles }, cfg.sessionSecret, ttl, nowSec);
  return ckRedirectWithCookies("/dashboard", [setCookie(token, ttl, req), clearOauth]);
}
async function handleWhopOAuthPost(req, cfg, nowSec) {
  if (req.method !== "POST") return json4(405, { error: "POST only" });
  if (!sameOrigin(req, cfg)) return json4(403, { error: "bad origin" });
  if (!cfg.sessionSecret || cfg.sessionSecret.length < 32 || !ckWhopClientId()) return json4(503, { error: "Whop sign-in is not configured." });
  const b = await req.json().catch(() => null);
  const code = b && typeof b.code === "string" ? b.code : "";
  const verifier = b && typeof b.code_verifier === "string" ? b.code_verifier : "";
  if (!code || !verifier) return json4(400, { error: "bad request" });
  const tokens = await ckExchangeWhopCode(req, cfg, code, verifier);
  if (!tokens) return json4(401, { error: "whop_sign_in_failed" });
  const info = await ckWhopUserInfo(tokens.access_token);
  if (info && info.email_verified === false) return json4(401, { error: "whop_sign_in_failed" });
  const email = ckNormEmail(info && (info.email || info.email_address));
  if (!email) return json4(401, { error: "whop_sign_in_failed" });
  const whopUserId = String(info && (info.sub || info.id) || "").trim();
  if (weeklyDraft() && whopUserId && !/^user_[A-Za-z0-9]+$/.test(whopUserId)) return json4(401, { error: "whop_sign_in_failed" });
  const user = await ckEnsureWhopMemberUser({
    email,
    username: info && (info.preferred_username || info.username),
    name: info && (info.name || info.preferred_username)
  });
  if (!user) return json4(401, { error: "whop_sign_in_failed" });
  if (weeklyDraft() && whopUserId) {
    const bound = await ckBindWeeklyWhopIdentity(whopUserId, email, "oauth");
    if (!bound.ok) return json4(403, { error: "identity_conflict" });
    await ckSyncWeeklyWhopFromApi(whopUserId, email);
  }
  const legacyPaid = ckApprovedAccount(user) || (whopUserId && await ckWhopUserHasProductAccess(whopUserId)) || await ckHasPaidMembership(user,{providerOnly:true});
  if (weeklyDraft()) {
    ckRememberEmailJoin(email);
    const hasWeekly = await weeklyPremium({ id: CK_ACCOUNT_PREFIX + user.id, roles: ckPublicUser(user).roles }, Date.now());
    if (!legacyPaid && !hasWeekly && !await ckHasPaidMembership(user)) return ckMembershipDenied();
    if (legacyPaid) await ckRememberPaidEmail(email, true, { source: "whop-oauth", userId: whopUserId });
  } else {
    if (!legacyPaid) return ckMembershipDenied();
    await ckRememberPaidEmail(email, true, { source: "whop-oauth", userId: whopUserId });
  }
  const ttl = cfg.sessionTtlSec ?? DEFAULT_TTL;
  const pub = ckPublicUser(user);
  const token = await ckIssueSession({ sub: user.id, username: user.username || user.email, name: user.displayName, email: user.email || null, roles: pub.roles }, cfg.sessionSecret, ttl, nowSec);
  return json4(200, { ok: true, user: pub, roles: pub.roles }, setCookie(token, ttl, req));
}
async function authRoute(req, route, cfg, f, nowSec) {
  if (route === "session") {
    const s2 = await verifySession(readCookie(req, COOKIE2), cfg.sessionSecret, nowSec);
    if (!s2) return json4(401, { error: "signed out" });
    const live = ckUsers.get(s2.sub);
    if (live && !await ckHasPaidMembership(live)) return json4(401, { error: "signed out" });
    const scope = {};
    if (weeklyDraft()) scope.premiumSignals=await weeklyPremium({id:CK_ACCOUNT_PREFIX+s2.sub,roles:s2.roles},Date.now(),scope);
    if (weeklyDraft() && new URL(req.url,"http://localhost").searchParams.has("scope"))
      return json4(200,{id:CK_ACCOUNT_PREFIX+s2.sub,...scope});
    const ttl = cfg.sessionTtlSec ?? DEFAULT_TTL;
    const token = await ckRefreshSession(s2, cfg.sessionSecret, ttl, nowSec);
    const publicUser = { id: CK_ACCOUNT_PREFIX + s2.sub, email: s2.email, roles: s2.roles };
    let flags = { profileSetupComplete: true, displayNameLocked: !(s2.roles || []).includes("admin"), email: s2.email, username: (live && live.username) || s2.username };
    try { flags = await ckProfileFlags(kv(), publicUser); } catch (e) {}
    let avatar = ckNormAvatar(live && live.avatar);
    try { await ckEnsureStarter(kv(), publicUser.id); avatar = (await ckIdentity(kv(), publicUser.id)).avatar; } catch (e) {}
    return json4(200, { ...scope, id: publicUser.id, username: (live && live.username) || s2.username, name: (live && live.displayName) || s2.name, avatar, email: s2.email, roles: s2.roles, exp: nowSec + ttl, profileSetupComplete: flags.profileSetupComplete, displayNameLocked: flags.displayNameLocked, emailLocked: true, usernameLocked: true }, setCookie(token, ttl, req));
  }
  if (route === "auth/logout") {
    if (req.method !== "POST") return json4(405, { error: "POST only" });
    if (!sameOrigin(req, cfg)) return json4(403, { error: "bad origin" });
    const s2 = await verifySession(readCookie(req, COOKIE2), cfg.sessionSecret, nowSec);
    if (s2) await ckDropSession(s2.sid);
    return json4(200, { ok: true }, clearCookie(req));
  }
  if (route === "auth/challenge") return handleSignupChallenge(req, cfg, nowSec);
  if (weeklyDraft() && route === "auth/signup") return json4(400,{error:"Verify your email to join free.",join:"/join"});
  if (route === "auth/signup") return handleSignup(req, cfg, nowSec);
  if (route === "auth/join/start") return handleJoinStart(req, cfg, nowSec);
  if (route === "auth/join/verify") return handleJoinVerify(req, cfg, nowSec);
  if (route === "auth/join/test-inbox") return handleJoinTestInbox(req);
  if (route === "auth/login") return handleLogin(req, cfg, nowSec);
  if (route === "auth/test-login") return handleTestLogin(req, cfg, nowSec);
  if (route === "auth/forgot-password") return handleForgotPassword(req, cfg, nowSec);
  if (route === "auth/reset-password") return handleResetPassword(req, cfg, nowSec);
  if (route === "auth/forgot-password/test-inbox") return handlePasswordResetTestInbox(req);
  if (route === "auth/whop" && (req.method === "GET" || req.method === "HEAD")) return handleWhopOAuthStart(req, cfg, nowSec);
  if (route === "auth/whop") return handleWhopOAuthPost(req, cfg, nowSec);
  if (route === "auth/whop/callback" || route === "auth/callback") return handleWhopOAuthCallback(req, cfg, nowSec);
  return null;
}
async function userFrom(req, cfg, nowSec) {
  const s2 = await verifySession(readCookie(req, COOKIE2), cfg.sessionSecret, nowSec);
  if (!s2) return null;
  return { id: CK_ACCOUNT_PREFIX + s2.sub, email: s2.email ?? (s2.username ? "@" + s2.username : null), roles: s2.roles };
}
// Paid membership checkout. Swap the three live Whop plans in this one server config:
// WHOP_TRIAL_CHECKOUT_URL (default https://whop.com/checkout/plan_D5sWx7m44aqTI)
// WHOP_MONTHLY_CHECKOUT_URL (default https://whop.com/checkout/plan_jKZMb0qknNC6N)
// WHOP_SEASON_CHECKOUT_URL (default https://whop.com/checkout/plan_xMdXNopVjP0Wc)
// WHOP_PRODUCT_ID (default prod_ixtITiNH8FzLG)
// WHOP_TRIAL_PRICE (default Free), WHOP_MONTHLY_PRICE (default US$9.99 / month) and WHOP_SEASON_PRICE (default US$149/year)
// Verification also accepts the previous monthly plan_HZ4SCbTGa16Ci if a test member already holds it.
var CK_WHOP_PRODUCT_ID_DEFAULT = "prod_ixtITiNH8FzLG";
// New COURT-KINGZ Whop store plans (set by the owner, 25 Dec 2026). The earlier store's plans stay accepted below so existing members keep access.
var CK_WHOP_TRIAL_PLAN_ID_DEFAULT = "plan_uuDafwEap311V";
var CK_WHOP_MONTHLY_PLAN_ID_DEFAULT = "plan_prd0NULF05CV0";
var CK_WHOP_SEASON_PLAN_ID_DEFAULT = "plan_mf4OfqPB3FNgB";
var CK_WHOP_PREV_STORE_PLAN_IDS = ["plan_D5sWx7m44aqTI", "plan_jKZMb0qknNC6N", "plan_xMdXNopVjP0Wc"];
var CK_WHOP_LEGACY_MONTHLY_PLAN_ID_DEFAULT = "plan_HZ4SCbTGa16Ci";
var CK_WHOP_OLD_MONTHLY_PLAN_ID = "plan_eqnD51i2LEK8T", CK_WHOP_OLD_SEASON_PLAN_ID = "plan_gb2hOfVGp2CgH";
var CK_WHOP_TRIAL_CHECKOUT_URL_DEFAULT = "https://whop.com/checkout/plan_uuDafwEap311V/";
var CK_WHOP_MONTHLY_CHECKOUT_URL_DEFAULT = "https://whop.com/checkout/plan_prd0NULF05CV0/";
var CK_WHOP_SEASON_CHECKOUT_URL_DEFAULT = "https://whop.com/checkout/plan_mf4OfqPB3FNgB/";
var CK_WHOP_TRIAL_PRICE_DEFAULT = "Free";
var CK_WHOP_MONTHLY_PRICE_DEFAULT = "US$9.99 / month";
var CK_WHOP_SEASON_PRICE_DEFAULT = "US$99.99 once";
var CK_WHOP_TRIAL_DETAIL_DEFAULT = "Free for 30 days. On Whop a card is needed; to start with no card, sign up on the website with email only.";
var CK_WHOP_MONTHLY_DETAIL_DEFAULT = "US$9.99/month. Renews monthly until cancelled. Use the same email as your Court Kingz account to keep your account.";
var CK_WHOP_SEASON_DETAIL_DEFAULT = "US$99.99 one-time payment, no renewal or expiry. Use the same email as your Court Kingz account to keep your account.";
var CK_MEMBERSHIP_BENEFITS = ["AI's picks", "Access to the ladder challenge", "Coins"];
function ckHttpsUrl(raw, fallback) {
  try {
    const u = new URL(String(raw || "").trim());
    if (u.protocol === "https:") return u.toString();
  } catch {
  }
  return fallback;
}
function ckPlanIdFromUrl(checkoutUrl, fallback) {
  try {
    const pathPlan = new URL(checkoutUrl).pathname.split("/").filter(Boolean).pop();
    if (pathPlan && /^plan_[A-Za-z0-9]+$/.test(pathPlan)) return pathPlan;
  } catch {
  }
  return fallback;
}
function ckMembershipPlans() {
  const trialUrl = ckHttpsUrl(process.env.WHOP_TRIAL_CHECKOUT_URL, CK_WHOP_TRIAL_CHECKOUT_URL_DEFAULT);
  const monthlyUrl = ckHttpsUrl(process.env.WHOP_MONTHLY_CHECKOUT_URL, CK_WHOP_MONTHLY_CHECKOUT_URL_DEFAULT);
  const seasonUrl = ckHttpsUrl(process.env.WHOP_SEASON_CHECKOUT_URL, CK_WHOP_SEASON_CHECKOUT_URL_DEFAULT);
  return [
    {
      id: "trial-24h",
      name: "30 Day Free Month",
      planId: String(process.env.WHOP_TRIAL_PLAN_ID || "").trim() || ckPlanIdFromUrl(trialUrl, CK_WHOP_TRIAL_PLAN_ID_DEFAULT),
      checkoutUrl: trialUrl,
      checkoutPath: "/membership/checkout/trial-24h",
      priceLabel: String(process.env.WHOP_TRIAL_PRICE || "").trim() || CK_WHOP_TRIAL_PRICE_DEFAULT,
      detail: CK_WHOP_TRIAL_DETAIL_DEFAULT
    },
    {
      id: "monthly",
      name: "Monthly",
      planId: String(process.env.WHOP_MONTHLY_PLAN_ID || "").trim() || ckPlanIdFromUrl(monthlyUrl, CK_WHOP_MONTHLY_PLAN_ID_DEFAULT),
      checkoutUrl: monthlyUrl,
      checkoutPath: "/membership/checkout/monthly",
      priceLabel: String(process.env.WHOP_MONTHLY_PRICE || "").trim() || CK_WHOP_MONTHLY_PRICE_DEFAULT,
      detail: CK_WHOP_MONTHLY_DETAIL_DEFAULT
    },
    {
      id: "season",
      name: "Lifetime (All-Access)",
      planId: String(process.env.WHOP_SEASON_PLAN_ID || "").trim() || ckPlanIdFromUrl(seasonUrl, CK_WHOP_SEASON_PLAN_ID_DEFAULT),
      checkoutUrl: seasonUrl,
      checkoutPath: "/membership/checkout/season",
      priceLabel: String(process.env.WHOP_SEASON_PRICE || "").trim() || CK_WHOP_SEASON_PRICE_DEFAULT,
      detail: CK_WHOP_SEASON_DETAIL_DEFAULT
    }
  ];
}
function ckWhopAllowedPlanIds() {
  const ids = ckMembershipPlans().map((plan) => plan.planId);
  ids.push(String(process.env.WHOP_LEGACY_MONTHLY_PLAN_ID || "").trim() || CK_WHOP_LEGACY_MONTHLY_PLAN_ID_DEFAULT);
  // Members who joined on the earlier A$ plans keep their access.
  ids.push(CK_WHOP_OLD_MONTHLY_PLAN_ID, CK_WHOP_OLD_SEASON_PLAN_ID, ...CK_WHOP_PREV_STORE_PLAN_IDS);
  return new Set(ids.filter(Boolean));
}
function ckWhopPlanIdFromRow(row) {
  if (!row || typeof row !== "object") return "";
  const idOf = (v) => typeof v === "string" ? v.trim() : v && typeof v === "object" && typeof v.id === "string" ? v.id.trim() : "";
  const m = row.membership && typeof row.membership === "object" ? row.membership : null;
  const tags = [...new Set([
    idOf(row.variant_id), idOf(row.variant), idOf(row.plan_id), idOf(row.plan),
    m ? idOf(m.variant_id) : "", m ? idOf(m.variant) : "", m ? idOf(m.plan_id) : "", m ? idOf(m.plan) : ""
  ].filter(Boolean))];
  return tags.length === 1 ? tags[0] : "";
}
// Public marketing/checkout hold only. Legacy auth plan mapping above stays unchanged.
const CK_PUBLIC_CHECKOUT_HOLD="/signup";
function ckPublicHeldPlans(){
  if (weeklyDraft()) return ckMembershipOffer().plans;
  return [
    {id:"trial-30d",name:"30 Day Free Ladder Trial",priceLabel:"Free",detail:"Full member access for one 30-day trial, with virtual Play Coins. Sign up on the website with email only: no password, no card, no automatic charge. (On Whop the free month asks for a card.) To keep your account after the month, pay on Whop with the same email.",checkoutPath:"/join",altPath:"/membership/checkout/trial-24h"},
    {id:"monthly",name:"Monthly",priceLabel:"US$9.99 / month",detail:"After 30 free days, eligible new Whop customers pay US$2.99 for month two when they upgrade. From month three, US$9.99 per month until cancelled. Check for the US$7 discount before paying. Pay on Whop with the same email.",checkoutPath:"/membership/checkout/monthly"},
    {id:"lifetime",name:"Lifetime",priceLabel:"US$99.99 once",detail:"One payment, no renewal or expiry. Virtual Play Coins. Pay on Whop with the same email as your account to keep it.",checkoutPath:"/membership/checkout/lifetime"},
  ].map(t=>({...t,available:true}));
}
function ckMembershipOffer() {
  if (weeklyDraft()) {
    const ready = ckWeeklyCheckoutReady();
    return {
      checkoutOpen: ready,
      checkoutPath: ready ? "/membership/checkout/weekly" : "/signup",
      plans: [
        { id: "free", name: "Free membership", priceLabel: "Free", detail: "Regular Queen Signals, NBA stats and results.", checkoutPath: "/join", available: true },
        {
          id: "weekly",
          name: "King Props and Queen Alt Lines",
          priceLabel: "First 7 days free · Day 7 US$4.99 · Day 14+ US$9.99 every 7 days until cancelled",
          detail: ready
            ? "Billed in USD on Whop: first 7 days free, US$4.99 on day 7, then US$9.99 every 7 days from day 14 onward until cancelled. Use the same email as your Court Kingz account."
            : "Billed in USD: first 7 days free, US$4.99 on day 7, then US$9.99 every 7 days from day 14 onward until cancelled. Checkout unavailable until live entitlement readiness is enabled.",
          ...(ready ? { checkoutPath: "/membership/checkout/weekly", available: true } : { available: false })
        }
      ]
    };
  }
  return {checkoutOpen:true,checkoutPath:"/signup",benefits:CK_MEMBERSHIP_BENEFITS.slice(),plans:ckPublicHeldPlans()};
}
function ckMembershipCheckoutUrl(plan) {
  if (weeklyDraft()) return ckWeeklyCheckoutReady() ? ckWeeklyCheckoutUrl() : "/signup";
  const plans = ckMembershipPlans();
  const match = plans.find((row) => row.id === plan) || plans.find((row) => row.id === "monthly") || plans[0];
  // NOTE: KINGZMONTH2 is untargeted on the deleted monthly plan and flagged for separate Whop retirement; never used in weeklyDraft().
  if (match.id === "monthly" && match.checkoutUrl === CK_WHOP_MONTHLY_CHECKOUT_URL_DEFAULT) {
    const url = new URL(match.checkoutUrl);
    url.searchParams.set("promoCode", "KINGZMONTH2");
    return url.href;
  }
  return match.checkoutUrl;
}
var CK_WHOP_ACCOUNT_ID_DEFAULT = "biz_Nyls2heYiHLR5A";
var CK_WHOP_PAID_KEY = "whop/paid-members";
var CK_WHOP_ACTIVE_STATUSES = new Set(["active", "trialing", "completed", "past_due"]);
function ckMembershipGateOn() {
  return process.env.WHOP_MEMBERSHIP_GATE !== "0";
}
function ckMembershipDenied() {
  return json4(403, {
    error: "Paid Court Kingz membership is required before you can sign in. Start your free 30 days on the website, or sign in with your Whop account.",
    membershipRequired: true,
    checkoutPath: CK_PUBLIC_CHECKOUT_HOLD,
    plans: ckPublicHeldPlans()
  });
}
function ckTestPaidEmail(email) {
  const listed = String(process.env.WHOP_TEST_PAID_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!email || !listed.length) return false;
  if (listed.includes(email) || listed.includes("*")) return true;
  return listed.some((row) => row.startsWith("*@") && email.endsWith(row.slice(1)));
}
// ---- Free 30-day trial: one per email, no card, no Whop needed. After it ends the account is kept but paused. ----
// A free-trial account is made with an email nobody has checked. Only the trial counts for it until the owner proves the
// email (signing in with Whop does that, since Whop checked it). This stops a stranger from signing up with someone
// else's email and then inheriting that person's paid membership.
function ckTrialUnverified(user) {
  const rec = user && user.email ? ckTrialMap()[ckTrialEmailKey(user.email)] : null;
  return Boolean(rec && rec.verified === false);
}
var CK_TRIAL_KEY = "whop/trial-emails";
var CK_TRIAL_DAYS = Number(process.env.CK_TRIAL_DAYS) > 0 ? Number(process.env.CK_TRIAL_DAYS) : 30;
function ckFreeTrialOn() {
  return String(process.env.CK_FREE_TRIAL || "on").trim().toLowerCase() !== "off";
}
// Same person, same key: lower-case, drop +tags, ignore dots on Gmail, so aliases can't restart the month.
function ckTrialEmailKey(email) {
  const e = ckNormEmail(email);
  if (!e) return "";
  let [local, domain] = e.split("@");
  local = local.split("+")[0];
  if (domain === "gmail.com" || domain === "googlemail.com") { local = local.replace(/\./g, ""); domain = "gmail.com"; }
  return local + "@" + domain;
}
function ckTrialMap() {
  const stored = mem.get(CK_TRIAL_KEY);
  return stored && typeof stored === "object" ? stored : {};
}
function ckRememberTrialEmail(email, startedAt, endsAt, extra = {}) {
  const key = ckTrialEmailKey(email);
  if (!key) return;
  const map = { ...ckTrialMap(), [key]: { ...ckTrialMap()[key], startedAt, endsAt, ...extra } };
  mem.set(CK_TRIAL_KEY, map);
  if (blaDiskOn) {
    blaWritten.set(CK_TRIAL_KEY, structuredClone(map));
    blaSaveSoon();
    blaDbQueue(CK_TRIAL_KEY);
  }
}
// The trial lives in the saved trial list (keyed by email), so it survives restarts.
function ckTrialActive(user, nowMs = Date.now()) {
  const rec = user && user.email ? ckTrialMap()[ckTrialEmailKey(user.email)] : null;
  return Boolean(rec && Number(rec.endsAt) > nowMs);
}
function ckPaidMemberMap() {
  const stored = mem.get(CK_WHOP_PAID_KEY);
  return stored && typeof stored === "object" ? stored : {};
}
async function ckRememberPaidEmail(email, active, extra = {}) {
  const nextEmail = ckNormEmail(email);
  if (!nextEmail) return;
  const map = { ...ckPaidMemberMap() };
  // Signing in with Whop does not say which plan it is, so keep a plan we already know.
  const known = map[nextEmail] && map[nextEmail].planId;
  // Whop's own word on the membership (active, trialing, past_due...), kept until Whop says otherwise. Only the game asks for it.
  const word = map[nextEmail] && map[nextEmail].status;
  if (active) {
    map[nextEmail] = { active: true, at: Date.now(), ...known ? { planId: known } : {}, ...word ? { status: word } : {}, ...extra, ...known && !extra.planId ? { planId: known } : {} };
    void ckClearMembershipLapsed(nextEmail);
  } else delete map[nextEmail];
  mem.set(CK_WHOP_PAID_KEY, map);
  if (blaDiskOn) {
    blaWritten.set(CK_WHOP_PAID_KEY, structuredClone(map));
    blaSaveSoon();
    blaDbQueue(CK_WHOP_PAID_KEY);
  }
}
function ckApprovedAccount(user) {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.email && ckAdminEmails().includes(String(user.email).toLowerCase())) return true;
  if (user.username && ckAdminEmails().includes(String(user.username).toLowerCase())) return true;
  return ["user_BLATESTER1", "user_BLAMEMBER2", "user_BLAMEMBER3", "user_BLAFREEREADER"].includes(user.id);
}
function ckWhopApiBase() {
  return String(process.env.WHOP_API_BASE_URL || "").trim().replace(/\/+$/, "") || "https://api.whop.com/api/v1";
}
async function ckWhopFetch(path, opts = {}) {
  const key = String(process.env.WHOP_API_KEY || "").trim();
  if (!key) return null;
  const headers = { Authorization: "Bearer " + key, Accept: "application/json" };
  const ver = String(opts.apiVersionDate || process.env.WHOP_API_VERSION_DATE || "").trim();
  if (ver) headers["Api-Version-Date"] = ver;
  try {
    const res = await fetch(ckWhopApiBase() + path, {
      headers,
      ...(opts.timeoutMs > 0 ? { signal: AbortSignal.timeout(opts.timeoutMs) } : {})
    });
    if (!res.ok) return null;
    return res.json().catch(() => null);
  } catch {
    return null;
  }
}
async function ckWhopMembershipEmailMatches(row, email, productId) {
  if (!CK_WHOP_ACTIVE_STATUSES.has(String(row.status || "").toLowerCase()) && String(row.status || "").toLowerCase() !== "trialing") return false;
  const planId = ckWhopPlanIdFromRow(row);
  if (planId && !ckWhopAllowedPlanIds().has(planId)) return false;
  const userId = row.user_id;
  if (!userId) return false;
  const user = await ckWhopFetch("/users/" + encodeURIComponent(userId));
  if (ckNormEmail(user && user.email) === email) return true;
  const access = await ckWhopFetch("/users/" + encodeURIComponent(userId) + "/access/" + encodeURIComponent(productId));
  return !!(access && access.has_access && ckNormEmail(user && user.email) === email);
}
async function ckWhopListAll(path) {
  const out = [];
  let after = "";
  for (let i = 0; i < 10; i++) {
    const join = path.includes("?") ? "&" : "?";
    const page = await ckWhopFetch(path + join + "first=100" + (after ? "&after=" + encodeURIComponent(after) : ""));
    const rows = Array.isArray(page && page.data) ? page.data : [];
    out.push(...rows);
    const info = page && page.page_info;
    if (!info || !info.has_next_page || !info.end_cursor) break;
    after = String(info.end_cursor);
  }
  return out;
}
async function ckWhopApiEmailHasAccess(email) {
  const productId = String(process.env.WHOP_PRODUCT_ID || "").trim() || CK_WHOP_PRODUCT_ID_DEFAULT;
  const accountId = String(process.env.WHOP_ACCOUNT_ID || "").trim() || CK_WHOP_ACCOUNT_ID_DEFAULT;
  const emailMembers = await ckWhopFetch("/members?account_id=" + encodeURIComponent(accountId) + "&email=" + encodeURIComponent(email) + "&first=10");
  const emailRows = Array.isArray(emailMembers && emailMembers.data) ? emailMembers.data : [];
  const members = emailRows.length ? emailRows : await ckWhopListAll("/members?account_id=" + encodeURIComponent(accountId));
  for (const row of members) {
    const rowEmail = ckNormEmail(row && (row.email || row.user && row.user.email || row.member && row.member.email));
    if (rowEmail !== email) continue;
    const userId = row.user_id || row.user && row.user.id;
    if (!userId) continue;
    const access = await ckWhopFetch("/users/" + encodeURIComponent(userId) + "/access/" + encodeURIComponent(productId));
    if (access && access.has_access) return true;
  }
  const memberships = await ckWhopListAll("/memberships?product_id=" + encodeURIComponent(productId) + "&account_id=" + encodeURIComponent(accountId));
  for (const row of memberships) {
    if (await ckWhopMembershipEmailMatches(row, email, productId)) return true;
  }
  for (const planId of ckWhopAllowedPlanIds()) {
    const planMemberships = await ckWhopListAll("/memberships?plan_id=" + encodeURIComponent(planId) + "&account_id=" + encodeURIComponent(accountId));
    for (const row of planMemberships) {
      if (await ckWhopMembershipEmailMatches(row, email, productId)) return true;
    }
  }
  return false;
}
async function ckHasPaidMembership(user, opts = {}) {
  // Ordinary website access only. Keep game checks and provider eligibility independent.
  if (weeklyDraft() && !opts.skipTrial && !opts.providerOnly && user?.email && !ckTrialUnverified(user) &&
      (user.id || ckFindUser(user.email)) && !ckMembershipLapsed(user)) return true;
  if (!ckMembershipGateOn()) return true;
  if (ckApprovedAccount(user)) return true;
  if (ckMembershipLapsed(user)) return false;
  if (!opts.skipTrial && ckTrialActive(user)) return true;
  const email = ckNormEmail(user && user.email);
  if (!email) return false;
  if (!opts.skipTrial && ckTrialUnverified(user)) return false;
  if (ckTestPaidEmail(email)) return true;
  const stored = ckPaidMemberMap()[email];
  if (stored && stored.active) return true;
  try {
    if (await ckWhopApiEmailHasAccess(email)) {
      await ckRememberPaidEmail(email, true, { source: "api" });
      return true;
    }
  } catch {
  }
  return false;
}
// ---- Starting Coins and top-ups (owner rules, 24 Dec 2026) ----
// Monthly and trial members start with up to 10,000 Coins, yearly members with as many as they like. Unknown plans get the lower limit.
// 10,000,000 is only the largest number the site stores, not a plan limit.
var CK_START_COINS_MONTHLY = 1e4, CK_START_COINS_YEARLY = 1e7;
async function ckIsYearlyMember(user) {
  const email = ckNormEmail(user && user.email);
  if (!email) return false;
  const yearly = ckMembershipPlans().find((plan) => plan.id === "season").planId;
  const stored = ckPaidMemberMap()[email];
  if (stored && stored.active && stored.planId) return stored.planId === yearly || stored.planId === CK_WHOP_OLD_SEASON_PLAN_ID;
  try {
    const accountId = String(process.env.WHOP_ACCOUNT_ID || "").trim() || CK_WHOP_ACCOUNT_ID_DEFAULT;
    const productId = String(process.env.WHOP_PRODUCT_ID || "").trim() || CK_WHOP_PRODUCT_ID_DEFAULT;
    for (const planId of [yearly, CK_WHOP_OLD_SEASON_PLAN_ID]) for (const row of await ckWhopListAll("/memberships?plan_id=" + encodeURIComponent(planId) + "&account_id=" + encodeURIComponent(accountId))) {
      if (ckWhopPlanIdFromRow(row) === planId && await ckWhopMembershipEmailMatches(row, email, productId)) {
        await ckRememberPaidEmail(email, true, { source: "api", planId });
        return true;
      }
    }
  } catch {
  }
  return false;
}
async function ckMaxStartCoins(user) {
  return isAdmin(user) || await ckIsYearlyMember(user) ? CK_START_COINS_YEARLY : CK_START_COINS_MONTHLY;
}
// Paid Coins: two separate one-off purchases, each OFF until its own switch and Whop plan are both set in Render.
// Owner decision, 24 Dec 2026: both stay hidden until a lawyer and Whop have checked them.
//  again = "Opt in again", only after losing every Coin (CK_COIN_TOPUP=on, WHOP_TOPUP_PLAN_ID)
//  add   = "Add to bankroll", while the member still has Coins (CK_COIN_ADD=on, WHOP_ADD_COINS_PLAN_ID). A monthly
//          member's balance plus Coins in play can never be taken above 10,000 by adding.
// Each verified Whop payment can be used once, and only for the purchase it paid for.
var CK_TOPUP_MAX_COINS = 1e4, CK_TOPUP_BELOW_COINS = 1, CK_TOPUP_KEY = "whop/topup-payments";
function ckTopupPlanId(kind = "again") {
  return String((kind === "add" ? process.env.WHOP_ADD_COINS_PLAN_ID : process.env.WHOP_TOPUP_PLAN_ID) || "").trim();
}
function ckTopupOn(kind = "again") {
  if (weeklyDraft()) return false;
  if (kind === "add") return process.env.CK_COIN_ADD === "on" && !!ckTopupPlanId("add") && ckTopupPlanId("add") !== ckTopupPlanId();
  return process.env.CK_COIN_TOPUP === "on" && !!ckTopupPlanId();
}
// Owner decision, 25 Dec 2026: "Add to bankroll" is open to every member as free play Coins, up to the plan limit.
// If the paid add switch is ever turned on, it takes over. CK_FREE_TOPUP=off closes the free one.
function ckFreeAdd() {
  return !ckTopupOn("add") && process.env.CK_FREE_TOPUP !== "off";
}
function ckTopupKindOfPlan(planId) {
  return !planId ? null : planId === ckTopupPlanId() ? "again" : planId === ckTopupPlanId("add") ? "add" : null;
}
async function ckRecordTopupPayment(kv2, email, type, data) {
  const paymentId = String(data && data.id || ""), kind = ckTopupKindOfPlan(ckWhopEventPlanId(data));
  if (!kind || !ckTopupOn(kind) || !email || !paymentId || type !== "payment.succeeded") return;
  await blaLocked(CK_TOPUP_KEY, async () => {
    const all = await kv2.get(CK_TOPUP_KEY) || {};
    if (Object.values(all).some((rows) => rows.some((row) => row.id === paymentId))) return;
    await kv2.set(CK_TOPUP_KEY, { ...all, [email]: [...all[email] || [], { id: paymentId, kind, at: new Date().toISOString(), usedAt: null }] });
  });
}
var ckUnusedPayment = (all, email, kind) => (all && all[email] || []).find((row) => !row.usedAt && (row.kind || "again") === kind);
// What this member may buy or use right now. Switched-off purchases say only that they are off.
async function ckCoinOffers(kv2, user, balance, inPlay) {
  const free = ckFreeAdd(), out = { optIn: { enabled: ckTopupOn() }, add: { enabled: free || ckTopupOn("add") } };
  if (!out.optIn.enabled && !out.add.enabled) return out;
  const all = await kv2.get(CK_TOPUP_KEY), email = ckNormEmail(user.email), lost = balance < CK_TOPUP_BELOW_COINS && !(inPlay > 0);
  if (out.optIn.enabled) Object.assign(out.optIn, { can: lost, max: CK_TOPUP_MAX_COINS, paid: !!ckUnusedPayment(all, email, "again") });
  if (out.add.enabled) {
    const max = Math.max(0, Math.floor(await ckMaxStartCoins(user) - balance - inPlay));
    Object.assign(out.add, free ? { free: true, can: max >= 100, max, paid: true } : { can: !lost && max >= 100, max, paid: !!ckUnusedPayment(all, email, "add") });
  }
  return out;
}
async function ckCoinTopup(kv2, user, now, b, kind = "again") {
  const add = kind === "add", free = add && ckFreeAdd();
  if (!free && !ckTopupOn(kind)) return deny(409, add ? "Adding to your bankroll isn't available yet." : "Opting in again isn't available yet.");
  const coins = Number(b && b.coins);
  if (!Number.isInteger(coins) || coins < 100 || !add && coins > CK_TOPUP_MAX_COINS) return deny(400, add ? "Choose 100 play Coins or more." : "Choose 100 to 10,000 play Coins.");
  const email = ckNormEmail(user.email), top = add ? await ckMaxStartCoins(user) : 0;
  return blaLocked(CK_TOPUP_KEY, async () => {
    const all = await kv2.get(CK_TOPUP_KEY) || {}, at = now.toISOString();
    // The Coins lock covers the check, the payment and the credit, so a slip settling now can't slip past the limit.
    return blaLocked(BLT_LOCK, async () => {
      const me = await memberOf(kv2, user, now), acct = await kv2.get(BK.acct(user.id));
      if (acct && acct.frozen) return deny(403, "Your Coins account is frozen");
      const ladder = await ckFollowEntryC(kv2, user.id);
      const open = (await kv2.get(BK.open) || []).some((row) => row.uid === user.id) || me.entries.some((e) => e.result === "PENDING");
      const balance = acct ? bltTok(acct.balanceC) : sizingView(me).bankroll;
      if (add) {
        const inPlay = bltTok((await kv2.get(BK.slips(user.id)) || []).filter((x) => x.status === "open").reduce((n, x) => n + x.stakeC, 0)) + ladder;
        if (!free && balance + inPlay < CK_TOPUP_BELOW_COINS) return deny(409, "You have no Coins left, so opt in again instead.");
        const room = Math.max(0, Math.floor(top - balance - inPlay));
        if (coins > room) return deny(409, room >= 100 ? `You can add up to ${room.toLocaleString("en-US")} play Coins right now.` : `Your plan's limit is ${top.toLocaleString("en-US")} play Coins, so you can't add more right now.`);
      } else {
        if (open || ladder) return deny(409, "You still have Coins in play. Wait for those results first.");
        if (balance >= CK_TOPUP_BELOW_COINS) return deny(409, "You can opt in again once you've lost all your Coins.");
      }
      const payment = free ? { id: "free-" + user.id + "-" + now.getTime() } : ckUnusedPayment(all, email, kind);
      if (!payment) return deny(402, add ? "No unused payment for adding to your bankroll was found." : "No unused opt-in payment was found.");
      // Mark the payment used first, so a failure can never credit it twice.
      if (!free) {
        payment.usedAt = at; payment.coins = coins;
        await kv2.set(CK_TOPUP_KEY, all);
      }
      if (acct) {
        const uow = bltUow(kv2);
        await bltPost(uow, user.id, "promo", coins * 100, at, { ref: "topup:" + payment.id, audit: { by: "system", reason: add ? "Added to bankroll" : "Opted in again" } });
        await uow.commit();
      }
      // "You started with" keeps the first choice when Coins are added; a linked balance already comes from the ledger.
      const startBankroll = add && acct && acct.linked ? me.settings.startBankroll : r23(me.settings.startBankroll + coins);
      const { coinBalance, ...plain } = me;
      await kv2.set(K.member(user.id), { ...plain, settings: { ...me.settings, startBankroll }, coinTopups: [...(me.coinTopups || []).slice(-99), { paymentId: payment.id, kind, coins, at }] });
      return json2(200, { ok: true, coins, sizing: sizingView(await memberOf(kv2, user, now)) });
    });
  });
}
function ckWhopHeader(req, name) {
  const headers = req.headers || {};
  const value = headers[name] || headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}
function ckVerifyWhopWebhook(raw, req) {
  const secret = String(process.env.WHOP_WEBHOOK_SECRET || "").trim();
  if (!secret) return false;
  const id = String(ckWhopHeader(req, "webhook-id") || "").trim();
  const ts = String(ckWhopHeader(req, "webhook-timestamp") || "").trim();
  const sigHeader = String(ckWhopHeader(req, "webhook-signature") || "").trim();
  if (!id || id.length > 200 || /[\s.]/.test(id) || !/^\d{9,12}$/.test(ts) || !sigHeader) return false;
  const tsSec = Number(ts);
  if (!Number.isFinite(tsSec) || Math.abs(Date.now() / 1000 - tsSec) > 300) return false;
  const expected = blaHmac("sha256", secret).update(id + "." + ts + "." + raw).digest("base64");
  const candidates = sigHeader.split(/\s+/).filter((part) => part.startsWith("v1,")).map((part) => part.slice(3).trim()).filter(Boolean);
  return candidates.some((got) => {
    try {
      const a = Buffer.from(got);
      const b = Buffer.from(expected);
      return a.length === b.length && timingSafeEqual(a, b);
    } catch {
      return false;
    }
  });
}
var CK_WHOP_REPLAY_KEY = "whop/webhook-replay-ids";
async function ckClaimWhopWebhookId(id, raw = "") {
  const msgId = String(id || "").trim();
  if (!msgId) return false;
  const claimKey = weeklyDraft()
    ? msgId
    : msgId + ":" + blaHash("sha256").update(String(raw || "")).digest("base64url").slice(0, 24);
  return blaLocked(CK_WHOP_REPLAY_KEY, async () => {
    const nowMs = Date.now();
    const cutoff = nowMs - 24 * 3600 * 1000;
    const prev = await kv().get(CK_WHOP_REPLAY_KEY);
    const seen = prev && typeof prev === "object" && !Array.isArray(prev) ? prev : {};
    if (Number.isFinite(seen[claimKey]) && seen[claimKey] >= cutoff) return false;
    const entries = Object.entries(seen).filter(([, t]) => Number.isFinite(t) && t >= cutoff);
    entries.push([claimKey, nowMs]);
    const trimmed = entries.length > 2000 ? entries.slice(-2000) : entries;
    await kv().set(CK_WHOP_REPLAY_KEY, Object.fromEntries(trimmed));
    return true;
  });
}
async function ckBindWeeklyWhopIdentity(whopUserId, email, source = "oauth") {
  const uid = String(whopUserId || "").trim();
  const normEmail = ckNormEmail(email);
  const emailKey = ckTrialEmailKey(normEmail);
  if (!/^user_[A-Za-z0-9]+$/.test(uid) || !normEmail || !emailKey) return { ok: false, reason: "invalid_input" };
  return blaLocked("weekly/identity-bind", async () => {
    const [byUser, byEmail] = await Promise.all([
      kv().get("weekly/user-bind/" + uid),
      kv().get("weekly/email-bind/" + emailKey)
    ]);
    const foundId = ckUsersByEmail.get(normEmail);
    const found = foundId ? ckUsers.get(foundId) : null;
    if (byUser?.emailKey && byUser.emailKey !== emailKey) return { ok: false, reason: "user_already_bound" };
    if (byEmail?.whopUserId && byEmail.whopUserId !== uid) return { ok: false, reason: "email_already_bound" };
    if (found?.whopUserId && found.whopUserId !== uid) return { ok: false, reason: "account_already_bound" };
    const verified = source === "oauth" || Boolean(byUser?.verified) || Boolean(byEmail?.verified);
    const rec = { whopUserId: uid, email: normEmail, emailKey, verified, source, at: Date.now() };
    await kv().set("weekly/user-bind/" + uid, rec);
    await kv().set("weekly/email-bind/" + emailKey, rec);
    if (found && source === "oauth" && found.whopUserId !== uid) {
      found.whopUserId = uid;
      await ckSaveUser(found);
    }
    return { ok: true, rec };
  });
}
async function ckWriteWeeklyProofKey(key, proof) {
  await blaLocked(key, async () => {
    const old = await kv().get(key);
    if (old && Number.isFinite(old.at) && old.at >= proof.at) return;
    await kv().set(key, proof);
  });
}
async function ckApplyWeeklyWhopReceipt(parsed, { allowApiLookup = true } = {}) {
  if (!parsed?.valid || !parsed.proof) return false;
  let email = parsed.email;
  const uid = parsed.whopUserId;
  if (uid && email) {
    const bound = await ckBindWeeklyWhopIdentity(uid, email, "webhook");
    if (!bound.ok) return false;
  } else if (uid && !email) {
    const existing = await kv().get("weekly/user-bind/" + uid);
    if (existing?.email) {
      email = existing.email;
    } else if (allowApiLookup && String(process.env.WHOP_API_KEY || "").trim()) {
      const apiUser = await ckWhopFetch("/users/" + encodeURIComponent(uid), { timeoutMs: 2500 });
      if (apiUser && apiUser.email && apiUser.email_verified !== false) {
        const candidate = ckNormEmail(apiUser.email);
        if (candidate) {
          const bound = await ckBindWeeklyWhopIdentity(uid, candidate, "api");
          if (bound.ok) email = candidate;
        }
      }
    }
  } else if (!uid && email) {
    const existingByEmail = await kv().get("weekly/email-bind/" + ckTrialEmailKey(email));
    if (existingByEmail?.whopUserId && parsed.proof.whopUserId && existingByEmail.whopUserId !== parsed.proof.whopUserId) return false;
  }
  if (uid) await ckWriteWeeklyProofKey("weekly/proof-user/" + uid, parsed.proof);
  if (email) await ckWriteWeeklyProofKey("weekly/proof/" + ckTrialEmailKey(email), parsed.proof);
  return true;
}
async function ckSyncWeeklyWhopFromApi(whopUserId, email) {
  if (!weeklyDraft()) return;
  const planId = String(process.env.CK_WEEKLY_PLAN_ID || "").trim();
  const key = String(process.env.WHOP_API_KEY || "").trim();
  const uid = String(whopUserId || "").trim();
  if (!planId || !key || !/^user_[A-Za-z0-9]+$/.test(uid)) return;
  const acct = String(process.env.CK_WEEKLY_ACCOUNT_ID || process.env.WHOP_ACCOUNT_ID || "").trim();
  const qs = new URLSearchParams({ user_id: uid, variant_id: planId, first: "20" });
  if (acct) qs.set("account_id", acct);
  const page = await ckWhopFetch("/memberships?" + qs.toString(), { timeoutMs: 2500 });
  const rows = Array.isArray(page && page.data) ? page.data : [];
  const parsedRows = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const envelope = {
      type: "membership.updated",
      timestamp: row.updated_at || row.created_at,
      ...(row.account?.id ? { account_id: row.account.id } : row.account_id ? { account_id: row.account_id } : row.company_id ? { company_id: row.company_id } : {}),
      data: row
    };
    const parsed = parseWeeklyWhopReceipt(envelope, {
      planId,
      accountId: process.env.CK_WEEKLY_ACCOUNT_ID,
      productId: process.env.CK_WEEKLY_PRODUCT_ID,
      normEmail: ckNormEmail
    });
    if (parsed.valid) parsedRows.push({ ...parsed, email: parsed.email || ckNormEmail(email) });
  }
  parsedRows.sort((a, b) => (a.proof.at || 0) - (b.proof.at || 0));
  for (const p of parsedRows) await ckApplyWeeklyWhopReceipt(p, { allowApiLookup: false });
}
function ckWhopEventEmail(data) {
  if (!data || typeof data !== "object") return "";
  return ckNormEmail(
    data.email || data.user_email || data.user && data.user.email || data.member && (data.member.email || data.member.user && data.member.user.email) || data.membership && data.membership.user && data.membership.user.email
  );
}
function ckWhopEventProductId(data) {
  if (!data || typeof data !== "object") return "";
  return String(data.product_id || data.product && data.product.id || data.membership && (data.membership.product_id || data.membership.product && data.membership.product.id) || "").trim();
}
function ckWhopEventPlanId(data) {
  return ckWhopPlanIdFromRow(data);
}
function ckWhopEventAllowed(data) {
  const productId = ckWhopEventProductId(data);
  const planId = ckWhopEventPlanId(data);
  const wantProduct = String(process.env.WHOP_PRODUCT_ID || "").trim() || CK_WHOP_PRODUCT_ID_DEFAULT;
  if (planId && ckWhopAllowedPlanIds().has(planId)) return true;
  if (planId && !ckWhopAllowedPlanIds().has(planId) && productId && productId !== wantProduct) return false;
  return !productId || productId === wantProduct;
}
function ckWhopEventActive(type, data) {
  const status = String(data && data.status || "").toLowerCase();
  if (/cancel|expired|invalid|deactivat/.test(String(type || "")) || ["canceled", "cancelled", "expired"].includes(status)) return false;
  if (/membership\.activated|payment\.succeeded|membership\.updated/.test(String(type || ""))) {
    return !status || CK_WHOP_ACTIVE_STATUSES.has(status) || status === "trialing";
  }
  return false;
}
async function ckHandleWhopWebhook(req, res) {
  const chunks = [];
  for await (const c2 of req) chunks.push(c2);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (req.method !== "POST") {
    res.writeHead(405, { "content-type": "application/json", ...SEC });
    res.end('{"error":"POST only"}');
    return;
  }
  if (!ckVerifyWhopWebhook(raw, req)) {
    res.writeHead(401, { "content-type": "application/json", ...SEC });
    res.end('{"error":"invalid webhook signature"}');
    return;
  }
  let event = null;
  try {
    event = JSON.parse(raw);
  } catch {
    res.writeHead(400, { "content-type": "application/json", ...SEC });
    res.end('{"error":"invalid json"}');
    return;
  }
  const webhookId = String(ckWhopHeader(req, "webhook-id") || "").trim();
  if (!(await ckClaimWhopWebhookId(webhookId, raw))) {
    res.writeHead(200, { "content-type": "application/json", ...SEC });
    res.end('{"ok":true,"duplicate":true}');
    return;
  }
  const data = event && event.data || {};
  const email = ckWhopEventEmail(data);
  const weeklyPlanId = weeklyDraft() ? String(process.env.CK_WEEKLY_PLAN_ID || "").trim() : "";
  const weeklyParsed = weeklyPlanId ? parseWeeklyWhopReceipt(event, {
    planId: weeklyPlanId,
    accountId: process.env.CK_WEEKLY_ACCOUNT_ID,
    productId: process.env.CK_WEEKLY_PRODUCT_ID,
    normEmail: ckNormEmail
  }) : null;
  if (weeklyParsed && weeklyParsed.matched) {
    // Only signed, schema-validated membership events for CK_WEEKLY_PLAN_ID. Conflicting or invalid weekly events fail closed here.
    if (weeklyParsed.valid) await ckApplyWeeklyWhopReceipt(weeklyParsed);
  } else if (ckTopupKindOfPlan(ckWhopEventPlanId(data))) {
    // Paid Coins are never a membership.
    await ckRecordTopupPayment(kv(), email, event.type, data);
  } else if (email && ckWhopEventAllowed(data)) {
    const about = /^membership/.test(String(event.type || "")) ? String(data.status || "").toLowerCase() : "";
    await ckRememberPaidEmail(email, ckWhopEventActive(event.type, data), { source: "webhook", type: event.type || "", planId: ckWhopEventPlanId(data), ...about ? { status: about } : {} });
    ckGameForget(email);
  }
  res.writeHead(200, { "content-type": "application/json", ...SEC });
  res.end('{"ok":true}');
}
function configFromEnv(env) {
  const origin = (env("SITE_ORIGIN") || "").replace(/\/+$/, "");
  return {
    origin,
    sessionSecret: env("SESSION_SECRET") || "",
    sessionTtlSec: Number(env("SESSION_TTL_SEC")) || DEFAULT_TTL,
    testMemberUser: (env("TEST_MEMBER_USER") || "").trim(),
    testMemberPasswordHash: (env("TEST_MEMBER_PASSWORD_HASH") || "").trim(),
    testMemberUser2: (env("TEST_MEMBER_USER_2") || "").trim(),
    testMemberPasswordHash2: (env("TEST_MEMBER_PASSWORD_HASH_2") || "").trim(),
    testMemberUser3: (env("TEST_MEMBER_USER_3") || "").trim(),
    testMemberPasswordHash3: (env("TEST_MEMBER_PASSWORD_HASH_3") || "").trim(),
    testCommunityUser: (env("TEST_COMMUNITY_USER") || "").trim(),
    testCommunityPasswordHash: (env("TEST_COMMUNITY_PASSWORD_HASH") || "").trim()
  };
}

// render/career-shim.ts
var c = loadSeed()?.career ?? { startDate: "2026-12-06", startBankroll: 100, bets: [] };
var career_shim_default = c;

// members API
// Career bets removed at Tiffany's request (7 Dec 2026): C003 should never have been listed.
var BLA_REMOVED_BETS = /* @__PURE__ */ new Set(["C003"]);
// Results Tiffany confirmed (7 Dec 2026, 21:16). C002 matches the ESPN final boxes (Kessler 11 REB, Wagner PR 44); its price was never captured,
// so its P&L stays blank until the odds are entered. C004: 1.92 at 1.50 = +0.96. Applied only while the seed still says PENDING.
var BLA_RESULT_OVERRIDES = { C002: { result: "WON" }, C004: { result: "WON", pnl: 0.96 } };
var BOT = { startDate: career_shim_default.startDate ?? "2026-12-06", startBankroll: career_shim_default.startBankroll ?? 100, bets: career_shim_default.bets.filter((b) => !BLA_REMOVED_BETS.has(b.id)).map((b) => { const o = BLA_RESULT_OVERRIDES[b.id]; return o && /^PENDING$/i.test(b.result ?? "") ? { ...b, ...o } : b; }).map((b) => ({ id: b.id, date: b.date, legs: b.legs, odds: b.odds, stake: b.stake, result: b.result, pnl: b.pnl, bookie: b.bookie })) };
var kv = () => {
  const s2 = getStore({ name: "black-label-members", consistency: "strong" });
  return {
    get: async (k) => await s2.get(k, { type: "json" }),
    set: async (k, v) => {
      await s2.setJSON(k, v);
    }
  };
};
var api_default = async (req, _ctx) => {
  const cfg = configFromEnv((k) => Netlify.env.get(k));
  const now = Math.floor(Date.now() / 1e3);
  const route = new URL(req.url).pathname.replace(/^\/(\.netlify\/functions\/api|api)\/?/, "").replace(/\/+$/, "");
  if (req.method === "OPTIONS" && (route === "court-kings/scorecard" || route === "playbook/nba" || route.startsWith("playbook/nba/"))) return ckGuestScorecardCorsPreflight(req);
  if (route === "playbook/nba" || route.startsWith("playbook/nba/")) {
    if (req.method !== "GET" && req.method !== "HEAD") return ckApplyGuestScorecardCors(req, deny(405, "GET only"));
    try {
      return ckApplyGuestScorecardCors(req, await handlePlaybookNba(req, kv(), new URL(req.url)));
    } catch {
      return ckApplyGuestScorecardCors(req, deny(500, "server_error"));
    }
  }
  const auth = await authRoute(req, route, cfg, fetch, now);
  if (auth) return auth;
  if (!sameOrigin(req, cfg)) return new Response(JSON.stringify({ error: "bad origin" }), { status: 403, headers: { "content-type": "application/json" } });
  let user = await userFrom(req, cfg, now);
  if (user?.roles?.includes("member") || user?.roles?.includes("admin")) {
    const sub = String(user.id).startsWith(CK_ACCOUNT_PREFIX) ? String(user.id).slice(CK_ACCOUNT_PREFIX.length) : String(user.id);
    const live = ckUsers.get(sub);
    // Same existing membership validation as auth/session and page gates.
    if (live && !await ckHasPaidMembership(live)) user = null;
  }
  return handle(req, {
    user,
    kv: kv(),
    bot: BOT,
    fetchJson: async (url) => {
      const r = await fetch(url, { headers: { accept: "application/json" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      if (!/json/.test(r.headers.get("content-type") || "")) throw new Error("not json");
      return r.json();
    }
  });
};

// render/server.ts
globalThis.Netlify = { env: { get: (k) => process.env[k] } };
var ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), process.env.SITE_DIR || "site");
var TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".mp4": "video/mp4", ".glb": "model/gltf-binary", ".vtt": "text/vtt; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8" };
var SEC = { "x-frame-options": "DENY", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" };
async function api(req, res) {
  if (!seedLoaded()) {
    res.writeHead(503, { "content-type": "application/json", "cache-control": "no-store" });
    res.end('{"error":"data_unavailable"}');
    return;
  }
  const chunks = [];
  for await (const c2 of req) chunks.push(c2);
  const proto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0];
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "localhost");
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== void 0) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
  const method = req.method || "GET";
  const r = new Request(`${proto}://${host}${req.url}`, { method, headers, body: method === "GET" || method === "HEAD" ? void 0 : Buffer.concat(chunks) });
  let out;
  try {
    out = await api_default(r, {});
  } catch {
    out = new Response('{"error":"server_error"}', { status: 500, headers: { "content-type": "application/json" } });
  }
  const h = {};
  out.headers.forEach((v, k) => {
    if (k !== "set-cookie") h[k] = v;
  });
  const sc = out.headers.getSetCookie();
  if (sc.length) h["set-cookie"] = sc;
  const shared = ckSharedAnswers.get(out);
  const rawBuf = shared ? shared.bytes : Buffer.from(await out.arrayBuffer());
  const ct = String(h["content-type"] || "");
  const accepts = String(req.headers["accept-encoding"] || "");
  const enc = /\bbr\b/i.test(accepts) ? "br" : /\bgzip\b/i.test(accepts) ? "gzip" : "";
  if (enc && !h["content-encoding"] && rawBuf.length > 1024 && /^(application\/json|text\/)/i.test(ct)) {
    const small = await (shared ? shared[enc] ??= squeeze(rawBuf, enc, 5) : squeeze(rawBuf, enc, enc === "br" ? 4 : 5));
    h["content-encoding"] = enc;
    h["vary"] = h["vary"] ? `${h["vary"]}, Accept-Encoding` : "Accept-Encoding";
    delete h["content-length"];
    res.writeHead(out.status, h);
    res.end(small);
    return;
  }
  res.writeHead(out.status, h);
  res.end(rawBuf);
}
function pageRequestHeaders(req) {
  return {
    get: (name) => {
      const key = String(name || "").toLowerCase();
      const value = req.headers[key];
      if (value == null) return null;
      return Array.isArray(value) ? value.join("; ") : String(value);
    }
  };
}
async function pageMemberAccess(req) {
  try {
    const cfg = configFromEnv((k) => process.env[k]);
    const user = await userFrom({ headers: pageRequestHeaders(req) }, cfg, Math.floor(Date.now() / 1000));
    if (!user || !Array.isArray(user.roles) || (!user.roles.includes("member") && !user.roles.includes("admin"))) {
      return { ok: false, reason: "signed-out" };
    }
    const sub = String(user.id || "").startsWith(CK_ACCOUNT_PREFIX) ? String(user.id).slice(CK_ACCOUNT_PREFIX.length) : String(user.id || "");
    const live = ckUsers.get(sub);
    const account = live || {
      id: sub,
      email: user.email,
      username: null,
      role: user.roles.includes("admin") ? "admin" : "member"
    };
    if (!await ckHasPaidMembership(account)) return { ok: false, reason: "membership" };
    return { ok: true, user, account };
  } catch {
    return { ok: false, reason: "signed-out" };
  }
}
async function signedInMember(req) {
  return (await pageMemberAccess(req)).ok;
}
// Pages a signed-out visitor may look at, read-only. An account without membership still goes to sign-in.
async function guestPageView(req) {
  const access = await pageMemberAccess(req);
  return access.ok ? "member" : access.reason === "membership" ? "locked" : "guest";
}
function dashboardDeniedLocation(access) {
  return access && access.reason === "membership" ? "/sign-in?reason=membership" : "/sign-in";
}
function redirectPublic(res, location) {
  res.writeHead(302, { location, "cache-control": "no-store", ...SEC });
  res.end();
}
function pageFetchRequest(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0];
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "localhost");
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== void 0) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
  return new Request(`${proto}://${host}${req.url}`, { method: req.method || "GET", headers });
}
async function writePageFetchResponse(res, out) {
  const h = { ...SEC };
  out.headers.forEach((v, k) => {
    if (k !== "set-cookie") h[k] = v;
  });
  const sc = out.headers.getSetCookie();
  if (sc.length) h["set-cookie"] = sc;
  res.writeHead(out.status, h);
  res.end(Buffer.from(await out.arrayBuffer()));
}
async function serveWhopOauthPage(req, res, kind) {
  const cfg = configFromEnv((k) => process.env[k]);
  const nowSec = Math.floor(Date.now() / 1000);
  const freq = pageFetchRequest(req);
  const out = kind === "callback" ? await handleWhopOAuthCallback(freq, cfg, nowSec) : await handleWhopOAuthStart(freq, cfg, nowSec);
  await writePageFetchResponse(res, out);
}
async function requireDashboardMember(req, res) {
  const access = await pageMemberAccess(req);
  if (!access.ok) {
    redirectPublic(res, dashboardDeniedLocation(access));
    return false;
  }
  return true;
}
async function accountShell(id,premium=false) {
  const html=(await siteSpeed.out("/index.html")).bytes.toString("utf8");
  return html.replace("<head>",()=>'<head><script src="/foundations/account-scope.js" data-checkout="'+String(ckWeeklyCheckoutReady())+'" data-premium="'+String(premium)+'" data-owner="'+encodeURIComponent(id)+'"></script>');
}
async function servePublicPage(req, res, head) {
  const u = new URL(req.url || "/", "http://x");
  const clean = (u.pathname.replace(/\/+$/, "") || "/");
  if (weeklyDraft()) {
    if (clean === "/") {
      if (await signedInMember(req)) return redirectPublic(res,"/dashboard"+u.search);
      const html=(await accountShell("guest"))
        .replace('class="ck-ground"', 'class="ck-ground ck-guest ck-public-page"')
        .replace('<div id="root"></div>', '<div id="root"><noscript><h1>COURT KINGZ NBA Player Props</h1><p>Explore public NBA statistics and settled King Props and Queen Alt results. Enable JavaScript for player breakdowns and filters.</p><a href="/nba/players">NBA player statistics</a> · <a href="/signup">Membership options</a> · <a href="/sign-in">Sign in</a></noscript></div>')
        .replace('<meta name="robots" content="noindex" />','<link rel="canonical" href="https://court-kingz.com/" /><meta property="og:url" content="https://court-kingz.com/" />')
        .replace(/<meta name="description" content="([^"]*)" \/>/, '$&<meta property="og:description" content="$1" />');
      res.writeHead(200,{...SEC,"content-type":"text/html; charset=utf-8","cache-control":"private, no-store","vary":"Cookie"});
      return res.end(head?undefined:html);
    }
    if (clean === "/signup") return serveStatic("/install.html",req,res,head);
    const marketing = ["/home","/home.html","/landing","/landing.html","/install","/install.html","/sign-up"].includes(clean);
    if (marketing || clean==="/props") {
      // Only static aliases are permanent. Session-dependent destinations stay temporary.
      res.writeHead(308,{location:(marketing?"/signup":"/")+u.search,"cache-control":"no-store",...SEC});
      return res.end();
    }
    if (/^\/membership\/checkout(?:\/|$)/.test(clean) && !["/membership/checkout/coins-again","/membership/checkout/coins-add"].includes(clean)) {
      const which = clean.slice("/membership/checkout".length).replace(/^\/+|\/+$/g, "");
      if (ckWeeklyCheckoutReady() && (which === "weekly" || which === "")) {
        return redirectPublic(res, ckWeeklyCheckoutUrl());
      }
      return redirectPublic(res,"/signup");
    }
  }
  if (clean === "/" || clean === "/home" || clean === "/landing" || clean === "/landing.html") {
    if (await signedInMember(req)) return redirectPublic(res, "/dashboard" + u.search);
    return serveStatic("/install.html", req, res, head);
  }
  if (clean === "/login") {
    if (await signedInMember(req)) return redirectPublic(res, "/dashboard");
    return redirectPublic(res, "/sign-in" + u.search);
  }
  if (clean === "/auth/whop" || clean === "/api/auth/whop") return serveWhopOauthPage(req, res, "start");
  if (clean === "/auth/callback" || clean === "/api/auth/whop/callback") return serveWhopOauthPage(req, res, "callback");
  if (/^\/membership\/checkout(?:\/|$)/.test(clean)&&!["/membership/checkout/coins-add","/membership/checkout/coins-again"].includes(clean)) {
    const which = clean.slice("/membership/checkout".length).replace(/^\/+|\/+$/g, "");
    if (which === "free-stats") return redirectPublic(res, "/signup");
    const planId = { trial: "trial-24h", "trial-24h": "trial-24h", "trial-30d": "trial-24h", free: "trial-24h", lifetime: "season", season: "season", monthly: "monthly" }[which] || "monthly";
    return redirectPublic(res, ckMembershipCheckoutUrl(planId));
  }
  if (clean === "/membership/checkout/coins-again" || clean === "/membership/checkout/coins-add") {
    const kind = clean.endsWith("add") ? "add" : "again";
    return redirectPublic(res, ckTopupOn(kind) ? "https://whop.com/checkout/" + encodeURIComponent(ckTopupPlanId(kind)) + "/" : "/settings");
  }
  if (clean === "/join") {
    if (await signedInMember(req)) return redirectPublic(res, "/dashboard");
    return serveStatic("/join.html", req, res, head);
  }
  if (clean === "/join/verify") {
    const cfg = configFromEnv((k) => process.env[k]);
    const result = await handleJoinMagic(pageFetchRequest(req), cfg, Math.floor(Date.now() / 1000));
    return writePageFetchResponse(res, result);
  }
  if (clean === "/sign-in" || clean === "/signup") {
    if (await signedInMember(req)) return redirectPublic(res, "/dashboard");
    return serveStatic(clean === "/sign-in" ? "/sign-in.html" : "/home.html", req, res, head);
  }
  if (clean === "/forgot-password") {
    if (await signedInMember(req)) return redirectPublic(res, "/dashboard");
    return serveStatic("/forgot-password.html", req, res, head);
  }
  if (clean === "/reset-password") {
    return serveStatic("/reset-password.html", req, res, head);
  }
  if (clean === "/get-the-app") {
    return serveStatic("/get-the-app.html", req, res, head);
  }
  if (clean === "/install" || clean === "/install.html") {
    return serveStatic("/install.html", req, res, head);
  }
  if (clean === "/install/qr.svg") {
    return serveStatic("/install-qr.svg", req, res, head);
  }
  const guidePages = {
    "/guide/follow-the-kings-props": "/guide/follow-the-kings-props.html",
    "/guide/do-your-own-research": "/guide/do-your-own-research.html",
    "/guide/short-on-time": "/guide/short-on-time.html",
    "/guide/copy-other-members": "/guide/copy-other-members.html",
    "/guide/ladder-challenge": "/guide/ladder-challenge.html",
  };
  if (guidePages[clean]) {
    return serveStatic(guidePages[clean], req, res, head);
  }
  if (clean === "/dashboard" || clean.startsWith("/dashboard/") || clean === "/index.html") {
    if (!(await requireDashboardMember(req, res))) return;
    return serveStatic("/index.html", req, res, head);
  }
  if (clean === "/app") {
    if (!(await requireDashboardMember(req, res))) return;
    return serveStatic("/index.html", req, res, head);
  }
  if (clean === "/props") {
    const view = await guestPageView(req);
    if (view === "guest") return serveStatic("/index.html", req, res, head);
    return redirectPublic(res, view === "member" ? "/dashboard#/?member=court-kings" : "/sign-in");
  }
  if (clean === "/challenge-center") {
    if ((await guestPageView(req)) === "locked") return serveStatic("/members-only.html", req, res, head);
    return serveStatic("/challenge-center.html", req, res, head);
  }
  if (clean === "/leaderboard") {
    if ((await guestPageView(req)) === "locked") return serveStatic("/members-only.html", req, res, head);
    return serveStatic("/leaderboard.html", req, res, head);
  }
  if (clean === "/bot") {
    if (!(await signedInMember(req))) return serveStatic("/members-only.html", req, res, head);
    return serveStatic("/bot.html", req, res, head);
  }
  if (clean === "/hub") {
    if (!(await signedInMember(req))) return serveStatic("/members-only.html", req, res, head);
    return serveStatic("/index.html", req, res, head);
  }
  if (clean === "/profile") {
    if (!(await signedInMember(req))) return redirectPublic(res, "/sign-in");
    return serveStatic("/profile.html", req, res, head);
  }
  if (clean === "/settings") {
    if (!(await signedInMember(req))) return redirectPublic(res, "/sign-in");
    return serveStatic("/settings.html", req, res, head);
  }
  if (clean === "/info") {
    if (!(await signedInMember(req))) return redirectPublic(res, "/sign-in");
    return serveStatic("/info.html", req, res, head);
  }
  if (clean === "/stats/free") return redirectPublic(res, "/signup");
  if (clean === "/sitemap.xml" || clean === "/stats/free" || clean === "/nba/players" || clean.startsWith("/nba/player/")) {
    if (await serveSeoPage(clean, req, res, head)) return;
  }
  return serveStatic(u.pathname, req, res, head);
}
// Public, crawlable NBA player pages + a sitemap that updates with the stats cache.
// Returns true when the response was sent; false lets the static file answer (sitemap fallback).
async function serveSeoPage(clean, req, res, head) {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  let stats = null;
  try {
    const { getPlayerStats } = await import("./site/court-kings/nba-stats-server.mjs");
    stats = await getPlayerStats(kv());
  } catch {
    stats = null;
  }
  const seo = await import("./seo-pages.mjs");
  const players = seo.eligiblePlayers(stats);
  const send = (status, ctype, body, cache) => {
    res.writeHead(status, { "content-type": ctype, "cache-control": cache, ...SEC });
    res.end(head ? undefined : body);
    return true;
  };
  if (clean === "/stats/free") {
    return send(players.length ? 200 : 503, "text/html; charset=utf-8", seo.renderFreeStatsPage(players, stats), players.length ? "public, max-age=600" : "no-store");
  }
  if (!players.length) {
    if (clean === "/sitemap.xml") return false;
    res.writeHead(503, { "content-type": "text/plain; charset=utf-8", "retry-after": "300", ...SEC });
    res.end(head ? undefined : "NBA stats are updating. Please try again shortly.");
    return true;
  }
  if (clean === "/sitemap.xml") return send(200, "application/xml; charset=utf-8", seo.renderSitemap(players, stats), "public, max-age=3600");
  if (clean === "/nba/players") return send(200, "text/html; charset=utf-8", seo.renderIndexPage(players, stats), "public, max-age=600");
  const id = seo.playerIdFromSlug(clean.slice("/nba/player/".length));
  const idx = players.findIndex((x) => x.id === id);
  if (idx < 0) return send(404, "text/html; charset=utf-8", "<!doctype html><title>Player not found</title><meta name=\"robots\" content=\"noindex\"><p>Player not found. <a href=\"/nba/players\">See all NBA player stats</a>.</p>", "public, max-age=300");
  const player = players[idx];
  const canonical = seo.playerPath(player);
  if (clean !== canonical) {
    res.writeHead(301, { location: canonical, "cache-control": "public, max-age=3600", ...SEC });
    res.end();
    return true;
  }
  const neighbours = [...players.slice(Math.max(0, idx - 4), idx), ...players.slice(idx + 1, idx + 5)];
  return send(200, "text/html; charset=utf-8", seo.renderPlayerPage(player, stats, neighbours), "public, max-age=600");
}
function ckPublicHoldCopy(html,kind){
  let out=html;
  if(kind==="home"){
    out=out.replace(/href="\/membership\/checkout\/monthly"\s+class="ck-cta-primary"\s+data-whop-checkout="monthly"/,'href="#membership" class="ck-cta-primary"')
      .replace("See monthly and yearly plans","See All Plans")
      .replace("Verified Whop checkout · Plan pricing, renewal &amp; cancellation terms confirmed at checkout.","30-day free trial with no card: sign up on the website. To keep your account, pay on Whop with the same email.");
    const cards=ckPublicHeldPlans().map(t=>`<article class="ck-plan-card" data-membership-plan="${t.id}"><div class="ck-plan-name">${t.name}</div><div class="ck-plan-price">${t.priceLabel}</div><p>${t.detail}</p><a class="ck-cta-primary" href="${t.checkoutPath}">${t.id==="trial-30d"?"Start free, no card":"Pay on Whop"}</a>${t.altPath?`<p class="ck-plan-alt"><a href="${t.altPath}">Prefer Whop? The free month there needs a card.</a></p>`:""}</article>`).join("");
    if(!out.includes('data-membership-plan-row')){
      out=out.replace('<section class="ck-features"', `<section class="ck-plans" id="membership" aria-labelledby="plans-heading"><h2 id="plans-heading">Choose a plan</h2><p>Start free on the website with email + password, no card. To keep your account later, pay on Whop with the same email.</p><div class="ck-plan-grid" data-membership-plan-row>${cards}</div></section><section class="ck-features"`);
    }
  }
  if(kind==="landing"){
    const cards=ckPublicHeldPlans().map(t=>`<article class="membership-plan-card glass-card rounded-3xl p-4 text-center" data-membership-plan="${t.id}"><div class="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">${t.name}</div><div class="text-2xl sm:text-3xl font-black text-gold-gradient mt-1">${t.priceLabel}</div><p class="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">${t.detail}</p><a class="membership-plan-cta" href="${t.checkoutPath}">${t.id==="trial-30d"?"Start free, no card":"Pay on Whop"}</a>${t.altPath?`<p class="text-[11px] text-slate-400 mt-2"><a href="${t.altPath}">Prefer Whop? The free month there needs a card.</a></p>`:""}</article>`).join("");
    out=out.replace(/(<div class="membership-plan-grid mt-4" data-membership-plan-row>)[\s\S]*?(?=\s*<div id="account")/,'<p role="status" class="text-sm text-slate-200 text-center">Start free on the website with email only, no password, no card. To keep your account later, pay on Whop with the same email.</p>$1'+cards+"</div>");
    // Admin asked public prompt and setup copy removed before new landing assets arrive.
    out=out.replace(/<section id="ai-bet-prep"[^>]*>[\s\S]*?<\/section>/g,"").replace(/<div class="ck-acc-prompt[^>]*data-testid="account-ai-prompt"[^>]*>[\s\S]*?<\/textarea>\s*<\/div>/g,"");
  }
  if (kind === "install") {
    if (weeklyDraft() && ckWeeklyCheckoutReady()) {
      return out.replace(
        /<button\b[^>]*\bdata-premium-checkout-pending\b[^>]*>[\s\S]*?<\/button>/,
        '<a href="/membership/checkout/weekly" class="ck-btn-primary" data-premium-checkout-cta data-testid="premium-checkout-cta">Start 7-Day Free Trial →</a>'
      );
    }
    return out;
  }
  if (weeklyDraft() && kind==="accounts") return out
    .replace(/<p class="ck-acc-checkout" data-acc-checkout hidden>[\s\S]*?<\/p>/,'<p class="ck-acc-checkout" data-acc-checkout hidden><a href="/join">Join free</a></p>')
    .replace("Paid membership includes:", "Premium features include:")
    .replace("Paid membership</p>", "Permanent free membership</p>")
    .replace(/<li class="ck-acc-benefit-picks">[\s\S]*?<\/ul>/,'<li class="ck-acc-benefit-picks">King Props</li><li>Queen Alt Lines</li></ul>')
    .replace("Pay via Whop with:", "Explore membership")
    .replace(/href="\/membership\/checkout\/monthly" data-whop-checkout="monthly">Apple Pay/,'href="/join">Join free')
    .replace(/href="\/membership\/checkout\/monthly" data-whop-checkout="monthly">Google Pay/,'href="/sign-in">Sign in')
    .replace(/href="\/membership\/checkout\/monthly" data-whop-checkout="monthly">Card/,'href="/signup">Details')
    .replace(/<p class="ck-acc-member-note">[^<]*<\/p>/, () => `<p class="ck-acc-member-note">Free membership includes regular Queen Signals. ${ckWeeklyCheckoutReady() ? "Weekly Premium unlocks King Props and Queen Alt Lines." : "Premium checkout is unavailable."} Play Coins have no cash value.</p>`);
  if (weeklyDraft() && kind==="public-shell") return out.replace(/<p class="ck-member-lock-offer">[\s\S]*?<a class="ck-member-lock-signin"/,'<p class="ck-member-lock-offer">Join free for regular Queen Signals, stats and results.</p><a class="ck-member-lock-cta" href="/signup">See membership</a><a class="ck-member-lock-signin"');
  if(kind==="public-shell")out=out.replace(/<p class="ck-member-lock-offer">[\s\S]*?<a class="ck-member-lock-signin"/,'<p class="ck-member-lock-offer">30 Day Free Ladder Trial: Free, one per member, no card or renewal. Monthly: Eligible new Whop customers pay US$2.99 for the first paid month, then US$9.99 / month until cancelled. Lifetime: US$99.99 once. Free month: sign up with email only, no password. To keep your account, pay on Whop with the same email.</p><a class="ck-member-lock-cta" href="/signup">See All Plans</a><a class="ck-member-lock-signin"');
  return out.replace(/data-whop-checkout="[^"]*"/g,"").replace(/Open monthly trial checkout/g,"Pay on Whop (monthly)").replace(/Open yearly season pass checkout/g,"Pay on Whop (lifetime)").replace(/Pay US\$9\.99\/mo/g,"Pay on Whop");
}
const ckHeldPages = { "/home.html": "home", "/landing.html": "landing", "/install.html": "install", "/public-shell.js": "public-shell", "/foundations/accounts.js": "accounts" };
const siteSpeed = createSiteSpeed({ root: ROOT, transform: Object.fromEntries(Object.entries(ckHeldPages).map(([address, kind]) => [address, (text) => ckPublicHoldCopy(text, kind)])), pages: {
  "/index.html": { soon: ["/court-kings/board.js"], inline: "/gemini/props-early.js", fonts: [["/fonts/CKMatchup.woff2", '1em "CK Matchup"'], ["/fonts/CKMatchupPlain.woff2", '1em "CK Matchup Plain"'], ["/fonts/barlow-condensed-latin-800-normal.woff2", '800 1em "CK Street"'], ["/assets/orbitron-latin-700-normal-4jsRXGGJ.woff2", '700 1em Orbitron']] },
  "/challenge-center.html": { inline: "/gemini/props-early.js", fonts: [["/fonts/CKMatchup.woff2"], ["/fonts/CKMatchupPlain.woff2"], ["/fonts/montserrat-latin-800-900.woff2"]] },
  "/leaderboard.html": { inline: "/gemini/props-early.js", fonts: [["/fonts/CKMatchupPlain.woff2"]] },
  "/sign-in.html": { fonts: [["/fonts/montserrat-latin-800-900.woff2"]] },
  } });
async function serveStatic(pathname, req, res, head) {
  let p = path.normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  if (blockLolnbaInternals(p) || /^(?:site-speed|court-kings\/(nba-stats-server|pipeline|scorecard-server|playbook-nba))\.mjs$/i.test(p.replace(/^\/+/, ""))) {
    res.writeHead(404, { "content-type": "text/plain", ...SEC });
    res.end("not found");
    return;
  }
  const memberRace = /^game(?:\/|$)/i.test(p.replace(/^\/+/, ""));
  if (memberRace) {
    // Identify the race protocol on the entry response, including a guest redirect.
    if (p === '/game/index.html') res.setHeader('X-CK-Race-Items', 'v2');
    const uid = await raceMember(req);
    if (!uid) {
      // Signed in but not paid (a free trial, a failed payment): say it is for paid members, rather than sending them round the sign-in page.
      const access = await pageMemberAccess(req);
      return access.ok ? serveStatic("/lolnba-members.html", req, res, head) : redirectPublic(res, "/sign-in");
    }
    if (await gameOnline.blocked(uid)) {
      res.writeHead(403, { ...SEC, "cache-control": "private, no-store" });
      res.end();
      return;
    }
    if (/^\/?game\/?$/i.test(p)) return redirectPublic(res, "/game/index.html");
  }
  const noIndexShell = /^(?:challenge-center|leaderboard)\.html$/i.test(p.replace(/^\/+/, ""));
  const guestNoIndex = noIndexShell && !(await signedInMember(req));
  const privateSource = /^(?:ladder-official\.mjs|ladder-auto-settle\.mjs)$/i.test(p.replace(/^\/+/, ""));
  if (privateSource && !(await signedInMember(req))) {
    res.writeHead(404, { "content-type": "text/plain", "cache-control": "no-store", ...SEC });
    return res.end(head ? undefined : "not found");
  }
  let file = path.join(ROOT, p);
  if (!file.startsWith(ROOT)) {
    res.writeHead(403);
    res.end();
    return;
  }
  let ok = false;
  try {
    ok = (await stat(file)).isFile();
  } catch {
    ok = false;
  }
  if (!ok) {
    if (path.extname(p)) {
      res.writeHead(404, { "content-type": "text/plain", ...SEC });
      res.end("not found");
      return;
    }
    if (!(await requireDashboardMember(req, res))) return;
    file = path.join(ROOT, "index.html");
  }
  if (weeklyDraft() && file === path.join(ROOT,"index.html")) {
    const access=await pageMemberAccess(req);
    const html=await accountShell(access.ok ? access.user.id : "guest",access.ok && await weeklyPremium(access.user,Date.now()));
    res.writeHead(200,{...SEC,"content-type":"text/html; charset=utf-8","cache-control":"private, no-store","vary":"Cookie","x-robots-tag":"noindex, follow"});
    return res.end(head?undefined:html);
  }
  const ext = path.extname(file).toLowerCase();
  const image = [".webp", ".png", ".jpg", ".jpeg", ".svg", ".woff2", ".woff", ".gif", ".ico"].includes(ext);
  const codeAsset = [".css", ".js", ".mjs"].includes(ext);
  const hasVersion = String(req?.url || "").includes("?v=");
  // Files whose name carries a fingerprint never change. Images/videos and versioned CSS/JS cache at the CDN edge;
  // unversioned CSS/JS cache briefly with stale-while-revalidate; HTML pages re-check each visit.
  let cache = memberRace || privateSource || noIndexShell ? "private, no-store" : p.startsWith("/assets/") || /\.[0-9a-f]{10,}\.[a-z0-9]+$/i.test(p) ? "public, max-age=31536000, immutable"
    : image || ext === ".mp4" ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
    : codeAsset ? (hasVersion ? "public, max-age=0, s-maxage=300, stale-while-revalidate=86400" : "public, max-age=0, s-maxage=60, stale-while-revalidate=86400")
    : "no-cache";
  const ctype = TYPES[ext] || "application/octet-stream";
  const address = "/" + path.relative(ROOT, file).split(path.sep).join("/"), sent = ext === ".mp4" ? null : await siteSpeed.out(address).catch((e) => { console.error("[speed]", address, e?.message); return null; });
  const info = sent || await stat(file);
  const etag = sent ? `W/"${sent.hash}"` : await ckFileTag(file, info);
  // An address with the file's own fingerprint never changes, so it is kept for good: by everybody, or in the game by that member's own browser.
  // During an update the other server can still be asked for the new address. What it has then is never kept.
  const named = sent && /[?&]h=([0-9a-f]{12})(?:&|$)/.exec(String(req?.url || ""))?.[1];
  if (named) cache = named !== sent.hash ? "private, no-store" : memberRace ? "private, max-age=31536000, immutable" : "public, max-age=31536000, immutable";
  const base = { "content-type": ctype, "cache-control": cache, etag, ...SEC, ...(memberRace ? {"x-robots-tag":"noindex, nofollow"} : guestNoIndex ? {"x-robots-tag":"noindex, follow"} : {}) };
  if (String(req?.headers?.["if-none-match"] || "").split(",").some((t) => t.trim() === etag)) {
    res.writeHead(304, base);
    res.end();
    return;
  }
  const compressible = [".html", ".js", ".mjs", ".css", ".json", ".svg", ".txt", ".xml", ".webmanifest"].includes(ext);
  const accepts = String(req?.headers?.["accept-encoding"] || "");
  const enc = /\bbr\b/i.test(accepts) ? "br" : /\bgzip\b/i.test(accepts) ? "gzip" : "";
  if (!head && enc && compressible && info.size > 1024) {
    const out = await (sent ? siteSpeed.packed(sent, enc) : ckPacked(file, etag, enc));
    res.writeHead(200, { ...base, "content-encoding": enc, "vary": "Accept-Encoding" });
    res.end(out);
    return;
  }
  // iPhones and iPads only play a video when the server can send it in pieces (byte ranges).
  if (ext === ".mp4") {
    base["accept-ranges"] = "bytes";
    const ifRange = req?.headers?.["if-range"];
    const m = !ifRange || ifRange === etag ? /^bytes=(\d*)-(\d*)$/.exec(String(req?.headers?.range || "").trim()) : null;
    if (m && (m[1] || m[2])) {
      const start = m[1] ? Number(m[1]) : Math.max(0, info.size - Number(m[2]));
      const end = m[1] && m[2] ? Math.min(Number(m[2]), info.size - 1) : info.size - 1;
      if (start >= info.size || start > end) {
        res.writeHead(416, { ...base, "content-range": `bytes */${info.size}` });
        res.end();
        return;
      }
      res.writeHead(206, { ...base, "content-range": `bytes ${start}-${end}/${info.size}`, "content-length": end - start + 1 });
      res.end(head ? void 0 : (await readFile(file)).subarray(start, end + 1));
      return;
    }
    base["content-length"] = info.size;
  }
  res.writeHead(200, base);
  res.end(head ? void 0 : sent ? sent.bytes ?? await readFile(sent.file) : await readFile(file));
}
// The tag is a fingerprint of the file's own bytes, so an update only re-downloads what really changed.
const ckFileTags = new Map();
function ckFileTag(file, info) {
  const stamp = info.size + ":" + info.mtimeMs, hit = ckFileTags.get(file);
  if (hit && hit.stamp === stamp) return hit.tag;
  const tag = readFile(file).then((raw) => `W/"${blaHash("sha256").update(raw).digest("hex").slice(0, 20)}"`);
  tag.catch(() => ckFileTags.delete(file));
  ckFileTags.set(file, { stamp, tag });
  return tag;
}
// Each file is squeezed once, then served from memory until it changes.
const ckPackedFiles = new Map();
function ckPacked(file, etag, enc) {
  const key = enc + ":" + file, hit = ckPackedFiles.get(key);
  if (hit && hit.etag === etag) return hit.body;
  const body = readFile(file).then((raw) => enc === "gzip" ? ckGzip(raw) : new Promise((ok, no) =>
    brotliCompress(raw, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 6, [zlibConstants.BROTLI_PARAM_SIZE_HINT]: raw.length } }, (e, out) => e ? no(e) : ok(out))));
  body.catch(() => ckPackedFiles.delete(key));
  if (ckPackedFiles.size > 600) ckPackedFiles.clear();
  ckPackedFiles.set(key, { etag, body });
  return body;
}
import { breathe, createSiteSpeed, hasList, lists, namedList, onlyNewTime, squeeze } from "./site/site-speed.mjs";
import { blockLolnbaInternals, createLolnbaRoute } from "./lolnba-route.mjs";
import { assignStarter, cleanPlayerDp, nextAvatar, topListPlayers } from "./site/member-starter-dp.mjs";
// ---- LOL NBA and its poker: paid members only (owner, 29 Dec 2026) ----
// "Paid" needs proof: a Whop membership on a paid plan whose status is active (monthly) or completed (lifetime). Anyone on a free
// trial, here or on Whop, or whose payment has failed, keeps what the rest of the site gives them but not the game. No proof, no entry.
var CK_GAME_PAID_STATUSES = new Set(["active", "completed"]), CK_GAME_OLD_FREE_PLAN_IDS = ["plan_D5sWx7m44aqTI"]; // the earlier store's free month
var CK_GAME_PAID_MS = 10 * 60 * 1000, CK_GAME_UNPAID_MS = 60 * 1000, CK_GAME_STALE_MS = 6 * 3600 * 1000;
var ckGameSeen = new Map(), ckGameRows = { at: 0, rows: null, busy: null };
function ckGamePaidRow(status, planId) {
  const free = [...CK_GAME_OLD_FREE_PLAN_IDS, ckMembershipPlans().find((plan) => plan.id === "trial-24h").planId];
  return CK_GAME_PAID_STATUSES.has(String(status || "").toLowerCase()) && ckWhopAllowedPlanIds().has(planId) && !free.includes(planId);
}
function ckGameForget(email) { ckGameSeen.delete(email); ckGameRows.at = 0; }
// Every membership Whop lists for our product and plans, or null when Whop could not be asked. Shared for a minute.
async function ckGameWhopRows() {
  if (ckGameRows.rows && Date.now() - ckGameRows.at < CK_GAME_UNPAID_MS) return ckGameRows.rows;
  return ckGameRows.busy ??= (async () => {
    const id = encodeURIComponent, account = id(String(process.env.WHOP_ACCOUNT_ID || "").trim() || CK_WHOP_ACCOUNT_ID_DEFAULT), product = id(String(process.env.WHOP_PRODUCT_ID || "").trim() || CK_WHOP_PRODUCT_ID_DEFAULT);
    const rows = new Map();
    for (const which of [`product_id=${product}`, ...[...ckWhopAllowedPlanIds()].map((plan) => `plan_id=${id(plan)}`)]) for (let page = 0, after = ""; page < 10; page++) {
      const got = await ckWhopFetch(`/memberships?${which}&account_id=${account}&first=100${after ? `&after=${id(after)}` : ""}`);
      if (!Array.isArray(got && got.data)) return null; // half a list is no proof either way
      for (const row of got.data) rows.set(row.id || JSON.stringify(row), row);
      if (!got.page_info || !got.page_info.has_next_page || !got.page_info.end_cursor) break; after = String(got.page_info.end_cursor);
    }
    ckGameRows.rows = [...rows.values()]; ckGameRows.at = Date.now(); return ckGameRows.rows;
  })().catch(() => null).finally(() => { ckGameRows.busy = null; });
}
async function ckGameWhopPaid(email, userId) {
  const rows = await ckGameWhopRows(); if (!rows) return null;
  const paying = rows.filter((row) => ckGamePaidRow(row.status, ckWhopPlanIdFromRow(row))), who = (row) => String(row.user_id || row.user && row.user.id || ""), mail = (row) => ckNormEmail(row.email || row.user && row.user.email || row.member && row.member.email);
  if (paying.some((row) => mail(row) === email || userId && who(row) === userId)) return true;
  for (const row of paying) if (!mail(row) && who(row)) { const user = await ckWhopFetch("/users/" + encodeURIComponent(who(row))); if (!user) return null; if (ckNormEmail(user.email) === email) return true; }
  return false;
}
async function ckPaidForGame(account) {
  // Owner and admin accounts only: not the demo readers, and the site's own membership switch does not open the game either.
  if (ckApprovedAccount(account) && !/^user_BLA/.test(account.id)) return true;
  if (ckMembershipLapsed(account) || ckTrialUnverified(account)) return false; // an email nobody has checked opens nothing, even a paid member's
  const email = ckNormEmail(account && account.email); if (!email) return false;
  if (ckTestPaidEmail(email)) return true;
  const seen = ckGameSeen.get(email), age = seen ? Date.now() - seen.at : Infinity;
  if (seen && age < (seen.paid ? CK_GAME_PAID_MS : CK_GAME_UNPAID_MS)) return seen.paid;
  const stored = ckPaidMemberMap()[email], told = await ckGameWhopPaid(email, stored && stored.userId);
  // Whop could not be asked: go by its last word on this membership, or by our own check in the last few hours.
  const paid = told ?? (stored && stored.active && stored.status ? ckGamePaidRow(stored.status, stored.planId) : !!(seen && seen.paid && age < CK_GAME_STALE_MS));
  if (ckGameSeen.size > 5000) ckGameSeen.clear();
  if (told !== null) ckGameSeen.set(email, { paid, at: Date.now() });
  return paid;
}
async function raceMember(req) {
  const access = await pageMemberAccess(req);
  if (!access.ok || !access.user.roles.includes("member")) return null;
  const uid = access.user.id;
  if ([TEST_MEMBER_SUB, TEST_MEMBER_SUB_2, TEST_MEMBER_SUB_3].some(id => uid === CK_ACCOUNT_PREFIX + id)) return null;
  if (weeklyDraft()) {
    if (!ckUsers.has(uid.slice(CK_ACCOUNT_PREFIX.length)) || ckTrialUnverified(access.account)) return null;
  } else if (!await ckPaidForGame(access.account)) return null;
  return uid;
}
// Can a race result be saved right now? This really saves something: the last save having worked says nothing about the next one.
// Every admission and every start gets a save that began after it was asked for. Those who ask while one is being written share the next.
let ckGameSaving = null, ckGameSaveNext = null;
async function ckGameSaveOnce() {
  // Straight to the saved copy: this is not news for anybody's open page.
  const key = "lolnba/save-check", row = { at: Date.now() };
  mem.set(key, row); blaWritten.set(key, row); blaDbQueue(key);
  if (!blaDbOn) return blaSaveNow() === true;
  await blaDbFlush();
  return !blaDbError;
}
async function ckGameCanSave() {
  if (!blaDiskOn) return false;
  if (ckGameSaving) return ckGameSaveNext ??= ckGameSaving.then(() => { ckGameSaveNext = null; return ckGameCanSave(); });
  // No answer in time is a no.
  ckGameSaving = Promise.race([ckGameSaveOnce().catch(() => false), new Promise((done) => setTimeout(done, 4000, false).unref())]).finally(() => { ckGameSaving = null; });
  return ckGameSaving;
}
const gameOnline = createLolnbaRoute({
  origin: () => configFromEnv(key => process.env[key]).origin,
  verifyMember: raceMember,
  async identify(uid, req) {
    const access = await pageMemberAccess(req);
    if (!access.ok || access.user.id !== uid) throw new Error("Sign in required");
    const who = await ckIdentity(kv(), uid);
    return { name: who.displayName || who.username || "Member", staff: !!ckUserIsAdmin(access.user, access.account) };
  },
  load: key => kv().get(key), save: (key,value) => kv().set(key,value), locked: blaLocked,
  // The normal KV writer is deferred. Confirm a whole heat once, before
  // emitting token receipts. Replays use the same per-member award ID.
  canSave: ckGameCanSave,
  async confirmAwards() {
    if (blaDbOn) {
      await blaDbFlush();
      if (blaDbError) throw Error("Game token transaction pending");
    } else if (!blaSaveNow()) throw Error("Game storage unavailable");
  },
  async award({ uid, raceId, tokens }) {
    if (weeklyDraft() && (!uid?.startsWith(CK_ACCOUNT_PREFIX) || !ckUsers.has(uid.slice(CK_ACCOUNT_PREFIX.length)))) throw Error("Member account required");
    if (!blaDiskOn) throw Error("Game storage unavailable");
    const T = await import("./game-tokens.mjs");
    const key = T.TOKEN_KEY(uid);
    await blaLocked(key, async () => {
      const row = await kv().get(key) || T.emptyTokens();
      const ids = row.raceAwards || [];
      if (ids.includes(raceId)) return;
      await kv().set(key, { ...row, tokens: row.tokens + tokens, raceAwards: [...ids.slice(-99), raceId] });
      ckTokenBoard = null;
    });
  },
});
// The ladder a member is in right now, for the shared court and its chat. Levels passed count from when they came into this ladder.
async function ckCourtSeat(uid, ladder) {
  const kv2 = kv();
  if (ladder === "own" || ladder === uid) {
    const run = await kv2.get(ckGameKey(uid));
    if (!run || run.finished) return null;
    const level = Math.max(1, Math.min(10, Number(run.level) || 1));
    return { room: uid, level, wins: Math.max(0, (Number(run.wins ?? level - 1) || 0) - (Number(run.baseWins) || 0)), owner: true, since: Date.parse(run.entryId) || 0 };
  }
  const f = (await ckFollows(kv2, uid)).find((x) => x.target === ladder);
  if (!f) return null;
  const c = await ckCompoundFollowCoins(kv2, f), wins = Number(c.wins) || 0, joined = Number(f.joinedAtLevel) || 1;
  if (c.lost || joined + wins > 10) return null;
  const run = ladder === "tiffany_ai" ? null : await kv2.get(ckGameKey(ladder));
  return { room: ladder, level: Math.max(1, joined + wins), wins: Math.max(0, wins - (Number(f.base?.wins) || 0)), owner: false, since: run && !run.finished ? Date.parse(run.entryId) || 0 : 0 };
}
let ladderCourtPresent = false;
try { ladderCourtPresent = blaStatSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "ladder-court.mjs")).isFile(); } catch {}
const ladderCourt = !ladderCourtPresent ? null : (await import("./ladder-court.mjs")).createLadderCourt({
  origin: () => configFromEnv(k => process.env[k]).origin,
  async verifyMember(req) { const access = await pageMemberAccess(req); return access.ok ? access.user.id : null; },
  async siteAdmin(req) { const access = await pageMemberAccess(req); return access.ok && ckUserIsAdmin(access.user, access.account); },
  seat: ckCourtSeat,
  async name(id) {
    if (id === "tiffany_ai") return "Tiffany AI";
    const who = await ckIdentity(kv(), id);
    return [who.displayName, who.username].find((x) => x && x !== "Member" && !/@/.test(x)) || "Member"; // never an email address
  },
  load: key => kv().get(key), save: (key, value) => kv().set(key, value), locked: blaLocked,
});
// Texas Hold'em in the race lobby, for game tokens only. It never reads or writes Play Coins.
let lobbyPokerPresent = false;
try { lobbyPokerPresent = blaStatSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "lobby-poker.mjs")).isFile(); } catch {}
const lobbyPoker = !lobbyPokerPresent ? null : (await import("./lobby-poker.mjs")).createPoker({
  origin: () => configFromEnv(k => process.env[k]).origin,
  async verifyMember(req) { const uid = await raceMember(req); return uid && !await gameOnline.blocked(uid) ? uid : null; },
  async name(id) {
    const who = await ckIdentity(kv(), id);
    return [who.displayName, who.username].find((x) => x && !/@/.test(x)) || "Member"; // never an email address
  },
  load: key => kv().get(key), save: (key, value) => kv().set(key, value), locked: blaLocked,
  tokenKey: (await import("./game-tokens.mjs")).TOKEN_KEY, raceClock: (await import("./lolnba-race.mjs")).raceClock,
});
const tvPairingModule = path.join(path.dirname(fileURLToPath(import.meta.url)), "tv-pairing-route.mjs");
let tvPairingModulePresent = false;
try { tvPairingModulePresent = blaStatSync(tvPairingModule).isFile(); } catch {}
// Default on so production works with CK_TV_PAIRING unset. Set CK_TV_PAIRING=0 to disable.
const tvPairingEnabled = process.env.CK_TV_PAIRING !== "0" && tvPairingModulePresent;
const tvPairing = tvPairingEnabled
  ? (await import("./tv-pairing-route.mjs")).createTvPairing({
      otherSocket: url => gameOnline.matches(url) || !!ladderCourt?.matches(url) || !!lobbyPoker?.matches(url),
      origin: () => configFromEnv(k => process.env[k]).origin,
      async verifyMember(req) { const access = await pageMemberAccess(req); return access.ok ? access.user.id : null; },
      async readList(id) { return (await kv().get(`court-kings/list:${id}`))?.items ?? []; },
      async loadPairings() { return (await kv().get("tv-pairing/rooms")) ?? []; },
      async savePairings(rooms) { await kv().set("tv-pairing/rooms", Array.isArray(rooms) ? rooms : []); },
    })
  : null;
var blaServer = http.createServer((req, res) => {
  const u = new URL(req.url || "/", "http://x");
  const done = (e) => {
    if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain" });
    res.end("error");
  };
  if (tvPairing?.matches(u.pathname)) {
    tvPairing.handle(req, res, u).catch(done);
    return;
  }
  if (u.pathname === "/tv-connect" || u.pathname === "/tv-pairing/connect.html") {
    if (!tvPairing) { res.writeHead(404, { "cache-control": "no-store" }); res.end(); return; }
    if (!["GET", "HEAD"].includes(req.method)) { res.writeHead(405); res.end(); return; }
    // Public entry shell only: every data/action endpoint uses the existing member gate.
    serveStatic("/tv-pairing/connect.html", req, res, req.method === "HEAD").catch(done);
    return;
  }
  if (gameOnline.matches(u.pathname) || blockLolnbaInternals(u.pathname)) {
    res.writeHead(404, { ...SEC, "cache-control": "no-store" }); res.end(); return;
  }
  if (u.pathname === "/api/live-version" || u.pathname === "/api/live-version/") {
    try { ckHandleLiveVersion(req, res); } catch (e) { done(e); }
    return;
  }
  if (u.pathname === "/api/live-events" || u.pathname === "/api/live-events/") {
    try { ckHandleLiveEvents(req, res); } catch (e) { done(e); }
    return;
  }
  if (u.pathname === "/api/whop/webhook" || u.pathname === "/api/whop/webhook/") {
    ckHandleWhopWebhook(req, res).catch(done);
    return;
  }
  // Render does not mount the old Netlify API path. Explicitly fail closed,
  // rather than fall through to the HTML sign-in/dashboard handler.
  let legacyApiPath=u.pathname;
  try { legacyApiPath=path.normalize(decodeURIComponent(legacyApiPath)); } catch {}
  if (/^\/\.netlify\/functions\/api(?:\/|$)/i.test(legacyApiPath)) {
    res.writeHead(404,{"content-type":"application/json","cache-control":"no-store",...SEC});
    res.end('{"error":"not_found"}');
    return;
  }
  if (u.pathname === "/api" || u.pathname.startsWith("/api/")) {
    api(req, res).catch(done);
    return;
  }
  if (/^\/admin/.test(u.pathname)) {
    res.writeHead(302, { location: "/" });
    res.end();
    return;
  }
  servePublicPage(req, res, req.method === "HEAD").catch(done);
});
tvPairing?.install(blaServer);
ladderCourt?.install(blaServer);
lobbyPoker?.install(blaServer);
gameOnline.install(blaServer);
async function blaBoot() {
  const url = process.env.DATABASE_URL;
  if (!url || !seed) return;
  for (let i = 1; i <= 5; i++) {
    try {
      await blaDbStart(url);
      blaDiskOn = true;
      for (const sig of ["SIGTERM", "SIGINT"]) process.once(sig, () => {
        blaDbFlush().finally(() => process.exit(0));
        setTimeout(() => process.exit(0), 4e3).unref();
      });
      return;
    } catch (e) {
      console.error(`members storage: database attempt ${i} failed:`, e && e.message);
      await new Promise((r) => setTimeout(r, 2e3 * i));
    }
  }
  console.error("members storage: DATABASE NOT REACHABLE, running from memory only");
}
blaBoot().then(async () => {
  ckHydrateUsersFromKv();
  ckHydrateSessionsFromKv();
  await ckRetireAccounts();
  // The outgoing copy of the site can still save for a moment during a deploy, so look once more after it has gone.
  if (process.env.CK_RETIRE_MODE === "delete") setTimeout(() => { void ckRetireAccounts().catch((e) => console.error("[accounts]", e?.message)); }, 180000).unref?.();
  await ckSeedTestAccounts(configFromEnv((k) => process.env[k]));
  await ckPurgeAccountsExceptOwner();
  if (seedLoaded()) await ckImportCardBatch(kv());
  if (process.env.BALLDONTLIE_API_KEY && process.env.NODE_ENV !== "test") {
    void import("./bdl-feed-probe.mjs")
      .then(({ probeBdl }) => probeBdl(process.env.BALLDONTLIE_API_KEY))
      .then(({ stats, shots }) => console.log("BALLDONTLIE feed check: stats=" + stats + " shots=" + shots))
      .catch(() => console.log("BALLDONTLIE feed check: unavailable"));
  }
  if (seedLoaded() && process.env.BALLDONTLIE_API_KEY && process.env.NODE_ENV !== "test") {
    void ckRunBdlPilot(kv(), process.env.BALLDONTLIE_API_KEY)
      .then(result => console.log("BALLDONTLIE AI Watching pilot: " + result))
      .catch(() => console.log("BALLDONTLIE AI Watching pilot: unavailable"));
    void ckRunBdlBatch(kv(), process.env.BALLDONTLIE_API_KEY)
      .then(result => console.log("BALLDONTLIE AI Watching batch: " + JSON.stringify(result)))
      .catch(() => console.log("BALLDONTLIE AI Watching batch: unavailable"));
  }
  if (seedLoaded() && process.env.NODE_ENV !== "test" && !process.env.BLA_BLT_NO_TIMER) {
    const warmCkSlate = () => getCkSlateService()
      .then(svc => svc.getExternalSlate(Date.now(), true))
      .then(() => { lists.changed(); ckBumpLive("props"); void keepVisitorSlate(); })
      .catch(() => {});
    // The visitors' list is always ready. Making it takes this server seconds, and the first visitor after a quiet spell had to wait for that.
    const keepVisitorSlate = () => handleGuestApi(null, "court-kings/slate", "GET", kv(), {}, new Date(), new URL("http://localhost/api/court-kings/slate")).catch(() => {});
    setInterval(keepVisitorSlate, 75_000).unref?.();
    const warmCkPlayerStats = () => import("./site/court-kings/nba-stats-server.mjs")
      .then(({ getPlayerStats }) => getPlayerStats(kv()))
      .catch(() => {});
    setTimeout(() => { void warmCkSlate(); void warmCkPlayerStats(); }, 1000).unref?.();
    let archiveRunning = false;
    const archiveRecentResults = async () => {
      if (archiveRunning) return;
      archiveRunning = true;
      try {
        const { archiveRecentGuestScorecards } = await import("./site/court-kings/scorecard-server.mjs");
        await archiveRecentGuestScorecards(kv());
      } catch (error) {
        console.error("[scorecard] could not archive settled results", error?.message);
      } finally {
        archiveRunning = false;
      }
    };
    setTimeout(archiveRecentResults, 5000).unref?.();
    setInterval(archiveRecentResults, 5 * 60 * 1000).unref?.();
    setInterval(warmCkSlate, 15 * 60 * 1000).unref?.();
    setInterval(() => { void ckKingTick().catch(() => {}); }, 90_000).unref?.();
    setInterval(warmCkPlayerStats, 60 * 60 * 1000).unref?.();
  }
  if (seedLoaded() && !process.env.BLA_LADDER_NO_TIMER && (process.env.BLA_LADDER_TIMER === "1" || process.env.NODE_ENV === "production")) {
    void ckOfficialLadderState(kv()).catch(() => {});
    setTimeout(() => { void ckLadderAutoSlipTick().then(() => ckBumpLive("ladder")).catch(() => {}); }, 2000).unref?.();
    setInterval(() => { void ckLadderAutoSlipTick().then(() => ckBumpLive("ladder")).catch(() => {}); }, 60 * 1000).unref?.();
  }
  blaServer.listen(Number(process.env.PORT) || 1e4, tvPairing && process.env.NODE_ENV === "test" ? "127.0.0.1" : "0.0.0.0", () => console.log("members server up, data seed " + (seedLoaded() ? "loaded" : "MISSING (api fails closed)") + (blaDiskOn ? ", permanent storage on" + (blaDbOn ? " (database)" : "") : "")));
  // Live only: the main pages and all they load are squeezed right after an update, before the first visitor needs them.
  if (process.env.RENDER) setTimeout(() => void siteSpeed.ready(["/index.html", "/landing.html", "/challenge-center.html", "/leaderboard.html", "/sign-in.html", "/home.html", "/settings.html", "/profile.html", "/bot.html", "/info.html"]), 1500);
  blaServer.on("close", ckCloseLiveClients);
});
