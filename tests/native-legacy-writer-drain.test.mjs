import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
import {checkWriterCutover,WRITER_GATES} from '../virtual-coin-cutover-reconcile.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('native legacy writer queue can requeue after failed flush; no cutover while flush/retry/cache ownership remains',{skip:!PG&&'requires isolated PGlite'},async()=>{
 const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8'),start=src.indexOf('function blaDbQueue('),end=src.indexOf('// src/data/sizing.ts',start);assert.ok(start>=0&&end>start);
 const db=await PG.create(),key='blt/acct/fixture';
 await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
 const fake={uid:'fixture',balanceC:50000,months:['2026-12']};let fail=true;
 const native=runInNewContext(`
 let blaDb = isolatedDb, blaDbOn=true, blaDbUrl='never-real',blaDbDirty=new Set(),blaDbTimer=null,blaDbFlushing=null,blaDbSavedAt=null,blaDbError=null,blaWritten=new Map();
 ${src.slice(start,end)}
 ({write:(k,v)=>{blaWritten.set(k,v);blaDbQueue(k)},flush:blaDbFlush,cancelTimer:()=>{blaDbTimer=null},status:()=>({dbQueuePending:blaDbDirty.size,pendingDbFlush:!!blaDbFlushing,dbFlushError:blaDbError,scheduledLegacyRetry:!!blaDbTimer})})`,{isolatedDb:{dead:false,query:async(s,p)=>{if(fail&&s.startsWith('INSERT'))throw Error('fixture protected writer denied');return db.query(s,p)}},setTimeout:()=>1,console:{error:()=>{}}});
 const snapshot=[{key:'blt/acct/fixture',value:fake},{key:'blt/tx/fixture/2026-12',value:[{uid:'fixture',id:'start',type:'start',prevC:0,newC:50000,amountC:50000,at:'2026-12-24T03:00:00Z',ref:'start'}]}];
 const gate=extra=>checkWriterCutover({before:snapshot,after:structuredClone(snapshot),memoryDirty:0,legacyProcessesActive:0,coveredWriters:WRITER_GATES,...extra});
 try{
   native.write(key,fake);assert.equal(native.status().dbQueuePending,1);assert.equal(gate(native.status()).ready,false);
   native.cancelTimer();await native.flush();assert.equal(native.status().dbQueuePending,1);assert.equal(native.status().dbFlushError,'fixture protected writer denied');assert.equal(native.status().scheduledLegacyRetry,true);assert.equal(gate(native.status()).ready,false);
   assert.equal((await db.query('SELECT key FROM bla_kv')).rows.length,0);
   fail=false;native.cancelTimer();await native.flush();assert.equal(native.status().dbQueuePending,0);assert.equal(native.status().dbFlushError,null);assert.equal(native.status().scheduledLegacyRetry,false);
   assert.equal((await db.query('SELECT value FROM bla_kv WHERE key=$1',[key])).rows[0].value.balanceC,50000);
   // A drained queue alone is not cutover: stale memory owner or alive legacy
   // process can immediately requeue a stale account over authoritative state.
   assert.equal(gate({...native.status(),legacyProcessesActive:1}).ready,false);
   assert.equal(gate({...native.status(),memoryDirty:1}).ready,false);
   assert.equal(gate(native.status()).ready,true); // all other inputs synthetic only
 }finally{await db.close()}
});
