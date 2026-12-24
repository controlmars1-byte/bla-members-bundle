import {test} from 'node:test';import assert from 'node:assert/strict';
import {buildOnboardingDraft,validateOnboardingDraft,previewTop20Eligibility} from '../onboarding-plan-draft.mjs';
const free={verified:true,mode:'free'},monthly={verified:true,mode:'paid-monthly'},yearly={verified:true,mode:'paid-yearly',maxStartCoins:10000000};
const identity={username:'HoopKing23',avatar:{kind:'preset',id:'basketball'}};
const val=(entitlement,payload)=>validateOnboardingDraft({entitlement,payload,usernameAvailable:true});
test('free signup has exactly identity fields; no paid ledger, settings or entitlement actions',()=>{
 const f=buildOnboardingDraft({entitlement:free});assert.deepEqual(f.fields.map(x=>x.id),['username','avatar']);
 assert.deepEqual(f.capabilitiesPreview,['beginner-search','regular-single','free-ladder','leaderboard']);
 assert.equal(f.connectsCoinLedger,false);assert.equal(f.changesEntitlements,false);assert.equal(f.rewardStatus,'terms-and-entitlement-review-required');
 assert.equal(val(free,identity).ok,true);assert.equal(val(free,{...identity,coins:500,pct:2}).ok,false);assert.equal(val(free,{...identity,role:'paid'}).ok,false);
});
test('paid setup whole 1–5% accessible colors and starting plan limits',()=>{
 const p=buildOnboardingDraft({entitlement:monthly,coins:500,pct:2});
 assert.deepEqual(p.fields.map(x=>x.id),['username','avatar','coins','pct']);
 assert.deepEqual(p.units.map(x=>x.tone),['bright-green','green','orange','orange-red','dark-red']);
 assert.deepEqual(p.units.map(x=>x.coinsPerUnit),[5,10,15,20,25]);assert.equal(p.units[1].selected,true);assert.equal(p.units[1].label,'2% (Recommended default)');
 assert.match(p.units[1].ariaLabel,/2 percent.*10 Play Coins/);assert.equal(p.settingsAddCoins.visible,false);
 assert.equal(val(monthly,{...identity,coins:10000,pct:5}).ok,true);
 assert.equal(val(monthly,{...identity,coins:10001,pct:2}).ok,false);
 assert.equal(val(yearly,{...identity,coins:20000,pct:3}).ok,true);
 assert.equal(val(yearly,{...identity,coins:10000001,pct:3}).ok,false);
 for(const pct of [0,6,1.5])assert.equal(val(monthly,{...identity,coins:500,pct}).ok,false);
});
test('unverified plan, missing yearly store limit, invalid avatar/reserved handle or duplicate fail closed',()=>{
 assert.equal(buildOnboardingDraft({entitlement:{mode:'free'}}).ready,false);
 assert.equal(buildOnboardingDraft({entitlement:{verified:true,mode:'paid-yearly'}}).ready,false);
 assert.equal(val(monthly,{...identity,username:'admin',coins:500,pct:2}).ok,false);
 assert.equal(val(free,{...identity,avatar:{kind:'upload',dataUrl:'https://example.invalid/photo'}}).ok,false);
 assert.equal(validateOnboardingDraft({entitlement:free,payload:identity,usernameAvailable:false}).ok,false);
});
test('verified drop outside Top20 previews immediate complimentary loss, not competitor deletion or auto-charge',()=>{
const verified={verified:true,rankingRulesVerified:true,seasonTermsReviewed:true,entitlementReviewed:true,competitorEligible:true,rank:21,verifiedAt:'2026-12-24T09:00:00Z'};
const left=previewTop20Eligibility({snapshot:verified,complimentaryActive:true});
assert.equal(left.wouldEndComplimentary,true);assert.equal(left.effectiveAt,'2026-12-24T09:00:00Z');assert.equal(left.freeCompetitorAccess,'unchanged');assert.equal(left.optionalPaidOffer,'$9.99/month');assert.equal(left.autoCharge,false);assert.equal(left.changesEntitlements,false);
assert.equal(previewTop20Eligibility({snapshot:{...verified,rank:20},complimentaryActive:true}).wouldEndComplimentary,false);
assert.equal(previewTop20Eligibility({snapshot:{...verified,rankingRulesVerified:false},complimentaryActive:true}).status,'review-required');
});
