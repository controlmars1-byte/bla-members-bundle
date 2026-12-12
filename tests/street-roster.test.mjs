// LOL NBA Street — exact Court Kingz roster reuse. Run: node --test tests/street-roster.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHARACTERS } from "../site/game/shared/characters.js";
import { ROSTER, STREET_PROFILES, PRIVATE_PROTOTYPE_UNLOCKS, getRoster, streetCharacterById } from "../site/street/roster.js";
import { TRICKS } from "../site/street/tricks.js";

const EXPECTED = [["bloop", "Bloop", 0], ["rimble", "Rimble", 44], ["pogo", "Pogo", 7], ["zippa", "Zippa", 11], ["munch", "Munch", 99], ["bonk", "Bonk", 1], ["wobbles", "Wobbles", 23], ["sprocket", "Sprocket", 88]];

test("street roster is exactly the 8 Court Kingz runtime players, unchanged", () => {
  assert.equal(ROSTER.length, 8);
  assert.deepEqual(ROSTER.map((c) => [c.id, c.name, c.number]), EXPECTED);
  for (const [i, c] of CHARACTERS.entries()) {
    for (const k of ["id", "name", "team", "number", "skin", "accent", "feature", "hair"]) assert.equal(ROSTER[i][k], c[k], c.id + "." + k);
  }
});

test("roster imports Court Kingz characters read-only instead of copying them", () => {
  const src = readFileSync(new URL("../site/street/roster.js", import.meta.url), "utf8");
  assert.match(src, /from "\.\.\/game\/shared\/characters\.js"/);
  assert.ok(Object.isFrozen(CHARACTERS) && Object.isFrozen(ROSTER));
});

test("every player has an archetype, costume, stat profile and a real signature cage trick", () => {
  assert.deepEqual(Object.keys(STREET_PROFILES).sort(), EXPECTED.map((e) => e[0]).sort());
  for (const c of ROSTER) {
    assert.ok(c.street.archetype && c.street.costume.top && c.street.costume.bottoms);
    for (const s of ["speed", "hops", "handles", "shooting", "defense"]) assert.ok(c.street.stats[s] >= 1 && c.street.stats[s] <= 10);
    assert.ok(TRICKS[c.street.signature], c.id);
  }
  assert.equal(new Set(ROSTER.map((c) => c.street.signature)).size, 8, "signatures are unique");
});

test("3 private prototype unlocks are gated off by default", () => {
  assert.deepEqual(PRIVATE_PROTOTYPE_UNLOCKS.map((c) => c.name), ["Chef Curry", "Alien 51", "The Reaper"]);
  assert.deepEqual(PRIVATE_PROTOTYPE_UNLOCKS.map((c) => c.id), ["chef-curry", "alien-51", "the-reaper"]);
  assert.ok(PRIVATE_PROTOTYPE_UNLOCKS.every((c) => c.private && TRICKS[c.street.signature]));
  assert.equal(getRoster().length, 8);
  assert.ok(!getRoster().some((c) => c.private));
  assert.equal(getRoster({ privateUnlock: true }).length, 11);
  assert.equal(streetCharacterById("the-reaper").id, "bloop");
  assert.equal(streetCharacterById("the-reaper", { privateUnlock: true }).name, "The Reaper");
});

test("street module makes no Meshy or network calls", () => {
  for (const f of ["roster.js", "physics.js", "tricks.js", "scoring.js", "arena.js", "index.html"]) {
    const src = readFileSync(new URL("../site/street/" + f, import.meta.url), "utf8");
    assert.doesNotMatch(src, /meshy|fetch\(|XMLHttpRequest|https?:\/\//i, f);
  }
});

test("arena page wires the scoreboard, chain, hype bars, selector and touch controls", () => {
  const html = readFileSync(new URL("../site/street/index.html", import.meta.url), "utf8");
  for (const id of ["cage", "score0", "score1", "clock", "chain", "hype0", "hype1", "character", "start"]) assert.match(html, new RegExp('id="' + id + '"'), id);
  for (const k of ["ArrowUp", "ArrowLeft", "ArrowRight", "ArrowDown", "j", "k", "l"]) assert.match(html, new RegExp('data-key="' + k + '"'));
  assert.match(html, /<script type="module" src="\.\/arena\.js"><\/script>/);
});
