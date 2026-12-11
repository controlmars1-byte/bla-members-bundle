// Bounded shot chart work after base card stats. One read per exact player/fixture.
const scoreMarket = new Set(['pts','pr','pa','pra']);
export function groupChartCandidates(candidates,clock=Date.now){
 const groups=new Map();
 for(const c of candidates){
  const {target:t,card}=c??{};
  const tip=Date.parse(card?.tipAEDT);
  if(!scoreMarket.has(c?.market)||!Number.isSafeInteger(t?.playerId)||t.playerId<1||
    !Number.isSafeInteger(t?.gameId)||t.gameId<1||!Number.isSafeInteger(t?.season)||
    !Number.isFinite(tip)||tip<=clock()||Date.parse(t.tipAt)!==tip||
    t.game!==card.game||t.player!==card.player||!card.id)continue;
  const key=JSON.stringify([t.playerId,t.gameId,t.season,tip,t.player,t.game]);
  if(!groups.has(key))groups.set(key,{tip,entries:new Map()});
  groups.get(key).entries.set(card.id,c);
 }
 return [...groups.values()].sort((x,y)=>x.tip-y.tip).map(g=>[...g.entries.values()].sort((a,b)=>a.card.id.localeCompare(b.card.id)));
}
export async function runChartRollout({candidates,read,accept,clock=Date.now,limit=4,log=()=>{}}){
 const cap=Number.isSafeInteger(limit)&&limit>0?Math.min(4,limit):4;
 let attempted=0;
 for(const group of groupChartCandidates(candidates,clock)){
  if(attempted>=cap)break;
  if(Date.parse(group[0].card.tipAEDT)-clock()<30000)continue;
  attempted++;
  try {
   const r=await read(group[0],typeof accept==='function'?data=>{
    if(!data||Date.parse(group[0].card.tipAEDT)<=clock())return;
    for(const c of group)accept(data,c);
   }:undefined);
   log(r);
   if([401,403,429].includes(r?.http))break;
  } catch {log({reason:'chart-read-unavailable'});}
 }
}
