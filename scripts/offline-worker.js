'use strict';

// Only public static files in this site's scope are cached.
const root=self.registration.scope;
const prefix='lvjian:site:'+root;
const shellKey=prefix+release;
const imagesKey='lvjian:pictures:'+root;
const absolute=path=>new URL(path,root).href;
const entry=absolute('index.html');
const known=new Set(shell.map(absolute));
const portraits=new Set(avatars.map(absolute));
const picturePrefix=absolute('images/projects/');
const previewPrefix=absolute('previews/images/projects/');

// A large portrait must not delay installation of the text and reports.
// Reuse the normal HTTP cache after the page has requested its images.
self.addEventListener('message',event=>{
  if(event.data!=='cache-portraits')return;
  event.waitUntil((async()=>{
    const cache=await caches.open(shellKey);
    await Promise.allSettled([...portraits].map(async url=>{
      if(!await cache.match(url))await cache.add(new Request(url,{credentials:'omit'}));
    }));
  })());
});

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(shellKey);
    await cache.addAll([...known].map(url=>new Request(url,{cache:url===entry?'reload':'default',credentials:'omit'})));
    const page=await (await cache.match(entry)).text();
    // Deployment edges can momentarily serve different releases. Keep the older worker
    // active until all the scripts referenced by this page can be used offline.
    if(shell.filter(file=>file.includes('?v=')).some(file=>!page.includes('"'+file+'"'))){
      throw Error('Site update is still propagating');
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys()){
      if(name.startsWith(prefix)&&name!==shellKey)await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

async function pageResponse(request) {
  try {
    const response=await fetch(request,{cache:'no-cache',signal:AbortSignal.timeout(8000)});
    if(response.ok)return response;
  }catch{}
  const cached=await caches.match(entry,{cacheName:shellKey});
  return cached||new Response('暂时无法连接。请联网后重新打开绿建大师。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
}

async function pictureResponse(request) {
  const preview=request.url.startsWith(previewPrefix);
  const cacheName=preview?shellKey:imagesKey;
  const cached=await caches.match(request,{cacheName}).catch(()=>null);
  if(cached && (preview||!self.navigator.onLine))return cached;
  try {
    const response=await fetch(request);
    if(response.ok&&response.headers.get('content-type')?.startsWith('image/')){
      try {await (await caches.open(cacheName)).put(request,response.clone());}catch{}
      return response;
    }
    if(cached)return cached;
    return response;
  }catch{
    if(cached)return cached;
    if(preview)return Response.error(); // Retry the original via the image element.
    return new Response('<svg xmlns="http://www.w3.org/2000/svg" width="540" height="280"><rect width="100%" height="100%" fill="#f4f7fc"/><text x="50%" y="52%" font-size="21" font-family="sans-serif" fill="#38475d" text-anchor="middle">此图未缓存，联网后再查看</text></svg>',
      {headers:{'Content-Type':'image/svg+xml; charset=utf-8','Cache-Control':'no-store'}});
  }
}

self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(root))return;
  // A navigation can include the library fragment even when the network URL does not.
  const clean=req.url.split(/[?#]/,1)[0];
  if(req.mode==='navigate'&&(clean===root||clean===entry)){
    event.respondWith(pageResponse(req));
  }else if(portraits.has(req.url)){
    event.respondWith((async()=>{
      const hit=await caches.match(req,{cacheName:shellKey}).catch(()=>null);
      if(hit)return hit;
      try{return await fetch(req);}catch{
        return (await caches.match(absolute('images/desk-icon.svg'),{cacheName:shellKey}))||Response.error();
      }
    })());
  }else if(known.has(req.url)&&req.url!==entry){
    event.respondWith(caches.match(req,{cacheName:shellKey}).then(hit=>hit||fetch(req)).catch(()=>fetch(req)));
  }else if(req.destination==='image'&&(clean.startsWith(picturePrefix)||clean.startsWith(previewPrefix))&&/\.(?:webp|jpg|jpeg|svg|png)$/i.test(clean)){
    event.respondWith(pictureResponse(req));
  }
});
