// Service worker app Rekod Pesanan GSB: simpan fail app supaya cepat dibuka.
// Data pesanan (Google) TIDAK disimpan di sini, sentiasa diambil terus.
const CACHE = "gsb-admin-v36";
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
