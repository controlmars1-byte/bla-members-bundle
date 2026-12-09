// Loopback multiplayer pilot for the shared lolNBA simulation. All clocks,
// avatar locks, positions and finish results originate on the dev server.
import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import { CHARACTERS } from "../shared/characters.js";
import { COURSE, FINISH_Z, isSafeRespawnPoint, obstacleState } from "../shared/course.js";
import { PLAYER, SIM } from "../shared/constants.js";
import { makePlayerState, sanitiseInput, stepPlayer } from "../shared/sim.js";
import { TournamentError, TournamentLobbies } from "./rooms.js";
import { humanStandings } from "./race-ranking.js";
import { makeLeaderPickupRound, ROCKET_PICKUP_LIMIT } from "./leader-pickup.js";

import { makeRaceItems } from "./race-items.js";

export const PILOT_CAPACITY = 8;
export const PILOT_FINISH_Z = 104;
const ZERO = Object.freeze(sanitiseInput(null));
const names = new Map(CHARACTERS.map(c => [c.id, { id: c.id, name: c.name, colour: c.accent }]));
const allowedHazards = Object.freeze(["traveling-call", "free-throw-arms"]);
const deny = code => { throw new TournamentError(code); };
const SESSION_LIMIT = 64;
const RETAIN_MS = 300_000;
const MAX_CATCHUP_TICKS = 240;

