// LOL NBA Street — exact Court Kingz roster reuse. Characters are imported read-only from the
// Court Kingz shared module so ids, names, teams, numbers and colours can never drift.
import { CHARACTERS } from "../game/shared/characters.js";

// Street layer only: archetype, streetball costume, stat profile (1-10) and signature cage trick.
export const STREET_PROFILES = Object.freeze({
  bloop:    { archetype: "Showman",       costume: { top: "oversized splash tee", bottoms: "baggy cargo shorts", extra: "sweatband stack" },   stats: { speed: 6, hops: 6, handles: 8, shooting: 7, defense: 5 }, signature: "flip-layup-360" },
  rimble:   { archetype: "Cage Enforcer", costume: { top: "sleeveless rattler vest", bottoms: "chain-link print shorts", extra: "knee pads" }, stats: { speed: 5, hops: 7, handles: 5, shooting: 5, defense: 9 }, signature: "cage-rattler-power-dunk" },
  pogo:     { archetype: "High Flyer",    costume: { top: "bounce mesh jersey", bottoms: "track shorts", extra: "spring high-tops" },         stats: { speed: 7, hops: 10, handles: 6, shooting: 5, defense: 6 }, signature: "backflip-tomahawk" },
  zippa:    { archetype: "Wall Runner",   costume: { top: "lightning hoodie (cut-off)", bottoms: "tapered joggers", extra: "grip gloves" },  stats: { speed: 10, hops: 7, handles: 7, shooting: 6, defense: 5 }, signature: "horizontal-wall-run" },
  munch:    { archetype: "Post Bully",    costume: { top: "snackbar bowling shirt", bottoms: "long denim shorts", extra: "headphones" },     stats: { speed: 4, hops: 5, handles: 5, shooting: 6, defense: 8 }, signature: "wall-intercept-block" },
  bonk:     { archetype: "Bank Artist",   costume: { top: "backboard tank top", bottoms: "camo shorts", extra: "arm sleeve" },               stats: { speed: 6, hops: 6, handles: 6, shooting: 9, defense: 6 }, signature: "corner-ricochet-jumper" },
  wobbles:  { archetype: "Trickster",     costume: { top: "jelly tie-dye tee", bottoms: "pyjama-stripe shorts", extra: "bucket hat" },       stats: { speed: 7, hops: 7, handles: 10, shooting: 6, defense: 4 }, signature: "standing-backflip-dodge" },
  sprocket: { archetype: "Geometry Brain", costume: { top: "gearbox work vest", bottoms: "utility shorts", extra: "light-up goggles" },     stats: { speed: 6, hops: 6, handles: 7, shooting: 8, defense: 6 }, signature: "roof-drop-lob" },
});

export const ROSTER = Object.freeze(CHARACTERS.map((c) => Object.freeze({ ...c, street: STREET_PROFILES[c.id] })));

// Private prototype unlocks — gated off by default. Metadata only: no 3D-generation calls and no network requests.
export const PRIVATE_PROTOTYPE_UNLOCKS = Object.freeze([
  Object.freeze({ id: "chef-curry", name: "Chef Curry", private: true, skin: "#f3c7a1", accent: "#facc15", street: { archetype: "Range Chef", stats: { speed: 7, hops: 6, handles: 8, shooting: 10, defense: 5 }, signature: "backflip-fadeaway" } }),
  Object.freeze({ id: "alien-51", name: "Alien 51", private: true, skin: "#86efac", accent: "#22d3ee", street: { archetype: "Zero-G Flyer", stats: { speed: 8, hops: 10, handles: 6, shooting: 6, defense: 6 }, signature: "vertical-wall-climb" } }),
  Object.freeze({ id: "the-reaper", name: "The Reaper", private: true, skin: "#e5e7eb", accent: "#a855f7", street: { archetype: "Shadow Stopper", stats: { speed: 7, hops: 7, handles: 6, shooting: 6, defense: 10 }, signature: "air-stuff" } }),
]);

export function getRoster({ privateUnlock = false } = {}) {
  return privateUnlock ? [...ROSTER, ...PRIVATE_PROTOTYPE_UNLOCKS] : [...ROSTER];
}

export function streetCharacterById(id, opts) {
  const list = getRoster(opts);
  return list.find((c) => c.id === id) || list[0];
}
