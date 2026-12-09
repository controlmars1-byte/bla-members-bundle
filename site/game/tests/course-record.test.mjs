import test from "node:test";
import assert from "node:assert/strict";
import { COURSE_RECORD_KEY } from "../shared/course.js";
import { readCourseRecord, recordCourseFinish } from "../shared/course-record.js";

const NORMAL_KEY = "lolnba.best.streetball-3840";

test("flame PB ignores the preseeded normal PB and survives reload without changing the normal PB", () => {
  const data = new Map([[NORMAL_KEY,"124.5"]]);
  const openStore = () => ({getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)});
  const first = openStore();
  assert.notEqual(COURSE_RECORD_KEY,NORMAL_KEY);
  assert.equal(readCourseRecord(first),null);
  assert.deepEqual(recordCourseFinish(readCourseRecord(first),135.25,false,first),{bestTime:135.25,isBest:true});

  const reloaded = openStore();
  assert.equal(readCourseRecord(reloaded),135.25);
  assert.deepEqual(recordCourseFinish(readCourseRecord(reloaded),145,false,reloaded),{bestTime:135.25,isBest:false});
  assert.deepEqual(recordCourseFinish(readCourseRecord(reloaded),150,true,reloaded),{bestTime:135.25,isBest:false});
  assert.deepEqual([...data],[[NORMAL_KEY,"124.5"],[COURSE_RECORD_KEY,"135.25"]]);
});

test("DNF with no flame PB writes neither record, and unavailable storage does not break a run", () => {
  const data = new Map([[NORMAL_KEY,"124.5"]]);
  const store = {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
  assert.deepEqual(recordCourseFinish(readCourseRecord(store),150,true,store),{bestTime:null,isBest:false});
  assert.deepEqual([...data],[[NORMAL_KEY,"124.5"]]);
  const blocked = {getItem(){throw Error("blocked");},setItem(){throw Error("blocked");}};
  assert.equal(readCourseRecord(blocked),null);
  assert.deepEqual(recordCourseFinish(null,140,false,blocked),{bestTime:140,isBest:true});
});
