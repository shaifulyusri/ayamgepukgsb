/**
 * Backend pesanan Ayam Gepuk GSB (Google Apps Script)
 * - Terima pesanan + bukti pembayaran dari laman order
 * - Simpan gambar dalam Google Drive, rekod dalam Google Sheet ini
 * - Bekalkan data untuk app "Rekod Pesanan GSB" (perlu PIN)
 * - Menu & harga, butang Habis, staf (nama + PIN), GSB Club (cop, hadiah, log)
 *
 * PIN: tak perlu ubah kod. Login kali pertama dalam app Rekod Pesanan
 * menjadikan PIN itu PIN Owner. Owner tambah staf (nama + PIN) dalam app.
 */
const PINS = {
  // "222222": { name: "Owner kedua", role: "owner" },
};
// Staf yang boleh buat kerja cop macam owner: terima cop order online & tambah cop terus.
// Tulis nama staf sama macam dalam app (huruf besar/kecil tak kisah).
const STAF_COP = ["Tab"];
const MAX_FAILS = 10;          // salah PIN berapa kali (dari SATU telefon) sebelum telefon itu dikunci
const LOCK_MINUTES = 10;
const MAX_FAILS_SEMUA = 100;   // pengaman: jika 100 salah PIN dari mana-mana dalam 10 minit (serangan), semua dikunci sementara
// Kunci salah PIN ikut telefon (dev = id rawak yang app simpan dalam telefon). Owner/staf/rider lain tak terkunci.
function kunciKey_(dev) { const d = String(dev || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 40); return "fails:" + (d.length >= 8 ? d : "tiada"); }
function terkunci_(dev) {
  const c = CacheService.getScriptCache();
  if (Number(c.get(kunciKey_(dev)) || 0) >= MAX_FAILS) return "Terlalu banyak cubaan PIN salah dari telefon ini. Cuba lagi selepas " + LOCK_MINUTES + " minit.";
  if (Number(c.get("fails:semua") || 0) >= MAX_FAILS_SEMUA) return "Terlalu banyak cubaan. Cuba lagi selepas " + LOCK_MINUTES + " minit.";
  return "";
}
function salahPin_(dev) {
  const c = CacheService.getScriptCache(), k = kunciKey_(dev);
  c.put(k, String(Number(c.get(k) || 0) + 1), LOCK_MINUTES * 60);
  c.put("fails:semua", String(Number(c.get("fails:semua") || 0) + 1), LOCK_MINUTES * 60);
}
const FOLDER_NAME = "Bukti Pembayaran GSB";
const SHEET_NAME = "Pesanan";
const MAX_IMAGE_CHARS = 3000000;          // ~2 MB gambar
const OFFLINE = "🏪 CHOP OFFLINE";        // tanda permintaan cop di gerai
const LUPUT_HARI = 90;                    // cop kad semasa luput jika tiada pembelian 3 bulan
const LUPUT_MS = LUPUT_HARI * 86400000;

// ----- Waktu operasi automatik (waktu Malaysia, UTC+8) -----
function minit_(s) {                       // "16:30" -> 990
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ""));
  if (!m || +m[1] > 23 || +m[2] > 59) return -1;
  return +m[1] * 60 + +m[2];
}
function jadual_(props) {
  try {
    const j = JSON.parse(props.getProperty("jadual") || "null");
    if (j && minit_(j.buka) >= 0 && minit_(j.tutup) >= 0) return { on: !!j.on, buka: j.buka, tutup: j.tutup, cuti: cutiList_(j.cuti) };
  } catch (e) {}
  return null;
}
function cutiList_(c) {                    // hari cuti mingguan: 0=Ahad … 6=Sabtu
  const a = Array.isArray(c) ? c : String(c || "").split(",");
  return a.filter(function (x) { return String(x).trim() !== ""; }).map(Number).filter(function (x, i, s) { return x >= 0 && x <= 6 && x % 1 === 0 && s.indexOf(x) === i; }).sort();
}
function cutiHariIni_(j, now) {
  if (!j || !j.cuti.length) return false;
  let t = now;
  if (j.on && minit_(j.buka) > minit_(j.tutup) && minitKini_(now) < minit_(j.tutup)) t -= 86400000;  // syif lepas tengah malam kira hari semalam
  return j.cuti.indexOf(new Date(t + 8 * 3600000).getUTCDay()) >= 0;
}
function minitKini_(now) { return Math.floor(((now + 8 * 3600000) % 86400000) / 60000); }
function dalamWaktu_(j, now) {
  const m = minitKini_(now), b = minit_(j.buka), t = minit_(j.tutup);
  if (b === t) return true;
  return b < t ? (m >= b && m < t) : (m >= b || m < t);   // boleh lepas tengah malam
}
function sempadan_(j, now) {                // masa jadual bertukar seterusnya
  const m = minitKini_(now);
  const d = function (x) { return ((x - m + 1440) % 1440) || 1440; };
  const x = [];
  if (j.on) x.push(d(minit_(j.buka)), d(minit_(j.tutup)));
  if (j.cuti.length) x.push(d(0));          // tengah malam = hari bertukar
  return (Math.floor(now / 60000) + Math.min.apply(null, x)) * 60000;
}
// Status kedai untuk app GSB RIDER (lihat sahaja): buka/tutup, ikut jadual atau butang owner
function kedaiRider_(props) {
  const j = jadual_(props), now = Date.now();
  let manual = false;
  try { const ov = JSON.parse(props.getProperty("override") || "null"); manual = !!(ov && now < ov.until); } catch (e) {}
  return { buka: open_(props), jadual: j && j.on ? { buka: j.buka, tutup: j.tutup } : null, cuti: cutiHariIni_(j, now), manual: manual || !(j && j.on) };
}
function open_(props) {
  const now = Date.now(), j = jadual_(props);
  if (!j || (!j.on && !j.cuti.length)) return props.getProperty("closed") !== "1";
  try {
    const ov = JSON.parse(props.getProperty("override") || "null");   // butang manual menang sampai waktu jadual seterusnya
    if (ov && now < ov.until) return !!ov.open;
  } catch (e) {}
  if (cutiHariIni_(j, now)) return false;
  return j.on ? dalamWaktu_(j, now) : props.getProperty("closed") !== "1";
}

// Menu asal. Selepas ini owner ubah menu & harga terus dari app.
const DEFAULT_MENU = [
  { id: "setA", name: "Set A Ayam Gepuk", desc: "Nasi + Ayam Gepuk + Kobis + Timun", price: 10, main: true, habis: false },
  { id: "setB", name: "Set B Ayam Gepuk", desc: "Nasi + Ayam Gepuk + Kobis Goreng + Timun + Tempe + Tauhu", price: 12, main: true, habis: false },
  { id: "penyet", name: "Set Nasi Ayam Penyet", desc: "Nasi + Ayam + Sambal + Sup + Tauhu + Kobis", price: 10, main: true, habis: false },
  { id: "sambal", name: "Sambal", desc: "", price: 2, main: false, habis: false },
  { id: "nasi", name: "Nasi", desc: "", price: 2, main: false, habis: false },
];
const HEADERS = ["Masa", "No. Pesanan", "Nama", "Pesanan", "Jumlah (RM)", "Nota", "Bukti Pembayaran", "Status", "ID Gambar", "Item", "Telefon",
                 "Cop Disahkan Oleh", "Masa Cop Disahkan", "Hadiah Diberi", "ID POS", "No. POS", "Bayaran OK Oleh",
                 "Cara", "Alamat", "Lokasi Customer", "Rider", "Status Rider", "Masa Rider",
                 "Gambar Pick Up", "Gambar Hantar", "Rating Rider", "Bayaran Rider", "Masa Pick Up", "Masa Hantar"];

// ===== Penghantaran (Hantar) & app GSB RIDER =====
// Lajur (indeks 0): 17 Cara ("Hantar"), 18 Alamat, 19 "lat,lng", 20 Rider, 21 Status Rider (pickup/hantar/selesai), 22 Masa Rider,
//                  23 ID gambar pick up, 24 ID gambar hantar (Drive, folder bukti), 25 Rating rider (1-5) dari customer,
//                  26 Bayaran rider (RM) untuk trip ini, dikunci masa Selesai (kadar baru tak ubah rekod lama)
//                  27 Masa gambar pick up, 28 Masa gambar bukti hantar
const BAYAR_TRIP = 5;                       // RM bayaran rider setiap trip (asal; owner boleh ubah dalam app)
const CAJ_HANTAR = 5;                       // RM caj hantar customer (asal; owner boleh ubah dalam app)
function harga_(props, k, asal) { const v = Number(props.getProperty(k)); return props.getProperty(k) !== null && isFinite(v) && v >= 0 ? v : asal; }
function caj_(props) { return harga_(props, "cajHantar", CAJ_HANTAR); }
function bayarTrip_(props) { return harga_(props, "bayarTrip", BAYAR_TRIP); }
function bayarRow_(props, r) { const v = r[26]; return v !== "" && v !== null && v !== undefined && isFinite(Number(v)) ? Number(v) : bayarTrip_(props); }
const NAMA_CAJ = "Caj penghantaran";
// Kawasan penghantaran: Daerah Kuala Terengganu (+ ~1.5 km supaya tepi pantai, Pulau Duyung & Seberang Takir termasuk)
const KAWASAN = [[5.2274,102.9669],[5.2679,102.9683],[5.2758,102.9748],[5.2952,102.967],[5.3113,102.9719],[5.3207,102.9863],[5.3186,103.002],[5.3277,103.0142],[5.3363,103.0375],[5.3495,103.0515],[5.36,103.056],[5.3638,103.0641],[5.3632,103.0728],[5.3564,103.0808],[5.3522,103.0976],[5.3345,103.1191],[5.345,103.1243],[5.3554,103.141],[5.3545,103.155],[5.3427,103.1654],[5.3298,103.1667],[5.2687,103.2],[5.2611,103.1985],[5.2539,103.1901],[5.2421,103.1848],[5.2368,103.1649],[5.2288,103.1616],[5.2175,103.1624],[5.207,103.1565],[5.1963,103.1266],[5.1977,103.1148],[5.2039,103.1084],[5.2162,103.1079],[5.2361,103.116],[5.247,103.1035],[5.2443,103.097],[5.2454,103.0887],[5.2368,103.0878],[5.2224,103.0785],[5.2113,103.0609],[5.2019,103.0543],[5.1994,103.0441],[5.2052,103.0321],[5.2181,103.0255],[5.2218,103.0169],[5.2113,102.992],[5.2133,102.9809],[5.2274,102.9669]];
// Kuala Nerus: caj ikut jarak lurus dari kedai GSB Hiliran (had 11 km). Sama dengan GSB_KEDAI / GSB_ZON_NERUS / GSB_NERUS dalam kawasan.js.
const KEDAI_HANTAR = [5.310564, 103.126162];
const ZON_NERUS = [[3, 6], [5, 7], [8, 8], [11, 9]];   // [hingga km, caj RM]
const ZON_KHAS = [{ nama: "Chendering", caj: 7, poly: [[5.28473,103.17638],[5.28088,103.17467],[5.27938,103.17209],[5.27896,103.16952],[5.27746,103.1678],[5.27575,103.16437],[5.27361,103.16093],[5.27276,103.15836],[5.26891,103.1575],[5.24413,103.15793],[5.24413,103.18926],[5.27319,103.18797],[5.28601,103.18068]] },
  { nama: "Batu Enam", caj: 7, poly: [[5.34771,103.09223],[5.34788,103.08824],[5.34307,103.08824],[5.34271,103.08931],[5.34201,103.09049],[5.34275,103.09092],[5.34489,103.09188],[5.34617,103.09216],[5.34713,103.09227]] }];   // kawasan khas (KT atau KN, dalam 11 km), sama dengan GSB_ZON_KHAS (kawasan-zon.js)
const ZON_KT = [[8, 0], [11, 7]];   // Kuala Terengganu: hingga 8 km caj biasa (0 = caj_), hingga 11 km RM7; lebih jauh = luar kawasan
const NERUS = [[5.40881,103.09496],[5.4078,103.09629],[5.4047,103.09904],[5.40446,103.10169],[5.4034,103.10327],[5.40431,103.10165],[5.40452,103.09966],[5.40394,103.09969],[5.40353,103.10028],[5.40256,103.10048],[5.3994,103.10246],[5.39886,103.10414],[5.39801,103.10433],[5.39788,103.10539],[5.39976,103.10425],[5.40246,103.10381],[5.40046,103.10418],[5.3986,103.10507],[5.39764,103.10583],[5.39633,103.10782],[5.39573,103.1111],[5.39675,103.11529],[5.39589,103.11688],[5.39413,103.11732],[5.39003,103.11529],[5.38788,103.11498],[5.386,103.11517],[5.38052,103.11891],[5.37645,103.12123],[5.35195,103.1331],[5.35067,103.13403],[5.35017,103.13478],[5.34798,103.13624],[5.34755,103.13597],[5.34716,103.13626],[5.3468,103.137],[5.34653,103.13689],[5.34594,103.13784],[5.34573,103.13767],[5.34446,103.13935],[5.34393,103.1387],[5.34655,103.13492],[5.34651,103.13309],[5.34695,103.13213],[5.34499,103.12832],[5.3453,103.12809],[5.34488,103.12692],[5.34211,103.1241],[5.3385,103.11885],[5.33615,103.11678],[5.33268,103.11436],[5.33182,103.11337],[5.32765,103.11052],[5.32694,103.10965],[5.32641,103.10667],[5.32525,103.1045],[5.3247,103.10224],[5.32484,103.10098],[5.32544,103.09974],[5.3262,103.09913],[5.32786,103.09884],[5.32905,103.09913],[5.33074,103.10012],[5.33211,103.10159],[5.33361,103.10161],[5.33418,103.10108],[5.33629,103.09542],[5.33904,103.09262],[5.34029,103.09077],[5.34208,103.08675],[5.34268,103.08256],[5.3417,103.07615],[5.34221,103.07208],[5.34305,103.06996],[5.34418,103.0683],[5.3453,103.06794],[5.3462,103.0679],[5.34688,103.06813],[5.34756,103.06895],[5.34877,103.06908],[5.35014,103.068],[5.35012,103.06731],[5.34964,103.06638],[5.34769,103.06514],[5.34395,103.06519],[5.34285,103.06504],[5.34159,103.06429],[5.33485,103.05631],[5.33204,103.05198],[5.32776,103.04779],[5.32601,103.04665],[5.32453,103.04634],[5.32336,103.04554],[5.32256,103.04356],[5.32244,103.03818],[5.32214,103.0365],[5.32131,103.0345],[5.31975,103.03267],[5.31739,103.0276],[5.31523,103.02474],[5.31599,103.02346],[5.32444,103.02425],[5.33192,103.02554],[5.33928,103.02738],[5.34649,103.02976],[5.3535,103.03266],[5.36028,103.03606],[5.36784,103.04065],[5.374,103.04508],[5.38074,103.05081],[5.3861,103.05616],[5.39106,103.0619],[5.39629,103.06902],[5.40089,103.07657],[5.40482,103.08448],[5.40881,103.09496]];
function dalamPoly_(poly, lat, lng) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const yi = poly[i][0], xi = poly[i][1], yj = poly[j][0], xj = poly[j][1];
    if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function jarakKedaiKm_(lat, lng) {
  const r = Math.PI / 180, dLa = (lat - KEDAI_HANTAR[0]) * r, dLo = (lng - KEDAI_HANTAR[1]) * r;
  const h = Math.pow(Math.sin(dLa / 2), 2) + Math.cos(lat * r) * Math.cos(KEDAI_HANTAR[0] * r) * Math.pow(Math.sin(dLo / 2), 2);
  return 12742 * Math.asin(Math.sqrt(h));
}
// Zon hantar: { caj, zon, km } atau null (luar kawasan). Kuala Terengganu = caj biasa owner (RM5).
function zonHantar_(props, lat, lng) {
  if (!(isFinite(lat) && isFinite(lng))) return null;
  if (dalamPoly_(NERUS, lat, lng)) {
    const km = jarakKedaiKm_(lat, lng), z = ZON_NERUS.filter(function (x) { return km <= x[0]; })[0];
    const k = ZON_KHAS.filter(function (x) { return dalamPoly_(x.poly, lat, lng); })[0];
    return z ? { caj: k ? k.caj : z[1], zon: "Kuala Nerus", km: Math.ceil(km * 10) / 10 } : null;
  }
  if (!dalamKawasan_(lat, lng)) return null;
  const kmKt = jarakKedaiKm_(lat, lng), zk = ZON_KT.filter(function (x) { return kmKt <= x[0]; })[0];
  const kk = ZON_KHAS.filter(function (x) { return dalamPoly_(x.poly, lat, lng); })[0];
  return zk ? { caj: kk ? kk.caj : (zk[1] || caj_(props)), zon: "Kuala Terengganu", km: Math.ceil(kmKt * 10) / 10 } : null;
}
function dalamKawasan_(lat, lng) {
  if (!(isFinite(lat) && isFinite(lng))) return false;
  let c = false;
  for (let i = 0, j = KAWASAN.length - 1; i < KAWASAN.length; j = i++) {
    const yi = KAWASAN[i][0], xi = KAWASAN[i][1], yj = KAWASAN[j][0], xj = KAWASAN[j][1];
    if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// ===== Kod promo (owner cipta dalam app; customer masukkan di laman order) =====
// [{ kod, jenis: "rm" | "peratus" | "hantar", nilai, min, on, guna, tamat }]  min = minimum harga makanan (tanpa caj hantar)
// tamat = "yyyy-mm-dd" (kod boleh guna sampai hujung hari itu, waktu Malaysia; kosong = tiada tarikh tamat)
// Setiap customer (ikut no. telefon) hanya boleh guna satu kod sekali sahaja.
function hariIni_() { return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); }
function promoDahGuna_(kod, telefon) {      // no. telefon ini dah pernah guna kod ini? (sekali guna, terus dikira)
  const key = phoneKey_(telefon), sh = sheet_(), n = sh.getLastRow() - 1;
  if (!key) return false;
  const b = baki_()[key];                     // order lama yang dah diarkib
  if (b && b.promo.indexOf(kod) >= 0) return true;
  if (n < 1) return false;
  const tag = JSON.stringify("Promo " + kod);
  return sh.getRange(2, 1, n, 11).getValues().some(function (r) {
    return String(r[9] || "").indexOf(tag) >= 0 && phoneKey_(r[10]) === key;
  });
}
function promos_(props) { try { return JSON.parse(props.getProperty("promo") || "[]"); } catch (err) { return []; } }
function kodPromo_(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20); }
// Kira diskaun. Pulangkan { ok, diskaun, label } atau { ok:false, error }
function kiraPromo_(props, kod, subtotal, hantar, telefon, cajH) {
  if (!(cajH >= 0)) cajH = caj_(props);
  kod = kodPromo_(kod);
  const p = promos_(props).filter(function (x) { return x.kod === kod; })[0];
  if (!p || !p.on) return { ok: false, error: "Kod promo tak sah atau dah tamat" };
  if (p.tamat && hariIni_() > p.tamat) return { ok: false, error: "Kod " + kod + " dah tamat tempoh" };
  if (telefon && promoDahGuna_(kod, telefon)) return { ok: false, error: "Kod " + kod + " dah pernah digunakan dengan no. telefon ini (sekali sahaja)" };
  if (subtotal < (Number(p.min) || 0)) return { ok: false, error: "Kod " + kod + " untuk order minimum RM" + p.min + " (tak termasuk caj hantar)" };
  let d = 0;
  if (p.jenis === "hantar") { if (!hantar) return { ok: false, error: "Kod " + kod + " untuk order Hantar sahaja" }; d = cajH; }
  else if (p.jenis === "peratus") d = Math.round(subtotal * Number(p.nilai) / 100 * 100) / 100;
  else d = Number(p.nilai) || 0;
  d = Math.max(0, Math.min(d, subtotal + (hantar ? cajH : 0)));
  const label = p.jenis === "hantar" ? "Free hantar" : p.jenis === "peratus" ? p.nilai + "% off" : "RM" + p.nilai + " off";
  return { ok: true, kod: kod, diskaun: d, label: label, jenis: p.jenis, nilai: Number(p.nilai) || 0, min: Number(p.min) || 0, tamat: p.tamat || "" };
}
function checkPromo_(list) {
  if (!Array.isArray(list) || list.length > 30) return "Senarai promo tidak sah";
  const seen = {}, out = [];
  for (let i = 0; i < list.length; i++) {
    const x = list[i] || {}, kod = kodPromo_(x.kod), jenis = ["rm", "peratus", "hantar"].indexOf(x.jenis) >= 0 ? x.jenis : "rm";
    const nilai = Math.round(Number(x.nilai) * 100) / 100, min = Math.round(Number(x.min || 0) * 100) / 100;
    if (kod.length < 3) return "Kod promo mesti 3 huruf/nombor atau lebih";
    if (seen[kod]) return "Kod berulang: " + kod;
    if (jenis === "rm" && !(nilai > 0 && nilai <= 999)) return "Nilai diskaun tak sah untuk " + kod;
    if (jenis === "peratus" && !(nilai > 0 && nilai <= 100)) return "Peratus mesti 1 hingga 100 untuk " + kod;
    if (!(min >= 0 && min <= 9999)) return "Minimum order tak sah untuk " + kod;
    const tamat = String(x.tamat || "");
    if (tamat && !/^20\d\d-[01]\d-[0-3]\d$/.test(tamat)) return "Tarikh tamat tak sah untuk " + kod;
    seen[kod] = 1;
    out.push({ kod: kod, jenis: jenis, nilai: jenis === "hantar" ? 0 : nilai, min: min, on: !!x.on, guna: Number(x.guna) || 0, tamat: tamat });
  }
  return out;
}

