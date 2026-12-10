// Public official scorer's FINAL BOX checks. Only participation classifications
// are used: never copy bookmaker grades, individual stats, or raw gamebooks.
const root='https://statsdmz.nba.com/pdfs/';
const evidence=[
  ['giannis antetokounmpo','2026-12-07','MIA','IND','MIA'],
  ['giannis antetokounmpo','2026-11-22','OKC','MIA','MIA'],
  ['james harden','2026-12-01','IND','CLE','CLE'],
  ['james harden','2026-11-14','DAL','CLE','CLE','_book'],
  ['donovan mitchell','2026-11-14','DAL','CLE','CLE','_book'],
  ['michael porter jr','2026-11-14','BKN','MEM','BKN'],
  ['zion williamson','2026-11-29','NOP','POR','NOP'],
  ['zion williamson','2026-11-21','NOP','SAS','NOP'],
  ['scottie barnes','2026-12-02','TOR','SAS','TOR'],
  ['scottie barnes','2026-11-18','WAS','TOR','TOR'],
  ['scottie barnes','2026-11-12','TOR','PHI','TOR'],
  ['rj barrett','2026-12-07','CHA','TOR','TOR'],
  ['rj barrett','2026-12-02','TOR','SAS','TOR'],
  ['rj barrett','2026-12-01','TOR','HOU','TOR'],
  ['rj barrett','2026-11-29','DEN','TOR','TOR'],
  ['rj barrett','2026-11-27','BKN','TOR','TOR'],
  ['rj barrett','2026-11-23','MIL','TOR','TOR'],
  ['rj barrett','2026-11-20','TOR','DET','TOR'],
  ['rj barrett','2026-11-18','WAS','TOR','TOR'],
  ['alperen sengun','2026-10-28','HOU','MIL','HOU'],
  ['alperen sengun','2026-10-30','HOU','DAL','HOU'],
];
export const officialNbaAbsences=Object.freeze(evidence.map(([name,date,away,home,team,suffix=''])=>Object.freeze({
  name,date,away,home,team,source:root+date.replaceAll('-','')+'/'+date.replaceAll('-','')+'_'+away+home+suffix+'.pdf'
})));
const avails=['pts','reb','ast','fg3m','fgm','fga','fg3a','fta','ftm','oreb','dreb','stl','blk','turnover','pf'];
const i=n=>Number.isSafeInteger(n)&&n>0;
const nameOf=p=>[p?.first_name,p?.last_name].join(' ').normalize('NFD').replace(/\p{M}+/gu,'').trim().toLowerCase().replace(/\s+/g,' ').replace(/\b(jr|sr)\.$/,'$1');
function ambiguous(r,p,date){
  const q=r?.game;
  return r?.player?.id===p?.id&&i(p.id)&&q?.date===date&&q?.season===2026&&i(q?.id)&&
    (q.status_state==='final'||q.status==='Final')&&q.postseason===false&&q.postponed!==true&&
    [null,undefined,'',0,'0','0:00'].includes(r.min)&&i(r.team?.id)&&
    avails.every(k=>r[k]==null||r[k]===0);
}
export function requestedAbsenceDates(groups){
  return [...new Set(officialNbaAbsences.filter(e=>groups.some(({player,rows})=>
    nameOf(player)===e.name&&Array.isArray(rows)&&rows.some(r=>ambiguous(r,player,e.date))
  )).map(e=>e.date))].sort();
}
/** Fail closed on provider fixture mismatch, unknown identity or a positive play event. */
export function excludeProvenNbaAbsences(rows,player,games){
  if(!Array.isArray(rows)||!Array.isArray(games))return rows;
  const proofs=officialNbaAbsences.filter(x=>x.name===nameOf(player));
  if(!proofs.length)return rows;
  const eligible=new Map();
  for(const ev of proofs){
    const exact=games.filter(g=>g?.date===ev.date&&g.season===2026&&
      g.home_team?.abbreviation===ev.home&&g.visitor_team?.abbreviation===ev.away&&
      (g.status_state==='final'||g.status==='Final')&&g.postseason===false&&g.postponed!==true&&
      i(g.id)&&i(g.home_team.id)&&i(g.visitor_team.id)&&g.home_team.id!==g.visitor_team.id);
    if(exact.length===1)eligible.set(exact[0].id,{ev,g:exact[0]});
  }
  return rows.filter(r=>{
    const b=eligible.get(r?.game?.id);if(!b||!ambiguous(r,player,b.ev.date))return true;
    const {ev,g}=b;
    return r.team.id!==(g.home_team.abbreviation===ev.team?g.home_team.id:g.visitor_team.id)||
      r.game.home_team_id!==g.home_team.id||r.game.visitor_team_id!==g.visitor_team.id;
  });
}
