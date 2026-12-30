// Staged only. All existing monetary writers must be migrated before this
// guard can be enabled. It is NOT protection from older running processes.
const need=(v,msg)=>{if(!v)throw Error(msg)};
export async function withCoinWriter(transaction,writer,work){
  return transaction(async uow=>{
    const m=await uow.get('blt/atomic-writer-mode');
    need(m?.mode==='atomic-fixture-v1'&&writer==='atomic','Legacy/unconfigured writer excluded');
    return work(uow);
  });
}
const fields={PTS:['points'],REB:['reboundsTotal'],AST:['assists'],PRA:['points','reboundsTotal','assists'],PA:['points','assists'],PR:['points','reboundsTotal'],RA:['reboundsTotal','assists'],STL:['steals'],BLK:['blocks'], '3PM':['threePointersMade'],'2PM':['fieldGoalsMade','threePointersMade'],DD:['points','reboundsTotal','assists','steals','blocks']};
export async function settleRegularPro({uid,slipId,transaction,loadOfficialFinal,bltLegResult,bltApplySettlement,clock}){
  need(typeof uid==='string'&&typeof slipId==='string'&&uid.length>0&&slipId.length>0,'Missing account/slip');
  return withCoinWriter(transaction,'atomic',async uow=>{
    const account=await uow.get('blt/acct/'+uid);
    const sk='blt/slips/'+uid,pk='props/picks/'+uid;
    const slips=await uow.get(sk,()=>[]),picks=await uow.get(pk,()=>[]);
    const slip=slips.find(x=>x.id===slipId&&x.uid===uid);
    const pick=picks.find(x=>x.ledgerSlipId===slipId);
    need(account&&slip&&pick&&slip.kind==='single'&&slip.legs.length===1&&pick.kind==='single','No eligible regular Pro record');
    if(slip.status!=='open'){
      need(pick.settlementTxId===slip.settlement?.txId&&pick.result===slip.status.toUpperCase(),'Reconcile settlement before retry');
      return {settled:true,txId:slip.settlement.txId,outcome:pick.result};
    }
    need(pick.result==='PENDING'&&!slip.hold,'Slip cannot settle');
    const leg=slip.legs[0],box=await loadOfficialFinal({gameId:leg.gameId});
    // This resolver is trusted server feed only. Exact identity and finality
    // are required; absent/malformed evidence does NOT settle as a VOID.
    if(!box||String(box.gameId)!==String(leg.gameId)||Number(box.gameStatus)!==3)return {settled:false};
    const playerId=String(leg.playerId||'');
    if(!/^\d+$/.test(playerId))return {settled:false};
    const matches=[...(box.homeTeam?.players||[]),...(box.awayTeam?.players||[])].filter(p=>String(p.personId??p.playerId??'')===playerId);
    if(matches.length!==1)return {settled:false};
    const p=matches[0];
    if(!['0','1'].includes(String(p.played)))return {settled:false};
    if(String(p.played)==='1'&&(!fields[leg.market]||fields[leg.market].some(k=>!Number.isFinite(p.statistics?.[k])||p.statistics[k]<0)))return {settled:false};
    // Existing grader accepts the official player name. Restrict its box to
    // the previously verified unique exact-ID row before invoking it.
    const result=bltLegResult(leg,{...box,homeTeam:{players:[p]},awayTeam:{players:[]}});
    if(!result||!['WON','LOST','VOID'].includes(result.result)||result.why==='Not in the final box score')return {settled:false};
    const time=new Date(clock()).toISOString();
    await bltApplySettlement(uow,slip,[result],result.result,time,{by:'AI settler',source:'Official NBA box score'});
    need(slip.settlement?.txId&&Number.isSafeInteger(slip.payoutC),'Invalid settlement result');
    Object.assign(pick,{result:result.result,settledAt:time,settlementTxId:slip.settlement.txId,stakeMinor:slip.stakeC,payoutMinor:slip.payoutC,pnlMinor:slip.payoutC-slip.stakeC});
    const open=await uow.get('blt/open',()=>[]);
    uow.put(sk,slips);uow.put(pk,picks);uow.put('blt/open',open.filter(x=>!(x.uid===uid&&x.slipId===slipId)));
    const vk='blt/slip-version/'+uid,version=await uow.get(vk,0);
    need(Number.isSafeInteger(version)&&version>=0&&version<Number.MAX_SAFE_INTEGER,'Invalid wallet version');
    uow.put(vk,version+1);
    return {settled:true,txId:slip.settlement.txId,outcome:pick.result};
  });
}
