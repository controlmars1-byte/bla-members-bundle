// Server-authoritative tournament domain prototype. Do not run trusted commands
// directly from a remote client; see README.md for the adapter boundary.
import { CHARACTERS } from "../shared/characters.js";
import { normalizeRacePopulation, racePopulationView } from "./race-population.js";

export const TARGET_CAPACITY = 80;
export const AVATAR_WINDOW_MS = 13_000;
export const NEXT_LOBBY_MS = 120_000;
export const STANDARD_CUTS = Object.freeze([60, 40, 20, 10, 3]);

const AVATARS = Object.freeze(CHARACTERS.map(({ id }) => id));
const DEFAULT_HAZARDS = Object.freeze(["traveling-call", "free-throw-arms"]);
const STR = /^[A-Za-z0-9:_-]{1,96}$/;

export class TournamentError extends Error {
  constructor(code) {
    super(code);
    this.name = "TournamentError";
    this.code = code;
  }
}
const requireThat = (value, code) => {
  if (!value) throw new TournamentError(code);
};
const int = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;

// Authoritative placement ranks finish ticks, then original lobby seat.
// DNFs are never promoted. Small/pilot fields preserve proportional cuts,
// leave at least three if available, and skip to the final once at most three
// remain. All configured cuts before the last one must remain above three.
function qualificationCount(racers, nominalBefore, nominalAfter) {
  if (racers <= 3) return racers;
  return Math.min(racers - 1, Math.max(3, Math.ceil(racers * nominalAfter / nominalBefore)));
}

export class TournamentLobbies {
  #now;
  #last = -1;
  #capacity;
  #populationSettings;
  #queuedPopulations = new Map();
  #maxQueued;
  #roundMs;
  #voteMs;
  #nextLobbyMs;
  #cuts;
  #hazards;
  #roomSeq = 0;
  #eligibleAt = 0;
  #queue = new Map();
  #rooms = new Map();
  // Current competition, not historic result/spectator membership.
  #active = new Map();

  constructor({
    now,
    capacity = TARGET_CAPACITY,
    populationSettings = false,
    maxQueued = TARGET_CAPACITY * 10,
    roundMs = 120_000,
    voteMs = 10_000,
    nextLobbyMs = NEXT_LOBBY_MS,
    cuts = STANDARD_CUTS,
    hazards = DEFAULT_HAZARDS,
  } = {}) {
    requireThat(typeof now === "function", "SERVER_CLOCK_REQUIRED");
    requireThat(typeof populationSettings === "boolean", "BAD_POPULATION");
    requireThat(int(capacity, 1, TARGET_CAPACITY) && int(maxQueued, 1, 10_000), "BAD_CAPACITY");
    requireThat(int(roundMs, 1, 3_600_000) && int(voteMs, 1, roundMs), "BAD_ROUND_WINDOW");
    requireThat(Array.isArray(cuts) && cuts.length >= 1 && cuts.at(-1) === 3 &&
      cuts.every((n, i) => int(n, 3, (i ? cuts[i - 1] : TARGET_CAPACITY) - 1)), "BAD_CUTS");
    requireThat(Array.isArray(hazards) && hazards.length <= 32 &&
      hazards.every(x => typeof x === "string" && STR.test(x)) &&
      new Set(hazards).size === hazards.length, "BAD_HAZARD_CATALOG");
    this.#now = now;
    this.#capacity = capacity;
    this.#populationSettings = populationSettings;
    this.#maxQueued = maxQueued;
    this.#roundMs = roundMs;
    requireThat(int(nextLobbyMs, AVATAR_WINDOW_MS, NEXT_LOBBY_MS), "BAD_LOBBY_INTERVAL");
    this.#voteMs = voteMs;
    this.#nextLobbyMs = nextLobbyMs;
    this.#cuts = [...cuts];
    this.#hazards = [...hazards];
  }

