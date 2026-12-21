/* Labotech – service worker : fonctionnement hors-ligne renforcé */
const CACHE='labotech-v2';
const BASE=['./','index.html','Labotech.html','manifest.webmanifest','icon-192.png'];

self.addEventListener('install',e=>{
  /* Mise en cache « au mieux » : un fichier absent ne bloque pas l’installation */
  e.waitUntil(caches.open(CACHE).then(c=>Promise.all(BASE.map(u=>fetch(u,{cache:'reload'}).then(r=>{if(r&&r.ok)return c.put(u,r)}).catch(()=>{})))));
});

self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    const ks=await caches.keys();
    await Promise.all(ks.filter(k=>k.indexOf('labotech-')===0&&k!==CACHE).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.t==='skip')self.skipWaiting();
  if(d.t==='cache'&&Array.isArray(d.urls)){
    e.waitUntil(caches.open(CACHE).then(c=>Promise.all(d.urls.map(u=>{
      try{const url=new URL(u,self.location.href);if(url.origin!==self.location.origin)return;url.hash='';
        return fetch(url.href,{cache:'reload'}).then(r=>{if(r&&r.ok)return c.put(url.href,r)}).catch(()=>{})}catch(x){}
    }))));
  }
});

const fromCache=req=>caches.match(req,{ignoreSearch:true}).then(r=>r||caches.match('./')).then(r=>r||caches.match('index.html')).then(r=>r||caches.match('Labotech.html'));

/* Pages : réseau d’abord (nouvelle version si connexion), cache après 3 s ou hors connexion */
function pageFirstNet(req){
  return new Promise(res=>{
    let done=false;
    const t=setTimeout(()=>{fromCache(req).then(c=>{if(c&&!done){done=true;res(c)}})},3000);
    fetch(req).then(r=>{
      if(r&&r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(req,copy))}
      if(!done){done=true;clearTimeout(t);res(r)}
    }).catch(()=>{
      clearTimeout(t);
      if(done)return;
      done=true;
      fromCache(req).then(c=>res(c||Response.error()));
    });
  });
}

/* Autres fichiers de l’app : cache d’abord, mise à jour en arrière-plan */
function assetSWR(req){
  return caches.match(req).then(hit=>{
    const net=fetch(req).then(r=>{
      if(r&&r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(req,copy))}
      return r;
    }).catch(()=>null);
    return hit||net.then(r=>r||Response.error());
  });
}

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  e.respondWith(req.mode==='navigate'?pageFirstNet(req):assetSWR(req));
});


