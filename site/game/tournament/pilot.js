// Loopback multiplayer pilot for the shared lolNBA simulation. All clocks,
// avatar locks, positions and finish results originate on the dev server.
import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import { CHARACTERS } from "../shared/characters.js";
import { COURSE, DISTRICT_LENGTH, DISTRICT_NAMES, FINISH_Z, isSafeRespawnPoint, obstacleState } from "../shared/course.js";
import { PLAYER, SIM } from "../shared/constants.js";
import { makePlayerState, sanitiseInput, stepPlayer } from "../shared/sim.js";
import { PURPLE_PAD_Z, purpleReleaseIsOpen } from "../shared/purple-bank.js";
import { makeRaceItems } from "./race-items.js";
import { AVATAR_WINDOW_MS, TournamentError, TournamentLobbies } from "./rooms.js";
import { humanStandings } from "./race-ranking.js";
import { makeLeaderPickupRound, ROCKET_PICKUP_LIMIT } from "./leader-pickup.js";
import { minionCount, stepBumpedRacer, stepMinion, tryMinionBump } from "./minion-race.js";
import { normalizeRacePopulation, POPULATION_BOUNDS, POPULATION_DEFAULTS } from "./race-population.js";

export const PILOT_CAPACITY = 8;
export const PILOT_FINISH_Z = 104;
const ZERO = Object.freeze(sanitiseInput(null));
const names = new Map(CHARACTERS.map(c => [c.id, { id: c.id, name: c.name, colour: c.accent }]));
const allowedHazards = Object.freeze(["traveling-call", "free-throw-arms"]);
const deny = code => { throw new TournamentError(code); };
const SESSION_LIMIT = 64;
const POPULATION_SESSION_LIMIT = 256;
const AI_LANE_OFFSETS = Object.freeze([-1.8, 1.8, -2.8, 2.8, -0.9, 0.9, 0]);
const RETAIN_MS = 300_000;
const MAX_CATCHUP_TICKS = 240;


// Give each of ten districts distinct pickup lanes and longitudinal spacing.
// Every point is selected on a safe lane, not at any race/checkpoint spawn.
export function playtestPickupSites(finishZ, pickupLane = id => [-3.5, 3.5, 0][(id - 1) % 3], leaderPickups = true) {
  if (finishZ !== FINISH_Z) {
    const open = [];
    for (let z=3;z<finishZ-3;z+=1.75) if(isSafeRespawnPoint({x:0,z}))open.push(z);
    const len=Math.min(ROCKET_PICKUP_LIMIT,open.length);
    const crates=Array.from({length:leaderPickups?len:0},(_,i)=>({id:i+1,x:pickupLane(i+1),
      z:open[Math.floor((i+.5)*open.length/len)]}));
    const items=open.filter(z=>!crates.some(c=>Math.abs(c.z-z)<.8)).filter((_,i)=>i%4===0)
      .map((z,i)=>({kind:i%2?"turtle":"laser",x:[-3,3,0][i%3],z}));
    return {crates,items};
  }
  const crates=[],items=[];
  const laserSectors=new Set([0,2,4,5,7,9]);
  const offsets=[46,103,153,210,263,310,348];
  for (let district=0;district<DISTRICT_NAMES.length;district++) {
    const kinds=["turtle","rocket","turtle",laserSectors.has(district)?"laser":null,"turtle","turtle","turtle"];
    const order=kinds.flatMap((kind,index)=>kind?[{kind,wanted:offsets[index]}]:[]);
    const candidates=[];
    for(let offset=42;offset<=374;offset++) {
      const z=district*DISTRICT_LENGTH+offset;
      const set=[-4,0,4].filter(x=>isSafeRespawnPoint({x,z}));
      if (set.length) candidates.push({offset,z,set});
    }
    // Choose the least-shifted placement that keeps every pickup separated
    // by at least 18m. Future course changes fail closed until revalidated.
    const cache=new Map();
    function visit(slot,last) {
      if(slot===order.length)return {score:0,sites:[]};
      const key=slot+":"+last;
      if(cache.has(key))return cache.get(key);
      let best;
      for(const c of candidates) {
        if(c.offset<last+18)continue;
        const rest=visit(slot+1,c.offset);
        const score=rest&&rest.score+(c.offset-order[slot].wanted)**2;
        if(!rest||best&&score>=best.score)continue;
        const pick=[-4,4,0][(district+slot)%3];
        const x=c.set.includes(pick)?pick:c.set[0];
        best={score,sites:[{x,z:c.z},...rest.sites]};
      }
      cache.set(key,best);
      return best;
    }
    const chosen=visit(0,0);
    if (!chosen) throw new Error("Unplaced private playtest pickups in district "+(district+1));
    for(let slot=0;slot<order.length;slot++){
      const {kind}=order[slot],site=chosen.sites[slot];
      if(kind==="rocket") crates.push({id:district+1,...site});
      else items.push({kind,...site});
    }
  }
  return {crates,items};
}

