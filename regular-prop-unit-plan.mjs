// Proposed regular-Pro sizing policy, fixture only. No production route imports this.
// "Per prop" is conservatively one official game/player/market across line changes
// and either side. Exact authoritative provider quote and official identity are
// prerequisites; never infer these identities on the client.
function identity(x){
  if(!x||!/^\d{10}$/.test(String(x.gameId||''))||!/^\d+$/.test(String(x.playerId||''))||
    !['PTS','REB','AST','PRA','PA','PR','RA','STL','BLK','3PM','2PM','DD'].includes(x.market))return null;
  return [String(x.gameId),String(x.playerId),x.market].join('|');
}
function units100(x){
  if(typeof x!=='number'||!Number.isFinite(x)||x<=0||x>1.5)return null;
  const i=Math.round(x*100);
  return i>=1&&i<=150&&Math.abs(i-x*100)<1e-7?i:null;
}
export function regularPropUnitPlan({account,selection,accepted,units}){
  const key=identity(selection),u=units100(units);
  if(selection?.selectionKind!=='regular'||selection?.slipKind!=='single')return {eligible:false,reason:'Regular props are single only'};
  const balance=account?.balanceC,pct=account?.playPct;
  if(!key||u===null||!Number.isSafeInteger(balance)||balance<0||!Number.isInteger(pct)||pct<1||pct>5||!Array.isArray(accepted)||account.frozen)return {eligible:false,reason:'Invalid account, selection or unit size'};
  let used=0;
  for(const record of accepted){
    // Unknown identity in a potentially relevant record may conceal prior exposure.
    if(!record||!identity(record.selection))return {eligible:false,reason:'Prior exposure needs reconciliation'};
    if(identity(record.selection)!==key)continue;
    const n=units100(record.units);if(n===null)return {eligible:false,reason:'Prior units need reconciliation'};
    used+=n;
  }
  if(used+u>150)return {eligible:false,reason:'Maximum 1.5 units per prop',remainingUnits:Math.max(0,150-used)/100};
  const stake=Number(BigInt(balance)*BigInt(pct)*BigInt(u)/10000n);
  // Preserve existing minimum of one Coin pending explicit owner change.
  if(!Number.isSafeInteger(stake)||stake<100||stake>balance)return {eligible:false,reason:'Insufficient available Coins'};
  return {eligible:true,stakeMinor:stake,unitPct:pct,units:u/100,remainingUnits:(150-used-u)/100};
}
// Existing max slips/day is intentionally NOT changed in this fixture. Any
// production caller applies the separate count rule until owner confirms scope.
// Caller must lock authoritative account and prior exposure in one transaction,
// then persist exact accepted units and immutable idempotency receipt before ack.
