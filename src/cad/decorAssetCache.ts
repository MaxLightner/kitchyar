/** One versioned URL per local GLB. CacheStorage survives reloads, browser
 * restarts and offline sessions (subject to browser storage/eviction policy).
 * Fetch only objects used in a scene, never the whole catalog on startup. */
export const DECOR_CACHE_NAME='kitchyar-decor-v1';
const isGlb=(b:ArrayBuffer)=>b.byteLength>=20&&new DataView(b).getUint32(0,true)===0x46546c67;
export async function fetchDecorBytes(url:string,storage:CacheStorage|undefined=globalThis.caches,fetcher:typeof fetch=globalThis.fetch):Promise<ArrayBuffer>{
 let cache:Cache|undefined;
 try{cache=await storage?.open(DECOR_CACHE_NAME);const saved=await cache?.match(url);
   if(saved){const bytes=await saved.arrayBuffer();if(isGlb(bytes))return bytes;await cache?.delete(url);}
 }catch{/* Cache unavailable, use normal HTTP cache/network. */}
 const response=await fetcher(url,{cache:'force-cache'});
 if(!response.ok)throw new Error('Decor asset download failed: '+response.status);
 const bytes=await response.arrayBuffer();
 if(!isGlb(bytes))throw new Error('Invalid decor GLB: '+url);
 try{await cache?.put(url,new Response(bytes,{headers:{'Content-Type':'model/gltf-binary'}}));}catch{/* Quota/private mode cannot prevent use. */}
 return bytes;
}
let persistenceRequested=false;
export function requestDecorPersistence(){
 if(persistenceRequested)return;
 persistenceRequested=true;
 try{void globalThis.navigator?.storage?.persist?.().catch(()=>{});}catch{/* Unsupported. */}
}
