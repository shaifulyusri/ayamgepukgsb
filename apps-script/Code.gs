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
const MAX_FAILS = 10;          // salah PIN berapa kali sebelum dikunci
const LOCK_MINUTES = 10;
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
                 "Cop Disahkan Oleh", "Masa Cop Disahkan", "Hadiah Diberi", "ID POS", "No. POS", "Bayaran OK Oleh"];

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
  const ins = pos_("post", "orders", {
    branch_id: b.id, source: "online", status: "pending_payment", payment_status: "unpaid", payment_method: posCara_(r[5]),
    subtotal: Number(r[4]) || 0, discount: 0, total: Number(r[4]) || 0,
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

// ----- Banner laman order (owner tukar dari app) -----
function isOwnerPin_(props, pin) {
  pin = String(pin || "");
  if (!pin) return false;
  if (pin === props.getProperty("ownerPin")) return true;
  return !!(PINS[pin] && PINS[pin].role === "owner");
}
function bannerPost_(d, props) {
  const cache = CacheService.getScriptCache(), fails = Number(cache.get("fails") || 0);
  if (fails >= MAX_FAILS) return json({ ok: false, error: "Terlalu banyak cubaan. Cuba lagi selepas " + LOCK_MINUTES + " minit." });
  if (!isOwnerPin_(props, d.pin)) { cache.put("fails", String(fails + 1), LOCK_MINUTES * 60); return json({ ok: false, error: "Hanya owner" }); }
  const old = props.getProperty("bannerId");
  if (d.reset) {
    props.deleteProperty("bannerId"); props.deleteProperty("bannerVer");
  } else {
    const img = String(d.image || ""), m = img.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    if (!m || img.length > MAX_IMAGE_CHARS) return json({ ok: false, error: "Gambar banner tidak sah" });
    const file = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), "image/" + m[1], "banner-laman-order." + (m[1] === "jpeg" ? "jpg" : m[1])));
    props.setProperty("bannerId", file.getId()); props.setProperty("bannerVer", String(Date.now()));
  }
  if (old) try { DriveApp.getFileById(old).setTrashed(true); } catch (err) {}
  return json({ ok: true, bannerVer: props.getProperty("bannerVer") || "" });
}
function bannerGet_(props) {
  const id = props.getProperty("bannerId");
  if (!id) return json({ ok: true, img: "" });
  try {
    const b = DriveApp.getFileById(id).getBlob();
    return json({ ok: true, img: "data:" + b.getContentType() + ";base64," + Utilities.base64Encode(b.getBytes()), bannerVer: props.getProperty("bannerVer") || "" });
  } catch (err) { return json({ ok: true, img: "" }); }
}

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
function ayam_(props) {                     // { stok, baki } atau null jika tiada had
  const s = stok_(props);
  return s == null ? null : { stok: s, baki: Math.max(0, s - terjual_()) };
}
function menuStok_(props) {                 // menu + baki ayam pada setiap set utama
  const menu = menu_(), a = ayam_(props);
  if (a) menu.forEach(function (m) { if (m.main) { m.stok = a.stok; m.baki = a.baki; } });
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
function counts_(r, since) {
  if (r[7] === "Batal") return false;
  if (isOffline_(r[5])) return r[7] === "Diambil";
  return !!r[11] || time_(r[0]) < since;
}

/** Laman order / laman cop */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties();
    const since = copSince_(props);
    const closed = !open_(props);
    const menu = menuStok_(props);
    if (d.action === "shop") return json({ ok: true, open: !closed, menu: menu, jadual: jadual_(props), cuti: cutiHariIni_(jadual_(props), Date.now()),
                                           notis: props.getProperty("notis") || "", wa: props.getProperty("wa") || "", maps: props.getProperty("maps") || "", bannerVer: props.getProperty("bannerVer") || "" });
    if (d.action === "banner") return bannerGet_(props);
    if (d.action === "setbanner") return bannerPost_(d, props);

    // Customer semak kad GSB Club sendiri (hanya bilangan cop, tiada maklumat lain)
    if (d.action === "kad") {
      const key = phoneKey_(d.telefon);
      if (!key) return json({ ok: false, error: "No. telefon tidak sah" });
      const sh = sheet_(), n = sh.getLastRow() - 1;
      const mains = mains_();
      let cop = 0, hadiah = false, tunggu = 0, last = 0;
      const order = [], posId = {}, dari = Date.now() - 24 * 3600000;    // status order 24 jam terakhir (tanpa nama / butiran)
      if (n > 0) sh.getRange(2, 1, n, HEADERS.length).getValues().forEach(function (r) {
        if (phoneKey_(r[10]) !== key) return;
        if (!isOffline_(r[5]) && time_(r[0]) >= dari) { order.push({ no: r[1], status: r[7], masa: time_(r[0]) }); if (r[14]) posId[r[1]] = String(r[14]); }
        const c = copsOf_(r, mains);
        if (counts_(r, since)) {
          const tm = time_(r[0]);
          cop = luput_(cop, last, tm);
          if (Math.floor((cop + c) / 12) > Math.floor(cop / 12)) hadiah = !!r[13];   // order ini penuhkan kad
          cop += c; last = tm;
        } else if (r[7] !== "Batal" && (!isOffline_(r[5]) || r[7] === "Baru")) tunggu += c;
      });
      const now = Date.now(), hangus = cop - luput_(cop, last, now);
      cop -= hangus;
      const ps = posStatuses_(Object.keys(posId).map(function (k) { return posId[k]; }));
      order.forEach(function (o) { if (posId[o.no] && ps[posId[o.no]]) o.pos = ps[posId[o.no]]; });
      return json({ ok: true, cop: cop, hadiah: hadiah, tunggu: tunggu, luput: cop % 12 && last ? last + LUPUT_MS : 0, hangus: hangus,
                    order: order.reverse().slice(0, 5) });
    }

    if (closed) return json({ ok: false, closed: true, error: "Kedai tutup" });
    const nama = clean_(d.nama, 60);
    const nota = clean_(d.nota, 300);
    const offline = isOffline_(nota);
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
    sh.appendRow([new Date(), no, nama, lines.join("\n"), total, nota, url, "Baru", fileId, JSON.stringify(items), "'" + telefon, "", "", ""]);
    // Salinan ke GSB POS (Menunggu bayaran). Jika gagal, order tetap berjaya; owner boleh cuba lagi dengan "Bayaran OK".
    if (!offline && posOn_(props)) {
      try { const row = sh.getLastRow(); posInsert_(props, sh, row, sh.getRange(row, 1, 1, HEADERS.length).getValues()[0]); }
      catch (err) { console.error("POS: " + err); }
    }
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

function findRow_(sh, no) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = sh.getRange(2, 2, n, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === no) return i + 2;
  return 0;
}