  #time() {
    const now = this.#now();
    requireThat(int(now, 0, Number.MAX_SAFE_INTEGER - 3_600_000) && now >= this.#last, "BAD_SERVER_CLOCK");
    this.#last = now;
    return now;
  }
  #match(id) {
    const room = this.#rooms.get(id);
    requireThat(room, "UNKNOWN_ROOM");
    return room;
  }
  #round(room, round) {
    requireThat(room.phase === "race" && room.round.number === round, "STALE_ROUND");
    return room.round;
  }
  #fill(room) {
    for (const [id, joinedAt] of this.#queue) {
      if (room.roster.size >= (room.population?.memberLimit ?? this.#capacity)) break;
      this.#queue.delete(id);
      this.#queuedPopulations.delete(id);
      const member = { id, joinedAt, seat: room.roster.size, avatar: AVATARS[0], role: "lobby" };
      room.roster.set(id, member);
      this.#active.set(id, room.id);
    }
  }

  join(id, population) {
    const now = this.#time();
    requireThat(typeof id === "string" && STR.test(id), "BAD_IDENTITY");
    const current = this.#active.get(id);
    if (current) return { state: "admitted", roomId: current };
    if (!this.#queue.has(id)) {
      requireThat(this.#queue.size < this.#maxQueued, "QUEUE_FULL");
      if (this.#populationSettings) {
        let settings;
        try { settings = normalizeRacePopulation(population); }
        catch { throw new TournamentError("BAD_POPULATION"); }
        this.#queuedPopulations.set(id, settings);
      }
      this.#queue.set(id, now);
    }
    const open = this.#rooms.get("room-" + this.#roomSeq);
    if (open?.phase === "lobby" && now < open.lockAt) this.#fill(open);
    const admitted = this.#active.get(id);
    if (admitted) return { state: "admitted", roomId: admitted };
    return { state: "queued", position: [...this.#queue.keys()].indexOf(id) + 1 };
  }

  leaveQueue(id) {
    this.#queuedPopulations.delete(id);
    return this.#queue.delete(id);
  }

  queueStatus() {
    const latest = this.#rooms.get("room-" + this.#roomSeq);
    // A full population lobby can spill into another lobby immediately. The
    // server controller still enforces its independent active-room limit.
    const overflow = this.#populationSettings && latest?.phase === "lobby" &&
      latest.roster.size >= latest.population.memberLimit;
    return { waiting: this.#queue.size,
      nextLobbyEligibleAt: overflow ? latest.openedAt : this.#eligibleAt };
  }

  openNextLobby() {
    const now = this.#time();
    requireThat(now >= this.queueStatus().nextLobbyEligibleAt, "NEXT_LOBBY_TOO_EARLY");
    requireThat(this.#queue.size > 0, "EMPTY_QUEUE");
    const hostId = this.#queue.keys().next().value;
    const room = {
      id: "room-" + ++this.#roomSeq, phase: "lobby", openedAt: now,
      lockAt: now + AVATAR_WINDOW_MS, roster: new Map(), round: null,
      results: [], podium: [],
      ...(this.#populationSettings ? { hostId, population: this.#queuedPopulations.get(hostId), racingMembers: 0 } : {}),
    };
    this.#eligibleAt = now + this.#nextLobbyMs;
    this.#rooms.set(room.id, room);
    this.#fill(room);
    return this.snapshot(room.id);
  }

  selectAvatar(roomId, id, avatar) {
    const now = this.#time();
    const room = this.#match(roomId);
    requireThat(room.phase === "lobby" && now < room.lockAt, "ROSTER_LOCKED");
    const member = room.roster.get(id);
    requireThat(member?.role === "lobby", "NOT_ROSTERED");
    requireThat(AVATARS.includes(avatar), "UNKNOWN_AVATAR");
    member.avatar = avatar;
    return avatar;
  }

  startRound(roomId) {
    const now = this.#time();
    const room = this.#match(roomId);
    const fromLobby = room.phase === "lobby";
    requireThat(fromLobby || room.phase === "between", "ROUND_NOT_READY");
    if (fromLobby) requireThat(now >= room.lockAt, "AVATAR_WINDOW_OPEN");
    const racers = [...room.roster.values()]
      .filter(m => m.role === (fromLobby ? "lobby" : "qualified"));
    requireThat(racers.length > 0, "NO_RACERS");
    if (this.#populationSettings) room.racingMembers = racers.length;
    for (const m of racers) m.role = "racer";
    const number = room.results.length + 1;
    const cutIndex = room.results.length;
    const final = racers.length <= 3 || this.#cuts[cutIndex] === 3;
    const nominalBefore = cutIndex === 0 ? TARGET_CAPACITY : this.#cuts[cutIndex - 1];
    const qualify = final ? Math.min(3, racers.length) :
      qualificationCount(racers.length, nominalBefore, this.#cuts[cutIndex]);
    room.phase = "race";
    room.round = {
      number, final, qualify, startedAt: now, endsAt: now + this.#roundMs,
      voteClosesAt: now + this.#voteMs, racers: new Set(racers.map(m => m.id)),
      finishes: new Map(), dnf: new Set(), votes: new Map(),
    };
    return this.snapshot(roomId);
  }

  // This is a trusted server/simulation command, NEVER a client input message.
  // The adapter should call it only after seeing the authoritative finish
  // crossing, passing that 60 Hz simulation tick (including a possible tick 0).
  recordVerifiedFinish(roomId, roundNumber, id, tick) {
    const now = this.#time();
    const round = this.#round(this.#match(roomId), roundNumber);
    requireThat(now < round.endsAt, "ROUND_TIMED_OUT");
    requireThat(round.racers.has(id), "NOT_RACING");
    requireThat(int(tick, 0, Math.floor((now - round.startedAt) * 60 / 1000)), "BAD_FINISH_TICK");
    requireThat(!round.dnf.has(id), "ALREADY_DNF");
    requireThat(!round.finishes.has(id), "ALREADY_FINISHED");
    round.finishes.set(id, tick);
  }

  // Call only from the trusted match controller (e.g. a released grace timer).
  recordDNF(roomId, roundNumber, id) {
    const now = this.#time();
    const round = this.#round(this.#match(roomId), roundNumber);
    requireThat(now < round.endsAt, "ROUND_TIMED_OUT");
    requireThat(round.racers.has(id), "NOT_RACING");
    requireThat(!round.finishes.has(id), "ALREADY_FINISHED");
    round.dnf.add(id);
  }

  voteForHazard(roomId, roundNumber, id, hazard) {
    const now = this.#time();
    const room = this.#match(roomId);
    const round = this.#round(room, roundNumber);
    requireThat(now < round.voteClosesAt, "VOTE_CLOSED");
    // A spectator who queued can still vote in this room, until actually
    // admitted to or racing in another room.
    requireThat(room.roster.get(id)?.role === "spectator" && !this.#active.has(id), "NOT_SPECTATING");
    requireThat(this.#hazards.includes(hazard), "UNKNOWN_HAZARD");
    requireThat(!round.votes.has(id), "ALREADY_VOTED");
    round.votes.set(id, hazard);
  }

  #voteResult(round) {
    const counts = new Map();
    for (const hazard of round.votes.values()) counts.set(hazard, (counts.get(hazard) || 0) + 1);
    let choice = null, max = 0;
    for (const hazard of this.#hazards) if ((counts.get(hazard) || 0) > max) {
      max = counts.get(hazard);
      choice = hazard;
    }
    return { hazard: choice, count: max };
  }

  // A closed tally is advisory. The authoritative simulation decides whether
  // and when it is safe to place that allowlisted effect. No auto-spawn here.
  hazardTally(roomId, roundNumber) {
    const now = this.#time();
    const room = this.#match(roomId);
    requireThat(int(roundNumber, 1, this.#cuts.length), "STALE_ROUND");
    if (room.results[roundNumber - 1]) return { ...room.results[roundNumber - 1].vote };
    const round = this.#round(room, roundNumber);
    requireThat(now >= round.voteClosesAt, "VOTE_OPEN");
    return this.#voteResult(round);
  }

  closeRound(roomId, roundNumber) {
    const now = this.#time();
    const room = this.#match(roomId);
    const round = this.#round(room, roundNumber);
    requireThat(now >= round.endsAt ||
      round.finishes.size + round.dnf.size === round.racers.size, "RESULTS_PENDING");
    const finishers = [...round.finishes].sort((a, b) =>
      a[1] - b[1] || room.roster.get(a[0]).seat - room.roster.get(b[0]).seat);
    const placements = finishers.map(([id, tick], i) => ({ id, tick, rank: i + 1 }));
    const dnf = [...round.racers].filter(id => !round.finishes.has(id));
    const advancers = round.final ? [] : placements.slice(0, round.qualify).map(p => p.id);
    const qualified = new Set(advancers);
    const podium = round.final ? placements.slice(0, 3) : [];
    const winners = new Set(podium.map(p => p.id));
    for (const id of round.racers) {
      if (qualified.has(id)) room.roster.get(id).role = "qualified";
      else {
        room.roster.get(id).role = winners.has(id) ? "podium" : "spectator";
        if (this.#active.get(id) === roomId) this.#active.delete(id);
      }
    }
    const result = {
      round: roundNumber, placements, dnf, advancers, podium,
      vote: this.#voteResult(round),
    };
    room.results.push(result);
    room.podium = podium;
    room.phase = round.final || advancers.length === 0 ? "complete" : "between";
    room.round = null;
    return structuredClone(result);
  }

  snapshot(roomId) {
    const room = this.#match(roomId);
    const r = room.round;
    return structuredClone({
      id: room.id, phase: room.phase, capacity: room.population?.memberLimit ?? this.#capacity,
      ...(this.#populationSettings ? { hostId: room.hostId,
        population: racePopulationView(room.population, room.phase === "lobby" ? room.roster.size : room.racingMembers) } : {}),
      openedAt: room.openedAt, lockAt: room.lockAt,
      roster: [...room.roster.values()], results: room.results, podium: room.podium,
      round: r ? { number: r.number, final: r.final, qualify: r.qualify, startedAt: r.startedAt,
        endsAt: r.endsAt, voteClosesAt: r.voteClosesAt, racers: [...r.racers] } : null,
    });
  }

  retireCompletedRoom(roomId) {
    const room = this.#match(roomId);
    requireThat(room.phase === "complete", "ROOM_STILL_ACTIVE");
    this.#rooms.delete(roomId);
  }
}
