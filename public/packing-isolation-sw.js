// Scoped to KitchyAR; immutable engine assets only, never project data.
const PACKING_CACHE='kitchyar-packing-540d77dd-v1';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
 // Only navigation and solver assets need these headers. All other requests
 // use the normal browser/network cache without service worker overhead.
 if(event.request.mode!=='navigate'&&!url.href.startsWith(self.registration.scope+'packing/'))return;
 event.respondWith((async()=>{
   const asset=event.request.method==='GET'&&url.href.startsWith(self.registration.scope+'packing/') && /packingsolver(?:_worker)?\.(?:js|wasm)$/.test(url.pathname);
   let response;
   if(asset){const cache=await caches.open(PACKING_CACHE);response=await cache.match(event.request);if(!response){response=await fetch(event.request);if(response.ok&&response.type!=='opaque')await cache.put(event.request,response.clone());}}
   else response=await fetch(event.request);
   if(response.type==='opaque'||response.type==='opaqueredirect')return response;
   const headers=new Headers(response.headers);
   headers.set('Cross-Origin-Opener-Policy','same-origin');
   headers.set('Cross-Origin-Embedder-Policy','require-corp');
   return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
 })());
});
