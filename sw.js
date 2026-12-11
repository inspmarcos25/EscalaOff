/* EscalaOff — funcionamento offline. Rede primeiro (para receber atualizações), cache como reserva. */
const CACHE = 'escalaoff-v10';
const DATA = 'escalaoff-data'; // lembretes salvos pelo app (não é apagado nas atualizações)
const SHELL = ['./', './index.html', './css/app.css', './js/engine.js', './js/xlsx.js', './js/app.js', './manifest.webmanifest', './icon.svg', './icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== DATA).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !fonts) return;
  if (sameOrigin && url.pathname.startsWith('/api/')) return; // dados da conta: sempre direto da rede
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});

// ---------- Lembretes com o app fechado (Android/Chrome com o app instalado) ----------
const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function showDueReminders() {
  const cache = await caches.open(DATA);
  const res = await cache.match('./__reminders.json');
  if (!res) return;
  const { events = [] } = await res.json();
  const shownRes = await cache.match('./__reminders-shown.json');
  const shown = shownRes ? await shownRes.json() : {};
  const iso = isoToday();
  let changed = false;
  for (const ev of events) {
    if (ev.fire <= iso && iso <= ev.event && !shown[ev.key]) {
      await self.registration.showNotification(ev.title, { body: ev.body, tag: ev.key, icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { url: './#' + (ev.route || 'inicio') } });
      shown[ev.key] = iso;
      changed = true;
    }
  }
  if (changed) await cache.put('./__reminders-shown.json', new Response(JSON.stringify(shown), { headers: { 'Content-Type': 'application/json' } }));
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'escalaoff-reminders') e.waitUntil(showDueReminders());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
