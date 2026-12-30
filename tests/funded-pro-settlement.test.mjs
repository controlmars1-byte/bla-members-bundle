import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {inCoinTransaction,regularProDestination,commitCoinSlip} from '../funded-coin-server.mjs';
import {currentProPlan} from '../current-pro-plan.mjs';
import {withCoinWriter,settleRegularPro} from '../funded-pro-settlement.mjs';
let PGlite;try{({PGlite}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('single regular settlement: official final ID, credit once, history and current bankroll are coherent',{skip:!PGlite&&'requires disposable embedded PG'},async()=>{
  const source=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
  const take=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return source.slice(i,j)};
  const actual=runInNewContext([
    take('var BK =','var BLT_LOCK'),take('class BltErr','var bltTok'),take('var r22 =',';')+';',
    take('var bltName =','// One unit of work'),take('async function bltPost','// ---- NBA feeds'),
    take('function bltPlayer','var bltLast'),take('function bltNewSlip','async function bltOpenAccount'),
    take('function ckPickHistoryCard','async function ckMemberBetHistory'),
    '({bltPost,bltNewSlip,bltLegResult,bltApplySettlement,ckPickHistoryCard})'
  ].join('\n'));
  const db=await PGlite.create();
  let serial=Promise.resolve(),fault=false,now=Date.parse('2026-12-24T02:00:00Z');
  const transaction=work=>{const go=serial.then(()=>inCoinTransaction(async()=>({query:async(s,p)=>{
    if(fault&&s.startsWith('INSERT')&&p[0]==='props/picks/fixture')throw Error('injected history write failure');
    return (await db.query(s,p)).rows;
  },close:async()=>{}}),work));serial=go.catch(()=>{});return go};
  const read=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
  await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
  const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb)',[k,JSON.stringify(v)]);
  try{
    await put('blt/atomic-writer-mode',{mode:'atomic-fixture-v1'});
    await put('blt/acct/fixture',{uid:'fixture',balanceC:50000,months:[],playPct:3});
    await put('blt/config',{enabled:true});
    const leg={id:'prop',quoteId:'quote',line:14.5,decimalOdds:1.5};
    const q={...leg,playerId:'123',eventId:'0022600101',open:true,kind:'regular',expiresAt:now+100000,tipAt:now+200000,
      settlementLeg:{playerId:'123',gameId:'0022600101',player:'Fixture Player',market:'PTS',side:'over',lineNum:14.5,odds:1.5}};
    const receipt=await commitCoinSlip({destination:'pro',slot:null,idempotencyKey:'key',expectedVersion:0,debitMinor:1500,combinedQuoteId:null,decimalOdds:1.5,legs:[leg]},{
      uid:'fixture',transaction:work=>withCoinWriter(transaction,'atomic',work),bltPost:actual.bltPost,clock:()=>now,
      resolveQuote:async()=>({verified:true,source:'fixture',decimalOdds:1.5,legs:[q],expiresAt:q.expiresAt}),
      prepareDestination:regularProDestination({clock:()=>now,makeSlip:actual.bltNewSlip,loadApprovedPlan:async({account,requestedMinor,uow})=>currentProPlan({account,requestedMinor,slips:await uow.get('blt/slips/fixture',()=>[]),dayStartMs:now})})
    });
    assert.equal(receipt.acknowledgedDebitCoins,15);
    const slip=(await read('blt/slips/fixture'))[0];
    assert.equal((await read('blt/acct/fixture')).balanceC,48500);
    const context={uid:'fixture',slipId:slip.id,transaction,bltLegResult:actual.bltLegResult,bltApplySettlement:actual.bltApplySettlement,clock:()=>now};
    const settle=box=>settleRegularPro({...context,loadOfficialFinal:async()=>box});
    const final={gameId:'0022600101',gameStatus:3,homeTeam:{players:[{personId:123,name:'Fixture Player',played:'1',statistics:{points:16}}]},awayTeam:{players:[]}};
    // This is explicitly synthetic final box evidence. Never reads real games.
    assert.deepEqual(await settle({...final,gameStatus:2}),{settled:false});
    assert.deepEqual(await settle({...final,gameId:'0022600102'}),{settled:false});
    assert.deepEqual(await settle({...final,homeTeam:{players:[{...final.homeTeam.players[0],personId:999}]}}),{settled:false});
    assert.deepEqual(await settle({...final,homeTeam:{players:[{...final.homeTeam.players[0],statistics:{}}]}}),{settled:false});
    // Legacy writer and settlement are directed through shared staged guard;
    // independent old production processes are explicitly not protected by it.
    await assert.rejects(withCoinWriter(transaction,'legacy',async u=>u.put('blt/acct/fixture',{balanceC:0})),/excluded/);
    fault=true;await assert.rejects(settle(final),/injected/);fault=false;
    assert.equal((await read('blt/acct/fixture')).balanceC,48500);
    assert.equal((await read('props/picks/fixture'))[0].result,'PENDING');
    assert.equal((await read('blt/slips/fixture'))[0].status,'open');
    const [a,b]=await Promise.all([settle(final),settle(final)]);
    assert.deepEqual(a,b);assert.equal(a.outcome,'WON');
    const account=await read('blt/acct/fixture'),pick=(await read('props/picks/fixture'))[0],slips=await read('blt/slips/fixture');
    assert.equal(account.balanceC,50750);assert.equal(pick.pnlMinor,750);assert.equal(pick.payoutMinor,2250);
    assert.equal(actual.ckPickHistoryCard(pick).outcome,'HIT');
    assert.equal((await read('blt/tx/fixture/2026-12')).length,2);
    assert.equal((await read('blt/open')).length,0);assert.equal(await read('blt/slip-version/fixture'),2);
    const next=currentProPlan({account,slips,dayStartMs:now});
    assert.equal(next.stakeMinor,1037); // floor(507.50*5%)-15.00, not pending return.
  }finally{await db.close()}
});
