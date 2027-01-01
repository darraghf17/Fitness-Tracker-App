'use strict';
const CACHE='mothers-movement-v4';
const FILES=['./','./index.html','./css/base.css','./css/app.css','./css/partner.css','./js/programme.js','./js/core.js','./js/store.js','./js/reminders.js','./js/partner-config.js','./js/partner.js','./js/main.js','./manifest.webmanifest','./icons/icon.svg','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('mothers-movement-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url),scope=new URL(self.registration.scope);
  if(event.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
  if(event.request.mode==='navigate') {
    event.respondWith(caches.match(new URL('./index.html',scope).href).then(cached=>cached||fetch(event.request)));return;
  }
  // App assets only: never cache shared progress or Firebase requests.
  if(!FILES.some(file=>new URL(file,scope).href===url.href))return;
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{
    const scope=self.registration.scope;
    const open=clients.find(client=>client.url.startsWith(scope));
    if(open)return open.focus();
    return self.clients.openWindow(scope);
  }));
});
