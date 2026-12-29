import test from 'node:test';
import assert from 'node:assert/strict';
import { combineKingProps, kingPropRows } from '../site/court-kings/king-props.mjs';
import { freezePregameQualifyingProps, gradeScorecardSnapshot } from '../site/court-kings/top-group.mjs';
import { getWeekResults } from '../site/court-kings/scorecard-server.mjs';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';
import { replayAdditions } from '../king-prop-replay.mjs';
import { advance, dayNumber, openingPoints } from '../king-prop-rule.mjs';
import { confirmedPicks, createKingFeed } from '../king-prop-feed.mjs';

const nowMs=Date.parse('2026-12-28T21:00:00Z');
const row={ id:'one',espnGameId:'1',espnPlayerId:'2',gameKey:'DEN-BOS',market:'pts',side:'over',
  line:12.5,player:'Test Player', team:'DEN',gameState:'pre',tipISO:'2026-12-28T22:00:00Z' };
const slate={props:[row],kingProps:{ids:['one'],until:nowMs+60000}};
test('King sources are independent, full-line only, frozen before tip, and graded once outside Elite',()=>{
  assert.equal(combineKingProps([row],[{...row,id:'other'}]).length,1);
  for (const invalid of [{market:'ast'},{side:'under'},{gameState:'in'},{isQueenAltLine:true},{isAltLine:true},{oddsStale:true}])
    assert.deepEqual(kingPropRows({...slate,props:[{...row,...invalid}]},nowMs),[]);
  assert.deepEqual(kingPropRows(slate,nowMs+60000),[]);
  assert.deepEqual(kingPropRows({...slate,stale:true},nowMs),[]);
  const legacy={idsBySignal:new Map([['King', new Set(['one'])]])};
  const under = {...row, side:'under'};
  assert.deepEqual(freezePregameQualifyingProps({
    slate:{...slate,props:[under]}, nowMs, signalEvaluation:legacy,
  }).kingEntries ?? [], []);
  for (const [input,signalEvaluation] of [[slate,null],[{props:[row]},legacy],[slate,legacy]]) {
    const frozen=freezePregameQualifyingProps({slate:input,nowMs,signalEvaluation});
    assert.equal(frozen.kingEntries.length,1);
    const after=freezePregameQualifyingProps({slate:input,nowMs:nowMs+3700000,existingStore:frozen});
    assert.deepEqual(after.kingEntries,frozen.kingEntries);
    assert.equal(gradeScorecardSnapshot(after).signalsBreakdown.King.summary.pending,1);
    const graded=gradeScorecardSnapshot(after,new Map([['1',{officialFinal:true,playersById:new Map([['2',{pts:13}]])}]]));
    assert.equal(graded.signalsBreakdown.King.summary.hits,1);
    assert.equal(graded.summary.hits,0);
    assert.equal(guestSettledScorecard(graded).allResults.length,0);
  }
});
test('Only an exact verified team and five confirmed starters can add an independent pick',()=>{
  const games=[{date:'2026-12-28',datetime:row.tipISO,id:12,visitor_team:{id:17,abbreviation:'DEN'},home_team:{id:18,abbreviation:'BOS'}}];
  const group={team_id:17,game_id:12,status:'confirmed',updated_at:new Date(nowMs-1).toISOString(),
    lineup:[1,2,3,4,5].map(id=>({player:{id,first_name:id===1?'Test':String(id),last_name:'Player'}}))};
  const picks=g=>confirmedPicks(slate,games,[g],{'2':{trigger:dayNumber('2026-12-27')}},{days:[1]},nowMs);
  assert.deepEqual(picks(group),[row]);
  for(const change of [{status:'expected'},{team_id:18},{game_id:7},{lineup:group.lineup.slice(1)},{updated_at:row.tipISO}])
    assert.deepEqual(picks({...group,...change}),[]);
});
test('Synthetic definition cannot extend an active window, and a partial or late quote cannot set a line',()=>{
  const cfg={steps:[0,1,2,['>',4,3]],a:0,b:1,sample:2,decision:3,n:4,avg:3,days:[1]};
  const p={};
  const play=date=>advance(p,{date,minutes:30,points:29,starter:true,opening:19.5},cfg).selected;
  assert.equal(play('2026-12-25'),false);
  assert.equal(play('2026-12-26'),true);
  assert.equal(play('2026-12-27'),false);
  assert.throws(()=>play('2026-12-27'));
  const q={player_id:1,game_id:2,vendor:'A',line_value:'23.5',prop_type:'points',opened_at:new Date(nowMs).toISOString(),
    market:{type:'over_under',over_odds:-105,under_odds:-103}};
  assert.equal(openingPoints([q,{...q,opened_at:row.tipISO,line_value:100},{...q,market:{type:'milestone'}}],2,1,row.tipISO),23.5);
});
test('The dated replay is displayed with losses, never counted twice or copied to guest or Elite records',async()=>{
  const week=await getWeekResults({kv:{get:async()=>null},nowMs,replayAdditions});
  assert.deepEqual(week.signals.King,{hits:10,misses:2});
  assert.equal(week.all.hits,0);
  assert.equal(replayAdditions(week.kingHistory,'2026-12-28').length,0);
  assert.equal(replayAdditions([{...week.kingHistory[0],line:28.5}],'2026-12-28').length,11);
  const html=renderPropScorecardHtml({selectedSignal:'King',week});
  assert.match(html,/83\.3%/);
  assert.match(html,/10 hits · 2 misses/);
  assert.equal((html.match(/data-king-result/g)||[]).length,12);
  assert.ok(html.indexOf('data-signal="King"')<html.indexOf('data-signal="Queen"'));
  assert.doesNotMatch(renderPropScorecardHtml({selectedSignal:'King',scorecardData:{guest:true},week}),/Devin Booker|Replay opening line/);
});

test('The configured minimum includes each distinct full Points Over even without season data', async () => {
  const exact = { ...row, dvpRank: 22, hits: 10, misses: 0, zones: { rim: { fga: 12, oppRank: 30 } } };
  const invalid = [
    { zones: { rim: { fga: 11, oppRank: 30 } } }, { side: 'under' }, { market: 'reb' },
    { isAltLine: true }, { oddsStale: true }, { gameState: 'in' }, { status: 'Out' }
  ].map((change, i) => ({ ...exact, id: 'reject' + i, line: 30 + i, ...change }));
  const props = [exact, { ...exact, id: 'duplicate' }, { ...exact, id: 'two', line: 13.5, dvpRank: 25 }, ...invalid];
  const disabled = createKingFeed({ env: { CK_KP_CROWN_MIN: 'invalid' } });
  assert.deepEqual((await disabled(null, { props }, null, nowMs)).kingProps.ids, []);
  const { scorePropRow } = await import('../site/court-kings/scoring.mjs');
  const feed = createKingFeed({ env: { CK_KP_CROWN_MIN: String(scorePropRow(exact).score) } });
  const member = await feed(null, { props }, null, nowMs);
  assert.deepEqual(member.kingProps, { ids: ['one', 'two'], until: nowMs + 16 * 60000 });
  const reordered = await feed(null, { props: [props[2], props[0]] }, null, nowMs);
  assert.deepEqual(reordered.kingProps, member.kingProps);
  assert.deepEqual(member.props, props);
  const frozen = freezePregameQualifyingProps({ slate: member, nowMs });
  assert.deepEqual(frozen.kingEntries.map(r => r.line), [12.5, 13.5]);
  assert.deepEqual(kingPropRows(member, Date.parse(row.tipISO)), []);
});
