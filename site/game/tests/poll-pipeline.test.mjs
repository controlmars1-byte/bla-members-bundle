// BL-26 (Grok 4.7): staggered state polling, stale-reply dropping, timeouts
// and failure backoff in the hosted race client. Runs the real pilot-client
// source in a VM with a deterministic clock; no browser, server or network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const client = readFileSync(new URL("../tournament/pilot-client.js", import.meta.url), "utf8");
const slice = (from, to) => {
  const a = client.indexOf(from), b = client.indexOf(to, a);
  assert.ok(a >= 0 && b > a, "pilot-client anchor missing: " + from);
  return client.slice(a, b);
};
const requestSource = slice("async function request(", "\nfunction option(");
const pollSource = slice("const remainingPollDelay = ", 'el("join").addEventListener');

function harness({ rtt, fail = () => false, seed = 7, legacy = false }) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const timers = [];
  let now = 0, nextId = 1;
  const log = { starts: [], renders: [], inFlightMax: 0, inFlight: 0, failures: 0 };
  const ctx = {
    performance: { now: () => now },
    setTimeout: (cb, ms = 0) => { const id = nextId++; timers.push({ id, at: now + Math.max(0, ms), cb }); return id; },
    clearTimeout: id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); },
    Number, Math, Error, Promise, NaN,
    token: "t", stopped: false, reconnecting: false, state: null, tokenKey: "k",
    sessionStorage: { removeItem() {} }, report() {},
    el: () => ({ textContent: "", hidden: false }),
    render: view => log.renders.push({ at: now, id: view.id }),
  };
  let issued = 0;
  ctx.request = () => {
    const id = ++issued;
    log.starts.push(now);
    log.inFlight++; log.inFlightMax = Math.max(log.inFlightMax, log.inFlight);
    return new Promise((resolve, reject) => {
      ctx.setTimeout(() => {
        log.inFlight--;
        if (fail(id)) { log.failures++; reject(new Error("NETWORK_ERROR")); }
        else resolve({ id });
      }, rtt(rnd));
    });
  };
  const source = legacy ? pollSource.replace("failures === 0 && Number.isFinite(rtt)", "false && Number.isFinite(rtt)") : pollSource;
  assert.ok(!legacy || source !== pollSource);
  runInNewContext(source + "\nglobalThis.poll=poll;", ctx);
  return {
    ctx, log,
    async run(untilMs) {
      ctx.poll();
      while (timers.length) {
        timers.sort((a, b) => a.at - b.at || a.id - b.id);
        if (timers[0].at > untilMs) break;
        const t = timers.shift();
        now = t.at;
        t.cb();
        for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r));
      }
      return log;
    },
  };
}
const gaps = list => list.slice(1).map((t, i) => t - list[i]);
const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

test("low-latency polling is unchanged: one request in flight on the existing 75ms cadence", async () => {
  const log = await harness({ rtt: () => 30 }).run(3000);
  assert.equal(log.inFlightMax, 1);
  for (const g of gaps(log.starts)) assert.ok(Math.abs(g - 75) < 1e-9, g);
  assert.equal(log.renders.length, log.starts.length - (log.inFlight ? 1 : 0));
});

test("a 110ms ± 40ms link staggers a second request: replies land ~75ms apart, never faster than the old ceiling", async () => {
  const log = await harness({ rtt: r => 110 + (r() * 2 - 1) * 40 }).run(20000);
  assert.equal(log.inFlightMax, 2, "at most two state requests in flight");
  for (const g of gaps(log.starts)) assert.ok(g >= 75 - 1e-9, "start gap " + g);
  const rate = log.starts.length / 20;
  assert.ok(rate <= 1000 / 75 + .1, "request rate " + rate);
  const replyGap = median(gaps(log.renders.map(r => r.at)));
  assert.ok(replyGap < 95, "median rendered snapshot gap " + replyGap);
  // Legacy serialized polling on the same link: one reply per RTT+16ms.
  const old = await harness({ rtt: r => 110 + (r() * 2 - 1) * 40, legacy: true }).run(20000);
  assert.equal(old.inFlightMax, 1);
  assert.ok(median(gaps(old.renders.map(r => r.at))) > 120);
});

test("out-of-order replies never render an older poll over a newer one", async () => {
  const log = await harness({ rtt: r => r() < .5 ? 90 : 220 }).run(15000);
  const ids = log.renders.map(r => r.id);
  for (let i = 1; i < ids.length; i++) assert.ok(ids[i] > ids[i - 1], "rendered " + ids[i] + " after " + ids[i - 1]);
  assert.ok(log.renders.length < log.starts.length, "some late replies were dropped");
});

test("failures back off 75 → 2000ms instead of hammering the race server", async () => {
  const log = await harness({ rtt: () => 5, fail: () => true }).run(9000);
  assert.equal(log.inFlightMax, 1);
  const g = gaps(log.starts).map(x => Math.round(x));
  assert.deepEqual(g.slice(0, 6), [80, 155, 305, 605, 1205, 2005]);
  assert.ok(g.slice(6).every(x => x === 2005));
  assert.ok(log.starts.length < 12, "attempts in 9s: " + log.starts.length);
});

test("recovery after an outage returns to normal cadence", async () => {
  const log = await harness({ rtt: () => 30, fail: id => id >= 5 && id <= 8 }).run(8000);
  const tail = gaps(log.starts.slice(-10));
  for (const g of tail) assert.ok(Math.abs(g - 75) < 1e-9, g);
});

test("a stalled state request times out instead of freezing the poll loop", async () => {
  const ctx = { setTimeout, clearTimeout, AbortController, Error, token: "t", apiPrefix: "/x/" };
  ctx.fetch = (url, init) => new Promise((_, reject) => {
    init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
  });
  runInNewContext(requestSource + "\nglobalThis.request=request;", ctx);
  const started = Date.now();
  await assert.rejects(ctx.request("state", undefined, 40), /NETWORK_ERROR/);
  assert.ok(Date.now() - started < 1000);
  // Without a timeout (inputs and actions) the request is unchanged.
  let signal = "unset";
  ctx.fetch = async (url, init) => { signal = init.signal; return { ok: true, json: async () => ({ ok: 1 }) }; };
  assert.deepEqual(await ctx.request("input", { seq: 1 }), { ok: 1 });
  assert.equal(signal, undefined);
});
