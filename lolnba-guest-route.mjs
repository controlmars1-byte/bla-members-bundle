import { randomBytes, timingSafeEqual } from "node:crypto";
import { createPilot } from "./site/game/tournament/pilot.js";
import { TournamentError } from "./site/game/tournament/rooms.js";

export const GAME_GUEST = "/game/guest";
const PREFIX = GAME_GUEST + "/api/";
const COOKIE = "lolnba_guest_seat";
const SESSION = /^[A-Za-z0-9_-]{32}$/;
const ACTIONS = new Set(["avatar", "input", "queue", "fire-rocket", "fire-item"]);
const IDLE_MS = 60_000;
const SESSION_MS = 30 * 60_000;
const MAX_SESSIONS = 24;
const MAX_BODY = 2048;
const BASE_HEADERS = {
  "cache-control":"no-store", "x-content-type-options":"nosniff",
  "x-frame-options":"DENY", "cross-origin-resource-policy":"same-origin", "referrer-policy":"same-origin",
};
const fail = code => { throw new TournamentError(code); };
const statuses = {
  UNKNOWN_ROUTE:404, METHOD_NOT_ALLOWED:405, SESSION_REQUIRED:401, BAD_ORIGIN:403,
  BODY_TOO_LARGE:413, TOO_MANY_REQUESTS:429, QUEUE_FULL:503, PILOT_FULL:503, GAME_UNAVAILABLE:503,
  NOT_RACING:409, NOT_ROSTERED:403, ROSTER_LOCKED:409, STALE_INPUT:409, STALE_ROUND:409,
};
function json(res,status,data,extra={}) {
  res.writeHead(status,{...BASE_HEADERS,"content-type":"application/json; charset=utf-8",...extra});
  res.end(JSON.stringify(data));
}
function guestCookie(req) {
  const values = String(req.headers.cookie||"").split(";").map(p=>p.trim()).filter(p=>p.startsWith(COOKIE+"="));
  if (values.length !== 1) return null;
  const value=values[0].slice(COOKIE.length+1);
  return SESSION.test(value)?value:null;
}
const bearer = req => /^Bearer ([A-Za-z0-9_-]{32})$/.exec(req.headers.authorization||"")?.[1];
const matchesToken = (left,right) => typeof left==="string" && typeof right==="string"
  && SESSION.test(left) && SESSION.test(right) && timingSafeEqual(Buffer.from(left),Buffer.from(right));

async function body(req) {
  if (!/^application\/json(?:;.*)?$/i.test(req.headers["content-type"]||"")) fail("JSON_REQUIRED");
  const len=req.headers["content-length"];
  if (len&&(!/^\d+$/.test(len)||Number(len)>MAX_BODY)) fail("BODY_TOO_LARGE");
  let length=0;
  const chunks=[];
  for await(const part of req) {
    length+=part.length;
    if(length<=MAX_BODY)chunks.push(part);
  }
  if(length>MAX_BODY)fail("BODY_TOO_LARGE");
  try{
    const value=JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if(!value||typeof value!=="object"||Array.isArray(value))fail("BAD_BODY");
    return value;
  }catch{fail("BAD_BODY");}
}

