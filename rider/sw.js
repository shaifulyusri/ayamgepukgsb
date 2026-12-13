// Service worker app GSB Rider: simpan fail app supaya cepat dibuka. Data order sentiasa diambil terus.
const CACHE = "gsb-rider-v2";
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
