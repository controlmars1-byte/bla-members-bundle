// The 27+ minutes rule (owner, 26 Dec 2026), applied to a slate that was saved before the rule existed.
// Saved entries are never edited. Rows the rule leaves out are returned beside the results, hits and misses alike,
// so the page can always say what was removed after the games and what the original record was.
import { MIN_SEASON_MPG } from './top-group.mjs';

// Season average minutes going into that day's games, from the NBA.com season table with that day's game taken back out.
const BEFORE_TIP = Object.freeze({
  '2026-12-25': Object.freeze({
    "alex caruso": 21.1,
    "baylor scheierman": 19.9,
    "bennett stirtz": 20.7,
    "brandin podziemski": 33.2,
    "brandon williams": 15.7,
    "cameron johnson": 27.3,
    "charles bassey": 19.0,
    "derrick jones jr": 26.8,
    "derrick white": 30.6,
    "giannis antetokounmpo": 31.9,
    "jared mccain": 28.7,
    "jonathan kuminga": 32.3,
    "kenrich williams": 23.1,
    "lebron james": 32.9,
    "mitchell robinson": 19.3,
    "nikola jokic": 35.9,
    "og anunoby": 33.4,
    "payton pritchard": 28.5,
    "rui hachimura": 29.6,
    "stephen curry": 28.0,
    "vj edgecombe": 34.2
  }),
});

export function splitByMinutesRule(storeDoc) {
  const saved = BEFORE_TIP[storeDoc?.slateDate];
  const entries = Array.isArray(storeDoc?.entries) ? storeDoc.entries : [];
  if (!saved) return { doc: storeDoc, leftOut: null };
  const under = e => Object.hasOwn(saved, e?.playerKey) && saved[e.playerKey] < MIN_SEASON_MPG;
  const out = entries.filter(under);
  return out.length ? { doc: { ...storeDoc, entries: entries.filter(e => !under(e)) }, leftOut: { ...storeDoc, entries: out } } : { doc: storeDoc, leftOut: null };
}
