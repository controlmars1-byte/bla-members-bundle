// Bounded read-only one-card review; never writes a grade into a card.
import {gradeComparedMatchup} from './compare-own-opening-lines.mjs';
import {verifyOwnOpeningLine,verifyStartingSlot} from './verified-cohort-input.mjs';
const markets={pts:'points',reb:'rebounds',ast:'assists',pr:'points_rebounds',
  pa:'points_assists',ra:'rebounds_assists',pra:'points_rebounds_assists',fg3m:'threes',
  blk:'blocks',stl:'steals'};
const legit=x=>Number.isSafeInteger(x)&&x>0;
const bounded=(data)=>Array.isArray(data)&&data.length<=500;
export async function reviewOneMatchup({opponentId,position,side,market,vendor,games,confirmedProjections,actualStarters,selectComparable,read}={}){
  const propType=Object.hasOwn(markets,market)?markets[market]:null;
  const no=reason=>({available:false,reason});
  if(!propType||!legit(opponentId)||typeof vendor!=='string'||!vendor||
    typeof read!=='function'||typeof selectComparable!=='function'||
    !Array.isArray(games)||games.length!==10||new Set(games.map(g=>g?.gameId)).size!==10||
    games.some((g,i)=>!legit(g?.gameId)||!legit(g.teamId)||opponentId===g.teamId||
      g.opponentId!==opponentId||g.status!=='final'||!Number.isFinite(g.tipAt)||
      (i>0&&g.tipAt>=games[i-1].tipAt))) return no('unverified-opponent-schedule');
  const selected=[];
  for(const game of games){
    const slot=verifyStartingSlot({...game,position},confirmedProjections,actualStarters);
    if(!slot)return no('unverified-lineup-slot');
    const comp=await selectComparable(slot,game);
    if(comp===undefined)return no('unverified-comparison-role');
    if(comp===null)continue; // explicitly not similar based on verified role and minutes
    if(comp.playerId!==slot.playerId||comp.gameId!==game.gameId||
      !Number.isFinite(comp.minutes)||comp.minutes<28||!Number.isFinite(comp.actual)||comp.actual<0) return no('unverified-comparison-box');
    selected.push({...game,...slot,minutes:comp.minutes,actual:comp.actual});
  }
  if(selected.length<5||selected.filter(g=>games.slice(0,5).some(x=>x.gameId===g.gameId)).length<3)return no('insufficient-comparables');
  let rows=[];
  try{
    for(const g of selected){
      const opening=await read('/nba/v2/odds/player_props/opening',{
        game_id:g.gameId,player_id:g.playerId,prop_type:propType,vendors:[vendor]});
      if(!bounded(opening))return no('unverified-opening-response');
      const l=verifyOwnOpeningLine({...g,propType,vendor},opening);
      if(!l)return no('unverified-comparable-opening-line');
      rows.push({...g,...l,market,side,eligibleComparable:true});
    }
  }catch{return no('opening-feed-unavailable');}
  const result=gradeComparedMatchup({games:games.map(g=>g.gameId),opponentId,market,side,position,preGameLineSource:'verified-opening-lines'},rows);
  const estimatedComparisons=rows.filter(r=>r.benchmarkKind==='estimated-median').length;
  return result?{available:true,grade:result.grade,l5:result.l5,l10:result.l10,estimatedComparisons,estimated:estimatedComparisons>0}:no('insufficient-scored-comparables');
}