function hantarOn_(props) { return props.getProperty("hantar") === "1"; }
// Rider "online" = app GSB RIDER sedang dibuka (app tanya server setiap 30 saat). Tamat selepas 3 minit tanpa berita.
const RIDER_ONLINE_S = 180;
// Rider online = rider tekan "Sedang bertugas" dalam app GSB RIDER (hijau). Merah "Tidak bertugas" = offline.
// Auto jadi Tidak bertugas selepas TUGAS_MAX_MS (kalau rider lupa tutup).
const TUGAS_MAX_MS = 12 * 3600000;
const ACC_MAX_HANTAR = 150;                  // meter: lokasi customer GSB RIDER mesti tepat (GPS), bukan anggaran
function bertugas_(props, k) {
  const t = Number(props.getProperty("rtugas:" + k) || 0);
  return t > 0 && Date.now() - t < TUGAS_MAX_MS;
}
function riderOnline_(props) {
  return riders_(props).map(function (r) { return r.name.toLowerCase(); }).filter(function (k) { return bertugas_(props, k); });
}
// Pilihan Hantar di laman order: suis owner BUKA + sekurang-kurangnya 1 rider online
// + masih ada ruang: jumlah slot kosong rider online (had 5 setiap rider) > order Hantar yang masih menunggu rider.
// Bila semua rider penuh, Hantar disorok sementara dan keluar semula sendiri bila ada ruang.
function hantarAda_(props) {
  if (!hantarOn_(props)) return false;
  const on = riderOnline_(props);
  if (!on.length) return false;
  const sh = sheet_(), n = sh.getLastRow() - 1, aktif = {}, dari = Date.now() - 12 * 3600000;
  let tunggu = 0;
  if (n > 0) {
    const m = Math.min(n, 300);
    sh.getRange(n - m + 2, 1, m, HEADERS.length).getValues().forEach(function (r) {
      if (!isHantar_(r) || r[7] === "Batal" || r[7] === "Diambil" || r[21] === "selesai") return;
      if (r[20]) { const k = String(r[20]).toLowerCase(); aktif[k] = (aktif[k] || 0) + 1; }
      else if (time_(r[0]) >= dari) tunggu++;            // order Hantar belum ada rider (12 jam terakhir)
    });
  }
  const slot = on.reduce(function (a, k) { return a + Math.max(0, MAX_ORDER_RIDER - (aktif[k] || 0)); }, 0);
  return slot > tunggu;
}
const isHantar_ = function (r) { return r[17] === "Hantar"; };

