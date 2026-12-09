import test from "node:test";
import assert from "node:assert/strict";
import {pickRaceCue,RACE_AUDIO_CUES} from "../graphics/race-audio.js";

test("benched reset suppresses standalone bump sound; ordinary bumps and rocket launches stay distinct",()=>{
 assert.equal(pickRaceCue(["hit:hoop","fall"]),"bench");
 assert.equal(pickRaceCue(["hit:ball"]),"bump");
 for(const event of ["rocket","spring-shortcut","purple-score"])assert.equal(pickRaceCue([event]),"rocket");
 assert.equal(pickRaceCue(["respawn","land"]),null);
 assert.notDeepEqual(RACE_AUDIO_CUES.bench,RACE_AUDIO_CUES.bump);
 assert.notDeepEqual(RACE_AUDIO_CUES.rocket,RACE_AUDIO_CUES.go);
});
