/** Pure BALLDONTLIE full-game shots to ckBuildMemberShotChart inputs. No I/O. */
export const ZONES=Object.freeze(["rim","paint","midRange","leftCorner","rightCorner","aboveArc"]);
const MARKET=/^(alt)?(points|pra|pa|pr|ptsrebast|ptsast|ptsreb|pointsreboundsassists|pointsassists|pointsrebounds)$/;
const TYPES=new Set(["regular","playoffs","playin","ist"]);
const counts=()=>Object.fromEntries(ZONES.map(z=>[z,{made:0,attempted:0}]));
const id=x=>Number.isSafeInteger(x)&&x>0;
const uint=x=>Number.isSafeInteger(x)&&x>=0;
const text=x=>typeof x==="string"&&!!x.trim();
const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&
  Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const time=x=>typeof x==="string"&&day(x.slice(0,10))&&
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(x)
  ?Date.parse(x):NaN;
const played=x=>typeof x==="string"&&/^\d{1,3}(?::[0-5]\d)?$/.test(x)&&
  x.split(":").some(n=>Number(n)>0);

export function memberDisplayPct(made,attempted){
  if(!uint(made)||!id(attempted)||attempted>10000||made>attempted)return null;
  const whole=Math.floor(made*100/attempted);
  return whole===79?80:Math.floor(whole/10)*10;
}
export function zoneTone(pct){return !uint(pct)||pct>100?null:pct<30?"red":pct<=50?"gray":"green";}
const shotLabels=new Map([
  ["restricted area",["rim",2]],["in the paint (non-ra)",["paint",2]],["mid-range",["midRange",2]],
  ["left corner 3",["leftCorner",3]],["right corner 3",["rightCorner",3]],
  ["above the break 3",["aboveArc",3]],["backcourt",["offChart",3]]
]);
const fail=reason=>({eligible:false,reason,shotChartInputs:null,view:null});

function verifyGame(entry,target,checkOpponent){
  const {game,box,boxPeriod,shots,exhausted}=entry??{};
  if(!game||!box||!Array.isArray(shots)||exhausted!==true||!id(game.id)||game.id===target.gameId||
    game.status_state!=="final"||game.postponed===true||!id(game.season)||
    !day(game.date)||game.date>target.providerDate||!(time(game.datetime)<time(target.tipAt))||
    !id(game.home_team?.id)||!id(game.visitor_team?.id)||game.home_team.id===game.visitor_team.id||
    box.game?.id!==game.id||box.game?.date!==game.date||boxPeriod!==0||(box.period!=null&&box.period!==0)||box.player?.id!==target.playerId||
    !played(box.min)||!uint(box.fgm)||!uint(box.fga)||box.fgm>box.fga||shots.length!==box.fga)return null;
  const team=box.team?.id;
  const opponent=game.home_team.id===team?game.visitor_team.id:game.visitor_team.id===team?game.home_team.id:null;
  if(opponent===null||(checkOpponent&&opponent!==target.opponentId))return null;
  const shotIds=new Set(),zones=counts();
  let makes=0;
  for(const shot of shots){
    if(!id(shot?.id)||shotIds.has(shot.id)||shot.game_id!==game.id||shot.player_id!==target.playerId||
      shot.team_id!==team||shot.season!==game.season||!TYPES.has(shot.season_type)||
      (game.season_type!=null&&shot.season_type!==game.season_type)||
      typeof shot.made!=="boolean")return null;
    const zone=typeof shot.shot_zone_basic==="string"&&shotLabels.get(shot.shot_zone_basic.trim().toLowerCase());
    if(!zone||zone[1]!==shot.shot_value)return null; // Do not guess from player, coordinates or missing label.
    shotIds.add(shot.id);
    if(shot.made)makes++;
    if(zone[0]!=="offChart"){
      zones[zone[0]].attempted++;
      zones[zone[0]].made+=Number(shot.made);
    }
  }
  return makes===box.fgm?{id:game.id,shotIds,zones}:null;
}
function aggregate(window,target,checkOpponent){
  // Trusted caller certifies coverage/pagination, not just the returned data array.
  if(window?.complete!==true)return null;
  const gameIds=new Set(),shotIds=new Set(),zones=counts();
  for(const raw of window.games){
    const verified=verifyGame(raw,target,checkOpponent);
    if(!verified||gameIds.has(verified.id)||[...verified.shotIds].some(x=>shotIds.has(x)))return null;
    gameIds.add(verified.id);
    for(const x of verified.shotIds)shotIds.add(x);
    for(const z of ZONES){
      zones[z].made+=verified.zones[z].made;
      zones[z].attempted+=verified.zones[z].attempted;
      if(zones[z].attempted>10000)return null;
    }
  }
  return {games:window.games.length,zones};
}
function display(zones){
  return Object.fromEntries(ZONES.flatMap(zone=>{
    const {made,attempted}=zones[zone],displayPct=memberDisplayPct(made,attempted);
    return displayPct===null?[]:[[zone,{made,attempted,fgPct:made*100/attempted,displayPct,tone:zoneTone(displayPct)}]];
  }));
}
/**
 * card = existing member card identity; target = trusted card↔fixture/player join.
 * lastFive / headToHead = {complete,games:[{game,box,boxPeriod,shots,exhausted}]}.
 * Exactly 5 distinct most recent appearances, newest first. The trusted
 * caller must select from fully paged stats, provide period=0 boxes joined by
 * ID/date, and declare H2H lookback coverage. boxPeriod is the caller's
 * period=0 query provenance, because the documented stat row omits it. Shot rows use official BDL fields.
 */
