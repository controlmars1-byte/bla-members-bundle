// A private copy of the LOL NBA race, for testing on real phones over the internet.
// It is a separate program with made-up racers and throw-away storage. It holds none of the real site's settings, so it cannot reach
// the members, the database, payments or anybody's email, and it refuses to start if it is ever given any of them.
// A tester opens the link and presses one button: there are no passwords to share.   Start: node qa/lolnba-test-host.mjs
import http from 'node:http';
import { randomBytes, scryptSync } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const env = process.env, random = (n = 24) => randomBytes(n).toString('base64url');
const given = Object.keys(env).filter((k) => env[k] && /^(DATABASE_URL|DATA_SEED|SESSION_SECRET|BALLDONTLIE_|WHOP_|RESEND_|SMTP_|SENDGRID_|GOOGLE_|GEMINI_|OPENAI_|VAPID_|ADMIN_|BLA_|CK_|TEST_)/.test(k));
if (given.length) { console.error('LOL NBA test copy: it must not be given settings from the real site: ' + given.join(', ')); process.exit(1); } // names only
const port = Number(env.PORT) || 10000, origin = (env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).replace(/\/+$/, ''), dir = mkdtempSync(join(tmpdir(), 'lolnba-test-')), file = join(dir, 'bla-members-kv.json');

// Eight made-up paid racers, each with 300 practice tokens so a poker hand can be played too. Their passwords live in this process only.
const racers = Array.from({ length: 8 }, (_, i) => ({ id: 'user_' + randomBytes(12).toString('hex'), name: `Test Racer ${i + 1}`, email: `racer-${i + 1}-${randomBytes(4).toString('hex')}@race.example.com`, password: random() }));
const hash = (password) => { const salt = randomBytes(16); return `scrypt$16384$8$1$${salt.toString('base64url')}$${scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('base64url')}`; };
writeFileSync(file, JSON.stringify({ v: 1, savedAt: new Date().toISOString(), kv: {
  'accounts/users': Object.fromEntries(racers.map((r) => [r.id, { id: r.id, email: r.email, username: '', displayName: r.name, passwordHash: hash(r.password), role: 'member', avatar: null }])),
  ...Object.fromEntries(racers.map((r) => ['ladder/tokens/ck:' + r.id, { tokens: 300, best: 0, used: {}, cards: [], run: { makes: 0, clean: 0, times: 1 }, game: 1, seat: '', shots: 0, blitz: null, open: false, allow: 60, at: 0 }])),
} }));
Object.assign(env, { NODE_ENV: 'qa', SITE_ORIGIN: origin, SESSION_SECRET: random(48), BLA_DATA_DIR: dir, DATA_SEED: gzipSync(JSON.stringify({ kv: {}, career: { bets: [] } })).toString('base64'),
  WHOP_TEST_PAID_EMAILS: racers.map((r) => r.email).join(','), CK_SIGNUP_CHALLENGE: 'off', BLA_BLT_NO_TIMER: '1', BLA_LADDER_NO_TIMER: '1', CK_TV_PAIRING: '0' });

