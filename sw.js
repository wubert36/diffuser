// Service worker : hors ligne minimal + réception des photos partagées depuis la galerie Android.
const APP = 'diffuser-v19';
const SHARED = 'diffuser-shared';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'logo-perle.png', 'logo-wbf.png', 'reel.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== APP && k !== SHARED).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith(receiveShare(e.request));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Réseau d'abord (pour recevoir les mises à jour), cache en secours.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    const copy = r.clone();
    caches.open(APP).then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request)));
});

async function receiveShare(request) {
  const form = await request.formData();
  const files = form.getAll('media').filter(f => f && f.size);
  const cache = await caches.open(SHARED);
  for (const k of await cache.keys()) await cache.delete(k);
  const meta = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    await cache.put(`./shared/${i}`, new Response(f, { headers: { 'Content-Type': f.type } }));
    meta.push({ name: f.name || `media-${i}`, type: f.type });
  }
  const text = [form.get('title'), form.get('text')].filter(Boolean).join(' ');
  await cache.put('./shared/meta', new Response(JSON.stringify({ files: meta, text })));
  return Response.redirect('./?partage=1', 303);
}
