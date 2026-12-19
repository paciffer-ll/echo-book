// 首次安装就预缓存入口，第一次联网访问结束后即可离线重开。
const CACHE = 'echo-books-v26';
const STATIC_ASSETS = [
  'echo-books.html',
  'manifest.json',
  'libs/jszip.min.js',
  'libs/epub.min.js',
  'libs/pdf.min.js',
  'libs/pdf.worker.min.js',
  'libs/icon-192.png',
  'libs/icon-512.png',
  'libs/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k.startsWith('echo-books-v') && k !== CACHE).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if(e.request.method !== 'GET' || url.origin !== self.location.origin) return;

  // 页面导航：网络优先，失败才用缓存（保证永远拿到最新 HTML）
  const entry = new URL('echo-books.html',self.registration.scope);
  const manifest = new URL('manifest.json',self.registration.scope);
  if(url.pathname === entry.pathname || url.pathname === manifest.pathname){
    e.respondWith((async()=>{
      const cache = await caches.open(CACHE);
      const key = url.pathname === entry.pathname ? entry.href : manifest.href;
      try{
        const response = await fetch(e.request);
        if(response.ok) await cache.put(key,response.clone()).catch(()=>{});
        return response;
      }catch(error){
        return await cache.match(key) || Response.error();
      }
    })());
    return;
  }

  // 静态资源：缓存优先
  if(!STATIC_ASSETS.some(asset=>new URL(asset,self.registration.scope).pathname === url.pathname)) return;
  e.respondWith(
    caches.match(e.request).then(cached => {
      if(cached) return cached;
      return fetch(e.request).then(resp => {
        if(resp.ok && e.request.url.startsWith(self.location.origin)){
          const copy = resp.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return resp;
      }).catch(() => cached);
    })
  );
});
