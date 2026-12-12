// LOL NBA Street — tricks, Trick Chain anti-spam, scoring and Cagebreaker. Run: node --test tests/street-scoring.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { TRICKS, TRICK_IDS, TRICK_CATEGORIES, detectTrick } from "../site/street/tricks.js";
import { createMatch, createChain, addTrick, chainMultiplier, recordTrick, scoreBasket, missOrBlocked, tickClock, hypeLevel, RULES } from "../site/street/scoring.js";

test("full trick move set is present across all five categories", () => {
  assert.equal(TRICK_IDS.length, 16);
  for (const c of TRICK_CATEGORIES) assert.ok(TRICK_IDS.some((id) => TRICKS[id].category === c), c);
  for (const n of ["Standing Backflip Dodge", "Backflip Fadeaway", "360° Flip Layup", "Horizontal Wall Run", "Vertical Wall-Climb Launch", "Corner-Post Kick-Off", "Wall-to-Rim Alley-Oop", "Double-Clutch Windmill", "Cage-Rattler Power Dunk", "Backflip Tomahawk", "Fence-Bank Self-Pass", "Corner-Ricochet Jumper", "Roof-Drop Lob", "Wall-Intercept Block", "Air-Stuff", "Hype-Strip Steal"])
    assert.ok(Object.values(TRICKS).some((t) => t.name === n), n);
});

test("trick triggers map situations to the right move", () => {
  const T = (ctx) => detectTrick(ctx);
  assert.equal(T({ input: { trick: true } }), "standing-backflip-dodge");
  assert.equal(T({ onWall: true, input: { trick: true } }), "horizontal-wall-run");
  assert.equal(T({ onWall: true, wallMode: "vertical", input: { trick: true } }), "vertical-wall-climb");
  assert.equal(T({ nearCorner: true, input: { trick: true } }), "corner-post-kickoff");
  assert.equal(T({ hasBall: true, onWall: true, nearRim: true, input: { shoot: true } }), "wall-to-rim-alley-oop");
  assert.equal(T({ hasBall: true, nearRim: true, airborne: true, input: { shoot: true, trick: true } }), "double-clutch-windmill");
  assert.equal(T({ hasBall: true, nearRim: true, airborne: true, flipped: true, input: { shoot: true, trick: true } }), "backflip-tomahawk");
  assert.equal(T({ hasBall: true, nearRim: true, airborne: true, input: { shoot: true } }), "cage-rattler-power-dunk");
  assert.equal(T({ hasBall: true, nearRim: true, input: { shoot: true, trick: true } }), "flip-layup-360");
  assert.equal(T({ hasBall: true, input: { shoot: true, trick: true } }), "backflip-fadeaway");
  assert.equal(T({ hasBall: true, lastBounce: "corner", input: { shoot: true } }), "corner-ricochet-jumper");
  assert.equal(T({ hasBall: true, lastBounce: "roof", input: { pass: true } }), "roof-drop-lob");
  assert.equal(T({ hasBall: true, selfPass: true, input: { pass: true } }), "fence-bank-self-pass");
  assert.equal(T({ defending: true, onWall: true, opponentShooting: true, input: { trick: true } }), "wall-intercept-block");
  assert.equal(T({ defending: true, airborne: true, opponentShooting: true, input: { jump: true } }), "air-stuff");
  assert.equal(T({ defending: true, opponentHasBall: true, input: { trick: true } }), "hype-strip-steal");
  assert.equal(T({ hasBall: true, input: { shoot: true } }), null);
  assert.equal(T({ input: {} }), null);
});

test("roof-drop lob carries its geometry bonus", () => {
  const c = createChain();
  assert.equal(addTrick(c, "roof-drop-lob"), TRICKS["roof-drop-lob"].hype + TRICKS["roof-drop-lob"].geometryBonus);
});

