import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTacticalModelCache } from '@/components/map/tactical-model-cache';

const first='/assets/items/3d/shield.glb';
const second='/assets/items/3d/second-chance.glb';
const third='/assets/items/3d/cleanse.glb';
const bytes=(length=4)=>new Response(new Uint8Array(length));
function fakeFetch() {
 const starts:{url:string; signal?:AbortSignal|null; ok:(response:Response)=>void}[]=[];
 const fetch=vi.fn<typeof globalThis.fetch>((url,init)=>new Promise((resolve,reject)=>{
  const signal=init?.signal;
  signal?.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true});
  starts.push({url:String(url),signal,ok:resolve});
 }));
 return {fetch,starts};
}
afterEach(()=>vi.useRealTimers());
describe('the tactical model preview fetch policy',()=>{
 it('ignores incidental hover, shares settled hover with real loading and keeps it alive after pointer exit',async()=>{
  vi.useFakeTimers();
  const {fetch,starts}=fakeFetch();
  const cache=createTacticalModelCache(fetch);
  cache.intent(first);
  await vi.advanceTimersByTimeAsync(80);
  cache.cancelIntent();
  expect(fetch).not.toHaveBeenCalled();
  cache.intent(second);
  await vi.advanceTimersByTimeAsync(121);
  const signal=new AbortController().signal;
  const read=cache.read(second,signal);
  cache.cancelIntent();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(starts[0]!.signal?.aborted).toBe(false);
  starts[0]!.ok(bytes(20));
  expect((await read).byteLength).toBe(20);
  expect((await cache.read(second,signal)).byteLength).toBe(20);
  expect(fetch).toHaveBeenCalledTimes(1);
 });

 it('cancels a superseded active preview and never retains or delivers its late result',async()=>{
  const {fetch,starts}=fakeFetch();
  const cache=createTacticalModelCache(fetch), obsolete=new AbortController();
  const loading=cache.read(first,obsolete.signal);
  const rejected=expect(loading).rejects.toHaveProperty('name','AbortError');
  const current=cache.read(second,new AbortController().signal);
  obsolete.abort();
  expect(starts[0]!.signal?.aborted).toBe(true);
  starts[0]!.ok(bytes(10));
  starts[1]!.ok(bytes(30));
  await rejected;
  expect((await current).byteLength).toBe(30);
  const retry=cache.read(first,new AbortController().signal);
  expect(fetch).toHaveBeenCalledTimes(3);
  starts[2]!.ok(bytes(10));
  expect((await retry).byteLength).toBe(10);
 });

 it('caps retention to two 1 MiB files, and a failed read can be retried',async()=>{
  const {fetch,starts}=fakeFetch();
  const cache=createTacticalModelCache(fetch), signal=new AbortController().signal;
  async function load(url:string,length:number) {
   const result=cache.read(url,signal);
   starts.at(-1)!.ok(bytes(length));
   return result;
  }
  await load(first,5);
  await load(second,6);
  await load(third,7);
  const lost=cache.read(first,signal);
  expect(fetch).toHaveBeenCalledTimes(4);
  starts[3]!.ok(new Response(null,{status:503}));
  await expect(lost).rejects.toThrow('Model 503');
  await load(first,1024*1024+1);
  const oversizedAgain=cache.read(first,signal);
  expect(fetch).toHaveBeenCalledTimes(6);
  starts[5]!.ok(bytes());
  expect((await oversizedAgain).byteLength).toBe(4);
 });

 it('clears timed intent, active fetch and retained bytes at dialog teardown',async()=>{
  vi.useFakeTimers();
  const {fetch,starts}=fakeFetch();
  const cache=createTacticalModelCache(fetch), signal=new AbortController().signal;
  const load=cache.read(first,signal);
  const rejected=expect(load).rejects.toHaveProperty('name','AbortError');
  cache.intent(second);
  cache.clear();
  await rejected;
  await vi.advanceTimersByTimeAsync(200);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(starts[0]!.signal?.aborted).toBe(true);
 });
});
