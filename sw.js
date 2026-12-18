/* Offline support for the web build: network first, saved copy when offline. Bump CACHE after any change. */
const CACHE="siesprint-v3";
const FILES=["./","./index.html","./app.js","./content.js","./glossary.js","./questions.js","./manifest.json","./icon-192.png","./icon-512.png","./fonts/bricolage.woff2","./fonts/figtree-400.woff2","./fonts/figtree-500.woff2","./fonts/figtree-600.woff2","./fonts/figtree-700.woff2"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 e.respondWith(fetch(e.request).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});return res}).catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
