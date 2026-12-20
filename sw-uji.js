// Service worker app Rekod Pesanan GSB: simpan fail app supaya cepat dibuka.
// Data pesanan (Google) TIDAK disimpan di sini, sentiasa diambil terus.
// Cara baru: fail app dibuka TERUS dari simpanan telefon (laju), dan versi terbaru diambil di belakang.
// Bila ada versi baru, app dimuat semula sendiri sekali (lihat mesej "versi-baru").
const CACHE = "gsb-adminuji-v1";
const FILES = ["./admin-uji.html", "./config.js", "./kawasan.js", "./admin.webmanifest", "./img/logo.png", "./img/logo-clear.png", "./img/icon.png",
               "./img/app-any-192.png", "./img/app-any-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("gsb-adminuji") && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
// Fail app sahaja (bukan laman order customer): admin, config, kawasan, gambar app, lib
const failApp = u => /\/(admin(-uji)?\.html|config\.js|kawasan\.js|admin\.webmanifest)$/.test(u.pathname) || /\/(img|lib)\//.test(u.pathname);
async function maklumVersiBaru(){
  const ws = await self.clients.matchAll({type: "window"});
  ws.forEach(w => w.postMessage({type: "versi-baru"}));
}
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;  // jangan sentuh data Google
  if (u.pathname.indexOf("/rider/") >= 0 || u.pathname.indexOf("/__bukti/") >= 0) return;
  if (!failApp(u)) {
    // Lain-lain: internet dulu, simpanan jika offline (macam dulu)
    e.respondWith(fetch(e.request.url, {cache: "no-cache", credentials: "same-origin"}).catch(() => caches.match(e.request, {ignoreSearch: true})));
    return;
  }
  const key = u.origin + u.pathname;    // abaikan ?v=... supaya satu salinan sahaja
  e.respondWith((async () => {
    const c = await caches.open(CACHE), lama = await c.match(key);
    const baru = fetch(e.request.url, {cache: "no-cache", credentials: "same-origin"}).then(async r => {
      if (!r.ok) return r;
      const html = /\.html$/.test(u.pathname);
      if (html && lama) {
        const [a, b] = await Promise.all([lama.clone().text(), r.clone().text()]);
        await c.put(key, r.clone());
        if (a !== b) maklumVersiBaru();
      } else await c.put(key, r.clone());
      return r;
    });
    if (lama) { e.waitUntil(baru.catch(() => {})); return lama; }
    return baru.catch(() => caches.match(e.request, {ignoreSearch: true}));
  })());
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
