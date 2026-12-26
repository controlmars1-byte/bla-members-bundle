// Today's Elite rules, applied to slates that were saved before those rules existed (owner, 26 Dec 2026).
// Saved entries are never edited. Rows the rules leave out are returned beside the results, hits and misses alike,
// so the page can always say what was taken out after the games and what the original record was.
import { MIN_SEASON_MPG, TOP_PROP_MIN_SCORE } from './top-group.mjs';

export const RULES_LIVE_FROM = '2026-12-25';
// Season average minutes going into that day's games: the NBA.com season totals, less every game from that day on
// (ESPN game logs). Games played agreed between the two sources for every player listed.
const BEFORE_TIP = Object.freeze({
  '2026-12-17': Object.freeze({"corey kispert": 14.79, "dyson daniels": 32.27, "kentavious caldwell pope": 24.23, "lebron james": 32.58, "nickeil alexander walker": 31.76, "vj edgecombe": 34.08, "zuby ejiofor": 14.56}),
  '2026-12-18': Object.freeze({"andrew wiggins": 24.1, "anthony davis": 34.61, "ausar thompson": 29.91, "baylor scheierman": 19.57, "brandon miller": 31.77, "daniss jenkins": 31.45, "dejounte murray": 27.88, "derrick white": 29.98, "desmond bane": 34.1, "dillon brooks": 29.98, "jayson tatum": 35.0, "john collins": 25.8, "kevin huerter": 26.71, "landry shamet": 28.42, "miles bridges": 28.97, "moussa diabate": 30.36, "neemias queta": 24.03, "rj barrett": 33.0}),
  '2026-12-19': Object.freeze({"anthony black": 31.31, "austin reaves": 36.33, "brandon miller": 31.15, "goga bitadze": 18.73, "luka doncic": 36.43, "matas buzelis": 28.25, "moussa diabate": 29.74, "walker kessler": 31.89}),
  '2026-12-20': Object.freeze({"ace bailey": 30.54, "bam adebayo": 33.42, "brandin podziemski": 33.07, "brayden burries": 24.19, "brice sensabaugh": 20.97, "corey kispert": 16.11, "darius garland": 32.04, "ja kobe walter": 31.32, "james harden": 33.78, "jaren jackson jr": 21.97, "jerami grant": 21.97, "julius randle": 34.09, "klay thompson": 24.59, "lauri markkanen": 29.76, "mikel brown jr": 26.12, "onyeka okongwu": 30.53, "stephon castle": 31.61, "victor wembanyama": 31.66}),
  '2026-12-21': Object.freeze({"austin reaves": 36.31, "brandon miller": 31.43, "cameron johnson": 28.09, "dejounte murray": 28.1, "derrick jones jr": 27.5, "jaylen wells": 25.58, "julius randle": 34.23, "kris murray": 19.64, "mikal bridges": 29.64, "naz reid": 33.04, "quentin grimes": 29.63}),
  '2026-12-22': Object.freeze({"alex sarr": 26.24, "cooper flagg": 35.0, "daniel gafford": 23.86, "duncan robinson": 30.06, "jamison battle": 20.34, "john collins": 26.1, "ronald holland ii": 16.63, "zaccharie risacher": 24.18}),
  '2026-12-23': Object.freeze({"aaron nesmith": 28.97, "alex sarr": 26.26, "austin reaves": 36.34, "bones hyland": 17.67, "brandin podziemski": 33.1, "cooper flagg": 35.07, "day ron sharpe": 25.79, "de andre hunter": 34.19, "dean wade": 26.14, "draymond green": 25.92, "evan mobley": 32.35, "jaden mcdaniels": 34.32, "jake laravia": 26.73, "james harden": 33.83, "jayson tatum": 34.86, "josh giddey": 28.77, "kris murray": 19.95, "lamelo ball": 29.66, "luka doncic": 36.41, "matisse thybulle": 23.53, "mikal bridges": 29.86, "naz reid": 33.18, "neemias queta": 23.59, "og anunoby": 33.53, "quentin grimes": 29.27, "shai gilgeous alexander": 34.39, "terrence shannon jr": 24.77, "trae young": 34.15, "tre jones": 20.29, "trey murphy iii": 33.11, "walker kessler": 32.08, "zach lavine": 31.78}),
  '2026-12-25': Object.freeze({"alex caruso": 21.5, "baylor scheierman": 19.8, "bennett stirtz": 20.61, "brandin podziemski": 33.24, "brandon williams": 15.86, "cameron johnson": 27.44, "charles bassey": 18.53, "derrick jones jr": 26.99, "derrick white": 30.36, "giannis antetokounmpo": 31.95, "jared mccain": 28.85, "jonathan kuminga": 32.3, "kenrich williams": 23.24, "lebron james": 32.88, "mitchell robinson": 19.04, "nikola jokic": 35.92, "og anunoby": 33.42, "payton pritchard": 28.48, "rui hachimura": 29.59, "stephen curry": 28.16, "vj edgecombe": 34.21}),
});

const greens = e => {
  const g = e?.greenIndicators || {};
  return [g.matchupGreen, e?.ruleFamily === 'points' && g.shotZonesGreen, g.paceGreen].filter(v => v === true).length;
};
// Anything missing leaves the row out: nothing is assumed for an old slate.
function passesTodaysRules(e, mpg) {
  if (!(mpg >= MIN_SEASON_MPG)) return false;
  const score = Number.isFinite(e?.originalRawScore) ? e.originalRawScore : Number(e?.originalScore);
  return score > TOP_PROP_MIN_SCORE && greens(e) >= 2 && e?.greenIndicators?.l5InForm === true;
}

export function splitByMinutesRule(storeDoc) {
  const date = storeDoc?.slateDate, saved = BEFORE_TIP[date], older = Boolean(saved) && date < RULES_LIVE_FROM;
  const entries = Array.isArray(storeDoc?.entries) ? storeDoc.entries : [];
  if (!saved) return { doc: storeDoc, leftOut: null };
  const mpgOf = e => (Object.hasOwn(saved, e?.playerKey) ? saved[e.playerKey] : null);
  const keep = e => (older ? passesTodaysRules(e, mpgOf(e)) : mpgOf(e) === null || mpgOf(e) >= MIN_SEASON_MPG);
  // Signals need season ranks that were not saved with the older days, so those days show Elite results only.
  const plain = older ? { ...storeDoc, signalsEvaluated: false, entries: entries.map(({ signals, signalsEvaluated, ...e }) => e) } : storeDoc;
  const kept = plain.entries?.filter(keep) || [], out = plain.entries?.filter(e => !keep(e)) || [];
  return { doc: { ...plain, entries: kept }, leftOut: out.length ? { ...plain, entries: out } : null };
}
