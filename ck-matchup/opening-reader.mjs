// Read-only opening-line adapter. Caller supplies the existing server-only key
// and shared rate gate. No boot integration or member-visible actions.
const market=new Set(['points','rebounds','assists','points_rebounds','points_assists','rebounds_assists','points_rebounds_assists','threes','blocks','steals']);
const id=x=>Number.isSafeInteger(x)&&x>0;
export function makeOpeningReader(key,{gate,request=fetch,now=Date.now,deadlineMs=180000}={}){
 if(typeof gate!=='function'||typeof request!=='function'||typeof now!=='function'||typeof key!=='string'||!key.trim()||
   !Number.isFinite(deadlineMs)||deadlineMs<1000||deadlineMs>240000)throw Error('opening reader unavailable');
 const deadline=now()+deadlineMs;
 let calls=0;
 return async(path,params)=>{
  const {game_id,player_id,prop_type,vendors}=params??{};
  if(path!=='/nba/v2/odds/player_props/opening'||!id(game_id)||!id(player_id)||!market.has(prop_type)||
    !Array.isArray(vendors)||vendors.length!==1||typeof vendors[0]!=='string'||!(/^[a-z0-9_]{2,20}$/).test(vendors[0])||
    Object.keys(params).some(k=>!['game_id','player_id','prop_type','vendors'].includes(k))||
    ++calls>10||now()>=deadline) throw Error('opening read unavailable');
  const url=new URL('https://api.balldontlie.io/nba/v2/odds/player_props/opening');
  for(const k of ['game_id','player_id','prop_type'])url.searchParams.set(k,String(params[k]));
  url.searchParams.set('vendors[]',vendors[0]);
  const r=await gate(()=>{
    const remaining=deadline-now();
    if(remaining<1)throw Error('opening read expired');
    return request(url,{headers:{Authorization:key.trim()},redirect:'error',signal:AbortSignal.timeout(Math.max(1,Math.floor(Math.min(8000,remaining))))});
  });
  if(!r?.ok||now()>=deadline)throw Error('opening feed unavailable');
  const payload=await r.json();
  if(now()>=deadline||!Array.isArray(payload?.data)||payload.data.length>500||payload?.meta?.next_cursor!=null)
    throw Error('opening response incomplete');
  return payload.data;
 };
}
