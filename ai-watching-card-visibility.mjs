// Pure AI Watching display policy. This is not a pick/entry lock.
const ms=x=>typeof x==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(x)?Date.parse(x):NaN;
const fixture=(x)=>typeof x==='string'?x.trim().toUpperCase().match(/^([A-Z]{2,3})\s*(?:@|AT)\s*([A-Z]{2,3})$/):null;
const recentFinalMs=2*60*60*1000;
export function researchCardVisibility(card,game,now=Date.now()){
 const no={visible:false,readOnly:true,until:null};
 const tip=ms(card?.tipAEDT);
 if(!Number.isFinite(tip)||!Number.isFinite(now))return no;
 if(tip>now)return {visible:true,readOnly:false,until:tip};
 const teams=fixture(card.game);
 if(!teams||!game||!/^\d{10}$/.test(game.id)||game.away!==teams[1]||
   game.home!==teams[2]||ms(game.tipUTC)!==tip)return no;
 if(game.state==='live')return {visible:true,readOnly:true,until:null};
 if(game.state!=='final')return no;
 const end=ms(game.finalAt);
 if(!Number.isFinite(end)||end<tip||end>now||now>=end+recentFinalMs)return no;
 return {visible:true,readOnly:true,until:end+recentFinalMs};
}
