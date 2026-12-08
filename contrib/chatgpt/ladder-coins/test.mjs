import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source=readFileSync(new URL("./client.js",import.meta.url),"utf8");
test("Ladder Coins chip uses the existing Coins read endpoint",()=>{
  assert.match(source,/Te\("blt"\)/);
});
test("claim action uses the existing server-side account-opening endpoint",()=>{
  assert.match(source,/Te\("blt\/open","POST",\{\}\)/);
  assert.match(source,/data\.enabled/);
});
test("claim label reflects the configured grant rather than inventing an amount",()=>{
  assert.match(source,/Number\(data\.startBalance\)/);
  assert.match(source,/Claim "\+blaTkF\(grant\)\+" Coins/);
});
test("existing account balance is read-only and formatted by the existing helper",()=>{
  assert.match(source,/blaTkF\(data\.account\.balance\)/);
});
