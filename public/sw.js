/* Raise the number whenever offline.html or one of these files changes. Browsers look for a new copy only then. */
const cacheName='pr-shell-v2'
const files=['/offline.html','/icons/icon-192.png','/media/metal/idle.webp']
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files))))
self.addEventListener('message',event=>{if(event.data==='activate')self.skipWaiting()})
self.addEventListener('activate',event=>event.waitUntil((async()=>{
for(const name of await caches.keys())if(name.startsWith('pr-shell-')&&name!==cacheName)await caches.delete(name)
await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
const request=event.request,url=new URL(request.url)
if(url.origin!==location.origin||request.method!=='GET'||/^\/(admin|api)(\/|$)/.test(url.pathname))return
if(files.includes(url.pathname)&&!url.search)event.respondWith(fetch(request).catch(()=>caches.match(request)))
else if(request.mode==='navigate')event.respondWith(fetch(request).catch(()=>caches.match('/offline.html')))
})
