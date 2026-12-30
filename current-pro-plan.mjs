// Owner-approved current-available virtual bankroll sizing; no route activation.
// All amounts are integer hundredths. Floor fractional hundredths to never
// exceed a cap. Existing play-day boundary must be supplied by server.
export function currentProPlan({account,slips,dayStartMs,requestedMinor}){
  const balance=account?.balanceC,pct=account?.playPct;
  if(!Number.isSafeInteger(balance)||balance<0||!Number.isInteger(pct)||pct<1||pct>5||
      !Array.isArray(slips)||!Number.isFinite(dayStartMs))return {eligible:false};
  const today=slips.filter(s=>Number.isFinite(Date.parse(s.createdAt))&&Date.parse(s.createdAt)>=dayStartMs);
  if(today.some(s=>!Number.isSafeInteger(s.stakeC)||s.stakeC<=0))return {eligible:false};
  const spent=today.reduce((n,s)=>n+s.stakeC,0);
  if(!Number.isSafeInteger(spent))return {eligible:false};
  const cap=p=>Number(BigInt(balance)*BigInt(p)/100n);
  const unit=cap(pct),room=Math.max(0,cap(5)-spent),max=Math.min(unit,room,balance);
  const stake=requestedMinor===undefined?max:requestedMinor;
  if(today.length>=2||!Number.isSafeInteger(stake)||stake<100||stake>max)return {eligible:false,capMinor:max,roomMinor:room};
  return {eligible:true,stakeMinor:stake,capMinor:max,roomMinor:room,units:stake/unit};
}