// ----- Notifikasi push GSB RIDER (Web Push + VAPID, tanpa payload) -----
// Tiada akaun Firebase diperlukan: kunci VAPID dijana sendiri & disimpan dalam Script Properties (vapid).
// Telefon rider berbunyi walaupun app ditutup (Android; iPhone iOS 16.4+ jika app ditambah ke Skrin Utama).
const RIDER_BG_S = 21600;                    // rider yang ada notifikasi kekal "sedia" 6 jam selepas buka app (atau sampai Keluar)
const BI_ = function (x) { return BigInt(x); };
let EC0_ = null;                             // dibina bila perlu sahaja (BigInt)
function ec_() { return EC0_ || (EC0_ = {
  p: BI_("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff"),
  a: BI_("0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc"),
  n: BI_("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551"),
  g: [BI_("0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"), BI_("0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5")]
}); }
function ecMod_(a, m) { const r = a % m; return r < BI_(0) ? r + m : r; }
function ecInv_(a, m) {
  let lo = BI_(1), hi = BI_(0), x = ecMod_(a, m), y = m;
  while (x > BI_(1)) { const q = y / x; [lo, hi] = [hi - lo * q, lo]; [x, y] = [y - x * q, x]; }
  return ecMod_(lo, m);
}
function ecAdd_(P, Q) {
  const p = ec_().p;
  if (!P) return Q; if (!Q) return P;
  let l;
  if (P[0] === Q[0]) {
    if (ecMod_(P[1] + Q[1], p) === BI_(0)) return null;
    l = ecMod_((BI_(3) * P[0] * P[0] + ec_().a) * ecInv_(BI_(2) * P[1], p), p);
  } else l = ecMod_((Q[1] - P[1]) * ecInv_(Q[0] - P[0], p), p);
  const x = ecMod_(l * l - P[0] - Q[0], p);
  return [x, ecMod_(l * (P[0] - x) - P[1], p)];
}
function ecMul_(k, P) {
  let R = null, A = P;
  while (k > BI_(0)) { if (k & BI_(1)) R = ecAdd_(R, A); A = ecAdd_(A, A); k >>= BI_(1); }
  return R;
}
function u8_(b) { return b.map(function (x) { return x & 255; }); }               // bait Java (-128..127) -> 0..255
function s8_(b) { return b.map(function (x) { return x > 127 ? x - 256 : x; }); }
function bi2b_(v) { const o = []; for (let i = 0; i < 32; i++) { o.unshift(Number(v & BI_(255))); v >>= BI_(8); } return o; }
function b2bi_(b) { let v = BI_(0); b.forEach(function (x) { v = (v << BI_(8)) + BI_(x); }); return v; }
function b64u_(b) { return Utilities.base64EncodeWebSafe(typeof b === "string" ? b : s8_(b)).replace(/=+$/, ""); }
function hmac_(key, data) { return u8_(Utilities.computeHmacSha256Signature(s8_(data), s8_(key))); }
function vapid_(props) {                     // { d: kunci rahsia (hex), pub: kunci awam base64url }
  let v = null; try { v = JSON.parse(props.getProperty("vapid") || "null"); } catch (err) {}
  if (v && v.d && v.pub) return v;
  const seed = u8_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid() + Date.now()));
  const d = ecMod_(b2bi_(seed), ec_().n - BI_(1)) + BI_(1), Q = ecMul_(d, ec_().g);
  v = { d: d.toString(16), pub: b64u_([4].concat(bi2b_(Q[0]), bi2b_(Q[1]))) };
  props.setProperty("vapid", JSON.stringify(v));
  return v;
}
function es256_(dHex, input) {                // tandatangan ECDSA P-256 + SHA-256 (k ikut RFC 6979)
  const n = ec_().n, d = BI_("0x" + dHex);
  const h = u8_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8));
  const e = b2bi_(h), x = bi2b_(d), h1 = bi2b_(ecMod_(e, n));
  let V = [], K = [];
  for (let i = 0; i < 32; i++) { V.push(1); K.push(0); }
  K = hmac_(K, V.concat([0], x, h1)); V = hmac_(K, V);
  K = hmac_(K, V.concat([1], x, h1)); V = hmac_(K, V);
  for (;;) {
    V = hmac_(K, V);
    const k = b2bi_(V);
    if (k >= BI_(1) && k < n) {
      const r = ecMod_(ecMul_(k, ec_().g)[0], n);
      const s = ecMod_(ecInv_(k, n) * (e + r * d), n);
      if (r !== BI_(0) && s !== BI_(0)) return b64u_(bi2b_(r).concat(bi2b_(s)));
    }
    K = hmac_(K, V.concat([0])); V = hmac_(K, V);
  }
}
function vapidJwt_(v, aud) {
  const head = b64u_(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const body = b64u_(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: "https://shaifulyusri.github.io/ayamgepukgsb/rider/" }));
  return head + "." + body + "." + es256_(v.d, head + "." + body);
}
function pushOk_(url) { return /^https:\/\/[a-z0-9.-]+(:\d+)?\/\S{8,1500}$/i.test(url) && /(googleapis\.com|push\.apple\.com|mozilla\.com|mozaws\.net|windows\.com|notify\.windows\.com)\//i.test(url); }
// Bunyikan telefon semua rider yang ada notifikasi (order Hantar baru dah dibayar). Sekali setiap order.
function pushRider_(props, no) {
  try {
    const cache = CacheService.getScriptCache();
    if (no && cache.get("pn:" + no)) return 0;
    if (no) cache.put("pn:" + no, "1", 21600);
    if (!hantarOn_(props)) return 0;
    const v = vapid_(props), jwt = {}, req = [], who = [];
    riders_(props).forEach(function (r) {
      const k = r.name.toLowerCase(), url = props.getProperty("rpush:" + k);
      if (!url || !pushOk_(url) || !bertugas_(props, k)) return;
      const aud = url.match(/^https:\/\/[^\/]+/)[0];
      jwt[aud] = jwt[aud] || vapidJwt_(v, aud);
      req.push({ url: url, method: "post", payload: "", muteHttpExceptions: true,
                 headers: { TTL: "900", Urgency: "high", Topic: "order-baru", Authorization: "vapid t=" + jwt[aud] + ", k=" + v.pub } });
      who.push(k);
    });
    if (!req.length) return 0;
    let sent = 0;
    UrlFetchApp.fetchAll(req).forEach(function (res, i) {
      const c = res.getResponseCode();
      if (c === 404 || c === 410) props.deleteProperty("rpush:" + who[i]);       // langganan dah tamat
      else if (c < 300) sent++;
    });
    return sent;
  } catch (err) { return 0; }
}

// Bunyikan telefon owner & staf (app Pesanan GSB) bila ada order baru. Langganan disimpan "apush:<nama>".
function pushStaf_(props) {
  try {
    const all = props.getProperties(), keys = Object.keys(all).filter(function (k) { return k.indexOf("apush:") === 0; });
    if (!keys.length) return 0;
    const v = vapid_(props), jwt = {}, req = [], who = [];
    keys.forEach(function (k) {
      const url = all[k];
      if (!pushOk_(url)) return;
      const aud = url.match(/^https:\/\/[^\/]+/)[0];
      jwt[aud] = jwt[aud] || vapidJwt_(v, aud);
      req.push({ url: url, method: "post", payload: "", muteHttpExceptions: true,
                 headers: { TTL: "900", Urgency: "high", Topic: "order-baru", Authorization: "vapid t=" + jwt[aud] + ", k=" + v.pub } });
      who.push(k);
    });
    if (!req.length) return 0;
    let sent = 0;
    UrlFetchApp.fetchAll(req).forEach(function (res, i) {
      const c = res.getResponseCode();
      if (c === 404 || c === 410) props.deleteProperty(who[i]);
      else if (c < 300) sent++;
    });
    return sent;
  } catch (err) { return 0; }
}

// Senarai rider: [{name, pin, motor, plat, bank, akaun}]. Gambar disimpan berasingan (rfoto:nama).
// Bank & no. akaun: untuk owner transfer bayaran sahaja. TIDAK sekali-kali dihantar kepada customer.
function riders_(props) {
  try { return JSON.parse(props.getProperty("riderList") || "[]"); } catch (err) { return []; }
}
function riderInfo_(props, name) {        // untuk customer: tiada no. telefon / PIN
  const k = String(name || "").toLowerCase();
  const r = riders_(props).filter(function (x) { return x.name.toLowerCase() === k; })[0];
  if (!name) return null;
  return { nama: String(name), motor: r ? r.motor || "" : "", plat: r ? r.plat || "" : "", foto: props.getProperty("rfoto:" + k) || "" };
}
function riderBank_(props, name) {           // untuk rider sendiri & owner sahaja
  const k = String(name || "").toLowerCase(), r = riders_(props).filter(function (x) { return x.name.toLowerCase() === k; })[0] || {};
  return { bank: r.bank || "", akaun: r.akaun || "" };
}
function profilLengkap_(props, name) {
  const pf = riderInfo_(props, name), b = riderBank_(props, name);
  return !!(pf.foto && pf.motor && pf.plat && b.bank && b.akaun);
}
// Bayaran harian rider yang owner dah transfer. Disimpan ikut bulan (had saiz Script Properties):
// "rbayar:yyyy-mm" = [{ r: nama huruf kecil, d: "yyyy-mm-dd", rm, t }]
function bayaranBulan_(props, ym) { try { return JSON.parse(props.getProperty("rbayar:" + ym) || "[]"); } catch (err) { return []; } }
function bayaranRider_(props, d1, d2) {      // semua rekod bayaran antara tarikh d1..d2 (yyyy-mm-dd)
  const out = []; let y = Number(d1.slice(0, 4)), m = Number(d1.slice(5, 7));
  for (let i = 0; i < 24; i++) {
    const ym = y + "-" + (m < 10 ? "0" : "") + m;
    if (ym > d2.slice(0, 7)) break;
    bayaranBulan_(props, ym).forEach(function (x) { if (x.d >= d1 && x.d <= d2) out.push(x); });
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}
function tarikhMY_(ms) { return new Date(Number(ms) + 8 * 3600000).toISOString().slice(0, 10); }
// Tempoh from..to (tengah malam telefon) -> tarikh pertama & terakhir (guna tengah hari supaya tak terlajak hari)
function hariTempoh_(from, to) { return [tarikhMY_(Number(from) + 43200000), tarikhMY_(Math.max(Number(from) + 43200000, Number(to) - 43200000))]; }
// PIN unik ikut app: staf dengan staf, rider dengan rider. PIN staf & rider boleh sama (app berlainan). PIN owner tetap unik.
function pinDipakai_(props, pin, role) {
  if (pin === props.getProperty("ownerPin")) return true;
  if (role === "rider") return riders_(props).some(function (r) { return r.pin === pin; });
  return !!PINS[pin] || staff_(props).some(function (s) { return s.pin === pin; });
}
// Status Dapur POS, disimpan 15 saat (customer & rider tanya selalu)
function posStatusCache_(ids) {
  const cache = CacheService.getScriptCache(), out = {}, perlu = [];
  ids.forEach(function (id) { const v = cache.get("ps:" + id); if (v) out[id] = v; else if (id) perlu.push(id); });
  if (perlu.length) {
    const ps = posStatuses_(perlu);
    Object.keys(ps).forEach(function (id) { out[id] = ps[id]; cache.put("ps:" + id, ps[id], 15); });
  }
  return out;
}
// Customer jejak order Hantar (perlu no. order + no. telefon yang sama). Tanpa kunci (lock) supaya laju.
function jejak_(d) {
  const props = PropertiesService.getScriptProperties();
  const key = phoneKey_(d.telefon), sh = sheet_(), row = findRow_(sh, String(d.no || ""));
  if (!key || !row) return json({ ok: false, error: "Order tak dijumpai" });
  const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  if (phoneKey_(r[10]) !== key) return json({ ok: false, error: "Order tak dijumpai" });
  const out = { ok: true, no: r[1], status: r[7], bayar: !!r[16], hantar: isHantar_(r), rs: String(r[21] || ""), lok: String(r[19] || "") };
  if (r[14]) { const ps = posStatusCache_([String(r[14])]); if (ps[String(r[14])]) out.pos = ps[String(r[14])]; }
  if (r[20]) out.rider = riderInfo_(props, r[20]);
  if (r[25]) out.rating = r[25];
  if (out.rs === "selesai" && fotoId_(r[24])) { out.fotoHantar = true; if (r[28]) out.masaHantar = new Date(time_(r[28])).toISOString(); }
  if (out.rs && out.rs !== "selesai") out.lambat = lambat_(r[1]);
  if (out.rs === "pickup" || out.rs === "hantar") {
    const rk = String(r[20]).toLowerCase();
    try { out.loc = JSON.parse(CacheService.getScriptCache().get("rp:" + rk) || "null"); } catch (err) {}
    if (out.rs === "pickup") {                // rider sedang hantar order lain dulu?
      const n = sh.getLastRow() - 1, m = Math.min(n, 300);
      out.lain = sh.getRange(n - m + 2, 1, m, HEADERS.length).getValues().some(function (x) {
        return isHantar_(x) && x[1] !== r[1] && x[7] !== "Batal" && String(x[20] || "").toLowerCase() === rk && x[21] === "hantar";
      });
    }
  }
  return json(out);
}
// Customer lihat gambar bukti hantar (order sendiri sahaja: no. order + no. telefon sama, dan dah selesai)
function jejakFoto_(d) {
  const key = phoneKey_(d.telefon), sh = sheet_(), row = findRow_(sh, String(d.no || ""));
  if (!key || !row) return json({ ok: false, error: "Order tak dijumpai" });
  const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  if (phoneKey_(r[10]) !== key || r[21] !== "selesai" || !fotoId_(r[24])) return json({ ok: false, error: "Tiada gambar" });
  const cache = CacheService.getScriptCache(), ck = "jf:" + r[1], c = cache.get(ck);
  if (c) return json({ ok: true, img: c });
  const b = DriveApp.getFileById(String(r[24])).getBlob(), img = "data:" + b.getContentType() + ";base64," + Utilities.base64Encode(b.getBytes());
  if (img.length < 95000) cache.put(ck, img, 21600);
  return json({ ok: true, img: img });
}
// Customer beri rating rider (1-5 bintang) selepas order selesai. Sekali sahaja.
function rating_(d) {
  const b = Math.floor(Number(d.bintang));
  if (!(b >= 1 && b <= 5)) return json({ ok: false, error: "Pilih 1 hingga 5 bintang" });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(), row = findRow_(sh, String(d.no || ""));
    if (!row) return json({ ok: false, error: "Order tak dijumpai" });
    const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
    if (!phoneKey_(d.telefon) || phoneKey_(r[10]) !== phoneKey_(d.telefon)) return json({ ok: false, error: "Order tak dijumpai" });
    if (r[21] !== "selesai") return json({ ok: false, error: "Order belum selesai" });
    if (r[25]) return json({ ok: true, rating: r[25] });
    sh.getRange(row, 26).setValue(b);
    CacheService.getScriptCache().remove("rtg:all");
    return json({ ok: true, rating: b });
  } finally { lock.releaseLock(); }
}
// Owner: lokasi semua rider (peta) + ke mana mereka menghantar
function riderPeta_(props, sh) {
  const cache = CacheService.getScriptCache(), list = riders_(props), n = sh.getLastRow() - 1, aktif = {};
  if (n > 0) {
    const m = Math.min(n, 300);
    sh.getRange(n - m + 2, 1, m, HEADERS.length).getValues().forEach(function (r) {
      if (!isHantar_(r) || r[7] === "Batal" || !r[20] || r[21] === "selesai" || !r[21]) return;
      const k = String(r[20]).toLowerCase(), lok = String(r[19] || "").split(",");
      (aktif[k] = aktif[k] || []).push({ no: r[1], nama: r[2], alamat: r[18], rs: r[21], lat: Number(lok[0]), lng: Number(lok[1]), lambat: lambat_(r[1]) });
    });
  }
  return list.map(function (r) {
    const k = r.name.toLowerCase();
    let loc = null; try { loc = JSON.parse(cache.get("rp:" + k) || "null"); } catch (err) {}
    return { name: r.name, motor: r.motor || "", plat: r.plat || "", foto: props.getProperty("rfoto:" + k) || "", loc: loc, order: aktif[k] || [],
             online: !!cache.get("ron:" + k), bg: !cache.get("ron:" + k) && !!cache.get("rbg:" + k), push: !!props.getProperty("rpush:" + k), tugas: bertugas_(props, k) };
  });
}
// Owner: trip rider dalam tempoh (from..to milisaat) untuk kira bayaran
function riderTrip_(props, sh, from, to) {
  const per = {}, list = [];
  riders_(props).forEach(function (r) { per[r.name.toLowerCase()] = { name: r.name, trip: 0, rating: 0, nRating: 0 }; });
  barisTempoh_(sh, from - 86400000, to).forEach(function (r) {
    if (!isHantar_(r) || r[7] === "Batal") return;
    const tm = time_(r[22] || r[0]);
    if (!(tm >= from && tm < to) && !(r[21] && r[21] !== "selesai" && time_(r[0]) >= from - 86400000 && time_(r[0]) < to)) return;
    const k = String(r[20] || "").toLowerCase();
    if (r[21] === "selesai" && k) {
      const x = per[k] = per[k] || { name: String(r[20]), trip: 0, rating: 0, nRating: 0 };
      x.trip++; x.bayar = (x.bayar || 0) + bayarRow_(props, r); if (r[25]) { x.rating += Number(r[25]); x.nRating++; }
    }
    list.push({ no: r[1], masa: new Date(time_(r[0])).toISOString(), nama: r[2], alamat: r[18], lok: r[19], rider: String(r[20] || ""), rs: String(r[21] || ""),
                masaRider: r[22] ? new Date(time_(r[22])).toISOString() : "", fotoPickup: fotoId_(r[23]), fotoHantar: fotoId_(r[24]), fotoDipadam: r[23] === GAMBAR_DIPADAM || r[24] === GAMBAR_DIPADAM, rating: r[25] || "",
                masaPickup: r[27] ? new Date(time_(r[27])).toISOString() : "", masaHantar: r[28] ? new Date(time_(r[28])).toISOString() : "",
                lambat: r[21] && r[21] !== "selesai" ? lambat_(r[1]) : null });
  });
  return { bayar: bayarTrip_(props), rider: Object.keys(per).map(function (k) { const x = per[k]; return { name: x.name, trip: x.trip, bayar: Math.round((x.bayar || 0) * 100) / 100,
           rating: x.nRating ? Math.round(x.rating / x.nRating * 10) / 10 : 0, nRating: x.nRating }; }), order: list.reverse() };
}

const MAX_ORDER_RIDER = 5;                  // had order serentak setiap rider
// Rider tekan "Lambat sikit": { s: sesak|hujan|lain, t: masa } (3 jam, dibuang bila selesai)
function lambat_(no) { try { return JSON.parse(CacheService.getScriptCache().get("lb:" + no) || "null"); } catch (err) { return null; } }
function aktifRider_(sh, k) {                // bilangan order rider ini yang belum selesai
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const m = Math.min(n, 300);
  return sh.getRange(n - m + 2, 1, m, HEADERS.length).getValues().filter(function (r) {
    return isHantar_(r) && r[7] !== "Batal" && String(r[20] || "").toLowerCase() === k && r[21] && r[21] !== "selesai";
  }).length;
}

// ----- App GSB RIDER (PIN rider) -----
function rider_(p, who, props) {
  const sh = sheet_(), lock = LockService.getScriptLock(), cache = CacheService.getScriptCache();
  const k = who.name.toLowerCase();
  // Satu akaun rider = satu telefon: telefon yang terbaru login kekal, telefon lama terkeluar sendiri
  const dev = String(p.dev || ""), devAkaun = props.getProperty("rdev:" + k);
  if (p.baru === "1" && dev) {
    if (devAkaun && devAkaun !== dev) props.deleteProperty("rpush:" + k);   // notifikasi tak lagi ke telefon lama
    props.setProperty("rdev:" + k, dev);
  } else if (devAkaun && dev && devAkaun !== dev) {
    return json({ ok: false, diganti: true, error: "Akaun ini telah login di telefon lain. Telefon ini telah dikeluarkan. Masukkan PIN untuk guna telefon ini semula." });
  } else if (!devAkaun && dev) props.setProperty("rdev:" + k, dev);          // rider yang dah login sebelum ciri ini
  cache.put("ron:" + k, "1", RIDER_ONLINE_S);
  if (props.getProperty("rpush:" + k)) cache.put("rbg:" + k, "1", RIDER_BG_S);
  if (p.action === "offline") { cache.removeAll(["ron:" + k, "rbg:" + k]); props.deleteProperty("rpush:" + k); props.deleteProperty("rtugas:" + k); return json({ ok: true }); }
  if (p.action === "tugas") {               // butang Sedang bertugas / Tidak bertugas
    if (p.on === "1") {
      if (!profilLengkap_(props, who.name)) return json({ ok: false, error: "Lengkapkan Tetapan rider dulu (gambar muka, motor, no. plat, bank & no. akaun)" });
      const acc = Number(p.acc);
      if (!(acc > 0 && acc <= ACC_MAX_HANTAR)) return json({ ok: false, tepat: true, error: "Perlukan lokasi tepat. Hidupkan lokasi tepat (Precise) di telefon, kemudian tekan Mula bertugas sekali lagi." });
      props.setProperty("rtugas:" + k, String(Date.now()));
    } else props.deleteProperty("rtugas:" + k);
    return json({ ok: true, tugas: bertugas_(props, k) });
  }
  if (p.action === "push") {                // simpan / buang langganan notifikasi telefon rider ini
    if (p.off === "1") { props.deleteProperty("rpush:" + k); cache.remove("rbg:" + k); return json({ ok: true, push: false }); }
    const url = String(p.url || "");
    if (!pushOk_(url)) return json({ ok: false, error: "Notifikasi tak disokong telefon ini" });
    props.setProperty("rpush:" + k, url); cache.put("rbg:" + k, "1", RIDER_BG_S);
    return json({ ok: true, push: true });
  }
  if (p.action === "lambat") {              // rider beritahu customer & owner: lambat sikit (jalan sesak / hujan)
    const sb = String(p.s || "");
    if (["sesak", "hujan", "lain", "batal"].indexOf(sb) < 0) return json({ ok: false, error: "Pilih sebab" });
    const row = findRow_(sh, p.no);
    if (!row) return json({ ok: false, error: "Order tak dijumpai" });
    const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
    if (String(r[20] || "").toLowerCase() !== k || !r[21] || r[21] === "selesai" || r[7] === "Batal") return json({ ok: false, error: "Bukan order aktif anda" });
    if (sb === "batal") cache.remove("lb:" + r[1]);
    else cache.put("lb:" + r[1], JSON.stringify({ s: sb, t: Date.now() }), 10800);
    return json({ ok: true, lambat: sb === "batal" ? null : lambat_(r[1]) });
  }
  if (p.action === "loc") {                 // lokasi rider semasa menghantar (setiap beberapa saat)
    const lat = Number(p.lat), lng = Number(p.lng);
    if (!(isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return json({ ok: false, error: "Lokasi tidak sah" });
    cache.put("rp:" + k, JSON.stringify({ lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5, t: Date.now() }), 21600);  // peta customer & owner
    return json({ ok: true });
  }
  if (p.action === "rekod") {              // rekod order selesai rider ini + pendapatan (trip x RM5)
    const from = Number(p.from) || 0, to = Number(p.to) || Date.now() + 86400000, list = [];
    barisTempoh_(sh, from - 86400000, to).forEach(function (r) {
      if (!isHantar_(r) || r[21] !== "selesai" || String(r[20] || "").toLowerCase() !== k) return;
      const tm = time_(r[22]);
      if (tm >= from && tm < to) list.push({ no: r[1], masa: new Date(tm).toISOString(), nama: r[2], alamat: r[18], rating: r[25] || "", foto: fotoId_(r[24]), fotoDipadam: r[24] === GAMBAR_DIPADAM, bayar: bayarRow_(props, r) });
    });
    const jum = Math.round(list.reduce(function (a, o) { return a + o.bayar; }, 0) * 100) / 100;
    const hr = hariTempoh_(from, to), dibayar = bayaranRider_(props, hr[0], hr[1]).filter(function (b) { return b.r === k; })
      .map(function (b) { return { tarikh: b.d, rm: b.rm, masa: new Date(b.t).toISOString() }; });
    return json({ ok: true, trip: list.length, bayar: bayarTrip_(props), pendapatan: jum, order: list.reverse(), dibayar: dibayar });
  }
  if (p.action === "img") {                 // gambar bukti order rider ini sahaja
    const id = String(p.id || "");
    const mine = function (r) { return String(r[20] || "").toLowerCase() === k && (String(r[23]) === id || String(r[24]) === id); };
    const milik = !!id && (barisPesanan_(sh, 0).some(mine) || barisArkib_(0, Infinity).some(mine));
    if (!id || !milik) return json({ ok: false, error: "Tiada akses" });
    const b = DriveApp.getFileById(id).getBlob();
    return json({ ok: true, type: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) });
  }
  if (p.action === "profil") {
    const motor = clean_(p.motor, 40), plat = clean_(p.plat, 15).toUpperCase(), foto = String(p.foto || "");
    const bank = clean_(p.bank, 40), akaun = String(p.akaun || "").replace(/[^\d]/g, "");
    if (p.akaun !== undefined && akaun && !(akaun.length >= 6 && akaun.length <= 20)) return json({ ok: false, error: "No. akaun bank tak sah (6 hingga 20 nombor)" });
    if (foto && (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(foto) || foto.length > 8500)) return json({ ok: false, error: "Gambar terlalu besar. Cuba gambar lain." });
    lock.waitLock(20000);
    try {
      const list = riders_(props);
      list.forEach(function (r) { if (r.name.toLowerCase() === k) { r.motor = motor; r.plat = plat; if (p.bank !== undefined) r.bank = bank; if (p.akaun !== undefined) r.akaun = akaun; } });
      props.setProperty("riderList", JSON.stringify(list));
      if (foto) props.setProperty("rfoto:" + k, foto);
      else if (p.buangfoto === "1") props.deleteProperty("rfoto:" + k);
    } finally { lock.releaseLock(); }
    return json({ ok: true, profil: Object.assign(riderInfo_(props, who.name), riderBank_(props, who.name)) });
  }
  if (p.action === "rstatus") {
    const s = String(p.s || "");
    if (["ambil", "pickup", "hantar", "selesai", "lepas"].indexOf(s) < 0) return json({ ok: false, error: "Status tidak sah" });
    lock.waitLock(20000);
    try {
      const row = findRow_(sh, p.no);
      if (!row) return json({ ok: false, error: "Order tak dijumpai" });
      const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      if (!isHantar_(r) || r[7] === "Batal") return json({ ok: false, error: "Order ini bukan untuk dihantar" });
      const milik = String(r[20] || "").toLowerCase(), cur = String(r[21] || "");
      if (milik && milik !== k) return json({ ok: false, error: "Order ini dah diambil rider lain" });
      if (cur === "selesai") return json({ ok: false, error: "Order ini dah selesai" });
      if (!milik) {                            // ambil order baru: mesti dah bayar & had 5 order serentak
        if (s !== "ambil" && s !== "pickup") return json({ ok: false, error: "Tekan Ambil order dulu" });
        if (!profilLengkap_(props, who.name)) return json({ ok: false, error: "Lengkapkan Tetapan rider dulu (gambar muka, motor, no. plat, bank & no. akaun)" });
        if (!bertugas_(props, k)) return json({ ok: false, error: "Tekan Sedang bertugas dulu (bar merah di atas)" });
        if (!(r[16] || r[7] === "Siap" || r[7] === "Diambil")) return json({ ok: false, error: "Bayaran belum disahkan owner" });
        if (aktifRider_(sh, k) >= MAX_ORDER_RIDER) return json({ ok: false, error: "Had " + MAX_ORDER_RIDER + " order serentak. Hantar order yang ada dulu." });
      }
      if (s === "ambil" && milik) return json({ ok: true });
      if ((s === "hantar" && cur !== "pickup" && cur !== "hantar") || (s === "selesai" && cur !== "hantar" && cur !== "pickup"))
        return json({ ok: false, error: "Tekan Pick up dulu" });
      if (s === "lepas") {
        if (cur !== "ambil" && cur !== "pickup") return json({ ok: false, error: "Hanya boleh lepaskan sebelum mula menghantar" });
        sh.getRange(row, 21, 1, 4).setValues([["", "", "", ""]]); sh.getRange(row, 28).setValue("");
        return json({ ok: true });
      }
      let fotoId = "";
      if (s === "pickup" || s === "selesai") {   // wajib gambar (dah dikecilkan dalam telefon rider)
        const g = String(p.gambar || "").match(/^data:image\/jpeg;base64,(.+)$/);
        if (!g || p.gambar.length > MAX_IMAGE_CHARS) return json({ ok: false, error: "Sila ambil gambar dulu" });
        fotoId = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(g[1]), "image/jpeg", r[1] + "-" + (s === "pickup" ? "pickup" : "hantar") + ".jpg")).getId();
        sh.getRange(row, s === "pickup" ? 24 : 25).setValue(fotoId);
        sh.getRange(row, s === "pickup" ? 28 : 29).setValue(new Date());
      }
      sh.getRange(row, 21, 1, 3).setValues([[who.name, s, new Date()]]);
      if (s === "selesai") {
        cache.remove("lb:" + r[1]);
        sh.getRange(row, 27).setValue(bayarTrip_(props));      // kunci bayaran trip ini
        sh.getRange(row, 8).setValue("Diambil");
        if (r[14] && r[16] && posOn_(props)) { try { posUpdate_(String(r[14]), { status: "completed", completed_at: new Date().toISOString() }); } catch (err) {} }
      }
      return json({ ok: true });
    } finally { lock.releaseLock(); }
  }
  // Senarai order Hantar: yang belum selesai + yang selesai 24 jam terakhir
  const n = sh.getLastRow() - 1, out = [], dari = Date.now() - 24 * 3600000;
  if (n > 0) {
    const m = Math.min(n, 300);
    sh.getRange(n - m + 2, 1, m, HEADERS.length).getValues().forEach(function (r) {
      if (!isHantar_(r) || r[7] === "Batal") return;
      const rs = String(r[21] || ""), tm = time_(r[0]);
      if (!(r[16] || r[7] === "Siap" || r[7] === "Diambil" || rs)) return;       // tunggu owner sahkan bayaran
      const milikSaya = String(r[20] || "").toLowerCase() === k;
      if (r[20] && !milikSaya) return;          // order rider lain: tak ditunjuk langsung (privasi setiap rider)
      if (rs === "selesai" ? time_(r[22]) < dari : tm < Date.now() - 3 * 86400000) return;
      let items = [];
      try { items = r[9] ? JSON.parse(r[9]) : []; } catch (err) {}
      const lok = String(r[19] || "").split(",");
      out.push({ no: r[1], masa: new Date(tm).toISOString(), nama: r[2], telefon: milikSaya ? String(r[10] || "").replace(/^'/, "") : "", alamat: r[18],
                 lat: Number(lok[0]), lng: Number(lok[1]), items: items.filter(function (i) { return i.name !== NAMA_CAJ && !(Number(i.price) < 0); }),
                 jumlah: r[4], nota: r[5], status: r[7], posId: String(r[14] || ""), rider: String(r[20] || ""), rs: rs,
                 mine: String(r[20] || "").toLowerCase() === k, lambat: rs && rs !== "selesai" ? lambat_(r[1]) : null });
    });
  }
  const ps = posStatusCache_(out.filter(function (o) { return o.posId && o.rs !== "selesai"; }).map(function (o) { return o.posId; }));
  out.forEach(function (o) {
    o.siap = o.status === "Siap" || o.status === "Diambil" || ps[o.posId] === "ready" || ps[o.posId] === "completed";
    o.dapur = ps[o.posId] || ""; delete o.posId;
  });
  let vapid = ""; try { vapid = vapid_(props).pub; } catch (err) {}
  return json({ ok: true, user: who.name, profil: Object.assign(riderInfo_(props, who.name), riderBank_(props, who.name)), orders: out.reverse(), vapid: vapid, push: !!props.getProperty("rpush:" + k),
                kedai: kedaiRider_(props), tugas: bertugas_(props, k), rating: ratingSemua_()[k] || { avg: 0, n: 0 } });
}

// ----- Sambungan ke GSB POS (Supabase): order online masuk Dapur "Online" -----
// Owner simpan sendiri dalam Script Properties: posKey = secret key Supabase (sb_secret_...).
// posBranch = nama cawangan dalam POS (jika kosong, guna POS_BRANCH di bawah).
const POS_URL = "https://arevqjwhcskviffzaqxt.supabase.co";
const POS_BRANCH = "GSB Ayam Gepuk";
function posOn_(props) { return !!(props || PropertiesService.getScriptProperties()).getProperty("posKey"); }
function pos_(method, path, body, prefer) {
  const key = PropertiesService.getScriptProperties().getProperty("posKey");
  if (!key) throw new Error("Kunci POS belum dipasang");
  const h = { apikey: key };
  if (/^eyJ/.test(key)) h.Authorization = "Bearer " + key;     // kunci lama (service_role)
  if (prefer) h.Prefer = prefer;
  const opt = { method: method, headers: h, muteHttpExceptions: true, contentType: "application/json" };
  if (body !== undefined) opt.payload = JSON.stringify(body);
  const r = UrlFetchApp.fetch(POS_URL + "/rest/v1/" + path, opt), code = r.getResponseCode(), txt = r.getContentText();
  if (code >= 300) throw new Error("POS " + code + ": " + txt.slice(0, 200));
  return txt ? JSON.parse(txt) : null;
}
function posBranch_(props) {                  // { id, prefix } cawangan untuk order online
  const c = props.getProperty("posBranchId");
  if (c) return JSON.parse(c);
  const want = String(props.getProperty("posBranch") || POS_BRANCH).trim().toLowerCase();
  const list = pos_("get", "branches?select=*&is_active=eq.true") || [];
  const norm = function (x) { return String(x || "").trim().toLowerCase(); };
  let b = list.filter(function (x) { return norm(x.name) === want; })[0]
       || list.filter(function (x) { return norm(x.name).indexOf(want) >= 0 || want.indexOf(norm(x.name)) >= 0; })[0];
  if (!b && list.length === 1) b = list[0];
  if (!b) throw new Error("Cawangan '" + want + "' tak dijumpai dalam POS. Ada: " + list.map(function (x) { return x.name; }).join(", "));
  const out = { id: b.id, prefix: b.receipt_prefix || "GSB", name: b.name };
  props.setProperty("posBranchId", JSON.stringify(out));
  return out;
}
function posMenu_(branchId) {                // nama menu (huruf kecil) -> { id, category }
  const items = pos_("get", "menu_items?select=*") || [];
  let cats = {};
  try { (pos_("get", "categories?select=id,name") || []).forEach(function (c) { cats[c.id] = c.name; }); } catch (err) {}
  const map = {};
  items.forEach(function (m) {
    const k = String(m.name || "").trim().toLowerCase();
    if (!k || (map[k] && map[k].branch === branchId)) return;    // utamakan menu cawangan ini
    map[k] = { id: m.id, category: cats[m.category_id] || null, branch: m.branch_id };
  });
  return map;
}
// Cari menu POS: ikut nama dulu, kemudian ikut keterangan set (contoh POS guna "Nasi + Ayam Gepuk + Kobis + Timun")
function posFind_(menu, name) {
  const k = function (x) { return String(x || "").trim().toLowerCase(); };
  if (menu[k(name)]) return menu[k(name)];
  const m = DEFAULT_MENU.concat(menu_()).filter(function (x) { return k(x.name) === k(name) && x.desc; })[0];
  return (m && menu[k(m.desc)]) || null;
}
function posCara_(nota) { return /Bank Transfer/i.test(String(nota || "")) ? "transfer" : "duitnow_qr"; }
// Hantar order (baris sheet) ke POS sebagai "Menunggu bayaran". Pulangkan id POS.
function posInsert_(props, sh, row, r) {
  if (r[14]) return String(r[14]);
  const b = posBranch_(props);
  let items = [];
  try { items = r[9] ? JSON.parse(r[9]) : []; } catch (err) {}
  const menu = posMenu_(b.id);
  const promo = items.filter(function (it) { return Number(it.price) < 0; });
  items = items.filter(function (it) { return Number(it.price) >= 0; });
  const disc = promo.reduce(function (a, it) { return a - Number(it.price) * (Number(it.qty) || 1); }, 0);
  const ins = pos_("post", "orders", {
    branch_id: b.id, source: "online", status: "pending_payment", payment_status: "unpaid", payment_method: posCara_(r[5]),
    subtotal: (Number(r[4]) || 0) + disc, discount: disc, discount_name: promo.length ? promo.map(function (it) { return it.name; }).join(", ").slice(0, 60) : null,
    total: Number(r[4]) || 0,
    customer_name: String(r[2] || "") || null, customer_phone: String(r[10] || "").replace(/^'/, "") || null,
    notes: ("🌐 Online " + r[1] + (r[5] ? " · " + r[5] : "")).slice(0, 500)
  }, "return=representation");
  const o = ins[0];
  try {
    pos_("post", "order_items", items.map(function (it) {
      const m = posFind_(menu, it.name) || {};
      return { order_id: o.id, menu_item_id: m.id || null, variant_id: null, name: it.name, variant: null,
               category: m.category || null, qty: Number(it.qty) || 1, price: Number(it.price) || 0 };
    }));
  } catch (err) {
    try { pos_("delete", "orders?id=eq." + o.id); } catch (e2) {}
    throw err;
  }
  sh.getRange(row, 15, 1, 2).setValues([[o.id, b.prefix + "-" + o.order_no]]);
  return o.id;
}
function posUpdate_(id, body) { pos_("patch", "orders?id=eq." + encodeURIComponent(id), body); }
function posStatuses_(ids) {                 // id POS -> status POS (kosong jika gagal)
  const out = {};
  ids = ids.filter(function (x) { return /^[0-9a-f-]{36}$/i.test(String(x)); });
  if (!ids.length || !posOn_()) return out;
  try { (pos_("get", "orders?select=id,status&id=in.(" + ids.join(",") + ")") || []).forEach(function (o) { out[o.id] = o.status; }); } catch (err) {}
  return out;
}
// Jalankan sekali dari editor Apps Script untuk uji sambungan POS (tiada order dibuat)
function ujiPOS() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty("posBranchId");
  const b = posBranch_(props), menu = posMenu_(b.id);
  const tak = menu_().filter(function (m) { return !posFind_(menu, m.name); }).map(function (m) { return m.name; });
  Logger.log("✅ Sambung OK. Cawangan: " + b.name + " (" + b.prefix + ")");
  Logger.log(tak.length ? "⚠️ Menu online tiada dalam POS (nama berbeza): " + tak.join(", ") : "✅ Semua menu online sepadan dengan POS");
  if (tak.length) Logger.log("Menu dalam POS: " + Object.keys(menu).join(" | "));
}

// ===== Pangkalan Data Pelanggan POS <- GSB Club / Rekod Pesanan (20 Dis 2026) =====
// Setiap 10 minit (pemicu masa), semua customer dalam Rekod Pesanan / GSB Club (nama + no. telefon) masuk ke
// "Pangkalan Data Pelanggan" GSB POS (jadual customers). Fail POS (Netlify) tak perlu diubah.
//  - Customer baru dicipta ikut no. telefon (format POS 60xxxxxxxxx). Nama POS yang dah ada tak ditukar.
//  - Order online yang dah masuk POS (ID POS) disambung ke customer itu (orders.customer_id), jadi
//    "Order lepas" & "Paling kerap dipesan" dalam POS turut tunjuk makanan order online.
//  - "Kali datang", "Jumlah belanja" & "Terakhir" = order POS customer itu (kaunter + online, bukan Batal / Menunggu bayaran)
//    + order online lama yang tiada dalam POS (bukan Batal, jumlah > RM0).
//  - Permintaan cop di gerai / cop terus (tiada jumlah RM) hanya masukkan nama + telefon (dan tarikh datang terakhir).
// Automatik: setiap 10 minit bila app Pesanan GSB dibuka (pelangganAuto_). Uji (tiada apa diubah): ujiPelangganPOS. Jalan sekarang: jalanPelangganPOS.
function posTel_(t) {                         // sama macam normPhone() dalam POS: "012-345 6789" -> "60123456789"
  let d = String(t || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.indexOf("60") === 0) return d;
  if (d.indexOf("0") === 0) return "6" + d;
  return "60" + d;
}
function posSemua_(path) {                    // GET semua baris (ikut halaman 1000)
  let out = [], from = 0;
  for (let i = 0; i < 50; i++) {
    const r = pos_("get", path + (path.indexOf("?") >= 0 ? "&" : "?") + "limit=1000&offset=" + from) || [];
    out = out.concat(r);
    if (r.length < 1000) break;
    from += 1000;
  }
  return out;
}
function posPotong_(arr, n) { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; }
function pelangganPOS_(tulis) {
  const props = PropertiesService.getScriptProperties();
  if (!posOn_(props)) throw new Error("Kunci POS (posKey) belum dipasang");
  const lapor = { club: 0, baru: 0, kemas: 0, sambung: 0, lama: 0 };

  // 1) Customer dari Rekod Pesanan (termasuk arkib)
  const club = {};                            // tel -> { nama, t, posIds[], lama: { n, rm, t } }
  barisTempoh_(sheet_(), 0, Infinity).forEach(function (r) {
    const tel = posTel_(String(r[10] || "").replace(/^'/, ""));
    if (!/^601\d{7,9}$/.test(tel)) return;
    const t = time_(r[0]) || 0, nama = clean_(r[2], 80);
    const c = club[tel] = club[tel] || { nama: "", t: 0, akhir: 0, posIds: [], lama: { n: 0, rm: 0, t: 0 } };
    if (nama && t >= c.t) { c.nama = nama; c.t = t; }
    const off = isOffline_(r[5]);
    if (r[7] === "Batal" || (off && ditolak_(r[11]))) return;   // cop gerai ditolak = tak datang beli
    c.akhir = Math.max(c.akhir, t);             // datang terakhir (termasuk cop di gerai)
    if (off) return;
    const pid = String(r[14] || "");
    if (/^[0-9a-f-]{36}$/i.test(pid)) c.posIds.push(pid);
    else if (Number(r[4]) > 0) { c.lama.n++; c.lama.rm += Number(r[4]); c.lama.t = Math.max(c.lama.t, t); }
  });
  const tels = Object.keys(club);
  lapor.club = tels.length;

  // 2) Customer yang dah ada dalam POS
  const ada = posSemua_("customers?select=*&order=id");
  const contoh = ada[0] || {};
  const ikutTel = {};
  ada.forEach(function (c) { const k = posTel_(c.phone); if (k && !ikutTel[k]) ikutTel[k] = c; });

  // 3) Cipta customer baru
  const baru = tels.filter(function (k) { return !ikutTel[k]; });
  lapor.baru = baru.length;
  if (tulis && baru.length) {
    const b = "branch_id" in contoh ? posBranch_(props) : null;
    posPotong_(baru, 200).forEach(function (ks) {
      const rows = pos_("post", "customers", ks.map(function (k) {
        const row = { phone: k, name: club[k].nama || k, total_orders: 0, total_spent: 0 };
        if (b) row.branch_id = b.id;
        return row;
      }), "return=representation") || [];
      rows.forEach(function (c) { ikutTel[posTel_(c.phone)] = c; });
    });
  }

  // 4) Sambung order online dalam POS ke customer
  const semuaId = [], idTel = {};
  tels.forEach(function (k) { club[k].posIds.forEach(function (id) { semuaId.push(id); idTel[id] = k; }); });
  const sambung = {};                        // customer id -> [order id]
  posPotong_(semuaId, 80).forEach(function (ids) {
    (pos_("get", "orders?select=id,status,customer_id&id=in.(" + ids.join(",") + ")") || []).forEach(function (o) {
      const c = ikutTel[idTel[o.id]];
      if (!o.customer_id && o.status !== "cancelled" && o.status !== "pending_payment") {
        lapor.sambung++;
        if (c && c.id) (sambung[c.id] = sambung[c.id] || []).push(o.id);
      }
    });
  });
  if (tulis) Object.keys(sambung).forEach(function (cid) {
    posPotong_(sambung[cid], 80).forEach(function (ids) {
      pos_("patch", "orders?id=in.(" + ids.join(",") + ")&customer_id=is.null", { customer_id: cid });
    });
  });

  // 5) Kira semula Kali datang / Jumlah belanja / Terakhir untuk customer Club
  const cids = tels.map(function (k) { return ikutTel[k] && ikutTel[k].id; }).filter(Boolean);
  const kira = {};                           // customer id -> { n, rm, t }
  posPotong_(cids, 80).forEach(function (ids) {
    posSemua_("orders?select=customer_id,total,status,created_at&customer_id=in.(" + ids.join(",") + ")&order=id").forEach(function (o) {
      if (o.status === "cancelled" || o.status === "pending_payment") return;
      const x = kira[o.customer_id] = kira[o.customer_id] || { n: 0, rm: 0, t: 0 };
      x.n++; x.rm += Number(o.total) || 0; x.t = Math.max(x.t, Date.parse(o.created_at) || 0);
    });
  });
  tels.forEach(function (k) {
    const c = ikutTel[k];
    if (!c || !c.id) return;
    const p = kira[c.id] || { n: 0, rm: 0, t: 0 }, l = club[k].lama;
    if (l.n) lapor.lama += l.n;
    const n = p.n + l.n, rm = Math.round((p.rm + l.rm) * 100) / 100, t = Math.max(p.t, l.t, club[k].akhir);
    const upd = {};
    if (Number(c.total_orders) !== n) upd.total_orders = n;
    if (Math.abs((Number(c.total_spent) || 0) - rm) > 0.004) upd.total_spent = rm;
    if (t && Date.parse(c.last_order_at || 0) !== t) upd.last_order_at = new Date(t).toISOString();
    if (!String(c.name || "").trim() && club[k].nama) upd.name = club[k].nama;
    if (!Object.keys(upd).length) return;
    lapor.kemas++;
    if (tulis) pos_("patch", "customers?id=eq." + encodeURIComponent(c.id), upd);
  });
  lapor.lajur = Object.keys(contoh);
  return lapor;
}
// Automatik tanpa kebenaran Google baru: app Pesanan GSB (owner/staf) muat semula setiap 20 saat; sekali setiap 10 minit
// permintaan itu turut segerak pelanggan ke POS. (Pilihan: pasangPelangganPOS pasang pemicu masa, perlu kebenaran script.scriptapp.)
const PELANGGAN_MS = 10 * 60000;
function pelangganAuto_(props, ms) {
  try {
    if (!posOn_(props) || Date.now() - Number(props.getProperty("pelangganT") || 0) < (ms || PELANGGAN_MS)) return;
    props.setProperty("pelangganT", String(Date.now()));   // tanda dulu supaya permintaan lain tak jalan serentak
    segerakPelangganPOS();
  } catch (err) { console.warn("pelangganAuto: " + err); }
}
// Pemicu masa (setiap 10 minit)
function segerakPelangganPOS() {
  try { PropertiesService.getScriptProperties().setProperty("pelangganT", String(Date.now())); } catch (err) {}   // pemicu masa pun kira
  const cache = CacheService.getScriptCache();
  if (cache.get("pelangganPOS")) return;      // larian sebelum ini belum habis
  cache.put("pelangganPOS", "1", 300);
  try { const l = pelangganPOS_(true); console.log("Pelanggan POS: " + JSON.stringify(l)); }
  catch (err) { console.warn("segerakPelangganPOS: " + err); }
  finally { cache.remove("pelangganPOS"); }
}
function pasangPelangganPOS() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "segerakPelangganPOS") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("segerakPelangganPOS").timeBased().everyMinutes(10).create();
  const l = pelangganPOS_(true);
  Logger.log("✅ Dipasang (setiap 10 minit) dan dah jalan sekali sekarang.");
  Logger.log("Customer Club: " + l.club + " · baru dalam POS: " + l.baru + " · dikemas kini: " + l.kemas + " · order online disambung: " + l.sambung);
}
// Jalankan sekali dari editor: segerak sekarang (tanpa pasang pemicu)
function jalanPelangganPOS() {
  const l = pelangganPOS_(true);
  Logger.log("✅ Siap. Customer Club: " + l.club + " · baru dalam POS: " + l.baru + " · dikemas kini: " + l.kemas + " · order online disambung: " + l.sambung);
}
// Jalankan dari editor untuk uji (tiada apa ditukar)
function ujiPelangganPOS() {
  const l = pelangganPOS_(false);
  Logger.log("✅ Sambung OK (tiada apa ditukar).");
  Logger.log("Customer dalam Rekod Pesanan / GSB Club: " + l.club);
  Logger.log("Akan dicipta dalam POS: " + l.baru + " · akan dikemas kini: " + l.kemas + " (kiraan sebenar keluar selepas pasang)");
  Logger.log("Order online dalam POS yang akan disambung ke customer: " + l.sambung + " · order lama tiada dalam POS: " + l.lama);
  Logger.log("Lajur jadual customers POS: " + (l.lajur.join(", ") || "(jadual kosong)"));
}

// ===== Stok dikongsi Online <-> GSB POS (13 Dis 2026) =====
// 1) Jualan KAUNTER POS hari ini turut menolak stok ayam online (1 set utama = 1 ayam).
// 2) Status stok POS (Habis / Belum ada stok / Stok Barang 0) = menu online HABIS.
// 3) Tekan Habis/Ada dalam app Pesanan GSB = status sama dalam POS.
// 4) Stok ayam online habis (online + kaunter) = set utama ditanda Habis dalam POS. Isi stok semula = Ada semula.
// Semua dibuat dari Apps Script ke Supabase; fail POS (Netlify) tak perlu diubah.
// posAyam (Script Property, pilihan) = nama item POS lain yang guna 1 ayam, dipisah koma (cth. "Ayam Gepuk Sahaja, Ayam Penyet Sahaja").
const STOK_POS_S = 30;                       // cache bacaan POS (saat)
let stokPOSmemo_ = null;
function posPeta_(props) {                   // id menu online -> id item POS, dan senarai id POS yang guna ayam (cache 10 minit)
  const cache = CacheService.getScriptCache();
  try { const c = JSON.parse(cache.get("posPeta") || "null"); if (c) return c; } catch (err) {}
  const b = posBranch_(props), pm = posMenu_(b.id), out = { branch: b.id, menu: {}, ayam: [] };
  menu_().forEach(function (m) {
    const f = posFind_(pm, m.name);
    if (!f) return;
    out.menu[m.id] = f.id;
    if (m.main && out.ayam.indexOf(f.id) < 0) out.ayam.push(f.id);
  });
  String(props.getProperty("posAyam") || "").split(",").forEach(function (n) {
    const f = pm[String(n).trim().toLowerCase()];
    if (f && out.ayam.indexOf(f.id) < 0) out.ayam.push(f.id);
  });
  cache.put("posPeta", JSON.stringify(out), 600);
  return out;
}
function posHariJual_(branchId) {           // tarikh "hari jualan" POS (sama macam bizToday() dalam POS)
  const now = Date.now(), my = function (t) { return new Date(t + 8 * 3600000).toISOString().slice(0, 10); };
  let h = null;
  try {
    (pos_("get", "branch_hours?select=open_min,close_min,effective_date&branch_id=eq." + branchId + "&order=effective_date") || [])
      .forEach(function (r) { if (String(r.effective_date) <= my(now)) h = r; });
  } catch (err) {}
  const off = h && h.open_min !== h.close_min && h.close_min < h.open_min ? Number(h.close_min) : 0;
  return my(now - off * 60000);
}
function stokPOS_(props) {                   // { kaunter, habis: {idPOS:1}, ok } — bacaan POS, cache 30 saat
  if (stokPOSmemo_) return stokPOSmemo_;
  const kosong = { kaunter: 0, habis: {}, ok: false };
  if (!posOn_(props)) return (stokPOSmemo_ = kosong);
  const cache = CacheService.getScriptCache(), hari = hariStok_(Date.now());
  try { const c = JSON.parse(cache.get("stokPOS") || "null"); if (c && c.hari === hari) return (stokPOSmemo_ = c); } catch (err) {}
  try {
    const pt = posPeta_(props), B = pt.branch, out = { hari: hari, kaunter: 0, habis: {}, ok: true };
    const dari = new Date(mulaHari_(Date.now())).toISOString();
    const ayam = {}; pt.ayam.forEach(function (id) { ayam[id] = 1; });
    (pos_("get", "orders?select=order_items(menu_item_id,qty)&branch_id=eq." + B + "&source=eq.counter&payment_status=eq.paid&status=neq.cancelled&created_at=gte." + encodeURIComponent(dari)) || [])
      .forEach(function (o) { (o.order_items || []).forEach(function (it) { if (ayam[it.menu_item_id]) out.kaunter += Number(it.qty) || 0; }); });
    const hj = posHariJual_(B);
    (pos_("get", "item_stock?select=menu_item_id,status,biz_date&branch_id=eq." + B) || []).forEach(function (s) {
      if (s.status === "no_stock" || (s.status === "out" && String(s.biz_date) === hj)) out.habis[s.menu_item_id] = 1;
    });
    const qty = {};
    (pos_("get", "stock_qty?select=menu_item_id,qty&branch_id=eq." + B) || []).forEach(function (s) {
      qty[s.menu_item_id] = (qty[s.menu_item_id] || 0) + (Number(s.qty) || 0);
    });
    Object.keys(qty).forEach(function (id) { if (qty[id] <= 0) out.habis[id] = 1; });
    cache.put("stokPOS", JSON.stringify(out), STOK_POS_S);
    return (stokPOSmemo_ = out);
  } catch (err) {
    console.warn("stokPOS: " + err);
    return (stokPOSmemo_ = kosong);
  }
}
function stokPOSbaru_() { stokPOSmemo_ = null; CacheService.getScriptCache().remove("stokPOS"); }
// Tetapkan status stok item POS: "out" (Habis hari ini) atau "ok" (Ada). "no_stock" dalam POS tak ditukar ke Ada dari sini.
function posSetStok_(props, ids, status) {
  if (!posOn_(props) || !ids.length) return;
  const pt = posPeta_(props), B = pt.branch;
  let now = {};
  (pos_("get", "item_stock?select=menu_item_id,status&branch_id=eq." + B + "&menu_item_id=in.(" + ids.join(",") + ")") || [])
    .forEach(function (s) { now[s.menu_item_id] = s.status; });
  const hj = status === "out" ? posHariJual_(B) : null;
  const rows = ids.filter(function (id) { return status === "out" ? (now[id] !== "no_stock" && now[id] !== "out") : now[id] === "out"; })
                  .map(function (id) { return { menu_item_id: id, branch_id: B, status: status, biz_date: hj }; });
  if (rows.length) pos_("post", "item_stock?on_conflict=menu_item_id,branch_id", rows, "resolution=merge-duplicates");
  stokPOSbaru_();
  return rows.map(function (r) { return r.menu_item_id; });   // id yang betul-betul ditukar
}
// Ayam online habis -> set utama Habis dalam POS (sekali sehari). Isi stok semula -> Ada semula dalam POS.
function selaraAyamPOS_(props, a) {
  if (!posOn_(props)) return;
  let t = null;                                // { hari, ids } item POS yang Apps Script tanda Habis
  try { t = JSON.parse(props.getProperty("posAyamHabis") || "null"); } catch (err) {}
  const hari = hariStok_(Date.now()), tanda = !!t && t.hari === hari;
  try {
    if (a && a.baki <= 0 && !tanda) {
      props.setProperty("posAyamHabis", JSON.stringify({ hari: hari, ids: [] }));     // tanda dulu supaya tak berulang
      const ids = posSetStok_(props, posPeta_(props).ayam, "out");
      props.setProperty("posAyamHabis", JSON.stringify({ hari: hari, ids: ids }));
    } else if (tanda && (!a || a.baki > 0)) {
      props.deleteProperty("posAyamHabis");
      posSetStok_(props, t.ids || [], "ok");      // hanya pulihkan yang kita tanda (Habis yang staf tekan dalam POS kekal)
    } else if (t && !tanda) props.deleteProperty("posAyamHabis");   // hari lama: POS dah buang Habis sendiri
  } catch (err) { console.warn("selaraAyamPOS: " + err); }
}
// Pemicu masa (setiap 5 minit) supaya POS dapat tanda Habis walaupun tiada siapa buka app. Pasang sekali: jalankan pasangSemakStok.
function semakStokPOS() {
  const props = PropertiesService.getScriptProperties();
  stokPOSbaru_();
  ayam_(props);
}
function pasangSemakStok() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "semakStokPOS") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("semakStokPOS").timeBased().everyMinutes(5).create();
  Logger.log("✅ Semakan stok POS dipasang (setiap 5 minit)");
}
// Jalankan dari editor untuk uji (tiada apa ditukar)
function ujiStokPOS() {
  const props = PropertiesService.getScriptProperties();
  CacheService.getScriptCache().remove("posPeta"); stokPOSbaru_();
  const pt = posPeta_(props), s = stokPOS_(props), menu = menu_();
  Logger.log("Menu online -> POS: " + menu.map(function (m) { return m.name + (pt.menu[m.id] ? " ✅" : " ❌ tiada dalam POS"); }).join(" | "));
  Logger.log("Item POS dikira guna ayam: " + pt.ayam.length);
  Logger.log("Ayam terjual hari ini: online " + terjual_() + ", kaunter POS " + s.kaunter);
  Logger.log("Menu online yang HABIS ikut POS: " + (menu.filter(function (m) { return s.habis[pt.menu[m.id]]; }).map(function (m) { return m.name; }).join(", ") || "tiada"));
  const a = ayam_(props);
  Logger.log(a ? "Stok ayam hari ini: " + a.stok + ", baki " + a.baki : "Stok ayam: tiada had");
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Boleh dipasang terus di script.google.com (tanpa buka sheet).
// Kali pertama, sheet "Pesanan GSB (Rekod)" dibuat sendiri dalam Google Drive anda.
function ss_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty("sheetId");
  if (id) { try { return SpreadsheetApp.openById(id); } catch (err) {} }
  const ss = SpreadsheetApp.create("Pesanan GSB (Rekod)");
  props.setProperty("sheetId", ss.getId());
  return ss;
}

function sheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  }
  // Sheet lama: tambah tajuk lajur baru
  if (sh.getLastColumn() < HEADERS.length) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  }
  return sh;
}

function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

// ===== Arkib bulanan (13 Dis 2026) =====
// Setiap 1 haribulan, pesanan lama dipindah dari sheet "Pesanan" ke sheet "Arkib yyyy-mm" (satu sheet sebulan),
// supaya app Pesanan GSB kekal laju. TIADA pesanan dipadam: semua baris disalin dulu, disemak, baru dibuang dari "Pesanan".
// "Pesanan" sentiasa simpan bulan ini + SIMPAN_BULAN bulan sebelumnya.
// Baki cop GSB Club, hadiah kad terakhir & kod promo yang dah dipakai setiap no. telefon disimpan dalam sheet "Baki Arkib",
// supaya cop customer, kad & promo sekali guna tak berubah. Laporan Jualan / Rider / Club baca arkib bila tempoh perlu.
// Pasang sekali: jalankan pasangArkib dari editor. Uji dulu (tiada apa diubah): jalankan ujiArkib.
const SIMPAN_BULAN = 1;
const BAKI_SHEET = "Baki Arkib";
const BAKI_HEADERS = ["Telefon", "Cop", "Masa Cop Terakhir", "Hadiah Kad Terakhir", "No. Order Kad Penuh", "Promo Dipakai", "Masa Cop Terakhir (tarikh)"];
function bulanMY_(ms) { return isFinite(ms) ? new Date(Number(ms) + 8 * 3600000).toISOString().slice(0, 7) : ""; }
function mulaBulanMY_(ym) { return Date.parse(ym + "-01T00:00:00+08:00"); }
function bulanTambah_(ym, n) {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n, m = t % 12 + 1;
  return Math.floor(t / 12) + "-" + (m < 10 ? "0" : "") + m;
}
function arkibT_(props) { return Number((props || PropertiesService.getScriptProperties()).getProperty("arkibT") || 0); }  // masa order terakhir yang dah masuk arkib
// ----- Padam gambar pick up & hantar rider yang lebih 2 bulan (jimat storan Drive) -----
// Resit bayaran & rekod order kekal. Lajur gambar ditanda "dipadam". Berjalan sendiri sekali sehari (bila owner buka app),
// atau tekan Run pada padamGambarRider dalam editor.
const GAMBAR_DIPADAM = "dipadam", SIMPAN_GAMBAR_HARI = 60;
function fotoId_(v) { v = String(v || ""); return v && v !== GAMBAR_DIPADAM ? v : ""; }
function padamGambarLama_(props, had) {
  const had_ = had || 40, tamat = Date.now() - SIMPAN_GAMBAR_HARI * 86400000;
  let n = 0;
  const sheets = [sheet_()].concat(arkibSheets_().map(function (x) { return x.sh; }));
  for (let si = 0; si < sheets.length && n < had_; si++) {
    const sh = sheets[si], last = sh.getLastRow();
    if (last < 2) continue;
    const rows = sh.getRange(2, 1, last - 1, 25).getValues();
    for (let i = 0; i < rows.length && n < had_; i++) {
      const r = rows[i];
      if (!(time_(r[0]) < tamat)) continue;
      [23, 24].forEach(function (c) {
        const id = fotoId_(r[c]);
        if (!id || n >= had_) return;
        try { DriveApp.getFileById(id).setTrashed(true); } catch (err) {}
        sh.getRange(i + 2, c + 1).setValue(GAMBAR_DIPADAM); n++;
      });
    }
  }
  return n;
}
function padamGambarAuto_(props) {       // sekali sehari sahaja
  const hari = tarikhMY_(Date.now());
  if (props.getProperty("padamGambar") === hari) return;
  props.setProperty("padamGambar", hari); props.setProperty("padamGambarT", String(Date.now()));
  try { padamGambarLama_(props, 40); } catch (err) { console.error("padamGambar: " + err); }
}
function padamGambarRider() {            // Run dari editor: padam semua sekali gus
  const props = PropertiesService.getScriptProperties();
  let jum = 0, n;
  do { n = padamGambarLama_(props, 200); jum += n; } while (n >= 200 && jum < 5000);
  Logger.log("Gambar rider dipadam: " + jum);
  return jum;
}
function arkibSheets_() {                    // [{ ym, sh }] ikut bulan (lama dulu)
  return ss_().getSheets().map(function (s) { const m = /^Arkib (\d{4}-\d{2})$/.exec(s.getName()); return m ? { ym: m[1], sh: s } : null; })
    .filter(Boolean).sort(function (a, b) { return a.ym < b.ym ? -1 : 1; });
}
function arkibSheet_(ym) {
  const ss = ss_(), name = "Arkib " + ym;
  let s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    s.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight("bold");
    s.setFrozenRows(1);
  }
  return s;
}
function barisArkib_(dari, hingga) {         // semua baris arkib bagi bulan yang bertindih dengan dari..hingga (ms)
  const a = bulanMY_(Math.max(0, Number(dari) || 0)), b = isFinite(hingga) ? bulanMY_(Number(hingga) - 1) : "9999";
  let out = [];
  arkibSheets_().forEach(function (x) {
    if (x.ym < a || x.ym > b) return;
    const n = x.sh.getLastRow() - 1;
    if (n > 0) out = out.concat(x.sh.getRange(2, 1, n, HEADERS.length).getValues());
  });
  return out;
}
function barisPesanan_(sh, T) {              // baris "Pesanan" (tanpa baris yang dah masuk arkib jika arkib terhenti separuh jalan)
  const n = sh.getLastRow() - 1;
  const rows = n > 0 ? sh.getRange(2, 1, n, HEADERS.length).getValues() : [];
  return T ? rows.filter(function (r) { return !(time_(r[0]) <= T); }) : rows;
}
function barisTempoh_(sh, from, to) {         // baris Pesanan + arkib jika tempoh from..to sampai ke bulan yang dah diarkib
  const T = arkibT_(), rows = barisPesanan_(sh, T);
  return T && !(Number(from) > T) ? barisArkib_(from, Math.min(Number(to) || Infinity, T + 1)).concat(rows) : rows;
}
function bakiSheet_(buat) {
  const ss = ss_();
  let s = ss.getSheetByName(BAKI_SHEET);
  if (!s && buat) {
    s = ss.insertSheet(BAKI_SHEET);
    s.getRange(1, 1, 1, BAKI_HEADERS.length).setValues([BAKI_HEADERS]).setFontWeight("bold");
    s.setFrozenRows(1);
  }
  return s;
}
let bakiMemo_ = null;
function baki_() {                           // { telefon: { c: cop, t: masa cop terakhir, h: hadiah kad terakhir, hn: no. order kad penuh, promo: [kod] } }
  if (bakiMemo_) return bakiMemo_;
  const s = bakiSheet_(false), out = {};
  const n = s ? s.getLastRow() - 1 : 0;
  if (n > 0) s.getRange(2, 1, n, 6).getValues().forEach(function (r) {
    const k = phoneKey_(r[0]);
    if (!k) return;
    let pr = []; try { pr = JSON.parse(r[5] || "[]"); } catch (err) {}
    out[k] = { c: Number(r[1]) || 0, t: Number(r[2]) || 0, h: String(r[3] || ""), hn: String(r[4] || ""), promo: Array.isArray(pr) ? pr : [] };
  });
  return (bakiMemo_ = out);
}
function tulisBaki_(B) {
  const s = bakiSheet_(true), keys = Object.keys(B).sort();
  if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, BAKI_HEADERS.length).clearContent();
  if (keys.length) s.getRange(2, 1, keys.length, BAKI_HEADERS.length).setValues(keys.map(function (k) {
    const b = B[k];
    return ["'" + k, b.c, b.t, b.h, b.hn, JSON.stringify(b.promo), b.t ? new Date(b.t) : ""];
  }));
  bakiMemo_ = null;
}
function promoDalam_(r) {                    // kod promo yang dipakai dalam order ini
  let items = []; try { items = JSON.parse(r[9] || "[]"); } catch (err) {}
  return items.filter(function (i) { return i && /^Promo /.test(String(i.name)); }).map(function (i) { return String(i.name).slice(6); });
}
// Kira cop setiap baris (ikut masa, ikut no. telefon), bermula dari baki arkib (seed) jika ada
function kiraCop_(rows, since, seed) {
  const mains = mains_(), seen = {}, out = { copN: [], copEnd: [], kira: [], hangus: [] };
  if (seed) Object.keys(seed).forEach(function (k) { seen[k] = { c: seed[k].c, t: seed[k].t }; });
  rows.forEach(function (r, i) {
    const key = phoneKey_(r[10]);
    out.copN[i] = key ? copsOf_(r, mains) : 0;
    out.kira[i] = !!key && counts_(r, since);
    const st = key ? (seen[key] || { c: 0, t: 0 }) : { c: 0, t: 0 }, tm = time_(r[0]);
    const c = luput_(st.c, st.t, tm);
    out.hangus[i] = st.c - c;                 // cop luput sebelum order ini
    out.copEnd[i] = c + out.copN[i];          // jumlah cop jika order ini dikira
    if (out.kira[i]) seen[key] = { c: out.copEnd[i], t: tm };
  });
  return out;
}
function tiadaOrder_(no) {
  const f = cariOrder_(String(no || ""));
  return json({ ok: false, error: f && f.arkib ? "Order ini dah dipindah ke arkib (" + f.sh.getName() + ") dan tak boleh diubah lagi" : "Pesanan tak dijumpai" });
}
// Cari order dalam "Pesanan", kemudian dalam arkib: { sh, row } atau null
function cariOrder_(no) {
  const sh = sheet_(), row = findRow_(sh, no);
  if (row) return { sh: sh, row: row, arkib: false };
  const list = arkibSheets_().reverse();
  for (let i = 0; i < list.length; i++) { const r = findRow_(list[i].sh, no); if (r) return { sh: list[i].sh, row: r, arkib: true }; }
  return null;
}
function rancangArkib_(sh) {                  // { cutoff, rows, k } k = bilangan baris awal yang akan diarkib
  const cutoff = mulaBulanMY_(bulanTambah_(bulanMY_(Date.now()), -SIMPAN_BULAN)), n = sh.getLastRow() - 1;
  const rows = n > 0 ? sh.getRange(2, 1, n, HEADERS.length).getValues() : [];
  let k = 0;
  while (k < rows.length && time_(rows[k][0]) < cutoff) k++;
  return { cutoff: cutoff, rows: rows, k: k };
}
// Dijalankan oleh pemicu setiap 1 haribulan (atau tekan Run dari editor)
function arkibBulanan() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const props = PropertiesService.getScriptProperties(), sh = sheet_(), since = copSince_(props), mains = mains_();
    const P = rancangArkib_(sh), rows = P.rows, k = P.k;
    if (!k) { Logger.log("Tiada pesanan lama untuk diarkib"); return; }
    // 1) Salin ke "Arkib yyyy-mm" (format, gambar & no. telefon kekal). Baris yang dah ada dalam arkib tak disalin lagi.
    const bulan = {};
    for (let i = 0; i < k;) {
      const ym = bulanMY_(time_(rows[i][0])), ar = arkibSheet_(ym), ada = {}, m = ar.getLastRow() - 1;
      let j = i; while (j < k && bulanMY_(time_(rows[j][0])) === ym) j++;
      if (m > 0) ar.getRange(2, 2, m, 1).getValues().forEach(function (x) { ada[x[0]] = 1; });
      let s = i; while (s < j && ada[rows[s][1]]) s++;
      if (s < j) {
        const dest = ar.getLastRow() + 1, perlu = dest + (j - s) - 1 - ar.getMaxRows();
        if (perlu > 0) ar.insertRowsAfter(ar.getMaxRows(), perlu);
        sh.getRange(s + 2, 1, j - s, HEADERS.length).copyTo(ar.getRange(dest, 1, j - s, HEADERS.length));
      }
      bulan[ym] = ar; i = j;
    }
    SpreadsheetApp.flush();
    // 2) Semak: setiap order mesti ada dalam arkib sebelum dibuang dari "Pesanan"
    const ada = {};
    Object.keys(bulan).forEach(function (ym) { const ar = bulan[ym], m = ar.getLastRow() - 1; if (m > 0) ar.getRange(2, 2, m, 1).getValues().forEach(function (x) { ada[x[0]] = 1; }); });
    const hilang = rows.slice(0, k).filter(function (r) { return !ada[r[1]]; });
    if (hilang.length) throw new Error("Arkib tak lengkap (" + hilang.length + " order). Tiada apa dibuang dari Pesanan.");
    // 3) Kemas kini baki cop / hadiah / promo setiap no. telefon
    const T = arkibT_(props), B = JSON.parse(JSON.stringify(baki_()));
    rows.slice(0, k).forEach(function (r) {
      const tm = time_(r[0]), key = phoneKey_(r[10]);
      if ((T && tm <= T) || !key) return;
      const b = B[key] = B[key] || { c: 0, t: 0, h: "", hn: "", promo: [] };
      promoDalam_(r).forEach(function (kod) { if (b.promo.indexOf(kod) < 0) b.promo.push(kod); });
      if (counts_(r, since)) {
        const c = luput_(b.c, b.t, tm), add = copsOf_(r, mains);
        if (Math.floor((c + add) / 12) > Math.floor(c / 12)) { b.h = String(r[13] || ""); b.hn = String(r[1]); }
        b.c = c + add; b.t = tm;
      }
    });
    tulisBaki_(B);
    props.setProperty("arkibT", String(Math.max(T, time_(rows[k - 1][0]))));
    // 4) Buang dari "Pesanan" (semua dah selamat dalam arkib)
    sh.deleteRows(2, k);
    props.setProperty("arkibHingga", String(P.cutoff));
    Logger.log("✅ " + k + " pesanan dipindah ke arkib: " + Object.keys(bulan).map(function (ym) { return "Arkib " + ym; }).join(", "));
  } finally { lock.releaseLock(); }
}
function pasangArkib() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "arkibBulanan") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("arkibBulanan").timeBased().onMonthDay(1).atHour(5).inTimezone("Asia/Kuala_Lumpur").create();
  Logger.log("✅ Arkib bulanan dipasang (setiap 1 haribulan, pukul 5 pagi). Untuk arkib sekarang juga, jalankan arkibBulanan.");
}
function ujiArkib() {                         // tiada apa diubah: tunjuk apa yang akan dipindah
  const P = rancangArkib_(sheet_()), bil = {};
  P.rows.slice(0, P.k).forEach(function (r) { const ym = bulanMY_(time_(r[0])); bil[ym] = (bil[ym] || 0) + 1; });
  Logger.log("Pesanan dalam sheet Pesanan: " + P.rows.length);
  Logger.log("Akan dipindah (sebelum " + new Date(P.cutoff).toISOString().slice(0, 10) + "): " + P.k + (P.k ? " → " + Object.keys(bil).map(function (ym) { return "Arkib " + ym + " (" + bil[ym] + ")"; }).join(", ") : ""));
  Logger.log("Kekal dalam Pesanan: " + (P.rows.length - P.k));
  Logger.log("Sheet arkib sedia ada: " + (arkibSheets_().map(function (x) { return x.sh.getName() + " (" + (x.sh.getLastRow() - 1) + ")"; }).join(", ") || "tiada"));
}