export function buildBdlMemberShotChart({card,target,sourceId,lastFive,headToHead}={}){
  const market=typeof card?.market==="string"?card.market.toLowerCase().replace(/[^a-z]/g,""):"";
  if(!MARKET.test(market))return fail("market-ineligible");
  const {playerId,opponentId,teamId,homeTeamId,awayTeamId,providerDate,gameId}=target??{};
  const sides=[homeTeamId,awayTeamId];
  if(!text(card.player)||!text(card.game)||typeof sourceId!=="string"||
    !/^[a-z0-9][a-z0-9_-]{2,63}$/i.test(sourceId)||/props.?cash|outlier/i.test(sourceId)||
    !Number.isFinite(time(target?.tipAt))||!day(providerDate)||
    ![playerId,opponentId,teamId,homeTeamId,awayTeamId,gameId].every(id)||
    homeTeamId===awayTeamId||teamId===opponentId||!sides.includes(teamId)||!sides.includes(opponentId))
    return fail("identity-or-source-unverified");
  const recent=lastFive?.games,historical=headToHead?.games;
  if(!Array.isArray(recent)||recent.length!==5||recent.some((x,index)=>
    index>0&&!(time(recent[index-1]?.game?.datetime)>time(x?.game?.datetime))))
    return fail("last-five-not-confirmed");
  if(!Array.isArray(historical)||historical.length<1||historical.length>100)
    return fail("head-to-head-not-confirmed");
  const l5=aggregate(lastFive,target,false);
  if(!l5)return fail("last-five-not-confirmed");
  const h2h=aggregate(headToHead,target,true);
  if(!h2h)return fail("head-to-head-not-confirmed");
  const recentZones=display(l5.zones),historicalZones=display(h2h.zones);
  if(!Object.values(recentZones).some(v=>v.tone==="green"))return fail("last-five-no-green");
  if(!Object.values(historicalZones).some(v=>v.tone==="green"))return fail("head-to-head-no-green");
  return {eligible:true,reason:"both-windows-green",
    shotChartInputs:{sourceId,metric:"court_zone_fg_v1",player:card.player,game:card.game,lastFive:l5,headToHead:h2h},
    view:{label:"Zone FG%",window:"Head-to-Head",zones:historicalZones,
      footer:recentZones.rim?{label:"Last 5 rim Zone FG%",...recentZones.rim}:null}};
}
