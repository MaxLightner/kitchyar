// Scoped to KitchyAR. No caching, no interception of other sites.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
 // Only navigation and solver assets need these headers. All other requests
 // use the normal browser/network cache without service worker overhead.
 if(event.request.mode!=='navigate'&&!url.href.startsWith(self.registration.scope+'packing/'))return;
 event.respondWith((async()=>{
   const response=await fetch(event.request);
   if(response.type==='opaque'||response.type==='opaqueredirect')return response;
   const headers=new Headers(response.headers);
   headers.set('Cross-Origin-Opener-Policy','same-origin');
   headers.set('Cross-Origin-Embedder-Policy','require-corp');
   return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
 })());
});