// ----- Banner laman order (owner tukar dari app) -----
function isOwnerPin_(props, pin) {
  pin = String(pin || "");
  if (!pin) return false;
  if (pin === props.getProperty("ownerPin")) return true;
  return !!(PINS[pin] && PINS[pin].role === "owner");
}
function bannerPost_(d, props, kind) {       // kind: "banner" (asal) atau "qr" (DuitNow QR kedai)
  kind = kind || "banner";
  const kunci = terkunci_(d.dev);
  if (kunci) return json({ ok: false, error: kunci });
  if (!isOwnerPin_(props, d.pin)) { salahPin_(d.dev); return json({ ok: false, error: "Hanya owner" }); }
  const old = props.getProperty(kind + "Id");
  if (d.reset) {
    props.deleteProperty(kind + "Id"); props.deleteProperty(kind + "Ver");
  } else {
    const img = String(d.image || ""), m = img.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    if (!m || img.length > MAX_IMAGE_CHARS) return json({ ok: false, error: "Gambar tidak sah" });
    const nama = kind === "qr" ? "duitnow-qr-kedai." : "banner-laman-order.";
    const file = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), "image/" + m[1], nama + (m[1] === "jpeg" ? "jpg" : m[1])));
    props.setProperty(kind + "Id", file.getId()); props.setProperty(kind + "Ver", String(Date.now()));
  }
  if (old) try { DriveApp.getFileById(old).setTrashed(true); } catch (err) {}
  const out = { ok: true }; out[kind + "Ver"] = props.getProperty(kind + "Ver") || "";
  return json(out);
}
function bannerGet_(props, kind) {
  kind = kind || "banner";
  const id = props.getProperty(kind + "Id");
  if (!id) return json({ ok: true, img: "" });
  try {
    const b = DriveApp.getFileById(id).getBlob(), out = { ok: true, img: "data:" + b.getContentType() + ";base64," + Utilities.base64Encode(b.getBytes()) };
    out[kind + "Ver"] = props.getProperty(kind + "Ver") || "";
    return json(out);
  } catch (err) { return json({ ok: true, img: "" }); }
}
// Akaun bank kedai untuk customer bayar (owner tukar dari app). Kosong = guna nilai asal dalam index.html.
function bankKedai_(props) { try { return JSON.parse(props.getProperty("bankKedai") || "null"); } catch (err) { return null; } }

