// Service worker app Rekod Pesanan GSB: simpan fail app supaya cepat dibuka.
// Data pesanan (Google) TIDAK disimpan di sini, sentiasa diambil terus.
const CACHE = "gsb-admin-v43";
const FILES = ["./admin.html", "./config.js", "./admin.webmanifest", "./img/logo.png", "./img/logo-clear.png", "./img/icon.png",
               "./img/app-any-192.png", "./img/app-any-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("gsb-admin") && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;  // jangan sentuh data Google
  if (u.pathname.indexOf("/rider/") >= 0) return;                         // app GSB Rider ada service worker sendiri
  // Cuba internet dulu (supaya sentiasa versi terbaru), guna simpanan jika offline
  // cache "no-cache": tanya GitHub setiap kali, jadi versi baru terus sampai (tak tunggu 10 minit)
  e.respondWith(fetch(e.request.url, {cache: "no-cache", credentials: "same-origin"}).then(r => {
    const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request)));
});
// Notifikasi push "order baru" untuk owner & staf
self.addEventListener("push", e => {
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    wins.forEach(w => w.postMessage({type: "order-baru"}));
    await self.registration.showNotification("🧾 Order baru GSB!", {
      body: "Ada pesanan baru masuk. Tekan untuk buka app Pesanan GSB.",
      icon: "img/app-any-192.png", badge: "img/app-any-192.png", tag: "order-baru-gsb", renotify: true,
      requireInteraction: true, vibrate: [400, 150, 400, 150, 400], data: {url: "./admin.html"}
    });
  })());
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    const w = wins.find(x => new URL(x.url).pathname.endsWith("/admin.html"));
    if (w) { await w.focus(); w.postMessage({type: "order-baru"}); return; }
    await self.clients.openWindow("./admin.html");
  })());
});
