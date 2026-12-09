import { SIM, PLAYER } from "./constants.js";
import { COURSE, groundAt } from "./course.js";
import { HALF_COURT_PLATFORM_ID, halfCourtPlan } from "../graphics/shot-clock-half-court.js";

const deck = COURSE.find(o=>o.id===HALF_COURT_PLATFORM_ID);
const plan = halfCourtPlan(deck);
export const PURPLE_PAD_Z = deck.z+13;
export const PURPLE_PAD_RADIUS = 1.25;
const BANK_Z = deck.z+plan.hoopZ+.74;
const RIM_Z = deck.z+plan.hoopZ;
const APPROACH=36, BOUNCE=13;
const RELEASE_START=APPROACH-6, RELEASE_END=APPROACH+4;
export function purpleReleaseIsOpen(flight){
 return Boolean(flight&&!flight.releaseTaken&&flight.tick+1>=RELEASE_START&&flight.tick+1<=RELEASE_END);
}
export const PURPLE_DASH_TICKS=60;
export const PURPLE_DASH_SPEED=39;

export function tryPurpleLaunch(p,t) {
  if(p.purpleUsed||!p.grounded||p.falling||p.purpleFlight
     || p.x*p.x+(p.z-PURPLE_PAD_Z)**2>PURPLE_PAD_RADIUS**2 || !groundAt(p.x,p.z,t))return false;
  p.purpleFlight={tick:0,z:p.z,banked:false,releaseHeld:!!p.jumpHeld,releaseTaken:false,perfect:false};
  p.purplePerfect=false;
  p.grounded=false;p.dive=0;p.vy=0;
  return true;
}
export function advancePurpleFlight(p,input){
 const a=p.purpleFlight;
 if(input.jump&&!a.releaseHeld&&!a.releaseTaken){
   a.perfect=purpleReleaseIsOpen(a);
   a.releaseTaken=true;
 }
 a.releaseHeld=!!input.jump;
 p.x=Math.max(-5.0,Math.min(5.0,p.x + (Number.isFinite(input.x)?input.x:0)*PLAYER.strafeSpeed*.52*SIM.dt));
 const tick=++a.tick;
 if(tick<=APPROACH){
   const u=tick/APPROACH;
   p.z=a.z+(BANK_Z-a.z)*u;
   p.y=2.74*u*(2-u)+.65*Math.sin(Math.PI*u);
   if(tick===APPROACH){
     if(Math.abs(p.x)<.94){a.banked=true;return "purple-bank";}
     p.purpleFlight=null;p.vy=-3;p.vz=PLAYER.baseSpeed;
     return "purple-miss";
   }
   return null;
 }
 const u=Math.min(1,(tick-APPROACH)/BOUNCE);
 p.z=BANK_Z+(RIM_Z-BANK_Z)*u;
 p.y=2.74-.59*u;
 if(u<1)return null;
 p.purpleFlight=null;
 if(a.banked&&Math.abs(p.x)<.55){
   p.purpleUsed=true;
   p.purplePerfect=a.perfect;
   p.purpleDashTicks=PURPLE_DASH_TICKS;
   p.vy=-3.2;p.vz=PURPLE_DASH_SPEED;
   return "purple-score";
 }
 p.vy=-3;p.vz=PLAYER.baseSpeed;
 return "purple-miss";
}
