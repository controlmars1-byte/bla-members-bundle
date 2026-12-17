import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayerStats, nbaTotalsUrl, parseNbaTotals } from '../court-kings-nba.mjs';
import { leaders, markets, playerRows, labelYear, regularSeason } from '../site/court-kings/player-stats.mjs';
import { playerStatsView } from '../site/court-kings/player-stats-view.mjs';

const day = new Date('2026-12-17T01:00:00Z');
const season = '2026-27';
const headers = ['PLAYER_ID','PLAYER_NAME','TEAM_ABBREVIATION','GP','MIN','PTS','REB','AST','FG3M','STL','BLK'];
function table(rowSet, last = 0) {
  return {
    parameters: Object.fromEntries(new URL(nbaTotalsUrl(season, last)).searchParams),
    resultSets: [{ name: 'LeagueDashPlayerStats', headers, rowSet }],
  };
}
const players = Array.from({ length: 65 }, (_, i) => ({
  id: i + 1, name: 'Player ' + i, team: i === 12 ? 'SAS' : 'BOS', GP: 10, MIN: 300,
  PTS: 300 - i, REB: i * 3, AST: (i * 23) % 101, FG3M: (i * 7) % 39, STL: i % 5, BLK: (i + 1) % 3,
}));
const formula = {
  PTS: p => p.PTS, REB: p => p.REB, AST: p => p.AST, '3PM': p => p.FG3M,
  PRA: p => p.PTS + p.REB + p.AST, PR: p => p.PTS + p.REB, PA: p => p.PTS + p.AST,
  RA: p => p.REB + p.AST, STL: p => p.STL, BLK: p => p.BLK,
};
assert.deepEqual(Object.keys(markets), Object.keys(formula));
for (const [market, total] of Object.entries(formula)) {
  test('Top 50 ' + market + ' by totals, not rates, with deterministic ties', () => {
    const input = players.map(p => ({...p, GP: 5 + p.id % 20})).reverse();
    const actual = leaders(input, market);
    const expected = input.slice().sort((a,b) => total(b) - total(a) || a.id - b.id).slice(0, 50);
    assert.deepEqual(actual.map(p => p.id), expected.map(p => p.id));
    actual.forEach((p,i) => {
      assert.equal(p.total, total(expected[i]));
      assert.equal(p.average, total(expected[i]) / expected[i].GP);
      assert.equal(p.rank, 1 + expected.findIndex(row => total(row) === p.total));
    });
  });
}
test('trade aggregate supersedes team rows and identical duplicates, split-only totals sum once', () => {
  const a = [7,'A','SAS',10,260,120,40,51,22,7,2];
  const b = [7,'A','NYK',3,78,30,7,3,6,4,0];
  const combined = [7,'A','2TM',13,338,150,47,54,28,11,2];
  const both = parseNbaTotals(table([a,b,b,combined]), season);
  assert.deepEqual(both, parseNbaTotals(table([b,a,a]), season));
  assert.equal(both.length, 1);
  assert.equal(both[0].GP, 13);
  assert.equal(leaders(both,'PRA')[0].total, 251);
  const current = table([[...a,1],[...b,1],[7,'A','NYK',13,338,150,47,54,28,11,2,2]]);
  current.resultSets[0].headers = [...headers,'TEAM_COUNT'];
  assert.deepEqual(parseNbaTotals(current,season), [{...both[0],team:'NYK'}]);
  assert.throws(() => parseNbaTotals(table([a,[...a.slice(0,-1),3]]),season), /Conflicting/);
});
test('null does not turn into a zero, a partial combo or a minutes signal', () => {
  const missing = parseNbaTotals(table([[8,'Missing','NYK',10,null,10,null,8,0,0,0]]),season);
  assert.equal(leaders(missing,'PRA').length, 0);
  assert.equal(leaders(missing,'STL')[0].total, 0);
  assert.equal(playerRows(missing, {props:[{team:'NYK',player:'Missing',side:'under',line:4}]}, {preset:'under'}).length,0);
  assert.equal(playerRows(missing, {}, {preset:'minutes'}).length,0);
});
test('today uses Melbourne dates and retains league position after the 50-player cutoff', () => {
  const games = [{home:'SA',away:'NYK',tipISO:'2026-12-16T14:00:00Z'},
    {home:'BOS',away:'MIA',tipISO:'2026-12-17T13:00:00Z'}];
  const traded = players.map(p => p.id === 60 ? {...p,team:'NYK'} : p);
  const today = playerRows(traded,{games},{preset:'PTS',today:true},day);
  assert.deepEqual(today.map(p => p.rank), [13]);
  assert.deepEqual(playerRows(traded,{games:[]},{preset:'PTS',today:true},day), []);
});
test('27/30 inclusive, Under strictly below 28, use source precision, never an Over', () => {
  const values = [26.9,27,27.9,28,29.9,30,26.999,27.999,29.999];
  const group = values.map((mpg,i) => ({...players[i],MIN:mpg*10}));
  const props = group.flatMap(p => ['under','over',undefined].map(side => ({player:p.name,team:'BOS',line:9.5,side})));
  const rows = opts => playerRows(group,{props},opts);
  assert.deepEqual(rows({preset:'minutes'}).map(p => p.id),[2,3,4,5,6,8,9]);
  assert.deepEqual(rows({preset:'minutes',minimum:30}).map(p => p.id),[6]);
  const result = rows({preset:'under'});
  assert.deepEqual(result.map(p => p.id),[1,2,3,7,8]);
  assert.ok(result.every(p => p.prop.side === 'under'));
});
test('ignore ambiguous matches, wrong teams, wrong IDs and tomorrow’s props', () => {
  const p = {...players[0],name:'S. Pëter',MIN:210};
  const prop = {player:'S Peter',team:'BOS',line:2.5,side:'under',tipISO:'2026-12-17T02:00:00Z'};
  const opts = {preset:'under',today:true};
  const rows = people => playerRows(people,{props:[prop,{...prop,team:'NYK'},
    {...prop,nbaPlayerId:777},{...prop,tipISO:'2026-12-18T00:00:00Z'}]},opts,day);
  assert.equal(rows([p]).length,1);
  assert.equal(rows([p,{...p,id:100}]).length,0);
});
test('an omitted Jr. suffix needs a unique match on the same team', () => {
  const p = {...players[0],name:'Example Player Jr.',MIN:210};
  const prop = {player:'Example Player',team:'BOS',line:2.5,side:'under'};
  const match = people => playerRows(people,{props:[prop]}, {preset:'under'});
  assert.equal(match([p]).length,1);
  assert.equal(match([{...p,team:'NYK'}]).length,0);
  assert.equal(match([{...p,team:'TOT'}]).length,0);
  assert.equal(match([p,{...p,id:90}]).length,0);
});
test('Melbourne calendar label rolls at midnight while the regular season stays fixed', () => {
  const before = new Date('2026-12-31T12:59:59Z'), after = new Date('2026-12-31T13:00:00Z');
  assert.equal(labelYear(before),'2026');
  assert.equal(labelYear(after),'2027');
  assert.equal(regularSeason(before),season);
  assert.equal(regularSeason(after),season);
  const html = playerStatsView({ stats:{preset:'PTS',data:{season,status:'stale',updated:+day,players}},slate:{} },String,after);
  assert.match(html,/2026–27 Regular Season/);
  assert.match(html,/Stale/);
  assert.equal(html.match(/Top 50 - 3PM \(2027\)/g).length,1);
});
test('official endpoint only, with season, season type, units, team and window verified', () => {
  assert.equal(new URL(nbaTotalsUrl(season)).hostname, 'stats.nba.com');
  for (const [param,value] of Object.entries({Season:'2025-26',SeasonType:'Playoffs',PerMode:'PerGame',LastNGames:5,TeamID:1,LeagueID:'10'})) {
    const body = table([]);
    body.parameters[param] = value;
    assert.throws(() => parseNbaTotals(body,season), /Unexpected/);
  }
  assert.throws(() => parseNbaTotals(table([]),season),/Missing/);
});
const clubs = 'ATL BOS BKN CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS'.split(' ');
const league = table(players.map((p,i) => [p.id,p.name,clubs[i%30],10,250,p.PTS,p.REB,p.AST,p.FG3M,p.STL,p.BLK]));
const db = () => {
  const data = new Map();
  return { get: async k => data.get(k), set: async(k,v) => data.set(k,v) };
};
test('concurrent opens coalesce, Last 5 requires five games, 429 persists through restart and preserves stale snapshot', async () => {
  let now = +day, calls = 0;
  const kv = db();
  const options = { clock: () => now, fetchFn: async () => {
    calls++;
    if (calls === 1) return Response.json(league);
    if (calls === 2) return Response.json(table([[1,'Player 0','ATL',5,120,3,2,1,0,0,0],[2,'Player 1','BOS',4,120,4,5,6,0,0,0]],5));
    return new Response('', {status:429,headers:{'retry-after':'7200'}});
  }};
  const read = createPlayerStats(options);
  const result = await Promise.all([read(kv),read(kv),read(kv)]);
  assert.equal(calls,2);
  assert.equal(result[0].status,'fresh');
  assert.equal(result[0].players[0].last5,24);
  assert.equal(result[0].players[1].last5,null);
  now += 6 * 3600_000;
  const stale = await read(kv);
  assert.equal(stale.status,'stale');
  assert.equal(stale.updated,+day);
  now += 3600_000;
  assert.deepEqual(await createPlayerStats(options)(kv),stale);
  assert.equal(calls,3);
  now = Date.parse('2027-11-01T00:00:00Z');
  assert.equal((await read(kv)).status,'unavailable');
});
test('optional window failure keeps totals, partial or missing league never creates a snapshot', async () => {
  const valid = await createPlayerStats({clock:()=>+day,fetchFn:async url => {
    if (url.includes('LastNGames=5')) throw Error('timeout');
    return Response.json(league);
  }})(db());
  assert.equal(valid.status,'fresh');
  assert.ok(valid.players.every(p=>p.last5 === null));
  for (const reply of [table([[1,'One','BOS',1,10,1,1,1,1,1,1]]), {},null]) {
    const result = await createPlayerStats({clock:()=>+day,fetchFn:async()=>Response.json(reply)})(db());
    assert.equal(result.status,'unavailable');
    assert.equal(result.updated,null);
    assert.deepEqual(result.players,[]);
  }
});
