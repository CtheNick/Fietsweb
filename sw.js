const L='https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
const SHELL=['./','index.html','app.js','manifest.json','icon.png',L+'leaflet.min.css',L+'leaflet.min.js','https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css','https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js','https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.0.22/leaflet-maplibre-gl.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open('app13').then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.delete('app12').then(()=>caches.delete('kaart'))));
self.addEventListener('fetch',e=>{
  if(e.request.url.includes('brouter.de')||e.request.url.includes('openfreemap'))return;
  e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{
    if(r.ok){const copy=r.clone();caches.open('kaart').then(c=>c.put(e.request,copy))}
    return r;
  })));
});
