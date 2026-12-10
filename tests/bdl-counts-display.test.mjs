import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source=readFileSync(new URL("../server.mjs",import.meta.url),"utf8");
const viewCode=source.slice(source.indexOf("let ckBdlPilot = null;"),source.indexOf("async function ckRunBdlPilot("));
const card={id:"example-davis",player:"Anthony Davis",game:"IND @ WAS",market:"Points",line:"Over 19.5",tipAEDT:"2026-12-11T11:00:00+11:00",seasonPct:75,h2h:80,matchupGrade:"B",odds:1.51};
function projected(row,simulatedPilot){
 const apply=vm.runInNewContext(viewCode+"\n(p,row)=>{ckBdlPilot=p;return ckWithBdlPilot(row)}");
 return apply(simulatedPilot,row);
}
const pilot={card,l5:{hit:4,of:5},l10:{hit:8,of:10}};
test("only verified counts overlay exactly one prop, preserving all other fields",()=>{
 const out=JSON.parse(JSON.stringify(projected(card,pilot)));
 assert.deepEqual(out,{...card,l5:80,l10:80,exactSplits:{l5:{hit:4,of:5},l10:{hit:8,of:10}}});
});
test("unverified counts or mismatched fields leave every card unchanged",()=>{
 assert.equal(projected(card,null),card);
 for(const key of ["id","player","game","market","line","tipAEDT"]){
  const other={...card,[key]:"different"};
  assert.equal(projected(other,pilot),other);
 }
});
