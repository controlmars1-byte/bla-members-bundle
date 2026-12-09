import assert from "node:assert/strict";
import test from "node:test";
import { bindRaceMusic } from "../graphics/race-music.js";

function prepare(saved = new Map(), available = true) {
  const button = new EventTarget();
  button.setAttribute = (key, value) => { button[key] = value; };
  const document = new EventTarget();
  const audio = { playing:false, play(){ this.playing=true; return Promise.resolve(); }, pause(){ this.playing=false; } };
  const controls = bindRaceMusic({button, audio, document, available, storage:()=>({getItem:saved.get.bind(saved),setItem:saved.set.bind(saved)})});
  return {button, audio, document, controls, saved, click:()=>button.dispatchEvent(new Event("click"))};
}
test("music is off by default, enables during a race and remembers the setting",()=>{
  const a = prepare(); a.controls.start();
  assert.equal(a.button["aria-pressed"],"false"); assert.equal(a.audio.playing,false);
  a.click(); assert.equal(a.button["aria-pressed"],"true"); assert.equal(a.audio.playing,true);
  const b = prepare(a.saved); assert.equal(b.audio.playing,false);
  b.controls.start(); assert.equal(b.audio.playing,true);
  b.click(); assert.equal(b.audio.playing,false);
});
test("music pauses when leaving the tab or finishing; missing audio stays hidden",()=>{
  const a=prepare();a.click();a.controls.start();a.document.hidden=true;
  a.document.dispatchEvent(new Event("visibilitychange"));assert.equal(a.audio.playing,false);
  a.document.hidden=false;a.document.dispatchEvent(new Event("visibilitychange"));assert.equal(a.audio.playing,true);
  a.controls.stop();assert.equal(a.audio.playing,false);
  const b=prepare(a.saved,false);b.controls.start();assert.equal(b.button.hidden,true);assert.equal(b.audio.playing,false);
});
