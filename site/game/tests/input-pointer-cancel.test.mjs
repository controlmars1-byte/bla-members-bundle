import test from "node:test";
import assert from "node:assert/strict";
import { Input } from "../input.js";

class Element extends EventTarget {
  style = {};
  clientWidth = 80;
  setPointerCapture() {}
  getBoundingClientRect() { return { left:0, top:0, width:80, height:80 }; }
}
function setup() {
  globalThis.window = new EventTarget();
  globalThis.document = { body:{ classList:{ add(){}, remove(){} } } };
  const canvas = new Element(), joystick = new Element(), jump = new Element(), dive = new Element();
  const input = new Input({ canvas, joystick, jump, dive, stick:new Element(), steeringMode:"standard" });
  function type(target, type, props) {
    const event = Object.assign(new Event(type,{ cancelable:true }), props);
    target.dispatchEvent(event);
  }
  function pointer(typeName, clientX=50, clientY=50, pointerId=1) {
    type(canvas,typeName,{pointerId,clientX,clientY,pointerType:"touch"});
  }
  return { input, pointer, key:(name,key)=>type(window,name,{key,repeat:false}) };
}
const quiet = () => ({x:0,forward:0,jump:false,dive:false});

for (const [action,y] of [["jump",50],["dive",115]]) {
  test("pointercancel does not synthesize a "+action, () => {
    const {input,pointer} = setup();
    pointer("pointerdown");
    pointer("pointercancel",50,y);
    assert.deepEqual(input.poll(),quiet());
    pointer("pointerup",50,y); // late/stale completion must not synthesize an action either
    assert.deepEqual(input.poll(),quiet());
    pointer("pointerdown",50,50,2);
    pointer("pointerup",50,50,2);
    assert.equal(input.poll().jump,true,"next pointer can tap normally");
  });
}

test("active drag stops on cancellation or capture loss, with no retained swipe", () => {
  for(const type of ["pointercancel","lostpointercapture"]) {
    const {input,pointer}=setup();
    pointer("pointerdown");
    pointer("pointermove",88);
    assert.ok(input.poll().x<0);
    pointer(type,90,50,2);
    assert.ok(input.poll().x<0,"another pointer must not clear the active gesture");
    pointer(type,90,50);
    assert.deepEqual(input.poll(),quiet());
    pointer("pointerdown",50,50,3);
    pointer("pointerup",50,115,3);
    assert.equal(input.poll().dive,true,"next pointer can dive normally");
  }
});

test("ordinary tap, downward flick, horizontal swipe and keyboard remain unchanged", () => {
  const tap=setup();
  tap.pointer("pointerdown");
  tap.pointer("pointerup");
  assert.deepEqual(tap.input.poll(),{...quiet(),jump:true});
  const dive=setup();
  dive.pointer("pointerdown");
  dive.pointer("pointerup",50,110);
  assert.deepEqual(dive.input.poll(),{...quiet(),dive:true});
  const slide=setup();
  slide.pointer("pointerdown");
  slide.pointer("pointermove",80);
  slide.pointer("pointerup",80);
  assert.ok(slide.input.poll().x<0);
  const kb=setup();
  kb.key("keydown"," ");
  kb.key("keydown","Shift");
  kb.key("keydown","ArrowLeft");
  assert.deepEqual(kb.input.poll(),{x:1,forward:0,jump:true,dive:true});
  kb.key("keyup"," ");
  kb.key("keyup","Shift");
  kb.key("keyup","ArrowLeft");
  assert.deepEqual(kb.input.poll(),quiet());
});