// Nombor WhatsApp kedai untuk order online (owner tukar dari app)
function waNo_(s) {                        // "011-3519 9411" -> "601135199411"
  let d = String(s || "").replace(/\D/g, "");
  if (/^0/.test(d)) d = "6" + d;
  return /^601\d{7,9}$/.test(d) ? d : "";
}

// Link Google Maps lokasi gerai (owner tukar dari app)
function mapsUrl_(s) {
  const u = String(s || "").trim().match(/https:\/\/[^\s]+/);
  if (!u || u[0].length > 500) return "";
  return /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(u[0]) ? u[0] : "";
}

function clean_(s, max) {
  return String(s || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
}

// ===== Menu =====
function menu_() {
  try {
    const m = JSON.parse(PropertiesService.getScriptProperties().getProperty("menu") || "null");
    if (Array.isArray(m) && m.length) return m;
  } catch (err) {}
  return JSON.parse(JSON.stringify(DEFAULT_MENU));
}
// ----- Stok ayam harian (owner & staf isi; 1 set utama = 1 ayam; tukar hari pukul 6 pagi waktu Malaysia) -----
function hariStok_(now) { return new Date(now + 2 * 3600000).toISOString().slice(0, 10); }   // +8j -6j
function mulaHari_(now) { return Date.parse(hariStok_(now) + "T00:00:00Z") - 2 * 3600000; }
function stok_(props) {                    // null = tiada had
  try {
    const s = JSON.parse(props.getProperty("stok") || "null");
    if (s && s.hari === hariStok_(Date.now()) && typeof s.n === "number") return s.n;
  } catch (err) {}
  return null;
}
function terjual_() {                       // bilangan set utama (ayam) terjual hari ini (order online, bukan Batal)
  const sh = sheet_(), last = sh.getLastRow(), dari = mulaHari_(Date.now()), mains = mains_();
  let out = 0;
  if (last < 2) return out;
  const n = Math.min(last - 1, 500);
  sh.getRange(last - n + 1, 1, n, 10).getValues().forEach(function (r) {
    if (r[7] === "Batal" || isOffline_(r[5]) || time_(r[0]) < dari) return;
    let items = [];
    try { items = JSON.parse(r[9] || "[]"); } catch (err) {}
    items.forEach(function (it) { if (it.main || mains[it.name]) out += Number(it.qty) || 0; });
  });
  return out;
}
function ayam_(props) {                     // { stok, baki, online, kaunter } atau null jika tiada had
  const s = stok_(props);
  if (s == null) { selaraAyamPOS_(props, null); return null; }
  const on = terjual_(), kn = stokPOS_(props).kaunter;              // order online + jualan kaunter POS
  const a = { stok: s, baki: Math.max(0, s - on - kn), online: on, kaunter: kn };
  selaraAyamPOS_(props, a);
  return a;
}
function menuStok_(props) {                 // menu + baki ayam pada setiap set utama + status Habis dari POS
  const menu = menu_(), a = ayam_(props), sp = stokPOS_(props);
  let pt = null;
  if (sp.ok) try { pt = posPeta_(props); } catch (err) {}
  menu.forEach(function (m) {
    if (a && m.main) { m.stok = a.stok; m.baki = a.baki; }
    if (pt && sp.habis[pt.menu[m.id]] && !m.habis) { m.habis = true; m.habisPOS = true; }
  });
  return menu;
}
function prices_() {
  const p = {};
  menu_().forEach(function (m) { p[m.name] = m.price; });
  return p;
}
// Semak menu baru dari app owner
function checkMenu_(list) {
  if (!Array.isArray(list) || !list.length || list.length > 40) return "Menu tidak sah";
  const names = {}, ids = {}, out = [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i] || {};
    const name = clean_(m.name, 40), desc = clean_(m.desc, 120);
    const price = Math.round(Number(m.price) * 100) / 100;
    let id = String(m.id || "").replace(/[^A-Za-z0-9_]/g, "").slice(0, 20);
    if (!name) return "Nama menu kosong";
    if (names[name.toLowerCase()]) return "Nama menu berulang: " + name;
    if (!(price > 0 && price <= 999)) return "Harga tidak sah untuk " + name;
    if (!id || ids[id]) id = "m" + Utilities.getUuid().replace(/-/g, "").slice(0, 10);
    names[name.toLowerCase()] = 1; ids[id] = 1;
    out.push({ id: id, name: name, desc: desc, price: price, main: !!m.main, habis: !!m.habis });
  }
  if (!out.some(function (m) { return m.main; })) return "Mesti ada sekurang-kurangnya 1 set utama";
  return out;
}

// ===== GSB Club =====
// 1 set utama (Set A, Set B, Nasi Ayam Penyet dll) = 1 cop. Add-on tak dikira. 12 cop = 1 set percuma.
// Cop dikira hanya selepas disahkan:
//  - cop di gerai: bila staf/owner tekan "Sahkan cop" (status Diambil)
//  - order online: bila owner tekan "Terima cop" selepas semak bayaran
// Order online sebelum sistem ini dipasang dikira automatik (seperti dulu).
// Luput: jika tiada cop baru dalam 3 bulan, cop kad yang belum penuh hangus (kad penuh & tahap kekal).
function luput_(c, last, tm) { return last && tm - last > LUPUT_MS ? Math.floor(c / 12) * 12 : c; }
function phoneKey_(t) {
  let d = String(t || "").replace(/\D/g, "");
  if (d.indexOf("60") === 0) d = "0" + d.slice(2);
  return d.length >= 9 ? d : "";
}
function isOffline_(nota) { return String(nota || "").indexOf(OFFLINE) === 0; }
function copSince_(props) {
  let s = Number(props.getProperty("copSince") || 0);
  if (!s) { s = Date.now(); props.setProperty("copSince", String(s)); }
  return s;
}
function time_(v) { return v instanceof Date ? v.getTime() : new Date(v).getTime(); }
// Bilangan cop dalam satu order: 1 set utama = 1 cop (add-on tak dikira)
function mains_() {
  const m = {};
  DEFAULT_MENU.concat(menu_()).forEach(function (x) { if (x.main) m[x.name] = 1; });
  return m;
}
function copsOf_(r, mains) {
  let items = [], n = 0;
  try { items = JSON.parse(r[9] || "[]"); } catch (err) {}
  if (!items.length) String(r[3] || "").split("\n").forEach(function (l) {    // rekod lama tanpa lajur Item
    const m = l.match(/^(\d+)\s*x\s*(.+)$/);
    if (m) items.push({ name: m[2].trim(), qty: Number(m[1]) });
  });
  items.forEach(function (i) {
    if (i.main === true || (i.main === undefined && mains[i.name])) n += Math.max(0, Math.floor(Number(i.qty) || 0));
  });
  return n;
}
// Cop order online yang ditolak owner/staf khas: lajur "Cop Disahkan Oleh" bermula "✖ Ditolak · ". Order tak berubah.
const TOLAK_COP = "✖ Ditolak · ";
function ditolak_(v) { return String(v || "").indexOf("✖") === 0; }
function counts_(r, since) {
  if (r[7] === "Batal" || ditolak_(r[11])) return false;
  if (isOffline_(r[5])) return r[7] === "Diambil";
  return !!r[11] || time_(r[0]) < since;
}

/** Kiraan link TikTok: berapa kali dibuka, berapa telefon (orang), tekan Peta, tekan Order, tekan Semak (GSB Club). Disimpan ikut hari (90 hari). */
const LAWAT_EV = ["buka", "orang", "peta", "order", "club"];
function lawatHari_(t) { return Utilities.formatDate(new Date(t || Date.now()), "Asia/Kuala_Lumpur", "yyyyMMdd"); }
function lawat_(d) {
  const ev = String(d.ev || "");
  if (LAWAT_EV.indexOf(ev) < 0 || ev === "orang") return json({ ok: false });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return json({ ok: false });
  try {
    const props = PropertiesService.getScriptProperties(), k = "lawat:" + lawatHari_();
    let c = {}; try { c = JSON.parse(props.getProperty(k) || "{}"); } catch (e) {}
    c[ev] = (Number(c[ev]) || 0) + 1;
    if (ev === "buka" && d.baru) c.orang = (Number(c.orang) || 0) + 1;
    if (ev === "peta" && d.cawangan) { const n = "peta:" + String(d.cawangan).slice(0, 30); c[n] = (Number(c[n]) || 0) + 1; }
    props.setProperty(k, JSON.stringify(c));
    if (Math.random() < 0.05) {                       // buang rekod lebih 90 hari
      const had = "lawat:" + lawatHari_(Date.now() - 90 * 86400000);
      Object.keys(props.getProperties()).forEach(function (x) { if (x.indexOf("lawat:") === 0 && x < had) props.deleteProperty(x); });
    }
    return json({ ok: true });
  } finally { lock.releaseLock(); }
}
function lawatan_(props, n) {
  const out = [];
  for (let i = 0; i < Math.min(n, 90); i++) {
    const h = lawatHari_(Date.now() - i * 86400000);
    let c = {}; try { c = JSON.parse(props.getProperty("lawat:" + h) || "{}"); } catch (e) {}
    out.push(Object.assign({ hari: h }, c));
  }
  return out;
}