const page = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>LOL NBA private test</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;color:#fff;background:linear-gradient(180deg,#2a1158,#0b0524)}main{max-width:380px;padding:28px;text-align:center}h1{font-size:30px;margin:0 0 6px}p{color:#d9d0ff;margin:0 0 20px}
button{width:100%;min-height:56px;border:0;border-radius:16px;font:800 18px system-ui;margin-top:12px;color:#2a0d00;background:linear-gradient(180deg,#ffc23d,#ff8a1f)}button.alt{background:#ffffff1f;color:#fff;font-size:15px}small{display:block;margin-top:18px;color:#b7a9ea}</style></head><body><main>
<h1>LOL NBA private test</h1><p>Open this link on each phone and press Start. Every phone gets its own racer.</p><form method="post" action="/test/start"><button>Start</button></form><form method="post" action="/test/trial"><button class="alt">Check: a free trial is refused</button></form>
<small>Made-up racers and tokens only. Nothing here touches the real site.</small></main></body></html>`;
// A small readout on the game page, so connection and frame rate are recorded without any tools on the phone.
// It also says at which step, and to which side, this phone showed its racer being bumped, and the step of its last flip from a turtle or a ball,
// to compare with the server's own list below.
const readout = `(()=>{let told=0;const el=document.createElement('div');el.style.cssText='position:fixed;left:50%;bottom:2px;transform:translateX(-50%);white-space:nowrap;z-index:9;padding:2px 7px;border-radius:8px;background:#000a;color:#fff;font:600 11px system-ui;pointer-events:none';document.body.append(el);let n=0,t=performance.now(),said=0,name='';
fetch('/api/session').then(r=>r.json()).then(s=>{name=s.name||s.displayName||s.user?.displayName||s.user?.name||''});const f=()=>{n++;requestAnimationFrame(f)};requestAnimationFrame(f);
setInterval(()=>{const now=performance.now(),fps=Math.round(n*1000/(now-t));n=0;t=now;const L=window.__LOLNBA?.state||{},r={name,fps,ping:+(document.querySelector('#queue')?.dataset.rtt??-1),picture:document.querySelector('#app')?.dataset.graphics,phase:L.phase,metres:Math.round(L.z||0),place:document.querySelector('#race-pos')?.textContent||'',screen:innerWidth+'x'+innerHeight,net:navigator.connection?.effectiveType||'',type:navigator.connection?.type||'',bumps:(L.bumps||[]).length,flip:L.hurtAt||''};if(r.bumps<told)told=0;
el.textContent=[name,fps+' fps',r.ping<0?'':r.ping+' ms',r.picture].filter(Boolean).join(' \\u00b7 ');if(now-said>5000&&!document.hidden){said=now;r.shown=(L.bumps||[]).slice(told).slice(-8).map(b=>b.n+(b.way>0?'L':'R')).join(' ');told=r.bumps;fetch('/test/report',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(r)}).catch(()=>{})}},1000)})()`;
const OPEN = /^\/(?:game|art|icons|fonts|gemini|logos|assets|theme)\/|^\/api\/(?:session|ladder\/tokens|live-version)\/?$|^\/[\w.-]+\.(?:css|js|woff2|png|webp|svg|ico)$/;
const say = (...x) => console.log('[test]', ...x), send = (res, status, headers, body = '') => { res.writeHead(status, { 'cache-control': 'no-store', ...headers }); res.end(body); };
let next = 0, trials = 0;
// Signs one made-up racer in through the real site code and hands the browser the same cookie a member would get.
async function enter(req, res, path, body) {
  const got = await fetch(`http://127.0.0.1:${port}/test/in${path}`, { method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-forwarded-proto': new URL(origin).protocol.slice(0, -1), 'x-test-inside': inside }, body: JSON.stringify(body) });
  const cookies = got.headers.getSetCookie(); say(body.displayName ?? racers.find((r) => r.email === body.login)?.name, 'signed in', got.status);
  send(res, cookies.length ? 303 : 502, cookies.length ? { location: '/game/index.html', 'set-cookie': cookies } : {}, cookies.length ? '' : 'Could not start. Please try again.');
}
const inside = random(), create = http.createServer.bind(http);
http.createServer = (listener) => create((req, res) => {
  const url = new URL(req.url || '/', 'http://x'), path = url.pathname; res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (path.startsWith('/test/in/') && req.headers['x-test-inside'] === inside) { req.url = path.slice(8); return listener(req, res); }
  if (req.method === 'POST' && path === '/test/start') { const r = racers[next++ % racers.length]; return void enter(req, res, '/api/auth/login', { login: r.email, password: r.password }).catch(() => send(res, 502, {}, 'Please try again.')); }
  if (req.method === 'POST' && path === '/test/trial') { const n = ++trials; return void enter(req, res, '/api/auth/signup', { email: `trial-${n}-${randomBytes(4).toString('hex')}@race.example.com`, displayName: `Free Trial ${n}`, password: random() }).catch(() => send(res, 502, {}, 'Please try again.')); }
  if (req.method === 'POST' && path === '/test/report') { let raw = ''; req.on('data', (d) => { if (raw.length < 2000) raw += d; }); return void req.on('end', () => { try { const r = JSON.parse(raw); say('phone', ['name', 'phase', 'metres', 'place', 'fps', 'ping', 'picture', 'screen', 'net', 'type', 'bumps', 'shown', 'flip'].map((k) => `${k}=${String(r[k] ?? '').replace(/[^\w .-]/g, '').slice(0, 64)}`).join(' ')); } catch { /* not a report */ } send(res, 204, {}); }); }
  if (path === '/test/readout.js') return send(res, 200, { 'content-type': 'text/javascript' }, readout);
  if (path === '/' || path === '/test') return send(res, 200, { 'content-type': 'text/html; charset=utf-8' }, page);
  if (['/dashboard', '/sign-in', '/signup'].includes(path)) return send(res, 302, { location: '/' });
  if (!OPEN.test(path)) return send(res, 404, { 'content-type': 'text/plain' }, 'Not part of this test');
  if (path === '/game/index.html') { // the same page members get, plus the readout
    delete req.headers['accept-encoding']; delete req.headers['if-none-match']; delete req.headers['if-modified-since'];
    const head = res.writeHead.bind(res), end = res.end.bind(res), parts = []; let status = 200, headers = {};
    res.writeHead = (s, h) => { status = s; headers = { ...h }; return res; }; res.write = (d) => { parts.push(Buffer.from(d)); return true; };
    res.end = (d) => { if (d) parts.push(Buffer.from(d)); let body = Buffer.concat(parts).toString('utf8'); if (body.includes('id="btn-race"')) body = body.replace('</body>', '<script src="/test/readout.js" defer></script></body>'); for (const k of Object.keys(headers)) if (/^(content-length|etag)$/i.test(k)) delete headers[k]; head(status, headers); return end(body); };
  }
  return listener(req, res);
});

