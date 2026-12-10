// Loopback fixture for the complete route and normal physics at a controllable
// clock. The real Render server exposes no test clock, accounts, or debug API.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { blockLolnbaInternals, createLolnbaRoute } from "../../../lolnba-route.mjs";
import { createPilot } from "../tournament/pilot.js";

export async function onlinePilotFixture(now) {
  let origin;
  const route = createLolnbaRoute({origin:()=>origin, now, autoTick:false,
    makeRace:()=>createPilot({now,minionsEnabled:true,fillMultiplayerSeats:true,populationSettings:true,maxActiveRooms:3}),
    verifyMember:async req=>{
      const m=/^qa-seat=(one|two)$/.exec(req.headers.cookie||"");
      return m ? "qa-member-"+m[1] : null;
    }});
  const server=http.createServer(async(req,res)=>{
    const u=new URL(req.url,origin);
    try {
      if(route.matches(u.pathname)) return await route.handle(req,res,u);
      if(!u.pathname.startsWith("/game/")||blockLolnbaInternals(u.pathname)
        ||!/^[/A-Za-z0-9.-]+\.(js|css)$/.test(u.pathname))
        return res.writeHead(404).end();
      const body=await readFile(new URL(".."+u.pathname.slice("/game".length), import.meta.url));
      res.writeHead(200,{"Content-Type":u.pathname.endsWith(".css")?"text/css":"text/javascript"});
      res.end(body);
    } catch { if(!res.headersSent)res.writeHead(404);res.end(); }
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  origin="http://127.0.0.1:"+server.address().port;
  return {origin,close:()=>new Promise(resolve=>{route.close();server.close(resolve);server.closeAllConnections();})};
}