/** Laman order / laman cop */
function doPost(e) {
  try {
    const d0 = JSON.parse(e.postData.contents);
    if (d0.action === "jejak") return jejak_(d0);
    if (d0.action === "jejakfoto") return jejakFoto_(d0);
    if (d0.action === "rating") return rating_(d0);
    if (d0.action === "lawat") return lawat_(d0);
    if (d0.action === "promo") {
      const props = PropertiesService.getScriptProperties();
      const sub = Number(d0.subtotal) || 0;
      const zp = d0.cara === "hantar" ? zonHantar_(props, Number(d0.lat), Number(d0.lng)) : null;
      return json(kiraPromo_(props, d0.kod, sub, d0.cara === "hantar", d0.telefon, zp ? zp.caj : caj_(props)));
    }
    if (d0.app === "rider") {                 // app GSB RIDER: hantar gambar (pick up / selesai / profil)
      const props = PropertiesService.getScriptProperties(), a = auth_(props, d0.pin, d0.dev, "rider");
      if (a.err) return a.err;
      if (a.who.role !== "rider") return json({ ok: false, error: "Ini bukan PIN rider" });
      return rider_(d0, a.who, props);
    }
  } catch (err) { return json({ ok: false, error: String(err) }); }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties();
    const since = copSince_(props);
    const closed = !open_(props);
    const menu = menuStok_(props);
    if (d.action === "shop") return json({ ok: true, open: !closed, menu: menu, jadual: jadual_(props), cuti: cutiHariIni_(jadual_(props), Date.now()),
                                           notis: props.getProperty("notis") || "", wa: props.getProperty("wa") || "", maps: props.getProperty("maps") || "", bannerVer: props.getProperty("bannerVer") || "",
                                           qrVer: props.getProperty("qrVer") || "", bankKedai: bankKedai_(props),
                                           hantar: hantarAda_(props), caj: caj_(props), zonV: 2, adaPromo: promos_(props).some(function (x) { return x.on; }) });
    if (d.action === "banner") return bannerGet_(props);
    if (d.action === "setbanner") return bannerPost_(d, props);
    if (d.action === "qr") return bannerGet_(props, "qr");
    if (d.action === "setqr") return bannerPost_(d, props, "qr");

    // Customer semak kad GSB Club sendiri (hanya bilangan cop, tiada maklumat lain)
    if (d.action === "kad") {
      const key = phoneKey_(d.telefon);
      if (!key) return json({ ok: false, error: "No. telefon tidak sah" });
      const sh = sheet_(), b0 = baki_()[key];
      const mains = mains_();
      let cop = b0 ? b0.c : 0, hadiah = !!(b0 && b0.h), tunggu = 0, last = b0 ? b0.t : 0;    // mula dari baki arkib
      const order = [], posId = {}, dari = Date.now() - 24 * 3600000;    // status order 24 jam terakhir (tanpa nama / butiran)
      barisPesanan_(sh, arkibT_(props)).forEach(function (r) {
        if (phoneKey_(r[10]) !== key) return;
        if (!isOffline_(r[5]) && time_(r[0]) >= dari) {
          const o = { no: r[1], status: r[7], masa: time_(r[0]), bayar: !!r[16] };
          if (isHantar_(r)) { o.hantar = true; o.rs = String(r[21] || ""); o.rider = String(r[20] || ""); }
          order.push(o); if (r[14]) posId[r[1]] = String(r[14]);
        }
        const c = copsOf_(r, mains);
        if (counts_(r, since)) {
          const tm = time_(r[0]);
          cop = luput_(cop, last, tm);
          if (Math.floor((cop + c) / 12) > Math.floor(cop / 12)) hadiah = !!r[13];   // order ini penuhkan kad
          cop += c; last = tm;
        } else if (r[7] !== "Batal" && !ditolak_(r[11]) && (!isOffline_(r[5]) || r[7] === "Baru")) tunggu += c;
      });
      const now = Date.now(), hangus = cop - luput_(cop, last, now);
      cop -= hangus;
      const ps = posStatuses_(Object.keys(posId).map(function (k) { return posId[k]; }));
      order.forEach(function (o) { if (posId[o.no] && ps[posId[o.no]]) o.pos = ps[posId[o.no]]; });
      return json({ ok: true, cop: cop, hadiah: hadiah, tunggu: tunggu, luput: cop % 12 && last ? last + LUPUT_MS : 0, hangus: hangus,
                    order: order.reverse().slice(0, 5) });
    }

    const nama = clean_(d.nama, 60);
    const nota = clean_(d.nota, 300);
    const offline = isOffline_(nota);
    // Kedai tutup: order online ditolak. Permintaan cop di gerai (scan QR GSB Club) tetap diterima.
    if (closed && !offline) return json({ ok: false, closed: true, error: "Kedai tutup" });
    const telefon = String(d.telefon || "").replace(/[^\d+]/g, "").slice(0, 15);
    if (!nama) return json({ ok: false, error: "Nama kosong" });
    if (!/^\+?\d{9,13}$/.test(telefon)) return json({ ok: false, error: "No. telefon tidak sah" });

    // Semak item & kira semula jumlah ikut menu semasa
    const byName = {};
    menu.forEach(function (m) { byName[m.name] = m; });
    let total = 0, lines = [], items = [], hasMain = false, habis = [], kurang = [], ayam = 0, baki = null;
    (d.items || []).forEach(function (it) {
      const m = byName[String(it.name)], q = Math.floor(Number(it.qty));
      if (!m || !(q > 0 && q <= 99)) return;
      if ((m.habis || m.baki === 0) && !offline) { habis.push(m.name); return; }
      if (m.main && m.baki != null && !offline) { ayam += q; baki = m.baki; }
      if (m.main) hasMain = true;
      total += m.price * q;
      lines.push(q + " x " + m.name);
      items.push({ name: m.name, qty: q, price: m.price, main: !!m.main });
    });
    if (habis.length) return json({ ok: false, habis: habis, menu: menu, error: "Menu habis: " + habis.join(", ") });
    if (baki != null && ayam > baki) kurang.push("Ayam tinggal " + baki + " sahaja");
    if (kurang.length) return json({ ok: false, kurang: kurang, menu: menu, error: "Stok tak cukup: " + kurang.join(", ") });
    if (!lines.length) return json({ ok: false, error: "Tiada menu" });
    if (!hasMain) return json({ ok: false, error: "Add-on mesti bersama set utama" });

    // Penghantaran: Kuala Terengganu (caj biasa) atau Kuala Nerus hingga 11 km (caj ikut jarak), ditambah pada jumlah
    let cara = "", alamat = "", lok = "", cajOrder = 0;
    if (d.cara === "hantar" && !offline) {
      if (!hantarAda_(props)) return json({ ok: false, hantarOff: true, error: "Maaf, penghantaran tak tersedia sekarang (semua rider sibuk). Sila pilih Ambil sendiri atau cuba sebentar lagi." });
      const lat = Number(d.lat), lng = Number(d.lng);
      const zon = zonHantar_(props, lat, lng);
      if (!zon) return json({ ok: false, luar: true, error: "Maaf, luar kawasan penghantaran" });
      const acc = Number(d.acc);
      if (!(acc > 0 && acc <= ACC_MAX_HANTAR)) return json({ ok: false, error: "GSB RIDER perlukan lokasi tepat. Hidupkan lokasi tepat (Precise) di telefon dan tekan 📍 Guna lokasi saya sekali lagi." });
      alamat = clean_(d.alamat, 300);
      if (alamat.length < 8) return json({ ok: false, error: "Sila isi alamat penuh" });
      cara = "Hantar"; lok = lat.toFixed(6) + "," + lng.toFixed(6);
      cajOrder = zon.caj;
      total += cajOrder;
      if (cajOrder > 0) { lines.push("1 x " + NAMA_CAJ); items.push({ name: NAMA_CAJ, qty: 1, price: cajOrder, main: false }); }
    }
    // Kod promo (semak semula di server: kod mesti ON dan cukup minimum)
    let promoKod = "";
    if (d.promo && !offline) {
      const sub = total - cajOrder;
      const pr = kiraPromo_(props, d.promo, sub, !!cara, telefon, cara ? cajOrder : 0);
      if (!pr.ok) return json({ ok: false, promoErr: true, error: pr.error });
      if (pr.diskaun > 0) {
        total = Math.round((total - pr.diskaun) * 100) / 100;
        lines.push("Promo " + pr.kod + " -RM" + pr.diskaun);
        items.push({ name: "Promo " + pr.kod, qty: 1, price: -pr.diskaun, main: false, promo: true });
      }
      promoKod = pr.kod;
    }

    // Gambar bukti (tidak perlu untuk cop di gerai)
    const img = String(d.image || "");
    const m = img.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    if (!offline && (!m || img.length > MAX_IMAGE_CHARS)) return json({ ok: false, error: "Gambar bukti tidak sah" });

    const sh = sheet_();
    const no = nextNo_(props);
    let url = "", fileId = "";
    if (!offline) {
      const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), "image/" + m[1], no + "." + (m[1] === "jpeg" ? "jpg" : m[1]));
      const file = folder_().createFile(blob);
      // Fail kekal PERIBADI: hanya pemilik akaun Google dan app (dengan PIN) boleh lihat
      url = "https://drive.google.com/file/d/" + file.getId() + "/view";
      fileId = file.getId();
    }
    if (promoKod) {                            // kira berapa kali kod dipakai
      const pl = promos_(props); pl.forEach(function (x) { if (x.kod === promoKod) x.guna = (Number(x.guna) || 0) + 1; });
      props.setProperty("promo", JSON.stringify(pl));
    }
    sh.appendRow([new Date(), no, nama, lines.join("\n"), total, nota, url, "Baru", fileId, JSON.stringify(items), "'" + telefon, "", "", "",
                  "", "", "", cara, alamat, lok, "", "", "", "", "", "", "", "", ""]);
    // Salinan ke GSB POS (Menunggu bayaran). Jika gagal, order tetap berjaya; owner boleh cuba lagi dengan "Bayaran OK".
    if (!offline && posOn_(props)) {
      try { const row = sh.getLastRow(); posInsert_(props, sh, row, sh.getRange(row, 1, 1, HEADERS.length).getValues()[0]); }
      catch (err) { console.error("POS: " + err); }
    }
    if (!offline) pushStaf_(props);           // bunyikan telefon owner & staf: order baru
    return json({ ok: true, no: no, total: total, url: url });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Nombor pesanan tak berulang walaupun ada pesanan dipadam
function nextNo_(props) {
  const seq = Number(props.getProperty("seq") || 0) + 1;
  props.setProperty("seq", String(seq));
  return "GSB-" + Utilities.formatDate(new Date(), "Asia/Kuala_Lumpur", "ddMM") + "-" + String(seq).padStart(4, "0");
}

// Senarai staf: [{name, pin}] (PIN staf lama dikekalkan dengan nama "Staf")
// PIN staf untuk owner sahaja (owner boleh beritahu staf yang lupa PIN)
function staffPins_(props) { return staff_(props).map(function (s) { return { name: s.name, pin: s.pin }; }); }
function staff_(props) {
  let list = [];
  try { list = JSON.parse(props.getProperty("staffList") || "[]"); } catch (err) {}
  if (props.getProperty("staffPin")) list.unshift({ name: "Staf", pin: props.getProperty("staffPin") });
  return list;
}
function saveStaff_(props, list) {
  const legacy = props.getProperty("staffPin");
  props.setProperty("staffList", JSON.stringify(list.filter(function (s) { return !(legacy && s.pin === legacy); })));
}
const names_ = function (props) { return staff_(props).map(function (s) { return s.name; }); };
const riderList_ = function (props) { const R = ratingSemua_(); return riders_(props).map(function (r) { const x = R[r.name.toLowerCase()] || { avg: 0, n: 0 };
  return { name: r.name, motor: r.motor || "", plat: r.plat || "", bank: r.bank || "", akaun: r.akaun || "", pin: r.pin, ratingAll: x.avg, nRatingAll: x.n }; }); };
// Purata rating keseluruhan setiap rider (semua order, termasuk arkib). Disimpan 10 minit; dikosongkan bila customer beri rating.
function ratingSemua_() {
  const cache = CacheService.getScriptCache(), c = cache.get("rtg:all");
  if (c) { try { return JSON.parse(c); } catch (err) {} }
  const sum = {}, out = {};
  let rows = barisPesanan_(sheet_(), arkibT_());
  try { rows = barisArkib_(0, Infinity).concat(rows); } catch (err) {}
  rows.forEach(function (r) {
    if (!r[20] || !r[25]) return;
    const k = String(r[20]).toLowerCase(), x = sum[k] = sum[k] || { t: 0, n: 0 };
    x.t += Number(r[25]); x.n++;
  });
  Object.keys(sum).forEach(function (k) { out[k] = { avg: Math.round(sum[k].t / sum[k].n * 10) / 10, n: sum[k].n }; });
  cache.put("rtg:all", JSON.stringify(out), 600);
  return out;
}  // owner sahaja (termasuk PIN)

function findRow_(sh, no) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = sh.getRange(2, 2, n, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === no) return i + 2;
  return 0;
}

/** App Rekod Pesanan (perlu PIN) */
// Semak PIN: pulangkan { who } atau { err: json }
function auth_(props, pin, dev, app) {
  const kunci = terkunci_(dev);
  if (kunci) return { err: json({ ok: false, error: kunci }) };
  pin = String(pin || "");
  // Login kali pertama: PIN pertama (6+ nombor) menjadi PIN Owner
  if (app !== "rider" && !props.getProperty("ownerPin") && !Object.keys(PINS).length && /^\d{6,}$/.test(pin)) props.setProperty("ownerPin", pin);
  // App GSB RIDER semak PIN rider sahaja; app Rekod Pesanan semak PIN owner & staf sahaja
  const all = {};
  if (app === "rider") riders_(props).forEach(function (r) { all[r.pin] = { name: r.name, role: "rider" }; });
  else {
    Object.assign(all, PINS);
    staff_(props).forEach(function (s) { all[s.pin] = { name: s.name, role: "staff" }; });
    if (props.getProperty("ownerPin")) all[props.getProperty("ownerPin")] = { name: "Owner", role: "owner" };
  }
  if (!pin || !Object.prototype.hasOwnProperty.call(all, pin)) {
    salahPin_(dev);
    return { err: json({ ok: false, error: "PIN salah" }) };
  }
  return { who: all[pin] };
}