export function createPilot({
  now = () => Math.floor(performance.now()),
  capacity = PILOT_CAPACITY,
  finishZ = PILOT_FINISH_Z,
  roundMs = 45_000,
  disconnectMs = 5_000,
  intermissionMs = 3_000,
  leaderPickups = true,
  raceItems = true,
  pickupLane = id => [-3.5, 3.5, 0][(id-1)%3],
} = {}) {
  if (!Number.isInteger(capacity) || capacity < 2 || capacity > PILOT_CAPACITY) deny("BAD_PILOT_CAP");
  if (!Number.isInteger(finishZ) || finishZ < 24 || finishZ > FINISH_Z ||
      (finishZ !== FINISH_Z && !isSafeRespawnPoint({ x: 0, z: finishZ }))) deny("BAD_PILOT_FINISH");
  if (!Number.isInteger(disconnectMs) || disconnectMs < 100 || !Number.isInteger(intermissionMs) || intermissionMs < 0) deny("BAD_PILOT_TIMING");

  // All trusted round operations in one synchronous step use one server
  // timestamp. A cutoff cannot slip between choosing a physics tick and
  // recording its result just because wall-clock time advanced in that loop.
  let frameTime;
  const lobbies = new TournamentLobbies({ now: () => frameTime ?? now(), capacity, maxQueued: 48,
    roundMs, voteMs: Math.min(10_000, roundMs), hazards: allowedHazards });
  const rooms = new Map();
  const sessions = new Map();
  const tokens = new Map();
  const displayedObstacles = COURSE.filter(o => o.z < finishZ && (o.type === "rolling-balls" || o.type === "rotating-hoops"));

  function touch(token) {
    const p = tokens.get(token);
    if (!p) deny("SESSION_REQUIRED");
    p.lastSeen = now();
    return p;
  }

  const safeCrateSites = [];
  for(let z=3;z<finishZ-3;z+=1.75) if(isSafeRespawnPoint({x:0,z}))safeCrateSites.push(z);
  const measuredCrates = leaderPickups ?
    Array.from({length:Math.min(ROCKET_PICKUP_LIMIT,safeCrateSites.length)},(_,i)=>{
      const id=i+1;
      const z=safeCrateSites[Math.floor((i+.5)*safeCrateSites.length/Math.min(ROCKET_PICKUP_LIMIT,safeCrateSites.length))];
      return {id,x:pickupLane(id),z};
    }) : [];
  const itemSites = raceItems ? safeCrateSites
    .filter(z => !measuredCrates.some(c => Math.abs(c.z-z)<.8))
    .filter((_, i) => i%4===0).map((z, i) => ({
      z, x: [-3,3,0][i%3], kind: i%2 ? "turtle" : "laser",
    })) : [];
  const racersIn = ctx => [...ctx.racers].map(([id,v])=>({id,...v}));
  function startRace(ctx) {
    const out = lobbies.startRound(ctx.roomId);
    ctx.round = out.round.number;
    ctx.tick = 0;
    const bench = target => {
      target.sim.falling = true;
      target.sim.grounded = false;
      target.sim.vy = 0;
    };
    ctx.leaderPickups = leaderPickups ? makeLeaderPickupRound({bench}) : null;
    ctx.arcadeItems = raceItems ? makeRaceItems({sites:itemSites,finishZ,bench,
      slow(target, until) {
        const v=ctx.racers.get(target.id);
        if(v) v.slowUntil=Math.max(v.slowUntil ?? 0,until);
      },
    }) : null;
    ctx.racers = new Map(out.roster.filter(m => m.role === "racer")
      .map(m => [m.id, { sim: makePlayerState(m.avatar), input: ZERO, dnf: false }]));
  }

  function raceTick(ctx, room, t) {
    const round = room.round;
    for (const [id, player] of ctx.racers) {
      if (player.sim.finished || player.dnf) continue;
      const member = sessions.get(id);
      if (!member || t - member.lastSeen >= disconnectMs) {
        player.dnf = true;
        if (t < round.endsAt) lobbies.recordDNF(room.id, round.number, id);
      }
    }
    const target = Math.min(ctx.tick + MAX_CATCHUP_TICKS, Math.floor((t - round.startedAt) * 60 / 1000));
    while (ctx.tick < target && t < round.endsAt) {
      const seconds = ctx.tick * SIM.dt;
      ctx.tick++;
      for (const [id, player] of ctx.racers) {
        const p = player.sim;
        if (p.finished || player.dnf) continue;
        const before=p.z;
        if (player.slowUntil > ctx.tick) p.vz = Math.min(p.vz, PLAYER.baseSpeed*.56);
        stepPlayer(p, player.input, seconds);
        if(p.falling) player.slowUntil=0;
        ctx.arcadeItems?.collect({id,...player},before,ctx.tick);
        if (ctx.leaderPickups && !p.finished && !p.falling && p.grounded) {
          for (const c of measuredCrates) {
            if (before<c.z && p.z>=c.z && Math.abs(p.x-c.x)<1.4) {
              ctx.leaderPickups.collect({id,...player},c.id);
            }
          }
        }
        if ((p.finished || p.z >= finishZ) && !p.falling) {
          p.z = finishZ;
          p.vx = 0;
          p.vz = 0;
          p.finished = true;
          p.finishTime = ctx.tick * SIM.dt;
          // Authoritative physics crossed the marker. We never accept a
          // position, finish, elapsed time, or timestamp from the browser.
          lobbies.recordVerifiedFinish(room.id, round.number, id, ctx.tick);
        }
      }
      ctx.arcadeItems?.advance(racersIn(ctx),ctx.tick);
      ctx.leaderPickups?.resolve(racersIn(ctx),ctx.tick);
      if ([...ctx.racers.values()].every(p => p.dnf || p.sim.finished)) break;
    }
    if (t >= round.endsAt || [...ctx.racers.values()].every(p => p.dnf || p.sim.finished)) {
      lobbies.closeRound(room.id, round.number);
      const after = lobbies.snapshot(room.id);
      if (after.phase === "between") ctx.continueAt = t + intermissionMs;
      else ctx.retireAt = t + RETAIN_MS;
    }
  }

  function advanceAt(t) {
    for (const p of sessions.values()) {
      if (p.queued && t - p.lastSeen >= disconnectMs) {
        lobbies.leaveQueue(p.id);
        p.queued = false;
      }
    }
    const queue = lobbies.queueStatus();
    if (queue.waiting >= 2 && t >= queue.nextLobbyEligibleAt) {
      const room = lobbies.openNextLobby();
      rooms.set(room.id, { roomId: room.id, racers: new Map(), tick: 0, round: 0 });
      for (const m of room.roster) {
        const p = sessions.get(m.id);
        p.viewRoom = room.id;
        p.queued = false;
      }
    }
    for (const [id, ctx] of rooms) {
      const room = lobbies.snapshot(id);
      if (room.phase === "lobby" && t >= room.lockAt) startRace(ctx);
      else if (room.phase === "between" && t >= ctx.continueAt) startRace(ctx);
      else if (room.phase === "race") raceTick(ctx, room, t);
      else if (room.phase === "complete" && t >= ctx.retireAt) {
        lobbies.retireCompletedRoom(id);
        rooms.delete(id);
        for (const p of sessions.values()) if (p.viewRoom === id) p.viewRoom = null;
      }
    }
    for (const p of sessions.values()) {
      if (!p.queued && !p.viewRoom && t - p.lastSeen >= RETAIN_MS) {
        sessions.delete(p.id);
        tokens.delete(p.token);
      }
    }
  }

  function advance() {
    frameTime = now();
    try { advanceAt(frameTime); }
    finally { frameTime = undefined; }
  }

  function queue(token) {
    advance();
    const p = touch(token);
    const result = lobbies.join(p.id);
    p.queued = result.state === "queued";
    if (result.state === "admitted") p.viewRoom = result.roomId;
    advance();
    return state(token);
  }

  function join(rawAlias) {
    advance();
    if (sessions.size >= SESSION_LIMIT) deny("PILOT_FULL");
    const alias = String(rawAlias ?? "").trim();
    if (!/^[A-Za-z0-9 _-]{1,18}$/.test(alias)) deny("BAD_ALIAS");
    const id = "p-" + randomBytes(6).toString("hex");
    const token = randomBytes(24).toString("base64url");
    const p = { id, token, alias, lastSeen: now(), lastSeq: 0, queued: false, viewRoom: null,
      inputWindow: -1, inputCount: 0, mutationWindow: -1, mutationCount: 0 };
    sessions.set(id, p);
    tokens.set(token, p);
    try { return { token, state: queue(token) }; }
    catch (e) {
      sessions.delete(id);
      tokens.delete(token);
      if (p.queued) lobbies.leaveQueue(id);
      throw e;
    }
  }

  function apply(token, action, raw = {}) {
    advance();
    const p = touch(token);
    if (action === "queue") return queue(token);
    const roomId = p.viewRoom;
    if (!roomId) deny("NOT_IN_ROOM");
    if (action !== "input") {
      const seconds = Math.floor(now() / 1000);
      if (p.mutationWindow !== seconds) { p.mutationWindow = seconds; p.mutationCount = 0; }
      if (++p.mutationCount > 15) deny("TOO_MANY_REQUESTS");
    }
    if (action === "avatar") {
      lobbies.selectAvatar(roomId, p.id, raw.avatar);
      return state(token);
    }
    if (action === "vote") {
      lobbies.voteForHazard(roomId, raw.round, p.id, raw.hazard);
      return state(token);
    }
    const room = lobbies.snapshot(roomId);
    const player = rooms.get(roomId)?.racers.get(p.id);
    if (room.phase !== "race" || room.round.number !== raw.round || !player || player.dnf || player.sim.finished) deny("NOT_RACING");
    if (action === "fire-item") {
      const ctx=rooms.get(roomId);
      return { fired: Boolean(ctx.arcadeItems?.fire({id:p.id,...player},racersIn(ctx),raw.kind,ctx.tick)) };
    }
    if (action === "fire-rocket") {
      const ctx=rooms.get(roomId);
      const fired=ctx.leaderPickups?.fire({id:p.id,...player},racersIn(ctx),ctx.tick);
      return { fired:Boolean(fired) };
    }
    if (action !== "input") deny("UNKNOWN_ACTION");
    if (!Number.isSafeInteger(raw.seq) || raw.seq <= p.lastSeq) deny("STALE_INPUT");
    const seconds = Math.floor(now() / 1000);
    if (p.inputWindow !== seconds) { p.inputWindow = seconds; p.inputCount = 0; }
    if (++p.inputCount > 40) deny("TOO_MANY_REQUESTS");
    p.lastSeq = raw.seq;
    player.input = sanitiseInput(raw);
    return { lastInputSeq: p.lastSeq };
  }

  function state(token) {
    advance();
    const p = touch(token);
    const t = now();
    const nextLobbyEligibleAt = lobbies.queueStatus().nextLobbyEligibleAt;
    const view = { serverNow: t, self: { id: p.id, queued: p.queued, lastInputSeq: p.lastSeq },
      rules: { capacity, finishZ }, avatars: [...names.values()], nextLobbyEligibleAt, room: null };
    if (!p.viewRoom) return view;
    const room = lobbies.snapshot(p.viewRoom);
    const ctx = rooms.get(room.id);
    const roster = room.roster.map(member => {
      const session = sessions.get(member.id);
      return { id: member.id, alias: session?.alias ?? "Racer", avatar: member.avatar, role: member.role,
        connected: !!session && t - session.lastSeen < disconnectMs };
    });
    const racers = [...ctx.racers].map(([id, v]) => ({ id, x: v.sim.x, y: v.sim.y, z: v.sim.z,
      finished: v.sim.finished, dnf: v.dnf }));
    const standings = humanStandings(roster.flatMap((m, seat) => {
      const v = ctx.racers.get(m.id);
      return v ? [{ ...m, seat, sim:v.sim, dnf:v.dnf }] : [];
    }));
    const hazards = displayedObstacles.flatMap(o => {
      const v = obstacleState(o, ctx.tick * SIM.dt);
      return (v.balls || v.hoops || []).map(h => ({ z: h.z, x: h.x, radius: h.radius, type: o.type }));
    });
    const items = room.phase === "race" ? ctx.arcadeItems?.visible(ctx.tick) : null;
    view.room = { id: room.id, phase: room.phase, lockAt: room.lockAt, roster, racers, hazards, standings,
      round: room.round ? { number: room.round.number, final: room.round.final, startedAt: room.round.startedAt,
        endsAt: room.round.endsAt, voteClosesAt: room.round.voteClosesAt } : null,
      crates:room.phase==="race"&&ctx.leaderPickups ? measuredCrates.filter(c=>ctx.leaderPickups.available(c.id)) : [],
      rockets:room.phase==="race" ? ctx.leaderPickups?.visible(racersIn(ctx),ctx.tick) ?? [] : [],
      hasRocket:room.phase==="race" && !!ctx.leaderPickups?.has(p.id),
      itemPads:items?.pads ?? [], turtles:items?.turtles ?? [],
      itemBeams:items?.beams ?? [],
      heldItem:items ? ctx.arcadeItems.held(p.id) : null,
      votes: allowedHazards,
      result: room.results.at(-1) ?? null,
    };
    return view;
  }

  return Object.freeze({ join, state, apply, advance });
}
