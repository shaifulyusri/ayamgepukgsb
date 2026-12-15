// Service worker app GSB RIDER: simpan fail app supaya cepat dibuka. Data order sentiasa diambil terus.
// Juga terima notifikasi push "order baru" supaya telefon berbunyi walaupun app ditutup.
const CACHE = "gsb-rider-v8";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icon-any-192.png", "./icon-any-512.png",
               "../config.js", "../kawasan.js", "../lib/leaflet/leaflet.js", "../lib/leaflet/leaflet.css"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("gsb-rider-") && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;   // jangan sentuh data Google / peta
  e.respondWith(fetch(e.request.url, {cache: "no-cache", credentials: "same-origin"}).then(r => {
    const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request)));
});
self.addEventListener("push", e => {
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    wins.forEach(w => w.postMessage({type: "order-baru"}));                  // app terbuka: muat semula & bunyi
    await self.registration.showNotification("🛵 Order Hantar baru!", {
      body: "Ada order baru untuk dihantar. Tekan untuk buka GSB RIDER dan Ambil order.",
      icon: "icon-any-192.png", badge: "icon-any-192.png", tag: "order-baru", renotify: true,
      requireInteraction: true, vibrate: [400, 150, 400, 150, 400], data: {url: "./"}
    });
  })());
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    const w = wins.find(x => new URL(x.url).pathname.indexOf("/rider/") >= 0);
    if (w) { await w.focus(); w.postMessage({type: "order-baru"}); return; }
    await self.clients.openWindow("./");
  })());
});
