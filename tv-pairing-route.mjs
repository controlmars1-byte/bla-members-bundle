import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';

const PREFIX = '/api/tv-pairing/';
const COOKIE = 'ck_tv_display';
const span = 30 * 60_000, inviteSpan = 3 * 60_000, pairedSpan = 90 * 24 * 3600_000;
const headers = {
  'cache-control': 'private, no-store', 'content-type': 'application/json; charset=utf-8',
  'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
};
const send = (res, status, body, more) => {
  res.writeHead(status, { ...headers, ...more });
  res.end(JSON.stringify(body));
};
const fail = (status, code) => { throw Object.assign(new Error(code), { status, code }); };
async function body(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) fail(415, 'JSON_REQUIRED');
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= 4096) chunks.push(chunk);
  }
  if (size > 4096) fail(413, 'TOO_LARGE');
  let data;
  try { data = JSON.parse(Buffer.concat(chunks)); } catch { fail(400, 'INVALID_BODY'); }
  if (!data || Array.isArray(data) || typeof data !== 'object') fail(400, 'INVALID_BODY');
  return data;
}
const reveal = value => typeof value === 'string' && /^[\p{L}\p{M}\p{N} .’'\-+&()]{1,80}$/u.test(value.trim()) ? value.trim() : '';
const marketNames = new Map(Object.entries({
  PTS:'Points', REB:'Rebounds', AST:'Assists', FG3M:'Made threes', FG2M:'Made twos',
  FG2A:'Two-point attempts', BLK:'Blocks', STL:'Steals', DD:'Double-double',
  PR:'Points + rebounds', PA:'Points + assists', RA:'Rebounds + assists', PRA:'Points + rebounds + assists',
}));
function cleanRow(row) {
  const player = reveal(row?.player);
  const market = marketNames.get(row?.tvMarket) || marketNames.get(String(row?.market ?? '').toUpperCase());
  const { line, side } = row || {};
  if (!player || !market || !['over', 'under'].includes(side) || !Number.isFinite(line) || line < 0 || line > 300) return null;
  return { player, market, line, side };
}
const opaque = () => randomBytes(32).toString('base64url');
const tvKey = req => (req.headers.cookie || '').split(';').map(x => x.trim())
  .find(x => /^ck_tv_display=[A-Za-z0-9_-]{43}$/.test(x))?.slice(COOKIE.length + 1);
const certCookie = (value, origin, maxAge = pairedSpan / 1000) => COOKIE + '=' + value + '; Path=' + PREFIX
  + '; HttpOnly; SameSite=Strict; Max-Age=' + (value ? maxAge : 0) + (origin.startsWith('https:') ? '; Secure' : '');
const defaultRemote = () => ({view:null,size:null,style:null,sleep:0,sound:false,stream:null,fullscreen:false,refresh:0,quickSlip:0,revision:0});
const publishable = r => ({ paired: r.stage === 'paired', pending: r.stage === 'pending', open:r.open, picks:r.picks, revision:r.revision, expiresAt:r.until, remote:r.remote||defaultRemote() });
function cleanRemote(input, current) {
  const next = {...(current||defaultRemote())};
  const cmd = typeof input?.cmd === 'string' ? input.cmd : '';
  const value = input?.value;
  if (cmd === 'view' && [1,2,3,4,5,6].includes(Number(value))) next.view = Number(value);
  else if (cmd === 'size' && ['s','m','l'].includes(value)) next.size = value;
  else if (cmd === 'style' && ['f','c','d'].includes(value)) next.style = value;
  else if (cmd === 'sleep' && [0,15,30,60].includes(Number(value))) next.sleep = Number(value);
  else if (cmd === 'sound') next.sound = value === true || value === 'on' || value === 1;
  else if (cmd === 'stream' && (value === 'lp' || value === 'prime' || value === 'kayo' || value === null || value === 'off')) next.stream = value === 'off' ? null : value;
  else if (cmd === 'fullscreen') next.fullscreen = value === true || value === 'on' || value === 1;
  else if (cmd === 'refresh') next.refresh = (Number(next.refresh)||0) + 1;
  else if (cmd === 'quickSlip') next.quickSlip = (Number(next.quickSlip)||0) + 1;
  else if (cmd === 'exit') next.exit = (Number(next.exit)||0) + 1;
  else fail(400, 'INVALID_REMOTE');
  next.revision = (Number(next.revision)||0) + 1;
  return next;
}
function validOrigin(value) {
  try {
    const u = new URL(value);
    return u.origin === value && (u.protocol === 'https:' || (u.protocol === 'http:' && /^(127[.]0[.]0[.]1|localhost)$/.test(u.hostname))) ? u : null;
  } catch { return null; }
}
function fitRequest(req, origin) {
  // SITE_ORIGIN is the only advertised site. Never derive QR/redirect origin from forwarded host.
  return !!validOrigin(origin) && req.headers.origin === origin;
}
function allowSocketError(ws) { ws.on('error', () => ws.terminate()); }
const tokenOk = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

export function createTvPairing({otherSocket=()=>false,verifyMember,readList,origin,now=Date.now,codegen=()=>String(randomInt(0,1e8)).padStart(8,'0'),loadPairings,savePairings}={}) {
  const rooms = new Map(), invites = new Map(), reservations = new Map(), phoneRooms = new Map(), rates = new Map();
  let socketServer, timer, restored = false, persistQueue = Promise.resolve();
  function snapshot() {
    return Array.from(rooms.values()).filter(r => r.stage === 'paired').map(r => ({
      tv:r.tv, owner:r.owner, phone:r.phone, until:r.until, open:r.open, picks:r.picks, revision:r.revision, stage:'paired', remote:r.remote||defaultRemote(),
    }));
  }
  function persist() {
    if (typeof savePairings !== 'function') return persistQueue;
    persistQueue = persistQueue.then(() => savePairings(snapshot())).catch(() => {});
    return persistQueue;
  }
  async function restore() {
    if (restored) return;
    restored = true;
    if (typeof loadPairings !== 'function') return;
    let rows = [];
    try { rows = await loadPairings(); } catch { rows = []; }
    if (!Array.isArray(rows)) return;
    const t = now();
    for (const row of rows) {
      if (!row || row.stage !== 'paired' || !tokenOk(row.tv) || !tokenOk(row.phone) || typeof row.owner !== 'string' || !row.owner) continue;
      if (!Number.isFinite(row.until) || row.until <= t || rooms.has(row.tv) || phoneRooms.has(row.phone)) continue;
      const r = {tv:row.tv, owner:row.owner, code:null, codeUntil:0, until:row.until, stage:'paired', phone:row.phone,
        sockets:new Set(), phoneSockets:new Set(), open:!!row.open, picks:Array.isArray(row.picks)?row.picks:[], revision:Number(row.revision)||0, remote:row.remote&&typeof row.remote==='object'?{...defaultRemote(),...row.remote}:defaultRemote()};
      rooms.set(r.tv, r); phoneRooms.set(r.phone, r);
    }
  }
  function release(r) {
    rooms.delete(r.tv); invites.delete(r.code);
    if (r.phone) phoneRooms.delete(r.phone);
    for (const peer of r.sockets) peer.close(4001, 'Pairing ended');
    for (const peer of r.phoneSockets || []) peer.close(4001, 'Pairing ended');
  }
  function scrub() {
    const t=now();
    let dropped = false;
    for (const r of rooms.values()) if (r.until<=t) { release(r); dropped = true; }
    for (const [code,expires] of reservations) if(expires<=t) reservations.delete(code);
    for (const [ip,value] of rates) if(value.until<=t) rates.delete(ip);
    if (dropped) persist();
  }
  function limit(req, kind, maximum) {
    // Prefer the real remote address; do not trust arbitrary forwarded fields.
    const k=kind+':'+(req.socket.remoteAddress||'unknown'), t=now();
    let row=rates.get(k);
    if(!row||row.until<=t){if(!row&&rates.size>=4096)fail(429,'RETRY_LATER');rates.set(k,row={until:t+60_000,count:0});}
    if(++row.count>maximum)fail(429,'RETRY_LATER');
  }
  function requireRoom(r, member, role) {
    if(!r || r.owner!==member || r.until<=now())fail(410,'PAIRING_ENDED');
    if(role==='phone' && r.stage!=='paired')fail(409,'AWAITING_TV_CONFIRMATION');
    return r;
  }
  function pairStatus(r) { return {stage:r.stage, open:r.open, revision:r.revision, expiresAt:r.until, remote:r.remote||defaultRemote()}; }
  function applyTvDisplay(r, input) {
    const next = {...(r.remote||defaultRemote())};
    let changed = false;
    if (['f','c','d'].includes(input?.style) && next.style !== input.style) { next.style = input.style; changed = true; }
    if ([1,2,3,4,5,6].includes(Number(input?.view)) && next.view !== Number(input.view)) { next.view = Number(input.view); changed = true; }
    if (['s','m','l'].includes(input?.size) && next.size !== input.size) { next.size = input.size; changed = true; }
    if (!changed) return false;
    next.revision = (Number(next.revision)||0) + 1;
    r.remote = next;
    return true;
  }
  async function broadcast(r){
    await Promise.allSettled(Array.from(r.sockets,async ws=>{
      if(ws.readyState!==1)return;
      if(await ws.memberCheck()!==r.owner){r.sockets.delete(ws);ws.close(4001,'Pairing ended');return;}
      if(rooms.get(r.tv)!==r||ws.readyState!==1)return;
      if(ws.bufferedAmount>65536){ws.terminate();return;}
      ws.send(JSON.stringify(publishable(r)), error=>{if(error)ws.terminate();});
    }));
    const phonePayload = JSON.stringify({...pairStatus(r), tvOnline:r.sockets.size>0, remote:r.remote||defaultRemote()});
    for (const ws of r.phoneSockets || []) {
      if (ws.readyState !== 1) continue;
      if (ws.bufferedAmount > 65536) { ws.terminate(); continue; }
      ws.send(phonePayload, error => { if (error) ws.terminate(); });
    }
  }
  async function handle(req,res,url) {
    try {
      const o=origin?.();
      if(req.method!=='POST')fail(405,'POST_REQUIRED');
      if(!fitRequest(req,o))fail(403,'BAD_ORIGIN');
      const member=await verifyMember(req);
      if(typeof member!=='string'||!member)fail(401,'MEMBER_SIGN_IN_REQUIRED');
      await restore();
      scrub();
      const action=url.pathname.slice(PREFIX.length), b=await body(req);
      if(action==='status') return send(res,200,{enabled:true});
      if(action==='start'){
        limit(req,'start',20);
        const old=rooms.get(tvKey(req));
        if(old&&old.owner===member){release(old);await persist();}
        if(rooms.size>=128)fail(503,'PREVIEW_CAPACITY');
        let code;
        for(let i=0;i<32;i++){const c=codegen();if(!reservations.has(c)){code=c;break;}}
        if(!code)fail(503,'PREVIEW_CAPACITY');
        const tv=opaque(),t=now(), r={tv,owner:member,code,codeUntil:t+inviteSpan,until:t+span,stage:'waiting',phone:null,
          sockets:new Set(),phoneSockets:new Set(),open:false,picks:[],revision:0,remote:defaultRemote()};
        reservations.set(code,t+span);invites.set(code,r);rooms.set(tv,r);
        const url=o+'/tv-connect#'+code;
        const qr=await QRCode.toDataURL(url,{errorCorrectionLevel:'M',margin:4,width:224});
        return send(res,201,{code,qr,connectUrl:o+'/tv-connect',expiresAt:r.codeUntil},{'set-cookie':certCookie(tv,o)});
      }
      if(action==='join'){
        limit(req,'join',20);
        if(typeof b.code!=='string'||!/^\d{8}$/.test(b.code))fail(400,'ENTER_TV_CODE');
        const r=invites.get(b.code);
        if(!r||r.owner!==member||r.codeUntil<=now()||r.stage!=='waiting')fail(410,'CODE_NOT_AVAILABLE');
        invites.delete(b.code);
        r.stage='paired';r.phone=opaque();r.until=now()+pairedSpan;r.codeUntil=0;r.remote=r.remote||defaultRemote();
        phoneRooms.set(r.phone,r);await persist();await broadcast(r);
        return send(res,200,{phone:r.phone,...pairStatus(r),remote:r.remote});
      }
      if(action==='tv-state'||action==='approve'||action==='end'||action==='tv-sync'){
        const r=requireRoom(rooms.get(tvKey(req)),member,'tv');
        if(action==='tv-state')return send(res,200,publishable(r), r.stage==='paired'?{'set-cookie':certCookie(r.tv,o)}:undefined);
        if(action==='end'){release(r);await persist();return send(res,200,{ended:true},{'set-cookie':certCookie('',o)});}
        if(action==='tv-sync'){
          if(r.stage!=='paired')fail(409,'AWAITING_TV_CONFIRMATION');
          if(applyTvDisplay(r,b)){await persist();await broadcast(r);}
          return send(res,200,publishable(r),{'set-cookie':certCookie(r.tv,o)});
        }
        if(r.stage==='paired')return send(res,200,pairStatus(r),{'set-cookie':certCookie(r.tv,o)});
        if(r.stage!=='pending'||r.codeUntil<=now())fail(410,'CODE_NOT_AVAILABLE');
        r.stage='paired';r.until=now()+pairedSpan;await persist();await broadcast(r);return send(res,200,pairStatus(r),{'set-cookie':certCookie(r.tv,o)});
      }
      if(!['list','send','phone-state','phone-end','remote'].includes(action))fail(404,'UNKNOWN_ACTION');
      const r=requireRoom(phoneRooms.get(tokenOk(b.phone)?b.phone:''),member,'tv');
      if(action==='phone-state') {
        if(r.stage!=='paired'&&r.codeUntil<=now())fail(410,'PAIRING_ENDED');
        return send(res,200,{...pairStatus(r),tvOnline:r.sockets.size>0,remote:r.remote||defaultRemote()});
      }
      if(action==='remote'){
        requireRoom(r,member,'phone');
        r.remote=cleanRemote(b,r.remote);await persist();await broadcast(r);
        return send(res,200,{...pairStatus(r),remote:r.remote,tvOnline:r.sockets.size>0});
      }
      if(action==='phone-end'){
        requireRoom(r,member,'phone');
        release(r);await persist();
        return send(res,200,{ended:true});
      }
      requireRoom(r,member,'phone');
      if(action==='list'){
        const saved=await readList(member);
        const rows=(Array.isArray(saved)?saved:[]).slice(0,40).flatMap(row=>{
          const item=cleanRow(row);return item&&typeof row.id==='string'&&row.id.length<=140?[{id:row.id,...item}]:[];
        });
        return send(res,200,{rows});
      }
      // Revalidate the exact selection against the member's current, existing read-only list.
      if(typeof b.open!=='boolean'||!Array.isArray(b.ids)||b.ids.length>8||
        b.ids.some(x=>typeof x!=='string'||x.length<1||x.length>140)||new Set(b.ids).size!==b.ids.length)fail(400,'INVALID_SELECTION');
      if(b.open&&!b.ids.length)fail(400,'SELECT_AT_LEAST_ONE');
      limit(req,'send',60);
      const saved=b.open?await readList(member):[];
      if(await verifyMember(req)!==member)fail(401,'MEMBER_SIGN_IN_REQUIRED');
      requireRoom(rooms.get(r.tv),member,'phone');
      if(!r.sockets.size)fail(409,'TV_OFFLINE');
      const rows=new Map((Array.isArray(saved)?saved:[]).slice(0,40).map(row=>[row.id,cleanRow(row)]));
      const picks=b.open?b.ids.map(id=>rows.get(id)):[];
      if(picks.some(p=>!p))fail(409,'SELECTION_CHANGED');
      if(r.open!==b.open||JSON.stringify(r.picks)!==JSON.stringify(picks)){
        r.open=b.open;r.picks=picks;r.revision++;await persist();await broadcast(r);
      }
      return send(res,200,pairStatus(r));
    } catch(error){
      if(!res.headersSent)send(res,error.status??500,{error:error.code??'PAIRING_UNAVAILABLE'});
    }
  }
  function install(server) {
    if(socketServer)return;
    socketServer=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
    const onUpgrade=async(req,raw,head)=>{
      const phoneUpgrade = req.url===PREFIX+'phone-socket';
      if(otherSocket(req.url))return; // another part of the site answers this one
      if(req.url!==PREFIX+'socket' && !phoneUpgrade){raw.destroy();return;}
      try {
        if(!fitRequest(req,origin?.()))fail(403,'BAD_ORIGIN');
        const member=await verifyMember(req);
        await restore();
        if(phoneUpgrade){
          if(typeof member!=='string'||!member)fail(401,'MEMBER_SIGN_IN_REQUIRED');
          if(raw.destroyed)return;
          socketServer.handleUpgrade(req,raw,head,ws=>{
            let room=null, authed=false;
            ws.tvAlive=true;ws.memberCheck=()=>verifyMember(req);
            ws.on('pong',()=>{ws.tvAlive=true;});
            ws.on('close',()=>{if(room)room.phoneSockets?.delete(ws);});
            allowSocketError(ws);
            ws.on('message',async data=>{
              if(authed){ws.close(1008,'Read-only remote');return;}
              try{
                const body=JSON.parse(String(data));
                const r=requireRoom(phoneRooms.get(tokenOk(body?.phone)?body.phone:''),member,'phone');
                if(!r.phoneSockets)r.phoneSockets=new Set();
                if(r.phoneSockets.size>=3){ws.close(1013,'Retry later');return;}
                room=r;authed=true;r.phoneSockets.add(ws);
                ws.send(JSON.stringify({...pairStatus(r), tvOnline:r.sockets.size>0, remote:r.remote||defaultRemote()}));
              }catch{ws.close(4001,'Pairing ended');}
            });
          });
          return;
        }
        const r=requireRoom(rooms.get(tvKey(req)),member,'tv');
        if(r.sockets.size>=3)fail(429,'RETRY_LATER');
        if(raw.destroyed)return;
        socketServer.handleUpgrade(req,raw,head,ws=>{
          r.sockets.add(ws);
          ws.tvAlive=true;ws.memberCheck=()=>verifyMember(req);
          ws.on('pong',()=>{ws.tvAlive=true;});
          ws.on('close',()=>r.sockets.delete(ws));allowSocketError(ws);
          ws.on('message',()=>ws.close(1008,'Read-only display'));
          ws.send(JSON.stringify(publishable(r)), error=>{if(error)ws.terminate();});
        });
      } catch(error){
        if(!raw.destroyed){const status=error?.status||403;raw.end('HTTP/1.1 '+status+' Rejected\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');}
      }
    };
    server.on('upgrade',onUpgrade);
    timer=setInterval(async()=>{
      scrub();
      for(const r of rooms.values())for(const peer of [...r.sockets, ...(r.phoneSockets||[])]){
        if(peer.readyState!==1)continue;
        if(!peer.tvAlive){peer.terminate();continue;}
        peer.tvAlive=false;peer.ping(undefined,error=>{if(error)peer.terminate();});
        try {if(await peer.memberCheck()!==r.owner){r.sockets.delete(peer);r.phoneSockets?.delete(peer);peer.close(4001,'Pairing ended');}}catch{peer.terminate();}
      }
    },15000);timer.unref();
    server.once('close',()=>{clearInterval(timer);server.off('upgrade',onUpgrade);for(const r of rooms.values()){for(const peer of r.sockets)peer.close(4001,'Pairing ended');r.sockets.clear();for(const peer of r.phoneSockets||[])peer.close(4001,'Pairing ended');r.phoneSockets?.clear();}socketServer.close();});
  }
  return {handle,install,matches:path=>path.startsWith(PREFIX)};
}
