import http from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const resultsPath = join(here, "data", "results.json");
const port = Number(process.env.PORT || 8787);
const maxPlayers = 8;
const courseLength = 1000;
const tickMs = 50;
const countdownMs = 8000;
const raceLimitMs = 75000;
const hazards = [
  { at:145, lane:-.48, width:.22, kind:"ball" },
  { at:290, lane:.48, width:.28, kind:"hoop" },
  { at:440, lane:-.05, width:.48, kind:"tiles" },
  { at:590, lane:.48, width:.25, kind:"spring" },
  { at:755, lane:-.42, width:.32, kind:"net" },
  { at:885, lane:.18, width:.24, kind:"ball" }
];
const allowedCharacters = new Set(["bloop","rimble","pogo","zippa","munch","bonk"]);
const players = new Map();
let phase = "lobby";
let countdownAt = null;
let raceStartedAt = null;
let lastCountdownValue = null;
let savedResults = null;

function safeSend(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}
function broadcast(payload) {
  const text = JSON.stringify(payload);
  for (const player of players.values()) {
    if (player.ws.readyState === WebSocket.OPEN) player.ws.send(text);
  }
}
function publicPlayer(player) {
  return {
    id:player.id, name:player.name, character:player.character,
    x:player.x, progress:Math.round(player.progress*10)/10,
    jumping:Date.now()<player.jumpUntil, finished:player.finished,
    finishTime:player.finishTime, connected:player.ws.readyState===WebSocket.OPEN
  };
}
function lobbySnapshot() {
  broadcast({type:"lobby",players:[...players.values()].map(publicPlayer),
    countdown:phase==="countdown" ? Math.max(0,Math.ceil((countdownAt+countdownMs-Date.now())/1000)) : null});
}
async function ensureResultsFile() {
  await mkdir(dirname(resultsPath),{recursive:true});
  try { await readFile(resultsPath,"utf8"); }
  catch { await writeFile(resultsPath,"[]\n","utf8"); }
}
async function saveResult(result) {
  await ensureResultsFile();
  let history=[];
  try {
    const parsed=JSON.parse(await readFile(resultsPath,"utf8"));
    if (Array.isArray(parsed)) history=parsed;
  } catch { history=[]; }
  history.push(result);
  const temporary=resultsPath+".tmp";
  await writeFile(temporary,JSON.stringify(history,null,2)+"\n","utf8");
  await rename(temporary,resultsPath);
}
function startRace() {
  if (phase!=="countdown" || players.size===0) return;
  phase="running";
  raceStartedAt=Date.now();
  for (const player of players.values()) {
    player.progress=0;player.x=0;player.finished=false;player.finishTime=null;
    player.jumpUntil=0;player.diveUntil=0;player.lastJump=false;player.lastDive=false;player.hitCooldown=0;
  }
  broadcast({type:"start",startedAt:raceStartedAt,players:[...players.values()].map(publicPlayer)});
}
async function finishRace() {
  if (phase!=="running") return;
  phase="results";
  const elapsed=Date.now()-raceStartedAt;
  const ordered=[...players.values()].sort((a,b)=>{
    if(a.finished&&b.finished)return a.finishTime-b.finishTime;
    if(a.finished)return -1;if(b.finished)return 1;
    return b.progress-a.progress;
  });
  const results=ordered.map((player,index)=>({
    position:index+1,name:player.name,character:player.character,
    time:player.finishTime,progress:Math.round(player.progress*10)/10,
    status:player.finished?"FINISHED":"DNF"
  }));
  const record={id:randomUUID(),createdAt:new Date().toISOString(),durationMs:elapsed,results};
  try { await saveResult(record); }
  catch(error) { console.error("Could not persist JSON results:",error.message); }
  savedResults=results;
  broadcast({type:"results",results,recordId:record.id});
}
function updatePlayer(player,dt) {
  if(player.finished || player.ws.readyState!==WebSocket.OPEN) return;
  const now=Date.now();
  const seconds=dt/1000;
  player.x=Math.max(-.82,Math.min(.82,player.x+player.input.x*1.7*seconds));
  player.progress+= (2.1+player.input.forward*3.7)*seconds*20;
  if(player.input.jump&&!player.lastJump&&now>=player.jumpUntil) player.jumpUntil=now+720;
  if(player.input.dive&&!player.lastDive&&now>=player.diveUntil) {
    player.diveUntil=now+520;
    player.progress+=9;
  }
  player.lastJump=player.input.jump;
  player.lastDive=player.input.dive;
  if(now<player.hitCooldown) return;
  for(const hazard of hazards) {
    if(Math.abs(player.progress-hazard.at)<8&&Math.abs(player.x-hazard.lane)<hazard.width) {
      if(now<player.jumpUntil || now<player.diveUntil) {
        if(hazard.kind==="spring") player.progress+=7;
      } else {
        player.progress=Math.max(0,player.progress-18);
        player.hitCooldown=now+850;
      }
    }
  }
  if(player.progress>=courseLength) {
    player.progress=courseLength;
    player.finished=true;
    player.finishTime=now-raceStartedAt;
  }
}
function handleMessage(ws,raw) {
  let message;
  try { message=JSON.parse(raw.toString()); }
  catch { safeSend(ws,{type:"error",message:"Invalid JSON message."});return; }
  const player=[...players.values()].find(item=>item.ws===ws);
  if(message.type==="join") {
    if(player) return;
    if(phase==="results") {
      for(const previous of players.values()) {
        if(previous.ws.readyState===WebSocket.OPEN) previous.ws.close(1000,"New prototype race lobby");
      }
      players.clear();phase="lobby";savedResults=null;countdownAt=null;lastCountdownValue=null;
    }
    if(phase==="running"||players.size>=maxPlayers) {
      safeSend(ws,{type:"error",message:players.size>=maxPlayers?"Lobby is full (8 players maximum).":"The race has already started."});
      ws.close();return;
    }
    const id=randomUUID();
    const character=allowedCharacters.has(message.character)?message.character:"bloop";
    const entry={id,name:"Player "+(players.size+1),character,ws,x:0,progress:0,input:{x:0,forward:0,jump:false,dive:false},jumpUntil:0,diveUntil:0,lastJump:false,lastDive:false,hitCooldown:0,finished:false,finishTime:null};
    players.set(id,entry);
    safeSend(ws,{type:"joined",id,players:players.size,maxPlayers});
    if(phase==="lobby") { phase="countdown";countdownAt=Date.now(); }
    lobbySnapshot();
    return;
  }
  if(!player) { safeSend(ws,{type:"error",message:"Join the lobby before sending input."});return; }
  if(message.type==="input"&&phase==="running") {
    const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
    player.input.x=Math.max(-1,Math.min(1,finite(message.x)));
    player.input.forward=Math.max(-1,Math.min(1,finite(message.forward)));
    player.input.jump=message.jump===true;
    player.input.dive=message.dive===true;
  }
}
const httpServer=http.createServer((req,res)=>{
  if(req.url==="/health") {
    res.writeHead(200,{"content-type":"application/json","cache-control":"no-store"});
    res.end(JSON.stringify({ok:true,phase,players:players.size,maxPlayers}));
    return;
  }
  res.writeHead(404,{"content-type":"text/plain"});res.end("Not found");
});
const wss=new WebSocketServer({server:httpServer,maxPayload:2048});
wss.on("connection",ws=>{
  ws.on("message",raw=>handleMessage(ws,raw));
  ws.on("error",error=>console.warn("WebSocket client error:",error.message));
  ws.on("close",()=>{
    const player=[...players.values()].find(item=>item.ws===ws);
    if(!player)return;
    players.delete(player.id);
    if(players.size===0&&phase!=="running") { phase="lobby";countdownAt=null; }
    if(phase==="running"&&[...players.values()].every(item=>item.finished||item.ws.readyState!==WebSocket.OPEN)) void finishRace();
    else lobbySnapshot();
  });
});
const timer=setInterval(()=>{
  const now=Date.now();
  if(phase==="countdown") {
    const seconds=Math.max(0,Math.ceil((countdownAt+countdownMs-now)/1000));
    if(seconds!==lastCountdownValue) {lastCountdownValue=seconds;broadcast({type:"countdown",seconds});}
    if(now>=countdownAt+countdownMs) {lastCountdownValue=null;startRace();}
  } else if(phase==="running") {
    for(const player of players.values()) updatePlayer(player,tickMs);
    const elapsed=now-raceStartedAt;
    broadcast({type:"state",elapsed,players:[...players.values()].map(publicPlayer)});
    if([...players.values()].every(player=>player.finished||player.ws.readyState!==WebSocket.OPEN)||elapsed>=raceLimitMs) void finishRace();
  }
},tickMs);
timer.unref();
await ensureResultsFile();
httpServer.listen(port,"0.0.0.0",()=>{
  console.log("LOLNBA prototype WebSocket server listening on port "+port);
  console.log("Health check: http://localhost:"+port+"/health");
  console.log("JSON results: "+resultsPath);
});
function shutdown() {
  clearInterval(timer);
  for(const player of players.values()) player.ws.close(1001,"Server shutting down");
  wss.close(()=>httpServer.close(()=>process.exit(0)));
}
process.on("SIGINT",shutdown);
process.on("SIGTERM",shutdown);
