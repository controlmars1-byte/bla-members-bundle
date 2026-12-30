import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const code = readFileSync(new URL("../site/foundations/account-scope.js",import.meta.url),"utf8");
test("account reset restores only validated Results help navigation", () => {
  for (const [search, expected] of [
    ["?slate=2026-12-29&signal=King&secret=old","?slate=2026-12-29&signal=King"],
    ["?signal=Queen&slate=2026-12-29","?slate=2026-12-29&signal=Queen"],
    ["?slate=2026-12-29","?slate=2026-12-29"],
    ["?slate=2026-02-31"], ["?slate=2026-12-29&signal=Unknown"],
    ["?slate=2026-12-29&signal=King&signal=Queen"]
  ]) {
    const storage = () => ({
      getItem(k){ return this[k]; }, setItem(k,v){ this[k]=v; }, removeItem(k){delete this[k];},
      "ck.old":"private","account-context-owner":"other"
    });
    const localStorage=storage(), sessionStorage=storage();
    sessionStorage["ck.settings.go"]=JSON.stringify({tab:"info",at:"signal-results-info",search});
    runInNewContext(code,{localStorage,sessionStorage,URLSearchParams,window:{},
      location:{pathname:"/dashboard",hash:"#/?member=settings"},
      document:{currentScript:{dataset:{owner:"free"}},documentElement:{dataset:{}}}});
    assert.equal(JSON.parse(sessionStorage["ck.settings.go"]).search,expected);
    for (const store of [localStorage,sessionStorage]) assert.equal(store["ck.old"],undefined);
  }
});
