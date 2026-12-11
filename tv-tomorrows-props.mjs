import {createHash} from 'node:crypto';
import {normalizePersonalTvEntry} from './site/tv-tracker/stats.mjs';

const timeZone='Australia/Melbourne';
const format=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
const book=new Set(['pointsbet','bet365']);
const maxRows=1800;
const clean=(v,max=100)=>typeof v==='string'?v.trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,max):'';
export function melbourneSlateDate(date){
 const fields=Object.fromEntries(format.formatToParts(date).map(x=>[x.type,x.value]));
 return fields.year+'-'+fields.month+'-'+fields.day;
}
export function tomorrowMelbourne(now){
 const next=new Date(melbourneSlateDate(now)+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+1);
 return next.toISOString().slice(0,10);
}
export const tomorrowPropsKey=date=>'tv-tomorrows-props:'+date;

export function normalizeTomorrowRow(input,{date,now}){
 if(!input||!book.has(input.book)||typeof input.odds!=='number'||!Number.isFinite(input.odds)||input.odds<=1||input.odds>10000)return null;
 const values=normalizePersonalTvEntry(input);
 if(!values)return null;
 const {gameId,playerId,market,side,line}=values;
 const playerLabel=clean(input.playerLabel),gameLabel=clean(input.gameLabel);
 const tip=Date.parse(input.tip), observed=Date.parse(input.observed);
 if(!playerLabel||!gameLabel||!Number.isFinite(tip)||!Number.isFinite(observed)||tip<=now.getTime()||
    observed>now.getTime()+90000||observed<now.getTime()-86400000||melbourneSlateDate(new Date(tip))!==date)return null;
 const id=createHash('sha256').update(JSON.stringify([date,gameId,playerId,market,side,line])).digest('hex').slice(0,32);
 return {id,gameId,playerId,market,side,line,playerLabel,gameLabel,tip:new Date(tip).toISOString(),book:input.book,odds:input.odds,observed:new Date(observed).toISOString()};
}
export function normalizeTomorrowRows(inputs,options){
 if(!Array.isArray(inputs)||inputs.length>maxRows)return null;
 const rows=new Map();
 for(const input of inputs){
  const row=normalizeTomorrowRow(input,options);
  if(!row)return null;
  const prev=rows.get(row.id);
  if(!prev||row.observed>prev.observed)rows.set(row.id,row);
 }
 return [...rows.values()].sort((a,b)=>a.tip.localeCompare(b.tip)||a.playerLabel.localeCompare(b.playerLabel)||
  a.market.localeCompare(b.market)||a.line-b.line||a.side.localeCompare(b.side));
}
export async function tomorrowCatalog(kv,now){
 const date=tomorrowMelbourne(now), value=await kv.get(tomorrowPropsKey(date));
 const rows=Array.isArray(value?.rows)?value.rows.slice(0,maxRows).flatMap(row=>{
  const trusted=Date.parse(row?.observed)>=now.getTime()-(value.source==="haterpicks"?20*60_000:86400000)?normalizeTomorrowRow(row,{date,now}):null;
  return trusted?[trusted]:[];
 }):[];
 return {date,rows};
}
export function exactTomorrowSelection(rows,input){
 if(!input||typeof input.catalogId!=='string')return null;
 const requested=normalizePersonalTvEntry(input);
 if(!requested)return null;
 const row=rows.find(x=>x.id===input.catalogId);
 if(!row||['gameId','playerId','market','side','line'].some(k=>row[k]!==requested[k]))return null;
 return row;
}

const vendorMarkets=Object.freeze({NBA_POINTS:'PTS',NBA_REBOUNDS:'REB',NBA_ASSISTS:'AST',NBA_STEALS:'STL',NBA_BLOCKS:'BLK',NBA_THREES:'FG3M',NBA_PRA:'PRA',NBA_PR:'PR',NBA_PA:'PA',NBA_RA:'RA'});
export function catalogFromHaterPicks(payload,now){
 const date=tomorrowMelbourne(now), rows=[];
 for(const item of (payload?.data?.markets??[])){
  const market=vendorMarkets[item.market];
  if(!market||!Number.isFinite(item.line))continue;
  for(const vendor of ['pointsbet','bet365']){
   const quote=item.prices?.[vendor], lastSeen=Date.parse(quote?.scraped_at);
   if(quote?.current!==true||!Number.isFinite(lastSeen)||now.getTime()-lastSeen>20*60_000)continue;
   for(const side of ['over','under']){
    const row=normalizeTomorrowRow({gameId:String(item.espn_game_id??''),playerId:String(item.espn_player_id??''),
     playerLabel:item.player_name,gameLabel:item.matchup,tip:item.game_start_iso,observed:quote.scraped_at,
     book:vendor,market,side,line:item.line,odds:quote[side]},{date,now});
    if(row)rows.push(row);
   }
  }
 }
 return normalizeTomorrowRows(rows.slice(0,maxRows),{date,now})??[];
}
// A single server-wide fetch serves the whole board. The key never reaches a browser.
let inFlight=null,lastAttempt=0;
export async function refreshTomorrowProps(kv,now,{apiKey,displayApproved,fetcher=fetch}={}){
 if(!apiKey||!displayApproved)return;
 if(inFlight)return inFlight;
 if(Date.now()-lastAttempt<5*60_000)return;
 lastAttempt=Date.now();
 inFlight=(async()=>{
  try{
   const r=await fetcher('https://www.haterpicks.app/api/v1/props?sport=nba',{
    headers:{Authorization:'Bearer '+apiKey,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!r.ok)return;
   const payload=await r.json();
   if(!Array.isArray(payload?.data?.markets))return;
   const date=tomorrowMelbourne(now);
   const rows=catalogFromHaterPicks(payload,now);
   await kv.set(tomorrowPropsKey(date),{source:'haterpicks',rows});
  }catch{}
 })().finally(()=>{inFlight=null});
 return inFlight;
}
