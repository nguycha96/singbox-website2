const CACHE="singbox-club-shell-v13";
const root=new URL("./",self.location.href);
const shell=["./","index.html","style.css?v=6","app.js?v=11","manifest.webmanifest?v=2","icon-192.png?v=2","icon-512.png?v=2"].map(p=>new URL(p,root).href);
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(shell)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("singbox-club-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET")return;
 const url=new URL(event.request.url);
 if(url.origin!==root.origin||!url.pathname.startsWith(root.pathname))return;
 // No Supabase requests, user data, passwords or auth responses are cached.
 if(event.request.mode==="navigate"){
   event.respondWith(fetch(event.request).catch(()=>caches.match(new URL("./",root).href)));
 }else if(shell.includes(url.href)){
   event.respondWith(fetch(event.request).catch(()=>caches.match(event.request)));
 }
});