/** App Rekod Pesanan (perlu PIN) */
function doGet(e) {
  const p = e.parameter || {};
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get("fails") || 0);
  if (fails >= MAX_FAILS) return json({ ok: false, error: "Terlalu banyak cubaan. Cuba lagi selepas " + LOCK_MINUTES + " minit." });
  const props = PropertiesService.getScriptProperties();
  const pin = String(p.pin || "");
  // Login kali pertama: PIN pertama (6+ nombor) menjadi PIN Owner
  if (!props.getProperty("ownerPin") && !Object.keys(PINS).length && /^\d{6,}$/.test(pin)) props.setProperty("ownerPin", pin);
  const all = Object.assign({}, PINS);
  staff_(props).forEach(function (s) { all[s.pin] = { name: s.name, role: "staff" }; });
  if (props.getProperty("ownerPin")) all[props.getProperty("ownerPin")] = { name: "Owner", role: "owner" };
  if (!pin || !Object.prototype.hasOwnProperty.call(all, pin)) {
    cache.put("fails", String(fails + 1), LOCK_MINUTES * 60);
    return json({ ok: false, error: "PIN salah" });
  }
  const who = all[pin], owner = who.role === "owner";
  const copPlus = owner || STAF_COP.some(function (n) { return String(n).trim().toLowerCase() === String(who.name).trim().toLowerCase(); });
  const since = copSince_(props);
  const lock = LockService.getScriptLock();

  // ----- PIN & staf (owner) -----
  if (p.action === "setpin") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const np = String(p.newpin || "");
    if (!/^\d{6,}$/.test(np)) return json({ ok: false, error: "PIN mesti 6 nombor atau lebih" });
    if (p.target !== "owner") return json({ ok: false, error: "Sasaran tidak sah" });
    if (staff_(props).some(function (s) { return s.pin === np; })) return json({ ok: false, error: "PIN ini sudah digunakan staf" });
    props.setProperty("ownerPin", np);
    return json({ ok: true });
  }
  if (p.action === "addstaff") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    const name = clean_(p.name, 20), np = String(p.newpin || "");
    if (!name) return json({ ok: false, error: "Nama staf kosong" });
    if (!/^\d{6,}$/.test(np)) return json({ ok: false, error: "PIN mesti 6 nombor atau lebih" });
    const list = staff_(props);
    if (np === props.getProperty("ownerPin") || list.some(function (s) { return s.pin === np; })) return json({ ok: false, error: "PIN ini sudah digunakan. Pilih PIN lain." });
    if (name.toLowerCase() === "owner" || list.some(function (s) { return s.name.toLowerCase() === name.toLowerCase(); })) return json({ ok: false, error: "Nama ini sudah ada. Guna nama lain." });
    list.push({ name: name, pin: np });
    saveStaff_(props, list);
    return json({ ok: true, staff: names_(props) });
  }
  if (p.action === "delstaff") {
    if (!owner) return json({ ok: false, error: "Hanya owner" });
    if (p.name === "Staf" && props.getProperty("staffPin")) props.deleteProperty("staffPin");
    else saveStaff_(props, staff_(props).filter(function (s) { return s.name !== p.name; }));
    return json({ ok: true, staff: names_(props) });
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
      return json({ ok: true, menu: menuStok_(props) });
    } finally { lock.releaseLock(); }
  }
  if (p.action === "setstok") {      // owner & staf isi stok ayam hari ini ("" = tiada had)
    lock.waitLock(20000);
    try {
      const v = String(p.n == null ? "" : p.n).trim(), n = Number(v);
      if (v !== "" && !(n >= 0 && n <= 9999 && n % 1 === 0)) return json({ ok: false, error: "Stok mesti nombor 0 hingga 9999" });
      if (v === "") props.deleteProperty("stok");
      else props.setProperty("stok", JSON.stringify({ hari: hariStok_(Date.now()), n: n }));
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
      if (!row) return json({ ok: false, error: "Pesanan tak dijumpai" });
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
      if (!row) return json({ ok: false, error: "Pesanan tak dijumpai" });
      const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      const offline = isOffline_(r[5]);
      // Staf hanya boleh sahkan / tolak permintaan cop yang customer hantar sendiri di gerai
      if (!owner && !(offline && r[7] === "Baru" && (p.status === "Diambil" || p.status === "Batal")))
        return json({ ok: false, error: "Staf hanya boleh sahkan cop yang customer minta" });
      sh.getRange(row, 8).setValue(p.status);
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
      if (!row) return json({ ok: false, error: "Pesanan tak dijumpai" });
      const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      if (isOffline_(r[5]) || r[7] === "Batal") return json({ ok: false, error: "Order ini tak boleh dihantar ke Dapur" });
      const id = posInsert_(props, sh, row, r);
      posUpdate_(id, { status: "new", payment_status: "paid", paid_at: new Date().toISOString() });
      const ok = who.name + " · " + Utilities.formatDate(new Date(), "Asia/Kuala_Lumpur", "d/M h:mm a");
      sh.getRange(row, 17).setValue(ok);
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
      if (!row) return json({ ok: false, error: "Pesanan tak dijumpai" });
      const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      if (isOffline_(r[5])) return json({ ok: false, error: "Ini cop di gerai: guna butang Sahkan cop" });
      if (p.undo === "1") { sh.getRange(row, 12, 1, 2).setValues([["", ""]]); return json({ ok: true, sah: "" }); }
      if (r[7] === "Batal") return json({ ok: false, error: "Pesanan ini dibatalkan" });
      if (!r[11]) sh.getRange(row, 12, 1, 2).setValues([[who.name, new Date()]]);
      return json({ ok: true, sah: who.name });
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
      const row = findRow_(sh, p.no);
      if (!row) return json({ ok: false, error: "Pesanan tak dijumpai" });
      if (p.undo === "1") {
        if (!owner) return json({ ok: false, error: "Hanya owner" });
        sh.getRange(row, 14).setValue("");
        return json({ ok: true, hadiah: "" });
      }
      const cur = sh.getRange(row, 14).getValue();
      if (cur) return json({ ok: true, hadiah: String(cur) });
      const val = who.name + " · " + Utilities.formatDate(new Date(), "Asia/Kuala_Lumpur", "dd/MM/yyyy HH:mm");
      sh.getRange(row, 14).setValue(val);
      return json({ ok: true, hadiah: val });
    } finally { lock.releaseLock(); }
  }

  const base = { ok: true, user: who.name, role: who.role, prices: prices_(), menu: menuStok_(props), ayam: ayam_(props),
                 open: open_(props), jadual: jadual_(props), cuti: cutiHariIni_(jadual_(props), Date.now()), notis: props.getProperty("notis") || "", wa: props.getProperty("wa") || "", maps: props.getProperty("maps") || "", v: 2, luputHari: LUPUT_HARI };
  if (owner) base.staff = names_(props);
  base.copPlus = copPlus;
  base.pos = posOn_(props);
  const n = sh.getLastRow() - 1;
  if (n < 1) return json(Object.assign(base, { orders: [] }));

  // Cop setiap order (ikut urutan masa, ikut no. telefon): copN = cop order ini, copEnd = jumlah cop selepas order ini
  const rows = sh.getRange(2, 1, n, HEADERS.length).getValues();
  const mains = mains_(), seen = {}, copEnd = [], copN = [], kira = [], hangus = [];
  rows.forEach(function (r, i) {
    const key = phoneKey_(r[10]);
    copN[i] = key ? copsOf_(r, mains) : 0;
    kira[i] = !!key && counts_(r, since);
    const st = key ? (seen[key] || { c: 0, t: 0 }) : { c: 0, t: 0 }, tm = time_(r[0]);
    const c = luput_(st.c, st.t, tm);
    hangus[i] = st.c - c;                   // cop luput sebelum order ini
    copEnd[i] = c + copN[i];                // jumlah cop jika order ini dikira
    if (kira[i]) seen[key] = { c: copEnd[i], t: tm };
  });
  const t = function (v) { return v instanceof Date ? v.toISOString() : String(v || ""); };
  const toObj = function (r, i) {
    let items = [];
    try { items = r[9] ? JSON.parse(r[9]) : []; } catch (err) {}
    return { masa: t(r[0]), no: r[1], nama: r[2], pesanan: r[3], jumlah: r[4], nota: r[5], bukti: r[6], status: r[7], imgId: r[8],
             items: items, telefon: String(r[10] || ""), sah: String(r[11] || ""), sahAt: t(r[12]), hadiah: String(r[13] || ""),
             copN: copN[i], copEnd: copEnd[i], kira: kira[i], hangus: hangus[i],
             posId: String(r[14] || ""), posNo: String(r[15] || ""), posOk: String(r[16] || "") };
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
