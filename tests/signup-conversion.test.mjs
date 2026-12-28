import { test } from "node:test";
import assert from "node:assert/strict";
import { analyticsConsentGranted, emitVerifiedSignup } from "../site/signup-conversion.mjs";

const granted = () => [["consent","update",{analytics_storage:"granted"}]];
const response = (eligible) => ({ ok: true, json: async () => ({ eligible }) });
test("unknown/default/denied consent never emits or requests a receipt", async () => {
  for (const dataLayer of [undefined, [], [["consent","default",{analytics_storage:"granted"}]], [["consent","update",{analytics_storage:"denied"}]], [...granted(),["consent","update",{analytics_storage:"denied"}]]]) {
    assert.equal(analyticsConsentGranted(dataLayer),false);
    assert.equal(await emitVerifiedSignup({dataLayer, pathname:"/dashboard", fetcher:()=>{throw new Error("must not fetch")}}),false);
  }
});
test("explicit grant plus server receipt emits only event and method; same-origin POST", async () => {
  const dataLayer = granted();
  let count = 0;
  const fetcher = async (url,opts) => {
    assert.equal(url,"/api/auth/join/conversion");
    assert.equal(opts.method,"POST"); assert.equal(opts.credentials,"same-origin");
    assert.deepEqual(JSON.parse(opts.body),{analyticsConsent:"granted"});
    return response(++count === 1);
  };
  assert.equal(await emitVerifiedSignup({dataLayer,pathname:"/dashboard",fetcher}),true);
  assert.equal(await emitVerifiedSignup({dataLayer,pathname:"/dashboard",fetcher}),false);
  assert.deepEqual(dataLayer.filter(x=>x.event),[{event:"sign_up",method:"email"}]);
});
test("revoked during request, non-dashboard, server denial and fetch failure emit nothing", async () => {
  const dataLayer = granted();
  assert.equal(await emitVerifiedSignup({dataLayer,pathname:"/signup",fetcher:()=>{throw new Error("must not fetch")}}),false);
  assert.equal(await emitVerifiedSignup({dataLayer,pathname:"/dashboard",fetcher:async()=>response(false)}),false);
  assert.equal(await emitVerifiedSignup({dataLayer,pathname:"/dashboard",fetcher:async()=>{throw new Error("offline")}}),false);
  assert.equal(await emitVerifiedSignup({dataLayer,pathname:"/dashboard",fetcher:async()=>{dataLayer.push(["consent","update",{analytics_storage:"denied"}]);return response(true)}}),false);
  assert.equal(dataLayer.some(x=>x.event),false);
});
