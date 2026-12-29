import { WebSocketServer } from 'ws';
import { siteRace } from './lolnba-race.mjs';
import { track } from './lolnba-heat.mjs';
import { createGameChat } from './lolnba-chat.mjs';

export const SOCKET = '/api/lolnba/socket';
export function blockLolnbaInternals(path) {
  return /^game\/(?:tests|tournament|guest-ui|online|guest|kingz-city|perf\.js)(?:\/|$)/i.test(path.replace(/^\/+/, ''));
}

export function createLolnbaRoute({ origin, verifyMember, identify, load, save, locked, award,
  confirmAwards = async () => {}, canSave = async () => true, race = siteRace, now = Date.now, checkEvery = 15000 }) {
  const peers = new Map(), grace = new Map(), pending = new Map();
  const chat = createGameChat({load,save,locked,now});
  const PAUSED = {t:'notice',join:true,error:'New races are paused while we fix saving. Please try again in a few minutes.'};
  // Checked again as each round is about to start, not only when somebody joins.
  race.startWhen?.(()=>canSave());
  const tell = (p, obj) => {
    if (p.ws.readyState === 1 && p.ws.bufferedAmount < 65536) p.ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
  };
  const room = p => {
    const s = race.view(p.uid);
    return p.hoops && !(s.state === 'racing' && s.phase === 'race')
      ? 'hoops' : s.state === 'racing' ? 'race' : 'lobby';
  };
  function drop(uid) {
    grace.delete(uid);
    race.leave(uid);
    const p = peers.get(uid);
    if (p) {
      peers.delete(uid);
      tell(p, {t:'blocked'});
      p.ws.close(4003,'Game access closed');
    }
  }
  async function check(p) {
    if (peers.get(p.uid) !== p) return false;
    if (await verifyMember(p.req) !== p.uid || await chat.blocked(p.uid)) {
      if (peers.get(p.uid) === p) drop(p.uid);
      return false;
    }
    return peers.get(p.uid) === p;
  }
  async function refresh(p, channel = room(p)) {
    if (p.staff) p.staff = (await identify(p.uid,p.req)).staff === true;
    const data = await chat.snapshot(p,channel);
    if (peers.get(p.uid) === p && room(p) === channel) tell(p,data);
  }
  function lobby(p) {
    const v = race.view(p.uid);
    tell(p,v);
    const channel = room(p);
    if (channel !== p.channel) {
      p.channel = channel;
      refresh(p,channel).catch(()=>p.ws.close(1011));
    }
    if (v.state !== 'racing' || !race.heat) p.round = null;
  }
  async function command(p,m) {
    if (!await check(p)) return;
    if (m.t === 'join') {
      if (await canSave() !== true) return tell(p,PAUSED);
      if (peers.get(p.uid) !== p) return;
      if (!race.join(p.uid,m.avatar,m.live===true)) return tell(p,{t:'notice',join:true,error:'That did not work. Please try again.'});
      p.hoops = false;
    } else if (m.t === 'leave') race.leave(p.uid);
    else if (m.t === 'hoops') p.hoops = m.open === true;
    else {
      const channel = room(p);
      if (channel !== m.room) return;
      // Only staff can moderate. Verify permissions again at the action.
      p.staff = (await identify(p.uid,p.req)).staff === true;
      if (peers.get(p.uid) !== p || room(p) !== channel) return;
      const res = await chat.handle(p,channel,m);
      if (res.blocked) drop(res.blocked);
      if (res.reply) tell(p,res.reply);
      if (res.changed || res.blocked) for (const q of peers.values())
        if (room(q) === channel || q.staff) refresh(q).catch(()=>q.ws.close(1011));
      return;
    }
    lobby(p);
  }
  function hear(p, raw, binary) {
    if (peers.get(p.uid) !== p || binary) return;
    const at = now();
    if (at - p.window >= 1000) { p.window = at; p.count = 0; }
    if (++p.count > 60) return p.ws.close(1008);
    let m;
    try { m=JSON.parse(String(raw)); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return tell(p,{t:'pong',c:Number(m.c)||0});
    if (m.t === 'input' || m.t === 'fire') return race.control(p.uid,m);
    if (!['join','leave','hoops','say','report','del','review','block'].includes(m.t)) return;
    if (p.jobs >= 12) return;
    p.jobs++;
    p.work = p.work.then(()=>command(p,m)).catch(()=>p.ws.close(1011)).finally(()=>p.jobs--);
  }

  async function upgrade(req, raw, head) {
    const reject = status => raw.end('HTTP/1.1 '+status+' Rejected\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    try {
      if (!origin() || req.headers.origin !== origin()) return reject(403);
      const uid = await verifyMember(req);
      if (!uid) return reject(401);
      if (await chat.blocked(uid)) return reject(403);
      const info = await identify(uid,req);
      if (peers.size >= 600) return reject(429);
      if (raw.destroyed) return;
      wss.handleUpgrade(req,raw,head,ws=>{
        const previous = peers.get(uid);
        const p = {uid,req,ws,name:info.name,staff:info.staff===true,work:Promise.resolve(),jobs:0,
          alive:true,window:now(),count:0,channel:null,round:null,hoops:false};
        peers.set(uid,p);
        grace.delete(uid);
        previous?.ws.close(4001,'Another tab connected');
        ws.on('error',()=>ws.terminate());
        ws.on('pong',()=>{ p.alive=true; });
        ws.on('message',(raw,binary)=>hear(p,raw,binary));
        ws.on('close',()=>{
          if (peers.get(uid) !== p) return;
          peers.delete(uid);
          if (race.clock.forMember(uid).state === 'racing') grace.set(uid,now()+10000);
          else race.leave(uid);
        });
        lobby(p);
      });
    } catch { if (!raw.destroyed) reject(403); }
  }
  // A successful in-memory write can still be waiting for a disk or DB
  // commit. Batch one flush per heat and keep retrying the same award IDs.
  function receipt({uid,...row}, delayed = false) {
    const p=peers.get(uid);
    if (!p || p.lastResult !== row.raceId) return;
    tell(p,{t:'result',...row,tokens:delayed ? null : row.tokens});
  }
  async function credit(key, job) {
    if (job.busy || now() < job.retry) return;
    job.busy = true;
    try {
      await Promise.all(job.rows.map(row=>award(row)));
      await confirmAwards();
      pending.delete(key);
      for (const row of job.rows) receipt(row);
    } catch {
      if (!job.retry) {
        for (const row of job.rows) receipt(row,true);
        console.error('Game token save deferred');
      }
      job.retry = now()+5000;
    } finally {
      job.busy = false;
    }
  }

  let lastView = 0, nextFrame = 0, full = false, previousRound = null, wss;
  function tick() {
    const at = now();
    for (const [uid, expiry] of grace) {
      if (at < expiry) continue;
      // Preserve completed places until settlement. If still offline in the
      // lounge, release the seat before the next level.
      if (race.heat?.seats.get(uid)?.sim.finished) continue;
      race.leave(uid);
      grace.delete(uid);
    }
    race.advance(at);
    for (const uid of race.refused?.() ?? []) {
      const p = peers.get(uid);
      if (p) { lobby(p); tell(p,PAUSED); }
    }
    const results = race.drain();
    for (const row of results) {
      const p = peers.get(row.uid);
      if (p) p.lastResult=row.raceId;
      if (!row.tokens) { receipt(row); continue; }
      if (!pending.has(row.raceId)) pending.set(row.raceId,{rows:[],retry:0});
      pending.get(row.raceId).rows.push(row);
    }
    for (const [key,job] of pending) void credit(key,job);
    if (results.length || at-lastView >= 1000 || previousRound !== race.heat) {
      lastView = at;
      if (previousRound !== race.heat) nextFrame = at;
      previousRound = race.heat;
      for (const p of peers.values()) lobby(p);
    }
    const h = race.heat;
    if (!h) return;
    // In a small field everybody hears about the others twice as often, and whoever was just bumped or hit by a rocket hears it at once.
    const small = h.racers.length <= 20, news = h.shaken?.() ?? [], shaken = new Set(small ? news : []), due = at >= nextFrame;
    if (!due && !shaken.size) return;
    if (due) {
      // A steady beat under timer jitter, skipping missed snapshots.
      const beat = small ? 50 : 100;
      nextFrame += (1 + Math.floor((at-nextFrame)/beat))*beat;
      full = beat === 100 || !full;
    }
    const field = Buffer.from(JSON.stringify({t:'field',raceId:race.id,...h.frame()}));
    for (const r of h.racers) {
      const p = peers.get(r.uid);
      if (!p || r.dnf || !due && (!shaken.has(r.uid) || p.round !== race.id)) continue;
      if (p.ws.bufferedAmount > 32768) continue;
      if (p.round !== race.id) {
        p.round = race.id;
        p.lastResult = null;
        p.hoops = false;
        tell(p,{ t:'start',raceId:race.id,seat:r.seat,seed:h.seed,track,
          roster:h.racers.map(x=>[x.seat,x.avatar]) });
      }
      // Both messages leave in one go: half the work for the server, and they arrive together.
      const line = p.ws._socket;
      line?.cork?.();
      if (p.ws.readyState===1) p.ws.send(field,{binary:false});
      if (due && full || shaken.has(r.uid)) tell(p,{t:'self',raceId:race.id,tick:h.tick,...h.self(r)});
      line?.uncork?.();
    }
  }

  function install(http) {
    if (wss) throw new Error('Race already installed');
    wss = new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false});
    const on = (req,raw,head) => {
      if (req.url === SOCKET) upgrade(req,raw,head);
      else if (http.listenerCount('upgrade')===1) raw.destroy();
    };
    http.on('upgrade',on);
    // 50 looks a second while a race is on or coming up. Members who only sit in the lobby need four, and with nobody here one is enough:
    // the race clock used a good part of what this server has, day and night, while nobody was playing.
    let updates=null, pace=0;
    const keepPace=()=>{
      const want = race.heat || race.resting !== true ? 20 : peers.size || grace.size || pending.size ? 250 : 1000;
      if (want === pace) return;
      pace = want; clearInterval(updates);
      updates = setInterval(()=>{ tick(); keepPace(); },pace); updates.unref();
    };
    keepPace();
    const auth=setInterval(()=>{
      for(const p of peers.values()) {
        if (!p.alive) { p.ws.terminate(); continue; }
        p.alive=false; p.ws.ping();
        check(p).catch(()=>p.ws.terminate());
      }
    },checkEvery);
    auth.unref();
    http.once('close',()=>{
      clearInterval(auth); clearInterval(updates);
      http.off('upgrade',on);
      for(const p of peers.values()) p.ws.terminate();
      wss.close();
    });
  }
  return { install, blocked:chat.blocked, matches:url=>url===SOCKET };
}