// Separate transient casual service. It takes no identity, wallet, profile,
// result-service or member-pilot dependency. Restarts invalidate all seats.
export function createLolnbaGuestRoute({
  origin,readPage,now=Date.now,autoTick=true,
  makeRace=()=>createPilot({populationSettings:true,maxActiveRooms:1,keepCruiseAfterContact:true}),
}={}) {
  const seats=new Map();
  let race=null,ticker=null,serial=0,gateSec=0,gateCount=0,joinMinute=0,joinCount=0;
  function stop(){
    if(ticker!==null)clearInterval(ticker);
    ticker=null; race=null; seats.clear();
  }
  function sweep(stamp){
    for(const [id,s] of seats)if(stamp-s.touched>IDLE_MS||stamp-s.created>SESSION_MS)seats.delete(id);
    if(!seats.size&&race)stop();
  }
  function start(){
    if(!race){
      race=makeRace();
      if(autoTick){
        ticker=setInterval(()=>{
          try {sweep(now());race?.advance();}
          catch {stop();}
        },1000/60);
        ticker.unref();
      }
    }
    return race;
  }
  function limitAll(stamp){
    const window=Math.floor(stamp/1000);
    if(gateSec!==window){gateSec=window;gateCount=0;}
    if(++gateCount>700)fail("TOO_MANY_REQUESTS");
  }
  function limitNew(stamp){
    const window=Math.floor(stamp/60_000);
    if(joinMinute!==window){joinMinute=window;joinCount=0;}
    if(++joinCount>24)fail("TOO_MANY_REQUESTS");
  }
  function limitSeat(s,stamp){
    const window=Math.floor(stamp/1000);
    if(s.window!==window){s.window=window;s.count=0;}
    if(++s.count>55)fail("TOO_MANY_REQUESTS");
  }
  function handleError(res,e){
    if(res.destroyed||res.headersSent)return;
    if(e instanceof TournamentError)return json(res,statuses[e.code]||400,{error:e.code});
    return json(res,500,{error:"GAME_SERVER_ERROR"});
  }
  async function handle(req,res,url){
    try{
      const method=req.method||"GET";
      if(url.search)fail("UNKNOWN_ROUTE");
      if(url.pathname===GAME_GUEST){
        if(method!=="GET"&&method!=="HEAD")fail("METHOD_NOT_ALLOWED");
        const content=await readPage();
        res.writeHead(200,{...BASE_HEADERS,"content-type":"text/html; charset=utf-8"});
        return res.end(method==="HEAD"?undefined:content);
      }
      if(!url.pathname.startsWith(PREFIX))fail("UNKNOWN_ROUTE");
      const route=url.pathname.slice(PREFIX.length);
      if(route!=="join"&&route!=="state"&&!ACTIONS.has(route))fail("UNKNOWN_ROUTE");
      if(method!==(route==="state"?"GET":"POST"))fail("METHOD_NOT_ALLOWED");
      const expected=origin?.(), requestOrigin=req.headers.origin;
      if(!expected)fail("GAME_UNAVAILABLE");
      if(req.headers["sec-fetch-site"]==="cross-site"||((method==="POST"||requestOrigin)&&requestOrigin!==expected))fail("BAD_ORIGIN");
      const stamp=now();
      limitAll(stamp);
      sweep(stamp);
      const cookie=guestCookie(req);
      if(route==="join"){
        await body(req);
        // Recheck after parsing; retries using the same seat cannot race a join.
        const binding=seats.get(cookie);
        if(binding){
          limitSeat(binding,stamp);
          try{
            const state=race.state(binding.token);
            binding.touched=stamp;
            return json(res,201,{token:binding.token,state});
          }catch(e){if(e?.code!=="SESSION_REQUIRED")throw e;seats.delete(cookie);}
        }
        if(seats.size>=MAX_SESSIONS)fail("PILOT_FULL");
        limitNew(stamp);
        const next=randomBytes(24).toString("base64url");
        const name="Guest "+String(++serial%10000).padStart(2,"0");
        // Guest clients cannot set aliases, host population, rank, or mode.
        const joined=start().join(name);
        seats.set(next,{token:joined.token,created:stamp,touched:stamp,window:0,count:0});
        return json(res,201,joined,{"set-cookie":COOKIE+"="+next+"; Path="+PREFIX+"; Max-Age="+(SESSION_MS/1000)+"; HttpOnly; Secure; SameSite=Strict"});
      }
      const binding=seats.get(cookie);
      if(!binding||!matchesToken(binding.token,bearer(req)))fail("SESSION_REQUIRED");
      limitSeat(binding,stamp);
      const payload=route==="state"?null:await body(req);
      if(seats.get(cookie)!==binding)fail("SESSION_REQUIRED");
      binding.touched=stamp;
      return json(res,200,route==="state"?race.state(binding.token):race.apply(binding.token,route,payload));
    }catch(e){return handleError(res,e);}
  }
  return {matches:path=>path===GAME_GUEST||path.startsWith(PREFIX),handle,close:stop};
}
