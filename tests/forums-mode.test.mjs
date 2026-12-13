import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const root=new URL("../site/",import.meta.url);
const entry=readFileSync(new URL("index.html",root),"utf8");
const path=entry.match(/src="(\/assets\/index-[\w-]+\.js)(?:\?[^"]*)?"/)?.[1];
assert.ok(path,"member page selects a built module");
const bundle=readFileSync(new URL(path.slice(1),root),"utf8");
const start=bundle.indexOf("function blaForums("), end=bundle.indexOf("/* ===== Live +EV chat",start);
assert.ok(start>=0&&end>start,"served Forums component found");
const forumSource=bundle.slice(start,end);

function render(mode,username) {
  const jsx=(tag,props,key)=>({tag,props,key});
  const initial=["lines","top","","",{forum:"lines",threads:[]},"",mode,null,"",0,{username,admin:false,readOnly:false}];
  let i=0; const writes=[];
  const S={useState(){const idx=i++;return [initial[idx],value=>writes.push([idx,value])];},useEffect(){}};
  const stubs=Object.fromEntries(["blaForumCompose","blaUsernameForm","blaForumSortToggle","blaJoinCard","blaThreadCard","blaLiveChat","blaForumAlerts","blaBotInbox"].map(name=>[name,()=>null]));
  const args={S,a:{jsx,jsxs:jsx,Fragment:"fragment"},BLA_FORUM_INFO:{lines:"fixture"},BLA_NF_FORUM:{},BLA_FORUM_LIST:[["lines","Lines"]],BLA_TAG_NAMES:{},blaTvH:(tag,props,...children)=>jsx(tag,{...props,children}),BLA_FORUM_RULES:"Rules",blaUseNf:()=>null,...stubs};
  const tree=new Function(...Object.keys(args),forumSource+";return blaForums();")(...Object.values(args));
  const flat=x=>Array.isArray(x)?x.flatMap(flat):x&&typeof x==="object"?[x,...flat(x.props?.children)]:[];
  const nodes=flat(tree);
  return {compose:nodes.filter(x=>x.tag===stubs.blaForumCompose),form:nodes.filter(x=>x.tag===stubs.blaUsernameForm),button:nodes.find(x=>x.props?.["data-testid"]==="forum-new"),change:nodes.find(x=>x.props?.children==="Change"),lastMode:()=>writes.filter(([idx])=>idx===6).at(-1)?.[1]};
}

test("Change username opens only its form; New post remains a separate action",()=>{
  const closed=render("","FixtureUser");
  closed.change.props.onClick();
  assert.equal(closed.lastMode(),"name");
  const active=render("name","FixtureUser");
  assert.equal(active.form.length,1); assert.equal(active.compose.length,0);
  assert.equal(active.button.props["aria-expanded"],false);
  assert.equal(active.button.props.children,"New post");
  active.button.props.onClick();
  assert.equal(active.lastMode(),"post");
});

test("opening and closing a post still works, and new members can choose a username",()=>{
  const active=render("post","FixtureUser");
  assert.equal(active.compose.length,1); assert.equal(active.form.length,0);
  assert.equal(active.button.props["aria-expanded"],true);
  active.button.props.onClick();
  assert.equal(active.lastMode(),"");
  const newcomer=render("post",null);
  assert.equal(newcomer.form.length,1); assert.equal(newcomer.compose.length,0);
});
