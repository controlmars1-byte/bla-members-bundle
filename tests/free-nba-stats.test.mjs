import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { eligiblePlayers, renderFreeStatsPage, renderIndexPage } from "../seo-pages.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const row={id:12,name:"Example <Player>",team:"A&B",GP:20,MIN:500,PTS:400,REB:200,AST:100,picks:"SECRET_PICK_MARKER",bankroll:123456,odds:"SECRET_ODDS_MARKER",email:"private@example.test",last10Ra:731};
const stats={season:"2026-27",updated:Date.parse("2026-12-21T10:00:00Z"),players:[row,{...row,id:13,name:"Not eligible",GP:3}]};
test("renders exactly the public rotation-player index fields, excludes all unrelated data",()=>{
 const listed=eligiblePlayers(stats), html=renderFreeStatsPage(stats.players,stats), index=renderIndexPage(listed,stats);
 assert.match(html,/Example &lt;Player&gt;/); assert.match(html,/A&amp;B/);
 assert.match(index,/<td>20\.0<\/td><td>10\.0<\/td><td>5\.0<\/td>/);
 assert.match(html,/<td>20\.0<\/td><td>10\.0<\/td><td>5\.0<\/td>/);
 assert.doesNotMatch(html,/Not eligible|SECRET_|123456|private@example|731|<Player>/);
 assert.match(html,/1 player/);assert.match(html,/official NBA\.com/);
});
test("independent guest page without sign-in, member navigation, privileged script, analytics or network-fetch script",()=>{
 const html=renderFreeStatsPage(eligiblePlayers(stats),stats);
 assert.doesNotMatch(html,/sign.in|login|dashboard|\/api\/|settings|member|coin|progress|odds|signal|pick|googletagmanager/i);
 assert.match(html,/rel="canonical" href="https:\/\/court-kingz\.com\/nba\/players"/);
 assert.deepEqual([...html.matchAll(/<script src="([^"]+)"/g)].map(x=>x[1]),["/free-nba-stats.js"]);
 assert.doesNotMatch(read("site/free-nba-stats.js"),/fetch\(|XMLHttpRequest|localStorage|sessionStorage|innerHTML/);
 assert.match(html,/scope="row"/); assert.match(html,/role="status"/); assert.match(read("site/free-nba-stats.css"),/@media\(max-width:480px\)/);
});
test("server route uses same public stats service and eligibility, and empty state is truthful",()=>{
 const source=read("server.mjs");
 assert.match(source,/clean === "\/sitemap\.xml" \|\| clean === "\/stats\/free" \|\| clean === "\/nba\/players"/);
 assert.match(source,/if \(clean === "\/stats\/free"\) \{[\s\S]*?send\(players.length \? 200 : 503,[^\n]*seo.renderFreeStatsPage\(players, stats\)/);
 const html=renderFreeStatsPage([],null);assert.match(html,/temporarily unavailable/);assert.doesNotMatch(html,/<tbody/);
});
