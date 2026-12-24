// Atomic V2 Pro settlement candidate; never mounted/imported by the live
// legacy timer. Exact official game + player identity and final stat required.
// Missing evidence holds, never grades zero or defaults a player to VOID.
const need=(v,m)=>{if(!v)throw Error(m)};
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const validStat=x=>Number.isFinite(x)&&x>=0;
function stat(m,s){
  const fields={PTS:['points'],REB:['reboundsTotal'],AST:['assists'],PRA:['points','reboundsTotal','assists'],
    PA:['points','assists'],PR:['points','reboundsTotal'],RA:['reboundsTotal','assists'],
    STL:['steals'],BLK:['blocks'],'3PM':['threePointersMade'],'2PM':['fieldGoalsMade','threePointersMade'],DD:['points','reboundsTotal','assists','steals','blocks']};
  const keys=fields[m];
  if(!keys||!keys.every(k=>validStat(s?.[k])))return null;
  if(m==='2PM')return s.fieldGoalsMade>=s.threePointersMade?s.fieldGoalsMade-s.threePointersMade:null;
  if(m==='DD')return keys.filter(k=>s[k]>=10).length>=2?1:0;
  return keys.reduce((n,k)=>n+s[k],0);
}
export function exactOfficialLegResult(leg,box){
  if(!leg||!box||!/^\d{10}$/.test(String(leg.gameId))||!/^\d+$/.test(String(leg.playerId))||
     String(box.gameId)!==String(leg.gameId)||Number(box.gameStatus)!==3||!['over','under'].includes(leg.side)||!Number.isFinite(leg.line))return null;
  const all=[...(Array.isArray(box.homeTeam?.players)?box.homeTeam.players:[]),...(Array.isArray(box.awayTeam?.players)?box.awayTeam.players:[])];
  const rows=all.filter(p=>String(p.personId??p.playerId??'')===String(leg.playerId));
  if(rows.length!==1)return null;
  const p=rows[0];
  if(String(p.played)==='0')return {result:'VOID',stat:null,why:'Official did not play'};
  if(String(p.played)!=='1')return null;
  const value=stat(leg.market,p.statistics);
  if(value===null)return null;
  if(value===leg.line)return {result:'VOID',stat:value,why:'Push'};
  return {result:(leg.side==='over'?value>leg.line:value<leg.line)?'WON':'LOST',stat:value};
}
export async function settleIntegratedPro({uid,slipId,transaction,loadOfficialFinal,bltPost,clock}){
  need(typeof uid==='string'&&uid&&typeof slipId==='string'&&slipId,'Missing identity');
  return transaction(async uow=>{
    const mode=await uow.get('blt/atomic-writer-mode'),account=await uow.get('blt/acct/'+uid);
    const sk='blt/slips/'+uid,vk='blt/slip-version/'+uid;
    const slips=await uow.get(sk,()=>[]),slip=slips.find(s=>s.uid===uid&&s.id===slipId&&s.settlementMode==='atomic-pro-v2');
    need(mode?.mode==='atomic-fixture-v2'&&account?.uid===uid&&slip&&integer(slip.stakeC)&&slip.stakeC>0&&Array.isArray(slip.legs)&&[1,2].includes(slip.legs.length),'Reconcile authoritative record');
    const key='blt/settlement-receipt/'+uid+'/'+slipId;
    const replay=await uow.get(key);
    if(replay){need(slip.settlement?.txId===replay.txId&&slip.status===replay.outcome.toLowerCase(),'Reconcile settlement receipt');return replay}
    need(slip.status==='open'&&!slip.hold,'Record not open');
    const results=[];
    for(const leg of slip.legs){
      const evidence=await loadOfficialFinal({uow,gameId:leg.gameId});
      // Collector is trusted official score service. The raw final box must
      // match exact accepted game ID; no requester data is accepted.
      if(evidence?.source!=='NBA:official-boxscore'||evidence.verified!==true)return {settled:false,reason:'Official final unavailable'};
      const r=exactOfficialLegResult(leg,evidence.box);
      if(!r)return {settled:false,reason:'Exact final evidence missing'};
      results.push(r);
    }
    let outcome,payoutC;
    if(results.some(r=>r.result==='LOST')){outcome='LOST';payoutC=0}
    else if(results.every(r=>r.result==='VOID')){outcome='VOID';payoutC=slip.stakeC}
    else if(results.every(r=>r.result==='WON')){
      // For two wins use the immutable combined quoted price, never the
      // product of individual displayed prices.
      if(!Number.isFinite(slip.odds)||slip.odds<=1||slip.legs.length===2&&!slip.combinedQuoteId)return {settled:false,reason:'Accepted price missing'};
      outcome='WON';payoutC=Math.round(slip.stakeC*slip.odds);
    }else return {settled:false,reason:'Verified partial-void combined price unavailable'};
    need(integer(payoutC),'Invalid payout');
    const time=new Date(clock()).toISOString();
    const tx=await bltPost(uow,uid,outcome==='WON'?'win':outcome==='VOID'?'void':'loss',payoutC,time,{slipId,ref:'settle-v2:'+slipId,audit:{by:'AI settler',source:'Official NBA box score'}});
    need(tx&&tx.uid===uid&&tx.slipId===slipId&&tx.amountC===payoutC&&typeof tx.id==='string'&&tx.id,'Settlement credit mismatch');
    slip.legs=slip.legs.map((l,i)=>({...l,result:results[i].result,stat:results[i].stat,why:results[i].why||null}));
    slip.status=outcome.toLowerCase();slip.payoutC=payoutC;slip.settledAt=time;slip.settleCount=1;slip.settlement={txId:tx.id,source:'Official NBA box score',ref:'settle-v2:'+slipId};
    const version=await uow.get(vk,0);need(integer(version)&&version<Number.MAX_SAFE_INTEGER,'Wallet version invalid');
    uow.put(sk,slips);uow.put(vk,version+1);
    const receipt={settled:true,txId:tx.id,slipId,outcome,stakeMinor:slip.stakeC,payoutMinor:payoutC,pnlMinor:payoutC-slip.stakeC,acknowledgedVersion:version+1};
    uow.put(key,receipt);return receipt;
  });
}
