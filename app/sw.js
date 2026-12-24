// Actieradar: werkt ook zonder internet. Altijd eerst het netwerk (dus altijd de nieuwste versie),
// en alleen als dat niet lukt de laatst bewaarde kopie.
const C='actieradar-v1';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.origin!==self.location.origin)return;
  e.respondWith((async()=>{
    const c=await caches.open(C);
    const oud=await c.match(r,{ignoreSearch:true});
    const net=fetch(r).then(x=>{if(x&&x.ok&&x.type==='basic')c.put(r,x.clone()).catch(()=>{});return x});
    if(!oud)return net;
    // traag netwerk (in de winkel): na 6 seconden de bewaarde kopie
    return Promise.race([net.catch(()=>oud),new Promise(res=>setTimeout(()=>res(oud),6000))]);
  })());
});
