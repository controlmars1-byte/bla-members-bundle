import test from 'node:test';
import assert from 'node:assert/strict';
import {actualJump,makeLookup,freeWeek,freeResults,premiumAccess,standardSlate} from '../weekly-access.mjs';
const tip=Date.parse('2026-12-28T18:08:08Z');
const first='401809238', second='401809239';
const event=(name='STATUS_IN_PROGRESS',id=first)=>({
  header:{id,competitions:[{id,status:{type:{state:'in',name}}}]},
  plays:[{type:{text:'Jumpball'},clock:{displayValue:'12:00'},period:{number:1},wallclock:new Date(tip).toISOString()}]
});
test('explicit entitlement, paid, intro, free, expired, revoked, admin and legacy',()=>{
  const proof={active:true,status:'trialing',planId:'weekly',until:tip+1};
  const ok=(p,now=tip)=>premiumAccess({plan:'weekly',proof:p,now});
  assert.equal(ok(proof),true);
  assert.equal(ok({...proof,status:'active'}),true);
  for(const bad of [null,{...proof,active:false},{...proof,planId:'free'},{...proof,until:null},...['expired','past_due','canceled','unknown'].map(status=>({...proof,status}))]) assert.equal(ok(bad),false);
  assert.equal(ok(proof,tip+1),false);
  assert.ok(premiumAccess({admin:true}) && premiumAccess({legacy:true}));
});
test('confirmed actual jump only, unknown, postponed, delayed and mismatched events stay closed',async()=>{
  assert.equal(actualJump(event(),first,tip),tip);
  for(const doc of [null,event('STATUS_POSTPONED'),event('STATUS_DELAYED'),event('UNKNOWN'),event(undefined,second),{...event(),plays:[]},{...event(),plays:[{...event().plays[0],wallclock:undefined}]}])
    assert.equal(actualJump(doc,first,tip),null);
  assert.equal(actualJump(event(),first,tip-1),null);
  assert.equal(await makeLookup(async()=>{throw Error('offline')})(first,tip),null);
});
const row=(espnGameId,player,grade='pending')=>({espnGameId,player,grade,date:'2026-12-28',side:'over',line:5.5});
for(const elapsed of [299999,300000,300001]) test('independent games at '+elapsed+' ms on both endpoints',async()=>{
  const kingHistory=[row(first,'first'),row(second,'second'),row(null,'unknown'),row(first,'hit','hit'),row(second,'loss','miss')];
  const queenHistory=[row(first,'alternate'),row(second,'later')];
  const read=async id=>id===first?tip:tip+60000;
  const week=await freeWeek({kingHistory,queenHistory,pendingToday:4},tip+elapsed,read);
  const day=await freeResults({signalsBreakdown:{King:{allResults:kingHistory},Queen:{allResults:queenHistory}},hits:kingHistory,other:queenHistory},tip+elapsed,read);
  assert.equal(week.pendingToday,elapsed>=300000?2:0);
  assert.equal(day.summary.pending,week.pendingToday);
  assert.equal(day.summary.decided,2);
  assert.equal(day.summary.misses,1);
  assert.equal(day.summary.hits,1);
  assert.doesNotMatch(JSON.stringify([week,day]),/second|unknown|later/);
});
test('shared raw slate remains intact and free props preserve regular Queen only',()=>{
  const raw={kingProps:{ids:['a']},counts:{altLineProps:2},props:[{id:'a',side:'over',line:16.5,queenAltLine:{line:11},altLines:[11],preScored:{isKingSignal:true,queenAltLine:11}},{id:'b',isAltLine:true}]};
  const safe=standardSlate(raw,['a']);
  assert.deepEqual(safe.regularQueenIds,['a']);
  assert.equal(safe.props.length,1);
  assert.equal(safe.props[0].line,16.5);
  assert.doesNotMatch(JSON.stringify(safe),/king|altLine|11/i);
  assert.equal(raw.props[0].queenAltLine.line,11);
});
test('weekly summary shares settled rows and does not re-count a pending pick after it settles', async()=>{
  const {alignWeek}=await import('../weekly-access.mjs');
  const row={date:'2026-12-28',player:'Sample',game:'A-B',market:'pts',side:'over',line:22.5};
  const pending={...row,grade:'pending'};
  const settled={from:row.date,kingHistory:[{...row,grade:'miss'}],queenHistory:[],signals:{King:{hits:0,misses:1}}};
  const week=alignWeek({kingHistory:[pending],queenHistory:[pending]},settled,tip);
  assert.deepEqual(week.signals.King,settled.signals.King);
  assert.deepEqual(week.kingHistory,settled.kingHistory);
  assert.deepEqual(week.queenHistory,[pending]);
  assert.equal(week.guest,undefined);
});
test('downgrade excludes old notification and alternate data without modifying the source',async()=>{
  const {accountView}=await import('../weekly-access.mjs');
  const key='ck.universal.props.v1';
  const state={[key]:JSON.stringify([{id:'regular',isKingSignal:true},{id:'p::alt-1'}]),'ck.member-notify.old':'private'};
  assert.deepEqual(accountView(state,false),{[key]:'[{"id":"regular"}]'});
  assert.equal(accountView(state,true)[key],state[key]);
});
test('historical replay remains labelled without inflating the live King result',async()=>{
  const {renderPropScorecardHtml}=await import('../site/court-kings/scorecard.js');
  const row={date:'2026-12-28',player:'Sample',game:'A-B',market:'pts',side:'over',line:22.5,grade:'miss',finalStat:22};
  const week={liveOnly:true,kingHistory:[row,{...row,replay:true,player:'Replay',grade:'hit',finalStat:24}],queenHistory:[]};
  const html=renderPropScorecardHtml({week,selectedSignal:'King',scorecardData:{guest:true,settledHistory:week,signalsBreakdown:{},allResults:[],hits:[]}});
  assert.match(html,/ck-sc-count-hits">0</);
  assert.match(html,/ck-sc-count-misses">1</);
  assert.match(html,/Replay opening line/);
});

test('weekly checkout URL and readiness gate enforce plan_a2HuOFGPmz2BB, KINGZWEEK2, retired KINGZMONTH2 block, and fail-closed secrets', async () => {
  const {
    WEEKLY_DEFAULT_PLAN_ID,
    WEEKLY_DEFAULT_PROMO_CODE,
    weeklyCheckoutUrl,
    weeklyCheckoutReady
  } = await import('../weekly-access.mjs');

  assert.equal(WEEKLY_DEFAULT_PLAN_ID, 'plan_a2HuOFGPmz2BB');
  assert.equal(WEEKLY_DEFAULT_PROMO_CODE, 'KINGZWEEK2');

  const validEnv = {
    CK_WEEKLY_DRAFT: '1',
    CK_WEEKLY_CHECKOUT_OPEN: '1',
    CK_WEEKLY_PLAN_ID: 'plan_a2HuOFGPmz2BB',
    WHOP_WEBHOOK_SECRET: 'ws_test_secret_at_least_16_chars',
    SESSION_SECRET: 'session_secret_with_at_least_32_characters_ok',
    WHOP_CLIENT_ID: 'app_test_client_id'
  };

  assert.equal(
    weeklyCheckoutUrl(validEnv),
    'https://whop.com/checkout/plan_a2HuOFGPmz2BB/?promoCode=KINGZWEEK2'
  );
  assert.equal(weeklyCheckoutReady(validEnv), true);
  assert.equal(weeklyCheckoutReady({ ...validEnv, WHOP_CLIENT_ID: '', WHOP_API_KEY: 'apik_test_123' }), true);
  assert.equal(weeklyCheckoutReady({ ...validEnv, CK_WEEKLY_ACCOUNT_ID: 'biz_valid123', CK_WEEKLY_PRODUCT_ID: 'prod_valid456' }), true);

  // Retired KINGZMONTH2 and retired plans must fail closed everywhere
  assert.equal(weeklyCheckoutUrl({ ...validEnv, CK_WEEKLY_PROMO_CODE: 'KINGZMONTH2' }), null);
  assert.equal(weeklyCheckoutUrl({ ...validEnv, CK_WEEKLY_PROMO_CODE: 'kingzmonth2' }), null);
  assert.equal(
    weeklyCheckoutUrl({
      ...validEnv,
      CK_WEEKLY_CHECKOUT_URL: 'https://whop.com/checkout/plan_a2HuOFGPmz2BB/?promoCode=KINGZMONTH2'
    }),
    null
  );
  assert.equal(weeklyCheckoutUrl({ ...validEnv, CK_WEEKLY_PLAN_ID: 'plan_prd0NULF05CV0' }), null);
  assert.equal(
    weeklyCheckoutUrl({
      ...validEnv,
      CK_WEEKLY_CHECKOUT_URL: 'https://whop.com/checkout/plan_otherPlan123/?promoCode=KINGZWEEK2'
    }),
    null
  );
  assert.equal(
    weeklyCheckoutUrl({
      ...validEnv,
      CK_WEEKLY_CHECKOUT_URL: 'https://evil.example.com/checkout/plan_a2HuOFGPmz2BB/?promoCode=KINGZWEEK2'
    }),
    null
  );

  // Missing or weak readiness prerequisites fail closed
  for (const override of [
    { CK_WEEKLY_DRAFT: '0' },
    { CK_WEEKLY_CHECKOUT_OPEN: '0' },
    { CK_WEEKLY_CHECKOUT_OPEN: '' },
    { CK_WEEKLY_PLAN_ID: '' },
    { CK_WEEKLY_PROMO_CODE: 'KINGZMONTH2' },
    { WHOP_WEBHOOK_SECRET: 'short' },
    { SESSION_SECRET: 'too-short-session-secret' },
    { WHOP_CLIENT_ID: '', WHOP_API_KEY: '' },
    { CK_WEEKLY_ACCOUNT_ID: 'not_biz_prefix' },
    { CK_WEEKLY_PRODUCT_ID: 'not_prod_prefix' }
  ]) {
    assert.equal(weeklyCheckoutReady({ ...validEnv, ...override }), false, JSON.stringify(override));
  }
});

test('parseWeeklyWhopReceipt supports current 2026-12-23 variant_id/user_id schema and legacy plan_id/email schema while failing closed on conflicts', async () => {
  const { parseWeeklyWhopReceipt, selectLatestWeeklyProof, premiumAccess } = await import('../weekly-access.mjs');
  const planId = 'plan_a2HuOFGPmz2BB';
  const now = Date.parse('2026-12-31T04:00:00Z');
  const periodEndIso = '2027-01-07T04:00:00Z';
  const eventIso = '2026-12-31T04:00:05Z';

  // Current 2026-12-23 documented Whop webhook payload: variant_id, user_id, current_period_end, expires_at: null, envelope timestamp, no email
  const currentTrial = parseWeeklyWhopReceipt({
    id: 'msg_current_1',
    api_version: 'v1',
    timestamp: eventIso,
    type: 'membership.activated',
    account_id: 'biz_ckTest123',
    data: {
      id: 'mem_abc123',
      variant_id: planId,
      product_id: 'prod_ckWeekly1',
      user_id: 'user_whop999',
      status: 'trialing',
      current_period_end: periodEndIso,
      expires_at: null,
      cancel_at_period_end: false,
      cancels_at: null
    }
  }, { planId, accountId: 'biz_ckTest123', productId: 'prod_ckWeekly1' });

  assert.equal(currentTrial.matched, true);
  assert.equal(currentTrial.valid, true);
  assert.equal(currentTrial.whopUserId, 'user_whop999');
  assert.equal(currentTrial.email, '');
  assert.equal(currentTrial.proof.active, true);
  assert.equal(currentTrial.proof.status, 'trialing');
  assert.equal(currentTrial.proof.until, Date.parse(periodEndIso));
  assert.equal(premiumAccess({ plan: planId, proof: currentTrial.proof, now }), true);

  // Scheduled cancellation at period end bounds `until` to cancels_at while still active before cancels_at
  const cancelAtEndIso = '2027-01-03T04:00:00Z';
  const scheduledCancel = parseWeeklyWhopReceipt({
    timestamp: '2026-12-31T05:00:00Z',
    type: 'membership.updated',
    data: {
      id: 'mem_abc123',
      variant_id: planId,
      user_id: 'user_whop999',
      status: 'active',
      current_period_end: periodEndIso,
      cancel_at_period_end: true,
      cancels_at: cancelAtEndIso
    }
  }, { planId });
  assert.equal(scheduledCancel.valid, true);
  assert.equal(scheduledCancel.proof.active, true);
  assert.equal(scheduledCancel.proof.until, Date.parse(cancelAtEndIso));
  assert.equal(premiumAccess({ plan: planId, proof: scheduledCancel.proof, now: Date.parse('2027-01-02T00:00:00Z') }), true);
  assert.equal(premiumAccess({ plan: planId, proof: scheduledCancel.proof, now: Date.parse('2027-01-03T04:00:00Z') }), false);

  // Immediate deactivation revokes even if data.status still reports active
  const deactivated = parseWeeklyWhopReceipt({
    timestamp: '2026-12-31T06:00:00Z',
    type: 'membership.deactivated',
    data: {
      id: 'mem_abc123',
      variant_id: planId,
      user_id: 'user_whop999',
      status: 'active',
      current_period_end: periodEndIso
    }
  }, { planId });
  assert.equal(deactivated.valid, true);
  assert.equal(deactivated.proof.active, false);
  assert.equal(deactivated.proof.status, 'deactivated');
  assert.equal(premiumAccess({ plan: planId, proof: deactivated.proof, now }), false);

  // Legacy fixture schema (plan_id + user.email + renewal_period_end + created_at) remains compatible
  const legacyActive = parseWeeklyWhopReceipt({
    type: 'membership.updated',
    created_at: '2026-12-31T04:30:00Z',
    data: {
      plan_id: planId,
      status: 'active',
      user: { email: 'Member@Example.com' },
      renewal_period_end: periodEndIso
    }
  }, { planId });
  assert.equal(legacyActive.valid, true);
  assert.equal(legacyActive.email, 'member@example.com');
  assert.equal(legacyActive.proof.active, true);

  // Proof selection orders across email & user proofs and rejects unbound user mismatches
  assert.equal(
    selectLatestWeeklyProof({
      emailProof: legacyActive.proof,
      userProof: deactivated.proof,
      boundWhopUserId: 'user_whop999'
    }).active,
    false
  );
  assert.equal(
    selectLatestWeeklyProof({
      emailProof: null,
      userProof: currentTrial.proof,
      boundWhopUserId: 'user_different111'
    }),
    null
  );

  // Conflicting or malformed fields fail closed
  const badCases = [
    { timestamp: eventIso, type: 'membership.updated', data: { variant_id: planId, plan_id: 'plan_other999', user_id: 'user_whop999', status: 'active', current_period_end: periodEndIso } },
    { timestamp: eventIso, type: 'membership.updated', data: { variant_id: planId, user_id: 'user_whop999', user: { id: 'user_other888' }, status: 'active', current_period_end: periodEndIso } },
    { timestamp: eventIso, type: 'membership.updated', data: { variant_id: planId, email: 'a@example.com', user: { email: 'b@example.com' }, status: 'active', current_period_end: periodEndIso } },
    { timestamp: eventIso, created_at: '2026-12-31T01:00:00Z', type: 'membership.updated', data: { variant_id: planId, user_id: 'user_whop999', status: 'active', current_period_end: periodEndIso } },
    { timestamp: eventIso, type: 'membership.updated', data: { variant_id: planId, user_id: 'user_whop999', status: 'active', current_period_end: periodEndIso, renewal_period_end: '2027-01-08T04:00:00Z' } },
    { timestamp: eventIso, type: 'membership.updated', data: { variant_id: planId, user_id: 'user_whop999', status: 'active', current_period_end: null } },
    { timestamp: 'not-a-date', type: 'membership.updated', data: { variant_id: planId, user_id: 'user_whop999', status: 'active', current_period_end: periodEndIso } },
    { timestamp: eventIso, type: 'membership.updated', account_id: 'biz_wrong999', data: { variant_id: planId, user_id: 'user_whop999', status: 'active', current_period_end: periodEndIso } }
  ];
  for (const bad of badCases) {
    const res = parseWeeklyWhopReceipt(bad, { planId, accountId: 'biz_ckTest123' });
    assert.equal(res.matched, true);
    assert.equal(res.valid, false, JSON.stringify(bad));
  }
});

