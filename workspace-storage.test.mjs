import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorkspaceStorage} from './workspace-storage.mjs';
const key='test';
function fixture(){
 let value=null;return {getItem:()=>value,setItem:(_,v)=>{value=v;},clear:()=>{value=null;}};
}
test('a stale writer never replaces a newer saved workspace',async()=>{
 const storage=fixture(),a=createWorkspaceStorage(()=>storage,key),b=createWorkspaceStorage(()=>storage,key);
 assert.equal(a.load(),null);assert.equal(b.load(),null);
 assert.equal(await a.save('latest'),'saved');assert.equal(await b.save('stale'),'conflict');assert.equal(storage.getItem(key),'latest');
 assert(b.wasChanged('latest'));assert.equal(b.load(),'latest');assert.equal(await b.save('fresh'),'saved');
});
test('clearing site data elsewhere remains a conflict, not an automatic restoration',async()=>{
 const storage=fixture(),a=createWorkspaceStorage(()=>storage,key);
 storage.setItem(key,'current');a.load();storage.clear();assert.equal(await a.save('resurrected'),'conflict');
});
test('blocked storage reports in-memory mode without losing the candidate',async()=>{
 const a=createWorkspaceStorage(()=>{throw Error('blocked');},key);
 assert.equal(a.load(),null);assert.equal(a.available,false);assert.equal(await a.save('unsaved'),'memory');
});
test('same-origin lock serializes competing saves when available',async()=>{
 const storage=fixture();let queue=Promise.resolve();let calls=0;
 const lock={request:(name,cb)=>{assert.equal(name,key);calls++;const done=queue.then(cb);queue=done.catch(()=>{});return done;}};
 const a=createWorkspaceStorage(()=>storage,key,lock),b=createWorkspaceStorage(()=>storage,key,lock);a.load();b.load();
 assert.deepEqual(await Promise.all([a.save('first'),b.save('second')]),['saved','conflict']);assert.equal(calls,2);
});