// Authoritative item impacts interrupt scripted travel before the shared
// fall logic runs. The normal simulation still owns fall timing and spawn.
export function benchRaceItemTarget({ sim }) {
  sim.courtLiftId = null;
  sim.springShortcut = null;
  sim.purpleFlight = null;
  sim.falling = true;
  sim.grounded = false;
  sim.vy = 0;
}

export function createPilot({
  now = () => Math.floor(performance.now()),
  capacity = PILOT_CAPACITY,
  populationSettings = false,
  minionsEnabled = populationSettings,
  fillMultiplayerSeats = populationSettings,
  maxActiveRooms = 64,
  finishZ = minionsEnabled || populationSettings ? FINISH_Z : PILOT_FINISH_Z,
  roundMs = minionsEnabled || populationSettings ? 180_000 : 45_000,
  disconnectMs = 5_000,
  intermissionMs = 3_000,
  leaderPickups = true,
  raceItems = true,
  // The hosted online rule keeps cruise through ordinary contact. The private
  // playtest retains its old training mode by default.
  keepCruiseAfterContact = false,
  spawnAt,
  pickupLane = id => [-3.5, 3.5, 0][(id-1)%3],
} = {}) {
  if (typeof populationSettings !== "boolean") deny("BAD_POPULATION");
  // Population mode guarantees its entire configured field even if a caller
  // still supplies the legacy bot flags explicitly.
  minionsEnabled ||= populationSettings;
  fillMultiplayerSeats ||= populationSettings;
  if (!Number.isInteger(maxActiveRooms) || maxActiveRooms < 1 || maxActiveRooms > 64) deny("BAD_PILOT_ROOM_CAP");
  if (!Number.isInteger(capacity) || capacity < 2 || capacity > PILOT_CAPACITY) deny("BAD_PILOT_CAP");
  if (!Number.isInteger(finishZ) || finishZ < 24 || finishZ > FINISH_Z ||
      (finishZ !== FINISH_Z && !isSafeRespawnPoint({ x: 0, z: finishZ }))) deny("BAD_PILOT_FINISH");
  if (!Number.isInteger(disconnectMs) || disconnectMs < 100 || !Number.isInteger(intermissionMs) || intermissionMs < 0) deny("BAD_PILOT_TIMING");

  // All trusted round operations in one synchronous step use one server
  // timestamp. A cutoff cannot slip between choosing a physics tick and
  // recording its result just because wall-clock time advanced in that loop.
  let frameTime;
  const lobbies = new TournamentLobbies({ now: () => frameTime ?? now(), capacity, populationSettings, maxQueued: 48,
    roundMs, voteMs: Math.min(10_000, roundMs), hazards: allowedHazards,
    nextLobbyMs: minionsEnabled ? AVATAR_WINDOW_MS : undefined });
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

  const placements = playtestPickupSites(finishZ, pickupLane, leaderPickups);
  const measuredCrates = leaderPickups ? placements.crates : [];
  const itemSites = raceItems ? placements.items : [];
  const isAI = racer => Boolean(racer.minion || racer.aiRacer);
  const racersIn = ctx => [...ctx.racers].map(([id,v],seat)=>({ ...v, id, seat, bot: isAI(v) }));
  function startRace(ctx) {
    const out = lobbies.startRound(ctx.roomId);
    ctx.round = out.round.number;
    ctx.tick = 0;
    const bench = benchRaceItemTarget;
    ctx.leaderPickups = leaderPickups ? makeLeaderPickupRound({bench}) : null;
    ctx.arcadeItems = raceItems ? makeRaceItems({sites:itemSites, finishZ, bench, slow(target, until) {
      const v=ctx.racers.get(target.id);
      if (v) v.itemSlowUntil=Math.max(v.itemSlowUntil ?? 0,until);
    }}) : null;

    ctx.racers = new Map(out.roster.filter(m => m.role === "racer")
      .map(m => [m.id, { sim: Object.assign(makePlayerState(m.avatar), spawnAt?.(m) ?? {}), input: ZERO, dnf: false }]));
    // Human seats are finalized by the lobby at race start, never claimed
    // by bots while humans can still join. No bot has a session or qualification.
    const humanCount = ctx.racers.size;
    if (fillMultiplayerSeats) {
      const aiCount = populationSettings ? out.population.fieldSize - out.population.minions - humanCount : capacity - humanCount;
      for (let i = 0; i < aiCount; i++) {
        const id = `${ctx.roomId}-ai-${i + 1}`;
        const laneOffset = AI_LANE_OFFSETS[i % AI_LANE_OFFSETS.length];
        const sim = makePlayerState("bloop");
        sim.x += laneOffset;
        ctx.racers.set(id, { sim, aiRacer: true, slower: i % 4 === 3, laneOffset,
          alias: `AI Racer ${i + 1}`, dnf: false });
      }
    }
    if (!minionsEnabled) return;
    const count = populationSettings ? out.population.minions : minionCount(humanCount);
    for (let i = 0; i < count; i++) {
      const id = `${ctx.roomId}-minion-${i + 1}`;
      const laneOffset = ((i % 5) - 2) * .1;
      const sim = makePlayerState("bloop");
      sim.x += laneOffset;
      ctx.racers.set(id, { sim, minion: true, slower: i % 5 === 4, laneOffset,
        alias: `Minion ${i + 1}`, dnf: false });
    }
  }

  function raceTick(ctx, room, t) {
    const round = room.round;
    for (const [id, player] of ctx.racers) {
      if (isAI(player) || player.sim.finished || player.dnf) continue;
      const member = sessions.get(id);
      if (!member || t - member.lastSeen >= disconnectMs) {
        player.dnf = true;
        if (t < round.endsAt) lobbies.recordDNF(room.id, round.number, id);
      }
    }
    const target = Math.min(ctx.tick + MAX_CATCHUP_TICKS, Math.floor((t - round.startedAt) * 60 / 1000));
    const humans = [...ctx.racers.values()].filter(p => !isAI(p));
    const minions = [...ctx.racers.values()].filter(p => p.minion);
    while (ctx.tick < target && t < round.endsAt) {
      const tick = ctx.tick;
      const seconds = tick * SIM.dt;
      ctx.tick++;
      for (const [id, player] of ctx.racers) {
        const p = player.sim;
        if (p.finished || player.dnf) continue;
        const before = p.z;
        if (!keepCruiseAfterContact && player.itemSlowUntil > tick && p.grounded && !p.falling && !p.rocketTicks && !p.purpleDashTicks)
          p.vz = Math.min(p.vz, PLAYER.baseSpeed*.56);
        if (isAI(player)) stepMinion(p, tick, player);
        else if (minionsEnabled && !keepCruiseAfterContact) stepBumpedRacer(player, player.input, tick);
        else stepPlayer(p, player.input, seconds);
        // One optional purple-pad attempt per human per private round. The
        // shared bank-shot flight still completes after its pad is marked used.
        if (!isAI(player) && p.purpleFlight) p.purpleUsed=true;
        if (p.falling) player.itemSlowUntil=0;
        if (!isAI(player)) ctx.arcadeItems?.collect({id,...player},before,ctx.tick);
        if (!isAI(player) && ctx.leaderPickups && !p.finished && !p.falling && p.grounded) {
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
          if (!isAI(player)) lobbies.recordVerifiedFinish(room.id, round.number, id, ctx.tick);
        }
      }
      for (const bot of minions) {
        for (const human of humans) {
          if (!human.dnf && tryMinionBump(bot, human, tick)) break;
        }
      }
      const tracked = racersIn(ctx);
      ctx.leaderPickups?.resolve(tracked, ctx.tick);
      ctx.arcadeItems?.advance(tracked, ctx.tick);
      if (humans.every(p => p.dnf || p.sim.finished)) break;
    }
    if (t >= round.endsAt || humans.every(p => p.dnf || p.sim.finished)) {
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
    let queue = lobbies.queueStatus();
    while (queue.waiting >= (minionsEnabled ? 1 : 2) && t >= queue.nextLobbyEligibleAt
        && [...rooms.values()].filter(room => room.retireAt === undefined).length < maxActiveRooms) {
      const room = lobbies.openNextLobby();
      rooms.set(room.id, { roomId: room.id, racers: new Map(), tick: 0, round: 0 });
      for (const m of room.roster) {
        const p = sessions.get(m.id);
        p.viewRoom = room.id;
        p.queued = false;
      }
      queue = lobbies.queueStatus();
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
    const result = lobbies.join(p.id, p.population);
    p.queued = result.state === "queued";
    if (result.state === "admitted") p.viewRoom = result.roomId;
    advance();
    return state(token);
  }

  function join(rawAlias, preferences) {
    advance();
    if (sessions.size >= (populationSettings ? POPULATION_SESSION_LIMIT : SESSION_LIMIT)) deny("PILOT_FULL");
    const alias = String(rawAlias ?? "").trim();
    if (!/^[A-Za-z0-9 _-]{1,18}$/.test(alias)) deny("BAD_ALIAS");
    let population;
    if (populationSettings) {
      try { population = normalizeRacePopulation(preferences); }
      catch { deny("BAD_POPULATION"); }
    }
    const id = "p-" + randomBytes(6).toString("hex");
    const token = randomBytes(24).toString("base64url");
    const p = { id, token, alias, lastSeen: now(), lastSeq: 0, queued: false, viewRoom: null,
      ...(populationSettings ? { population } : {}),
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
      rules: { capacity: populationSettings ? POPULATION_DEFAULTS.memberLimit : capacity, finishZ, fullLength: finishZ === FINISH_Z,
        ...(populationSettings ? { populationSettings: true, populationBounds: { ...POPULATION_BOUNDS },
          populationDefaults: { ...POPULATION_DEFAULTS } } : {}) }, avatars: [...names.values()], nextLobbyEligibleAt, room: null };
    if (!p.viewRoom) return view;
    const room = lobbies.snapshot(p.viewRoom);
    if (populationSettings) view.rules.capacity = room.population.memberLimit;
    const ctx = rooms.get(room.id);
    const roster = room.roster.map(member => {
      const session = sessions.get(member.id);
      return { id: member.id, alias: session?.alias ?? "Racer", avatar: member.avatar, role: member.role,
        connected: !!session && t - session.lastSeen < disconnectMs };
    });
    const racers = [...ctx.racers].map(([id, v]) => ({ id, x: v.sim.x, y: v.sim.y, z: v.sim.z,
      finished: v.sim.finished, dnf: v.dnf, falling: v.sim.falling, facing: v.sim.facing,
      rampGrounded: v.sim.grounded, rocketMode: !!v.sim.rocketTicks,
      armed: room.phase==="race"&&!v.dnf&&!v.sim.finished ? [
        ctx.arcadeItems?.held(id),ctx.leaderPickups?.has(id)?"rocket":null
      ].filter(Boolean) : [],
      perfectBoost: !!(v.sim.purplePerfect && v.sim.purpleDashTicks), ...(v.minion ? { minion: true, alias: v.alias } : v.aiRacer ? { aiRacer: true, alias: v.alias } : {}) }));
    const standings = humanStandings(roster.flatMap((m, seat) => {
      const v = ctx.racers.get(m.id);
      return v ? [{ ...m, seat, sim:v.sim, dnf:v.dnf }] : [];
    }));
    const hazards = displayedObstacles.flatMap(o => {
      const v = obstacleState(o, ctx.tick * SIM.dt);
      return (v.balls || v.hoops || []).map(h => ({ z: h.z, x: h.x, radius: h.radius, type: o.type }));
    });
    const items = room.phase === "race" && ctx.arcadeItems?.visible(ctx.tick);
    const mine = ctx.racers.get(p.id)?.sim;
    view.room = { id: room.id, phase: room.phase, lockAt: room.lockAt, tick: ctx.tick, roster, racers, hazards, standings,
      ...(populationSettings ? { hostId: room.hostId, population: room.population } : {}),
      ...(fillMultiplayerSeats ? { aiSeats: room.phase === "lobby"
        ? populationSettings ? room.population.aiRacers : capacity - roster.length : racers.filter(r => r.aiRacer).length } : {}),
      round: room.round ? { number: room.round.number, final: room.round.final, startedAt: room.round.startedAt,
        endsAt: room.round.endsAt, voteClosesAt: room.round.voteClosesAt } : null,
      crates:room.phase==="race"&&ctx.leaderPickups ? measuredCrates.filter(c=>ctx.leaderPickups.available(c.id)) : [],
      rockets:room.phase==="race" ? ctx.leaderPickups?.visible(racersIn(ctx),ctx.tick) ?? [] : [],
      hasRocket:room.phase==="race" && !!ctx.leaderPickups?.has(p.id),
      itemPads:items?.pads ?? [], turtles:items?.turtles ?? [],
      itemBeams:items?.beams ?? [],
      heldItem:items ? ctx.arcadeItems.held(p.id) : null,
      purplePad:finishZ > PURPLE_PAD_Z ? {x:0,z:PURPLE_PAD_Z} : null,
      purpleRelease:purpleReleaseIsOpen(mine?.purpleFlight),
      purpleFlight:!!mine?.purpleFlight,
      votes: allowedHazards,
      result: room.results.at(-1) ?? null,
    };
    return view;
  }

  return Object.freeze({ join, state, apply, advance });
}
