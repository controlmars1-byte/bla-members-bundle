import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const bundle=readFileSync(new URL('../site/assets/index-e710ec1d32.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
const take=(a,b)=>bundle.slice(bundle.indexOf(a),bundle.indexOf(b));
const a={jsx:(tag,props)=>({tag,props}),jsxs:(tag,props)=>({tag,props})};
const card=vm.runInNewContext(take('function ckLadderDec11(){','function px({rowAction:e}={})')+'\nckLadderDec11()', {a});
test('one card, exact two legs in Melbourne calendar/time, clear pending label',()=>{
  assert.equal(card.props['data-testid'],'ck-ladder-dec11-12');
  const [heading,label,group]=card.props.children;
  assert.equal(heading.props.children,'Two-Day Ladder Challenge');
  assert.match(label.props.children,/11–12 December 2026.*One challenge, two legs.*Pending/);
  assert.equal(group.tag,'ol');assert.equal(group.props.children.length,2);
  const expected=[
    ['2026-12-11T03:00:00Z','Fri 11 Dec · 2:00 pm','Walker Kessler','Double-double','Utah Jazz at Los Angeles Lakers'],
    ['2026-12-12T01:00:00Z','Sat 12 Dec · 12:00 pm','Victor Wembanyama','8+ made two-pointers','San Antonio Spurs vs Boston Celtics'],
  ];
  for(const [i,leg] of group.props.children.entries()){
    const [date,pick,game,status]=leg.props.children;const [instant,display,player,line,fixture]=expected[i];
    assert.equal(date.props.dateTime,instant);assert.equal(date.props.children,display);
    assert.equal(pick.props.children[0].props.children,player);assert.equal(pick.props.children[2],line);
    assert.ok(game.props.children.startsWith(fixture));
    assert.equal(status?.props.children,i===1?"Questionable":undefined);
  }
});
test('display-only, scoped inside existing member Ladder view, no member controls or settlement writes',()=>{
  const text=take('function ckLadderDec11(){','function px({rowAction:e}={})');
  assert.doesNotMatch(text,/\b(fetch|localStorage|odds|stake|wallet|payout|casino|button|form)\b/);
  assert.match(text,/Wembanyama was listed questionable/);
  assert.equal(bundle.split('a.jsx(ckLadderDec11,{})').length-1,1);
  const route=take('case"ladder":return blaComm.v?','case"bankroll":');
  assert.match(route,/a\.jsx\(blaJoinCard,\{\}\).*a\.jsx\(ckLadderDec11,\{\}\).*a\.jsx\(blaRocket,\{\}\).*a\.jsx\(px,/s);
  const legacy=take('w1=Pb,Ob=','function Lc(');
  assert.doesNotMatch(legacy,/ckLadderDec11/);
  assert.match(html,/index-e710ec1d32\.js\?v=aw-green-zone-plus-6-ladder-dec11-1/);
});
