import test from 'node:test';
import assert from 'node:assert/strict';
import { excludeProvenNbaAbsences, requestedAbsenceDates,officialNbaAbsences } from '../bdl-nba-absence-verification.mjs';
const player={id:21,first_name:'Giannis',last_name:'Antetokounmpo'};
const g={id:12,date:'2026-12-07',season:2026,status_state:'final',postseason:false,postponed:false,
  home_team:{id:22,abbreviation:'IND'},visitor_team:{id:33,abbreviation:'MIA'}};
const row={min:'0:00',pts:0,reb:0,player,team:{id:33},
  game:{...g,home_team_id:22,visitor_team_id:33}};
test('verified official game-specific appearance is omitted only for exact source identity',()=>{
 assert.equal(excludeProvenNbaAbsences([row],player,[g]).length,0);
 assert.deepEqual(requestedAbsenceDates([{player,rows:[row,row]}]),['2026-12-07']);
 for(const [x,p,q] of [
   [{...row,ast:2},player,[g]],[row,player,[g,g]],
   [row,{...player,id:52},[g]],[row,player,[]],
   [{...row,team:{id:22}},player,[g]], [row,player,[{...g,status_state:'scheduled'}]],
   [{...row,game:{...row.game,date:'2026-12-08'}},player,[g]],
   [row,player,[{...g,home_team:{...g.home_team,abbreviation:'ORL'}}]]
 ])assert.equal(excludeProvenNbaAbsences([x],p,q).length,1);
 assert(officialNbaAbsences.every(e=>e.source.startsWith('https://statsdmz.nba.com/pdfs/')));
});

test('Barrett Detroit Cup box score is exact and never suppresses positive minutes',()=>{
 const p={id:40,first_name:'RJ',last_name:'Barrett'};
 const game={...g,id:91,date:'2026-11-20',home_team:{id:8,abbreviation:'DET'},
   visitor_team:{id:28,abbreviation:'TOR'},season_type:'ist'};
 const b={min:null,pts:0,player:p,team:{id:28},game:{...game,home_team_id:8,visitor_team_id:28}};
 assert.deepEqual(requestedAbsenceDates([{player:p,rows:[b]}]),['2026-11-20']);
 assert.deepEqual(excludeProvenNbaAbsences([b],p,[game]),[]);
 assert.equal(excludeProvenNbaAbsences([{...b,min:'1:00'}],p,[game]).length,1);
 assert.equal(excludeProvenNbaAbsences([b],p,[{...game,home_team:{id:8,abbreviation:'CHI'}}]).length,1);
});