// Who raced, where they came and what was saved, in the server log.
const { siteRace, raceClock } = await import('../lolnba-race.mjs'), who = (uid) => racers.find((r) => uid === 'ck:' + r.id)?.name ?? 'someone else', drain = siteRace.drain.bind(siteRace);
raceClock.onStart(({ uid, raceId }) => say('race', raceId.slice(0, 8), 'started for', who(uid), 'seat', siteRace.view(uid).seat));
siteRace.drain = () => { const rows = drain(); if (rows.length) { for (const r of rows) say('race', r.raceId.slice(0, 8), 'round', r.level, who(r.uid), 'place', r.place ?? 'none', 'time', r.time?.toFixed(2) ?? 'none', 'metres', r.metres, 'tokens', r.tokens, r.advanced ? 'through' : 'out');
  setTimeout(() => { try { const kv = JSON.parse(readFileSync(file, 'utf8')).kv; for (const r of rows) { const row = kv['ladder/tokens/' + r.uid]; say('saved', who(r.uid), 'tokens', row?.tokens ?? 0, 'awards for this race', (row?.raceAwards ?? []).filter((id) => id === r.raceId).length); } } catch { say('could not read the saved file'); } }, 3000); } return rows; };
// Every bump the server worked out: the step, and which way each racer was pushed on their screen. Then the rockets.
let heat = null, bumps = 0, rockets = 0, balls = 0, blasts = new Set();
setInterval(() => { const h = siteRace.heat; if (h !== heat) { heat = h; bumps = rockets = balls = 0; blasts = new Set(); } if (!h) return; const name = (seat) => who(h.racers.find((r) => r.seat === seat)?.uid);
  for (; bumps < h.bumps.length; bumps++) { const { n, seats, x } = h.bumps[bumps], left = x[0] > x[1] ? 0 : 1; say('bump', n, 'at', (n / 60).toFixed(2), 's:', name(seats[left]), 'to the left,', name(seats[1 - left]), 'to the right'); }
  for (; balls < h.ballHits.length; balls++) say('ball hit', name(h.ballHits[balls].seat), 'at step', h.ballHits[balls].n, 'which is', (h.ballHits[balls].n / 60).toFixed(2), 's');
  for (; rockets < h.rocketsOut.length; rockets++) say('rocket', rockets + 1, 'on the track at', (h.tick / 60).toFixed(1), 's, metre', h.rocketsOut[rockets].z);
  for (const r of h.racers) if (r.blastedAt && !blasts.has(r.seat + ':' + r.blastedAt)) { blasts.add(r.seat + ':' + r.blastedAt); say('rocket hit', who(r.uid), 'at', (r.blastedAt / 60).toFixed(1), 's, back to the start'); } }, 200).unref();
say(`${racers.length} made-up racers at ${origin}`);
await import('../server.mjs');