test("anti-spam: back-to-back repeats decay to zero hype, variety resets it", () => {
  const c = createChain();
  const base = TRICKS["standing-backflip-dodge"].hype;
  assert.equal(addTrick(c, "standing-backflip-dodge"), base);
  assert.equal(addTrick(c, "standing-backflip-dodge"), base * 0.5);
  assert.equal(addTrick(c, "standing-backflip-dodge"), base * 0.25);
  assert.equal(addTrick(c, "standing-backflip-dodge"), 0);
  assert.equal(addTrick(c, "standing-backflip-dodge"), 0);
  assert.equal(chainMultiplier(c), 1, "spamming one trick never raises the multiplier");
  assert.equal(addTrick(c, "horizontal-wall-run"), TRICKS["horizontal-wall-run"].hype);
  assert.equal(addTrick(c, "standing-backflip-dodge"), base);
  assert.equal(addTrick(c, "nope"), 0);
});

test("chain multiplier grows with distinct tricks and caps at 3x", () => {
  const c = createChain();
  ["standing-backflip-dodge", "horizontal-wall-run", "corner-post-kickoff"].forEach((t) => addTrick(c, t));
  assert.equal(chainMultiplier(c), 1.5);
  for (const t of Object.keys(TRICKS)) addTrick(c, t);
  assert.equal(chainMultiplier(c), RULES.maxMultiplier);
});

test("street 1/2 and classic 2/3 point values", () => {
  const s = createMatch();
  assert.equal(scoreBasket(s, 0, { outside: false }).points, 1);
  assert.equal(scoreBasket(s, 0, { outside: true }).points, 2);
  const c = createMatch({ mode: "classic" });
  assert.equal(scoreBasket(c, 1, { outside: false }).points, 2);
  assert.equal(scoreBasket(c, 1, { outside: true }).points, 3);
});

test("made baskets bank the chain into hype; misses and blocks wipe the unbanked chain", () => {
  const m = createMatch();
  recordTrick(m, 0, "horizontal-wall-run"); recordTrick(m, 0, "wall-to-rim-alley-oop");
  const ev = scoreBasket(m, 0);
  assert.equal(ev.multiplier, 1.25);
  assert.equal(m.hype[0], (10 + 20) * 1.25);
  assert.equal(m.chains[0].tricks.length, 0);
  recordTrick(m, 0, "backflip-fadeaway");
  assert.ok(missOrBlocked(m, 0, "miss") > 0);
  assert.equal(m.chains[0].pending, 0);
  recordTrick(m, 1, "air-stuff");
  missOrBlocked(m, 1, "block");
  assert.equal(m.chains[1].tricks.length, 0);
  assert.equal(m.hype[1], 0);
});

test("hype levels: On Fire at 50, Cagebreaker at 100", () => {
  assert.equal(hypeLevel(49), 0); assert.equal(hypeLevel(50), 1); assert.equal(hypeLevel(100), 2);
});

test("Cagebreaker basket gives +2 bonus, takes 1 from the opponent and resets hype", () => {
  const m = createMatch();
  m.score = [5, 6]; m.hype[0] = 100;
  const ev = scoreBasket(m, 0, { outside: false });
  assert.equal(ev.cagebreaker, true);
  assert.equal(ev.points, 3);
  assert.deepEqual(m.score, [8, 5]);
  assert.equal(m.hype[0], 0);
  const z = createMatch(); z.hype[1] = 100;
  scoreBasket(z, 1);
  assert.deepEqual(z.score, [0, 3], "opponent score never goes negative");
});

test("first to 21, win by 2", () => {
  const m = createMatch();
  m.score = [20, 20]; scoreBasket(m, 0);
  assert.equal(m.winner, null);
  scoreBasket(m, 0);
  assert.equal(m.winner, 0);
  assert.equal(scoreBasket(m, 1), null, "no scoring after the game ends");
});

test("3-minute clock: leader wins at zero, tie goes to sudden death", () => {
  const m = createMatch(); m.score = [4, 2];
  tickClock(m, 179); assert.equal(m.winner, null);
  tickClock(m, 2); assert.equal(m.winner, 0);
  const t = createMatch(); t.score = [3, 3];
  tickClock(t, 200); assert.equal(t.overtime, true); assert.equal(t.winner, null);
  scoreBasket(t, 1); assert.equal(t.winner, 1);
});
