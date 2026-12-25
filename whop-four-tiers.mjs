export const BUSINESS='biz_4eXi39tBpy1nVH';
const rows=[
 ['trial-30d','30 Day Free Ladder Trial','plan_uuDafwEap311V','prod_QVHNmbvkMYr9p','Free','Full member access for one 30-day trial with virtual Play Coins. No card, automatic charge or renewal. Monthly or Lifetime required thereafter.'],
 ['monthly','Monthly','plan_prd0NULF05CV0','prod_Ilp4blDUykBLi','US$9.99 / month','Renews monthly until cancelled. Virtual Play Coins.'],
 ['lifetime','Lifetime','plan_mf4OfqPB3FNgB','prod_Wn5nl4NveYi2k','US$99.99 once','One payment, no renewal or expiry. Virtual Play Coins.']
];
export const TIERS=Object.freeze(rows.map(([id,name,planId,productId,priceLabel,detail])=>Object.freeze({id,name,planId,productId,priceLabel,detail,checkoutPath:'/membership/checkout/'+id,checkoutUrl:'https://whop.com/checkout/'+planId+'/'})));
export function tierEnabled(env){return env.CK_WHOP_TIER_MODE==='four';}
const ident=v=>typeof v==='string'?v:v?.id;
function epoch(v){if(typeof v==='number'&&Number.isFinite(v))return v<1e12?v*1000:v;const n=Date.parse(v||'');return Number.isFinite(n)?n:null;}
function exactMembership(row,userId,tier){
 if(!row||!userId||!/^mem_[A-Za-z0-9]+$/.test(row.id||"")||ident(row.user_id||row.user)!==userId)return false;
 const accountTags=[row.account_id,row.company_id,row.account,row.company].map(ident).filter(Boolean);
 const variantTags=[row.variant_id,row.plan_id,row.variant,row.plan].map(ident).filter(Boolean);
 const productTags=[row.product_id,row.product].map(ident).filter(Boolean);
 if(!accountTags.length||accountTags.some(x=>x!==BUSINESS)||!variantTags.length||variantTags.some(x=>x!==tier.planId)||!productTags.length||productTags.some(x=>x!==tier.productId))return false;
 return true;
}
export function classify(row,userId,tier,now){
 if(!exactMembership(row,userId,tier))return null;
 if(!['active','trialing','completed'].includes(String(row.status).toLowerCase()))return null;
 const expiry=epoch(row.expires_at);if(expiry!==null&&now>=expiry)return null;
 if(tier.id==='trial-30d'){
   const start=epoch(row.created_at||row.started_at),ends=[row.expires_at,row.current_period_end,row.renewal_period_end].map(epoch).filter(x=>x!==null),end=ends.length?Math.min(...ends):null;
   if(start===null||start>now||now>=start+30*86400000||(end!==null&&now>=end))return null;
 }
 if(tier.id==='monthly'){
   const ends=[row.current_period_end,row.renewal_period_end,row.expires_at].map(epoch).filter(x=>x!==null),end=ends.length?Math.min(...ends):null;
   if(end===null||now>=end||String(row.status).toLowerCase()!=='active')return null;
 }
 return {tier:tier.id,role:'member',membershipId:row.id,planId:tier.planId};
}
// First trial is determined from every historical record for the exact immutable identity.
// A complete listing and a durable local first-trial record are both required to grant trial access.
async function trialHistory({userId,tier,fetchPage}){
 let after='',all=new Map();
 for(let i=0;i<10;i++){
  const page=await fetchPage({business:BUSINESS,tier,after});
  if(!page||!Array.isArray(page.data)||!page.page_info||typeof page.page_info.has_next_page!=="boolean")return null;
  for(const row of page.data){
   if(!exactMembership(row,userId,tier))return null;
   const created=epoch(row.created_at||row.started_at);if(created===null)return null;
   const prev=all.get(row.id);if(prev&&prev.created!==created)return null;
   all.set(row.id,{row,created});
  }
  if(!page.page_info.has_next_page){
   const sorted=[...all.values()].sort((a,b)=>a.created-b.created);
   if(sorted.length>1&&sorted[0].created===sorted[1].created)return null;
   return sorted;
  }
  if(!page.page_info.end_cursor||page.page_info.end_cursor===after)return null;
  after=page.page_info.end_cursor;
 }
 return null;
}
export async function lookupTier({userId,fetchPage,fetchAccess,recordFirstTrial,now=Date.now()}){
 if(!/^user_[A-Za-z0-9]+$/.test(userId||''))return null;
 // Paid plans take precedence; their valid entitlement is never deleted by a trial expiry.
 for(const tier of [...TIERS].reverse().filter(t=>t.id!=="trial-30d")){
   let after='';
   for(let i=0;i<10;i++){
     const page=await fetchPage({business:BUSINESS,tier,after});
     if(!page||!Array.isArray(page.data))return null;
     if(page.data.some(row=>classify(row,userId,tier,now))){
       const access=await fetchAccess(userId,tier.productId);
       if(access?.has_access===true)return classify(page.data.find(row=>classify(row,userId,tier,now)),userId,tier,now);
     }
     if(!page.page_info?.has_next_page)break;
     if(!page.page_info.end_cursor||page.page_info.end_cursor===after)return null;
     after=page.page_info.end_cursor;
   }
 }
 const tier=TIERS.find(t=>t.id==="trial-30d"),history=await trialHistory({userId,tier,fetchPage});
 if(!history?.length||typeof recordFirstTrial!=="function")return null;
 const first=history[0];
 if(!await recordFirstTrial({userId,membershipId:first.row.id,createdAt:new Date(first.created).toISOString()}))return null;
 const eligible=classify(first.row,userId,tier,now);
 if(!eligible)return null;
 const access=await fetchAccess(userId,tier.productId);
 return access?.has_access===true?eligible:null;
}
// Free readers receive only aggregate results and never a notification subscription.
export function freeTop20(rows, self) {
 return (Array.isArray(rows)?rows:[]).filter(r=>r&&r.id!==self&&r.id!=="tiffany_ai"&&!r.staff&&r.followable===true&&Number(r.rank)>=1&&Number(r.rank)<=20&&Number(r.hits)>0&&typeof r.id==="string");
}
export function aggregateRate(rows) {
 let hits=0,misses=0;
 for(const r of Array.isArray(rows)?rows:[]){
  const status=String(r?.status||r?.outcome||r?.result||"").toUpperCase();
  if(["WON","HIT"].includes(status))hits++;
  else if(["MISS","LOST","LOSS"].includes(status))misses++;
 }
 return hits+misses?Math.round(1000*hits/(hits+misses))/10:null;
}
