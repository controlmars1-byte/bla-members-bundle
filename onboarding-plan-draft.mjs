// Draft-only onboarding view/validation contract. No production import,
// permissions, account creation, reward, top-up or ledger mutation.
// Entitlement is an authoritative server-supplied fact, never a browser choice.
const PRESETS=Object.freeze(['crown','basketball','hoop','king','court','flame','star','trophy']);
const RESERVED=/^(admin|administrator|court|courtkingz|courtkings|kingz|tiffany|tiffany_ai|mars|marscontrol|support|whop|claude|moderator|staff|owner|member|system|null|undefined)$/i;
const UNIT_CHOICES=Object.freeze([
  {pct:1,tone:'bright-green',textTone:'dark'},
  {pct:2,tone:'green',textTone:'dark',recommended:true},
  {pct:3,tone:'orange',textTone:'dark'},
  {pct:4,tone:'orange-red',textTone:'light'},
  {pct:5,tone:'dark-red',textTone:'light'}
]);
const mode=e=>e?.verified===true&&['free','paid-monthly','paid-yearly'].includes(e.mode)?e.mode:null;
const bounds=e=>{
  const m=mode(e);
  if(m==='paid-monthly')return {min:100,max:10000};
  // Existing yearly recognised account uses a technical storage limit, not
  // a monthly plan cap. Server must supply the actual supported integer max.
  if(m==='paid-yearly'&&Number.isSafeInteger(e.maxStartCoins)&&e.maxStartCoins>=10000)return {min:100,max:e.maxStartCoins};
  return null;
};
const plainAvatar=a=>{
  if(a?.kind==='preset'&&PRESETS.includes(a.id)&&Object.keys(a).every(k=>['kind','id'].includes(k)))return {kind:'preset',id:a.id};
  if(a?.kind==='upload'&&typeof a.dataUrl==='string'&&a.dataUrl.length<=120000&&/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.dataUrl)&&Object.keys(a).every(k=>['kind','dataUrl'].includes(k)))return {kind:'upload',dataUrl:a.dataUrl};
  return null;
};
export function buildOnboardingDraft({entitlement,coins=500,pct=2}={}){
  const m=mode(entitlement),paid=m?.startsWith('paid-')===true,b=paid?bounds(entitlement):null;
  if(!m||paid&&!b)return {ready:false,reason:'Verify membership plan'};
  // Court display handle, not Whop’s locked sign-in username or email.
  const identityFields=[{id:'username',label:'Choose your Court Kingz username',hint:'3–12 letters, numbers or underscores. Shown on the leaderboard.'},{id:'avatar',label:'Choose your profile picture (DP)',presets:PRESETS}];
  if(m==='free')return {ready:true,mode:m,fields:identityFields,submitLabel:'Join Free Ladder Competition',
    info:['Choose a username and profile picture.','Free Ladder: searchable Beginner Props, one regular single only.','Top 20 seasonal membership eligibility is reviewed under the published competition rules. Complimentary membership ends immediately after a verified leaderboard update places you outside the Top 20. You can keep competing for free or choose the optional $9.99/month paid membership; no automatic charge.'],
    rewardStatus:'terms-and-entitlement-review-required',capabilitiesPreview:['beginner-search','regular-single','free-ladder','leaderboard'],
    changesEntitlements:false,connectsCoinLedger:false};
  const validCoins=Number.isSafeInteger(coins)&&coins>=b.min&&coins<=b.max;
  return {ready:true,mode:m,fields:[...identityFields,{id:'coins',label:'Starting Play Coins (virtual only)',min:b.min,max:b.max,technicalMax:m==='paid-yearly'},{id:'pct',label:'Unit size (% of current available Play Coins)'}],
    info:['Choose starting virtual Play Coins once. They have no cash value.','Unit percentage can be changed later in Settings for future entries only.'],
    units:UNIT_CHOICES.map(c=>({...c,label:c.pct+'%'+(c.recommended?' (Recommended default)':''),ariaLabel:c.pct+' percent unit size'+(c.recommended?', recommended default':'')+(validCoins?', '+(coins*c.pct/100).toLocaleString('en-US',{maximumFractionDigits:2})+' Play Coins per unit':''),selected:c.pct===pct,coinsPerUnit:validCoins?coins*c.pct/100:null})),
    submitLabel:'Save and continue',settingsAddCoins:{visible:false,status:'policy-review-required'},changesEntitlements:false,connectsCoinLedger:false};
}
export function validateOnboardingDraft({entitlement,payload,usernameAvailable}){
  const m=mode(entitlement),paid=m?.startsWith('paid-')===true,b=paid?bounds(entitlement):null;
  if(!m||paid&&!b)return {ok:false,reason:'Membership not verified'};
  if(!payload||Array.isArray(payload)||typeof payload!=='object')return {ok:false,reason:'Setup fields required'};
  const allowed=paid?['username','avatar','coins','pct']:['username','avatar'];
  if(Object.keys(payload).some(k=>!allowed.includes(k)))return {ok:false,reason:'Unexpected setup fields'};
  const username=typeof payload.username==='string'?payload.username.trim().replace(/^@/,''):'';
  const avatar=plainAvatar(payload.avatar);
  if(!/^[A-Za-z0-9_]{3,12}$/.test(username)||RESERVED.test(username))return {ok:false,reason:'Choose a valid Court Kingz username'};
  if(usernameAvailable!==true)return {ok:false,reason:'Verify username availability'};
  if(!avatar)return {ok:false,reason:'Choose a valid profile picture'};
  const setup={username,avatar};
  if(paid){
    if(!Number.isSafeInteger(payload.coins)||payload.coins<b.min||payload.coins>b.max)return {ok:false,reason:'Starting Play Coins outside your verified plan bounds'};
    if(!Number.isInteger(payload.pct)||payload.pct<1||payload.pct>5)return {ok:false,reason:'Choose a whole 1–5% unit size'};
    setup.coins=payload.coins;setup.pct=payload.pct;
  }
  return {ok:true,mode:m,setup,action:'draft-only',writesLedger:false,changesEntitlements:false};
}

// Preview-only decision for a verified ranking event, not entitlement mutation.
// Exact season/tie rules and Whop review must be supplied before any action.
export function previewTop20Eligibility({snapshot,complimentaryActive}={}){
  const confirmed=snapshot?.verified===true&&snapshot.rankingRulesVerified===true&&snapshot.seasonTermsReviewed===true&&snapshot.entitlementReviewed===true&&Number.isInteger(snapshot.rank)&&snapshot.rank>=1&&snapshot.competitorEligible===true&&typeof snapshot.verifiedAt==='string'&&Number.isFinite(Date.parse(snapshot.verifiedAt));
  if(!confirmed)return {status:'review-required',wouldEndComplimentary:false,freeCompetitorAccess:'unchanged',changesEntitlements:false};
  const dropped=complimentaryActive===true&&snapshot.rank>20;
  return {status:dropped?'outside-top20':snapshot.rank<=20?'top20-eligible-preview':'outside-top20',wouldEndComplimentary:dropped,effectiveAt:dropped?snapshot.verifiedAt??null:null,
    freeCompetitorAccess:'unchanged',optionalPaidOffer:dropped?'$9.99/month':null,autoCharge:false,changesEntitlements:false};
}
