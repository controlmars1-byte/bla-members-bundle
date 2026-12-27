import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {guestSettledTiffany,guestSettledScorecard,readPublishedGuestScorecard} from '../site/court-kings/guest-settled-view.mjs';
const settled={publicSettledEligible:true,player:'Synthetic result',team:'LAL',game:'LAL @ BOS',market:'pts',marketLabel:'Points',side:'over',line:10.5,finalStat:12,grade:'hit',passedChecks:['private-rule'],signals:['private-signal'],originalScore:95};
const marker='PRIVATE_SYNTHETIC_ONLY';
// Owner, 26 Dec 2026: visitors see the same player cards and breakdown; no private research cards, Tiffany or AI Watching picks, or coins.
test('guest slate drops private and Tiffany picks and never offers coins',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8'),body=server.slice(server.indexOf('async function handleGuestApi'),server.indexOf('async function handle(req, deps)'));
 const slate=body.slice(body.indexOf('route === "court-kings/slate"'),body.indexOf('route === "court-kings/player-stats"'));assert.match(slate,/ckPublicSlate\(/);assert.match(slate,/testerCards: \[\]/);assert.doesNotMatch(slate,/ckResearchCards|kv2\.get/);
 const src=n=>{const a=server.indexOf('function '+n+'(');return server.slice(a,server.indexOf('\n}\n',a)+2);};
 const ckPublicSlate=new Function(src('ckAiWatchingSource')+src('ckPublicSlate')+'return ckPublicSlate;')();
 const out=ckPublicSlate({props:[{player:'Open',source:'BALLDONTLIE',coinEligible:true},{player:marker,source:'AI Watching Card'},{player:marker,source:'Tiffany_AI Board'},{player:marker,source:'x',bookmaker:'Tiffany_AI'}],counts:{totalProps:4,coinEligibleProps:4}});
 assert.deepEqual(out.props,[{player:'Open',source:'BALLDONTLIE',coinEligible:false}]);assert.deepEqual(out.counts,{totalProps:1,coinEligibleProps:0});assert.ok(!JSON.stringify(out).includes(marker));
});
test('mixed frozen/pre-tip/pending/ambiguous statuses fail closed; only settled survives',()=>{
 const rows=[settled,{...settled,player:marker,status:'FROZEN_PRETIP'},{...settled,player:marker,pending:true},{...settled,player:marker,grade:'pending'},{...settled,player:marker,publicSettledEligible:false}];
 const out=guestSettledScorecard({slateDate:'2026-12-25',allResults:rows,signalsBreakdown:{King:{available:true,allResults:rows}},private:marker});assert.equal(out.allResults.length,1);assert.deepEqual(Object.keys(out.signalsBreakdown).sort(),['King','Queen']);assert.equal(out.signalsBreakdown.King.allResults.length,1);assert.ok(!JSON.stringify(out).includes(marker));assert.ok(!JSON.stringify(out).includes('private-rule'));assert.equal(out.allResults[0].originalScore,undefined);
 const leg={player:'Synthetic winner',market:'pts',line:10.5,game:'LAL @ BOS'},days=[{day:1,result:'WON',legs:[leg]},{day:2,result:'WON',status:'FROZEN_PRETIP',legs:[{...leg,player:marker}]},{day:3,result:'PENDING',legs:[{...leg,player:marker}]},{day:4,result:'WON',outcome:'LOST',legs:[{...leg,player:marker}]},{day:5,result:'WON',legs:[{...leg,pending:true,player:marker}]}];
 const t=guestSettledTiffany({days});assert.equal(t.days.length,1);assert.ok(!JSON.stringify(t).includes(marker));
});
test('cached guest settled record is re-allowlisted, never returned as arbitrary persisted object',async()=>{
 const live=guestSettledScorecard({slateDate:'2026-12-25',allResults:[settled]});
 const projection={...live,private:marker,pendingPicks:[marker],allResults:[{...live.allResults[0],private:marker},{...live.allResults[0],snapshotKey:'public-result-2',player:marker,status:'FROZEN_PRETIP'}]};
 const out=await readPublishedGuestScorecard({get:async()=>({schema:3,completion:{complete:true,slateDate:live.slateDate,source:'espn_scoreboard_and_boxscore',scheduledGames:1,terminalGames:1,checkedAt:'2026-12-26T06:00:00Z'},projection})},live);assert.equal(out.allResults.length,1);assert.equal(out.summary.pending,0);assert.ok(!JSON.stringify(out).includes(marker));
});
test('guest source route guard and service worker refuse private code/API cache paths',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8'),sw=readFileSync(new URL('../site/sw.js',import.meta.url),'utf8');assert.match(server,/privateSource && !\(await signedInMember\(req\)\)/);assert.match(server,/privateSource \|\| noIndexShell \? "private, no-store"/);assert.match(sw,/\.netlify\/functions\/api/);assert.match(sw,/!response.redirected/);assert.match(server,/guestNoIndex \? \{"x-robots-tag":"noindex, follow"\}/);assert.match(sw,/private\|no-store/);
});

test('public app dependency graph never eagerly imports member slip engine',()=>{const shell=readFileSync(new URL('../site/foundations/experience-shell.js',import.meta.url),'utf8');assert.doesNotMatch(shell,/^import .*slip-drawer/m);assert.match(shell,/if\(path==='\/props'\)return/);assert.match(shell,/import\('\.\.\/court-kings\/slip-drawer\.js'\)/);});