function doGet(e) {
  const p = e.parameter || {};
  const props = PropertiesService.getScriptProperties();
  const a = auth_(props, p.pin, p.dev, p.app);
  if (a.err) return a.err;
  const who = a.who, owner = who.role === "owner";
  // App GSB RIDER hanya untuk PIN rider; PIN rider tak boleh buka app Rekod Pesanan
  if (p.app === "rider") return who.role === "rider" ? rider_(p, who, props) : json({ ok: false, error: "Ini bukan PIN rider" });
  if (who.role === "rider") return json({ ok: false, error: "Ini PIN rider. Guna app GSB RIDER." });
  // Kerja berat (segerak Pelanggan POS, padam gambar lama) jalan dalam permintaan "latar" yang app hantar SELEPAS pesanan
  // dipaparkan, supaya app buka laju. Pengaman: jika app lama (tiada "latar") tak jalan 30 minit, jalan di sini macam dulu.
  if (p.action === "latar") {
    pelangganAuto_(props, PELANGGAN_MS);
    if (owner) padamGambarAuto_(props);
    return json({ ok: true });
  }
  if (!p.action) pelangganAuto_(props, 3 * PELANGGAN_MS);
  const copPlus = owner || STAF_COP.some(function (n) { return String(n).trim().toLowerCase() === String(who.name).trim().toLowerCase(); });
  const since = copSince_(props);
  const lock = LockService.getScriptLock();

  // ----- Kiraan link TikTok (owner) -----
  if (p.action === "lawatan") {
    if (!owner) return json({ ok: false, error: "Owner sahaja" });
    return json({ ok: true, hari: lawatan_(PropertiesService.getScriptProperties(), Number(p.hari) || 30) });
  }

  // ----- Notifikasi order baru (owner & staf) -----
  if (p.action === "apush") {
    const ak = "apush:" + String(who.name).toLowerCase();
    if (p.off === "1") { props.deleteProperty(ak); return json({ ok: true, push: false }); }
    const url = String(p.url || "");
    if (!pushOk_(url)) return json({ ok: false, error: "Alamat notifikasi tak sah" });
    props.setProperty(ak, url);
    return json({ ok: true, push: true });
  }

  // ----- PIN & staf (owner) -----
  if (p.action === "setpin") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const np = String(p.newpin || "");
    if (!/^\d{6,}$/.test(np)) return json({ ok: false, error: "PIN mesti 6 nombor atau lebih" });
    if (p.target !== "owner") return json({ ok: false, error: "Sasaran tidak sah" });
    if (staff_(props).some(function (s) { return s.pin === np; }) || riders_(props).some(function (r) { return r.pin === np; })) return json({ ok: false, error: "PIN ini sudah digunakan staf / rider" });
    props.setProperty("ownerPin", np);
    return json({ ok: true });
  }
  if (p.action === "addstaff") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const name = clean_(p.name, 20), np = String(p.newpin || "");
    if (!name) return json({ ok: false, error: "Nama staf kosong" });
    if (!/^\d{6,}$/.test(np)) return json({ ok: false, error: "PIN mesti 6 nombor atau lebih" });
    const list = staff_(props);
    if (pinDipakai_(props, np, "staff")) return json({ ok: false, error: "PIN ini sudah digunakan. Pilih PIN lain." });
    if (name.toLowerCase() === "owner" || list.some(function (s) { return s.name.toLowerCase() === name.toLowerCase(); })) return json({ ok: false, error: "Nama ini sudah ada. Guna nama lain." });
    list.push({ name: name, pin: np });
    saveStaff_(props, list);
    return json({ ok: true, staff: names_(props), staffPin: staffPins_(props) });
  }
  if (p.action === "delstaff") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    if (p.name === "Staf" && props.getProperty("staffPin")) props.deleteProperty("staffPin");
    else saveStaff_(props, staff_(props).filter(function (s) { return s.name !== p.name; }));
    return json({ ok: true, staff: names_(props), staffPin: staffPins_(props) });
  }

  // ----- Rider & penghantaran (owner) -----
  if (p.action === "addrider") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const name = clean_(p.name, 20), np = String(p.newpin || "");
    if (!name) return json({ ok: false, error: "Nama rider kosong" });
    if (!/^\d{6,}$/.test(np)) return json({ ok: false, error: "PIN mesti 6 nombor atau lebih" });
    const list = riders_(props);
    if (pinDipakai_(props, np, "rider")) return json({ ok: false, error: "PIN ini sudah digunakan. Pilih PIN lain." });
    if (list.some(function (r) { return r.name.toLowerCase() === name.toLowerCase(); })) return json({ ok: false, error: "Nama ini sudah ada. Guna nama lain." });
    list.push({ name: name, pin: np, motor: "", plat: "" });
    props.setProperty("riderList", JSON.stringify(list));
    return json({ ok: true, riders: riderList_(props) });
  }
  if (p.action === "delrider") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    props.setProperty("riderList", JSON.stringify(riders_(props).filter(function (r) { return r.name !== p.name; })));
    props.deleteProperty("rfoto:" + String(p.name || "").toLowerCase());
    return json({ ok: true, riders: riderList_(props) });
  }
  if (p.action === "riderpeta") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    return json({ ok: true, riders: riderPeta_(props, sheet_()) });
  }
  if (p.action === "ridertrip") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const T = riderTrip_(props, sheet_(), Number(p.from), Number(p.to)), hr = hariTempoh_(p.from, p.to), d1 = hr[0], d2 = hr[1], B = bayaranRider_(props, d1, d2);
    T.rider.forEach(function (r) {
      const k = r.name.toLowerCase(), b = riderBank_(props, r.name);
      r.bank = b.bank; r.akaun = b.akaun;
      r.dibayar = Math.round(B.filter(function (x) { return x.r === k; }).reduce(function (a, x) { return a + Number(x.rm); }, 0) * 100) / 100;
    });
    T.sehari = d1 === d2; T.tarikh = d1;
    return json(Object.assign({ ok: true }, T));
  }
  if (p.action === "riderbayar") {          // owner tanda "Dah bayar" rider untuk satu hari (atau batal)
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const k = String(p.name || "").toLowerCase(), d = String(p.tarikh || ""), rm = Math.round(Number(p.rm) * 100) / 100;
    if (!riders_(props).some(function (r) { return r.name.toLowerCase() === k; })) return json({ ok: false, error: "Rider tak dijumpai" });
    if (!/^20\d\d-\d\d-\d\d$/.test(d)) return json({ ok: false, error: "Tarikh tak sah" });
    lock.waitLock(20000);
    try {
      const ym = d.slice(0, 7);
      let B = bayaranBulan_(props, ym);
      if (p.undo === "1") B = B.filter(function (x) { return !(x.r === k && x.d === d); });
      else {
        if (!(rm > 0 && rm <= 9999)) return json({ ok: false, error: "Jumlah tak sah" });
        B.push({ r: k, d: d, rm: rm, t: Date.now() });
      }
      props.setProperty("rbayar:" + ym, JSON.stringify(B));
    } finally { lock.releaseLock(); }
    return json({ ok: true });
  }
  if (p.action === "setpromo") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    let list;
    try { list = JSON.parse(String(p.promo || "")); } catch (err) { return json({ ok: false, error: "Promo tidak sah" }); }
    const out = checkPromo_(list);
    if (typeof out === "string") return json({ ok: false, error: out });
    props.setProperty("promo", JSON.stringify(out));
    return json({ ok: true, promo: out });
  }
  if (p.action === "setbankkedai") {        // akaun bank kedai di laman bayaran customer ("" semua = guna asal)
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    if (p.reset === "1") { props.deleteProperty("bankKedai"); return json({ ok: true, bankKedai: null }); }
    const bank = clean_(p.bank, 40), nama = clean_(p.nama, 60), akaun = String(p.akaun || "").replace(/[^\d]/g, "");
    if (!bank) return json({ ok: false, error: "Isi nama bank" });
    if (akaun.length < 6 || akaun.length > 20) return json({ ok: false, error: "No. akaun tak sah (6 hingga 20 nombor)" });
    const v = { bank: bank, nama: nama, akaun: akaun };
    props.setProperty("bankKedai", JSON.stringify(v));
    return json({ ok: true, bankKedai: v });
  }
  if (p.action === "setharga") {            // owner ubah caj hantar customer & bayaran rider setiap trip
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const c = Math.round(Number(p.caj) * 100) / 100, b = Math.round(Number(p.bayar) * 100) / 100;
    if (!(p.caj !== "" && c >= 0 && c <= 50)) return json({ ok: false, error: "Caj hantar mesti RM0 hingga RM50" });
    if (!(p.bayar !== "" && b >= 0 && b <= 50)) return json({ ok: false, error: "Bayaran rider mesti RM0 hingga RM50" });
    props.setProperty("cajHantar", String(c)); props.setProperty("bayarTrip", String(b));
    return json({ ok: true, caj: caj_(props), bayarTrip: bayarTrip_(props) });
  }
  if (p.action === "sethantar") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    props.setProperty("hantar", p.on === "1" ? "1" : "0");
    return json({ ok: true, hantar: hantarOn_(props), riderOnline: riderOnline_(props) });
  }

  // ----- Kedai & menu -----
  if (p.action === "setopen") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    props.setProperty("closed", p.open === "1" ? "0" : "1");
    const j = jadual_(props);
    if (j && (j.on || j.cuti.length)) props.setProperty("override", JSON.stringify({ open: p.open === "1", until: sempadan_(j, Date.now()) }));
    return json({ ok: true, open: open_(props), jadual: j });
  }
  if (p.action === "setmaps") {      // link lokasi gerai ("" = sorok butang)
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const v = String(p.maps || "").trim(), u = mapsUrl_(v);
    if (v && !u) return json({ ok: false, error: "Link tak sah. Guna link dari Google Maps (Kongsi → Salin pautan)." });
    if (u) props.setProperty("maps", u); else props.deleteProperty("maps");
    return json({ ok: true, maps: u });
  }
  if (p.action === "setwa") {        // nombor WhatsApp order ("" = guna nombor asal)
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const v = String(p.wa || "").trim(), w = waNo_(v);
    if (v && !w) return json({ ok: false, error: "No. telefon tidak sah. Contoh: 011-3519 9411" });
    if (w) props.setProperty("wa", w); else props.deleteProperty("wa");
    return json({ ok: true, wa: w });
  }
  if (p.action === "setnotis") {     // pengumuman di laman order ("" = padam)
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const t = clean_(p.notis, 200);
    if (t) props.setProperty("notis", t); else props.deleteProperty("notis");
    return json({ ok: true, notis: t });
  }
  if (p.action === "setjadual") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    if (minit_(p.buka) < 0 || minit_(p.tutup) < 0) return json({ ok: false, error: "Waktu tidak sah" });
    props.setProperty("jadual", JSON.stringify({ on: p.on === "1", buka: p.buka, tutup: p.tutup, cuti: cutiList_(p.cuti) }));
    props.deleteProperty("override");
    return json({ ok: true, open: open_(props), jadual: jadual_(props), cuti: cutiHariIni_(jadual_(props), Date.now()) });
  }
  if (p.action === "setmenu") {
    if (!owner) return json({ ok: false, error: "Hanya owner boleh ubah menu" });
    let list;
    try { list = JSON.parse(String(p.menu || "")); } catch (err) { return json({ ok: false, error: "Menu tidak sah" }); }
    if (Array.isArray(list)) list.forEach(function (m) { if (m && m.habisPOS) m.habis = false; });   // Habis dari POS tak disimpan sebagai Habis online
    const out = checkMenu_(list);
    if (typeof out === "string") return json({ ok: false, error: out });
    props.setProperty("menu", JSON.stringify(out));
    return json({ ok: true, menu: menuStok_(props) });
  }
  if (p.action === "sethabis") {     // owner & staf boleh tanda menu habis
    lock.waitLock(20000);
    try {
      const menu = menu_();
      const m = menu.filter(function (x) { return x.id === p.id; })[0];
      if (!m) return json({ ok: false, error: "Menu tak dijumpai" });
      m.habis = p.habis === "1";
      props.setProperty("menu", JSON.stringify(menu));
      let posErr = "";
      try { const pt = posOn_(props) && posPeta_(props); if (pt && pt.menu[m.id]) posSetStok_(props, [pt.menu[m.id]], m.habis ? "out" : "ok"); }
      catch (err) { posErr = "Status dalam POS tak dapat ditukar: " + String(err).slice(0, 120); }
      return json({ ok: true, menu: menuStok_(props), posErr: posErr });
    } finally { lock.releaseLock(); }
  }
  if (p.action === "setstok") {      // owner & staf isi stok ayam hari ini ("" = tiada had)
    lock.waitLock(20000);
    try {
      const v = String(p.n == null ? "" : p.n).trim(), n = Number(v);
      if (v !== "" && !(n >= 0 && n <= 9999 && n % 1 === 0)) return json({ ok: false, error: "Stok mesti nombor 0 hingga 9999" });
      if (v === "") props.deleteProperty("stok");
      else props.setProperty("stok", JSON.stringify({ hari: hariStok_(Date.now()), n: n }));
      stokPOSbaru_();
      return json({ ok: true, menu: menuStok_(props), ayam: ayam_(props) });
    } finally { lock.releaseLock(); }
  }
  const sh = sheet_();

  if (p.action === "img") {
    // Hantar gambar bukti (hanya fail dalam folder bukti)
    try {
      const f = DriveApp.getFileById(String(p.id));
      const parents = f.getParents();
      let inFolder = false;
      while (parents.hasNext()) if (parents.next().getName() === FOLDER_NAME) inFolder = true;
      if (!inFolder) return json({ ok: false, error: "Tiada akses" });
      const b = f.getBlob();
      return json({ ok: true, type: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) });
    } catch (err) {
      return json({ ok: false, error: "Gambar tak dijumpai" });
    }
  }

  if (p.action === "delete") {
    if (!owner) return json({ ok: false, error: "Hanya owner boleh padam" });
    lock.waitLock(20000);
    try {
      const row = findRow_(sh, p.no);
      if (!row) return tiadaOrder_(p.no);
      const fileId = sh.getRange(row, 9).getValue();
      if (fileId) { try { DriveApp.getFileById(fileId).setTrashed(true); } catch (err) {} }  // ke Trash Drive (boleh dipulihkan 30 hari)
      sh.deleteRow(row);
      return json({ ok: true });
    } finally { lock.releaseLock(); }
  }

  if (p.action === "status") {
    const allowed = ["Baru", "Siap", "Diambil", "Batal"];
    if (allowed.indexOf(p.status) < 0) return json({ ok: false, error: "Status tidak sah" });
    lock.waitLock(20000);
    try {
      const row = findRow_(sh, p.no);
      if (!row) return tiadaOrder_(p.no);
      const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      const offline = isOffline_(r[5]);
      // Staf hanya boleh sahkan / tolak permintaan cop yang customer hantar sendiri di gerai
      if (!owner && !(offline && r[7] === "Baru" && (p.status === "Diambil" || p.status === "Batal")))
        return json({ ok: false, error: "Staf hanya boleh sahkan cop yang customer minta" });
      sh.getRange(row, 8).setValue(p.status);
      if (p.status === "Siap" && isHantar_(r) && !r[16] && !r[21]) pushRider_(props, r[1]);
      if (offline && p.status === "Diambil" && r[7] !== "Diambil") sh.getRange(row, 12, 1, 2).setValues([[who.name, new Date()]]);
      // Selaraskan dengan GSB POS (jika order ini dah ada dalam POS)
      let posErr = "";
      if (r[14] && posOn_(props)) {
        const iso = new Date().toISOString();
        const upd = p.status === "Batal" ? { status: "cancelled" }
                  : !r[16] ? null
                  : p.status === "Siap" ? { status: "ready", ready_at: iso }
                  : p.status === "Diambil" ? { status: "completed", completed_at: iso }
                  : { status: "new" };
        try { if (upd) posUpdate_(String(r[14]), upd); } catch (err) { posErr = "Status dalam POS tak dapat dikemas kini: " + err.message; }
      }
      return json({ ok: true, posErr: posErr });
    } finally { lock.releaseLock(); }
  }

  // Owner sahkan bayaran order online: hantar ke Dapur GSB POS
  if (p.action === "bayaranok") {
    if (!owner) return json({ ok: false, error: "Hanya owner boleh sahkan bayaran" });
    if (!posOn_(props)) return json({ ok: false, error: "Kunci POS belum dipasang dalam Apps Script" });
    lock.waitLock(20000);
    try {
      const row = findRow_(sh, p.no);
      if (!row) return tiadaOrder_(p.no);
      const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      if (isOffline_(r[5]) || r[7] === "Batal") return json({ ok: false, error: "Order ini tak boleh dihantar ke Dapur" });
      const id = posInsert_(props, sh, row, r);
      posUpdate_(id, { status: "new", payment_status: "paid", paid_at: new Date().toISOString() });
      const ok = who.name + " · " + Utilities.formatDate(new Date(), "Asia/Kuala_Lumpur", "d/M h:mm a");
      sh.getRange(row, 17).setValue(ok);
      if (isHantar_(r) && !r[21]) pushRider_(props, r[1]);       // bunyikan telefon rider: order Hantar baru
      return json({ ok: true, posNo: sh.getRange(row, 16).getValue(), posOk: ok });
    } catch (err) {
      return json({ ok: false, error: String(err.message || err) });
    } finally { lock.releaseLock(); }
  }

  // Owner terima / batalkan cop order online (selepas semak bayaran)
  if (p.action === "terimacop") {
    if (!copPlus || (p.undo === "1" && !owner)) return json({ ok: false, error: "Hanya owner boleh terima cop order online" });
    lock.waitLock(20000);
    try {
      const row = findRow_(sh, p.no);
      if (!row) return tiadaOrder_(p.no);
      const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      if (isOffline_(r[5])) return json({ ok: false, error: "Ini cop di gerai: guna butang Sahkan cop" });
      if (p.undo === "1") { sh.getRange(row, 12, 1, 2).setValues([["", ""]]); return json({ ok: true, sah: "" }); }
      if (r[7] === "Batal") return json({ ok: false, error: "Pesanan ini dibatalkan" });
      if (!r[11] || ditolak_(r[11])) sh.getRange(row, 12, 1, 2).setValues([[who.name, new Date()]]);
      return json({ ok: true, sah: who.name });
    } finally { lock.releaseLock(); }
  }

  // Owner / staf khas tolak cop order online (cop sahaja; order, status & bayaran tak berubah). Boleh diterima semula kemudian.
  if (p.action === "tolakcop") {
    if (!copPlus) return json({ ok: false, error: "Hanya owner boleh tolak cop order online" });
    lock.waitLock(20000);
    try {
      const row = findRow_(sh, p.no);
      if (!row) return tiadaOrder_(p.no);
      const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      if (isOffline_(r[5])) return json({ ok: false, error: "Ini cop di gerai: guna butang Tolak pada kad itu" });
      if (r[11] && !ditolak_(r[11])) return json({ ok: false, error: "Cop order ini dah diterima oleh " + r[11] });
      const val = ditolak_(r[11]) ? String(r[11]) : TOLAK_COP + who.name;
      if (!ditolak_(r[11])) sh.getRange(row, 12, 1, 2).setValues([[val, new Date()]]);
      return json({ ok: true, sah: val });
    } finally { lock.releaseLock(); }
  }

  // Owner tambah cop terus (tanpa permintaan customer)
  if (p.action === "addcop") {
    if (!copPlus) return json({ ok: false, error: "Hanya owner boleh tambah cop terus" });
    const nama = clean_(p.nama, 60);
    const telefon = String(p.telefon || "").replace(/[^\d+]/g, "").slice(0, 15);
    if (!nama) return json({ ok: false, error: "Nama kosong" });
    if (!/^\+?\d{9,13}$/.test(telefon)) return json({ ok: false, error: "No. telefon tidak sah" });
    const bil = Math.floor(Number(p.bil || 1));
    if (!(bil >= 1 && bil <= 24)) return json({ ok: false, error: "Bilangan cop 1 hingga 24" });
    lock.waitLock(20000);
    try {
      const no = nextNo_(props), now = new Date();
      sh.appendRow([now, no, nama, bil + " cop terus oleh " + who.name, 0, OFFLINE + " · cop terus oleh " + who.name, "", "Diambil", "",
                    JSON.stringify([{ name: "Cop terus", qty: bil, price: 0, main: true }]), "'" + telefon, who.name, now, ""]);
      return json({ ok: true, no: no });
    } finally { lock.releaseLock(); }
  }

  // Tanda hadiah 12 cop dah diberi (owner & staf). Owner boleh batalkan.
  if (p.action === "hadiah") {
    lock.waitLock(20000);
    try {
      const f = cariOrder_(String(p.no || ""));      // order lama yang dah diarkib pun boleh
      if (!f) return json({ ok: false, error: "Pesanan tak dijumpai" });
      const hs = f.sh, row = f.row;
      // Order dalam arkib yang penuhkan kad terakhir customer: kemas kini baki supaya kad customer sama
      const bakiHadiah = function (val) {
        if (!f.arkib) return;
        const r = hs.getRange(row, 1, 1, 11).getValues()[0], key = phoneKey_(r[10]), B = JSON.parse(JSON.stringify(baki_()));
        if (key && B[key] && B[key].hn === String(r[1])) { B[key].h = val; tulisBaki_(B); }
      };
      if (p.undo === "1") {
        if (!owner) return json({ ok: false, error: "Hanya owner" });
        hs.getRange(row, 14).setValue("");
        bakiHadiah("");
        return json({ ok: true, hadiah: "" });
      }
      const cur = hs.getRange(row, 14).getValue();
      if (cur) return json({ ok: true, hadiah: String(cur) });
      const val = who.name + " · " + Utilities.formatDate(new Date(), "Asia/Kuala_Lumpur", "dd/MM/yyyy HH:mm");
      hs.getRange(row, 14).setValue(val);
      bakiHadiah(val);
      return json({ ok: true, hadiah: val });
    } finally { lock.releaseLock(); }
  }

  const base = { ok: true, user: who.name, role: who.role, prices: prices_(), menu: menuStok_(props), ayam: ayam_(props),
                 open: open_(props), jadual: jadual_(props), cuti: cutiHariIni_(jadual_(props), Date.now()), notis: props.getProperty("notis") || "", wa: props.getProperty("wa") || "", maps: props.getProperty("maps") || "", v: 2, tolakCop: true, luputHari: LUPUT_HARI };
  if (owner && Number(props.getProperty("padamGambarT") || 0) < Date.now() - 2 * 86400000) padamGambarAuto_(props);   // pengaman: biasanya jalan dalam "latar"
  if (owner) { base.staff = names_(props); base.staffPin = staffPins_(props); base.riders = riderList_(props); base.promo = promos_(props); }
  base.hantar = hantarOn_(props); base.caj = caj_(props); base.bayarTrip = bayarTrip_(props); base.bankKedai = bankKedai_(props); base.riderOnline = riderOnline_(props);
  base.copPlus = copPlus;
  try { base.vapid = vapid_(props).pub; } catch (err) {}
  base.apush = !!props.getProperty("apush:" + String(who.name).toLowerCase());
  base.pos = posOn_(props);
  // Cop setiap order (ikut urutan masa, ikut no. telefon): copN = cop order ini, copEnd = jumlah cop selepas order ini
  // Biasa: baris "Pesanan" sahaja, mula dari baki arkib (laju). Laporan tempoh yang sampai ke bulan diarkib: baca arkib juga.
  const T = arkibT_(props), lama = p.action === "report" && T && !(Number(p.from) > T);
  let rows = barisPesanan_(sh, T);
  if (lama) rows = barisArkib_(0, Number(p.to)).concat(rows);
  const n = rows.length;
  if (n < 1) return json(Object.assign(base, { orders: [] }));
  const K = kiraCop_(rows, since, lama ? null : baki_());
  const copEnd = K.copEnd, copN = K.copN, kira = K.kira, hangus = K.hangus;
  const t = function (v) { return v instanceof Date ? v.toISOString() : String(v || ""); };
  const toObj = function (r, i) {
    let items = [];
    try { items = r[9] ? JSON.parse(r[9]) : []; } catch (err) {}
    return { masa: t(r[0]), no: r[1], nama: r[2], pesanan: r[3], jumlah: r[4], nota: r[5], bukti: r[6], status: r[7], imgId: r[8],
             items: items, telefon: String(r[10] || ""), sah: String(r[11] || ""), sahAt: t(r[12]), hadiah: String(r[13] || ""),
             copN: copN[i], copEnd: copEnd[i], kira: kira[i], hangus: hangus[i],
             posId: String(r[14] || ""), posNo: String(r[15] || ""), posOk: String(r[16] || ""),
             cara: String(r[17] || ""), alamat: String(r[18] || ""), lok: String(r[19] || ""), rider: String(r[20] || ""), rs: String(r[21] || ""),
             fotoPickup: fotoId_(r[23]), fotoHantar: fotoId_(r[24]), fotoDipadam: r[23] === GAMBAR_DIPADAM || r[24] === GAMBAR_DIPADAM, rating: r[25] || "",
             masaPickup: t(r[27]), masaHantar: t(r[28]),
             lambat: isHantar_(r) && r[21] && r[21] !== "selesai" && r[7] !== "Batal" ? lambat_(r[1]) : null };
  };

  // Laporan jualan (owner sahaja): semua pesanan antara from..to (milisaat)
  if (p.action === "report") {
    if (!owner) return json({ ok: false, error: "Hanya owner boleh lihat jualan" });
    const from = Number(p.from), to = Number(p.to);
    const out = [];
    rows.forEach(function (r, i) {
      const tm = time_(r[0]);
      if (tm >= from && tm < to) out.push(toObj(r, i));
    });
    return json(Object.assign(base, { orders: out.reverse() }));
  }

  const start = Math.max(0, n - 200);   // 200 pesanan terkini
  const recent = [];
  for (let i = n - 1; i >= start; i--) recent.push(toObj(rows[i], i));
  // Status Dapur POS untuk order online 2 hari terakhir
  const dari = Date.now() - 2 * 86400000;
  const ps = posStatuses_(recent.filter(function (o) { return o.posId && Date.parse(o.masa) >= dari; }).map(function (o) { return o.posId; }));
  recent.forEach(function (o) { if (ps[o.posId]) o.posSt = ps[o.posId]; });
  return json(Object.assign(base, { orders: recent }));
}
