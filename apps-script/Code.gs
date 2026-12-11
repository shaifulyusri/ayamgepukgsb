/**
 * Backend pesanan Ayam Gepuk GSB (Google Apps Script)
 * - Terima pesanan + bukti pembayaran dari laman order
 * - Simpan gambar dalam Google Drive, rekod dalam Google Sheet ini
 * - Bekalkan data untuk app "Rekod Pesanan GSB" (perlu PIN)
 *
 * PIN: tak perlu ubah kod. Login kali pertama dalam app Rekod Pesanan
 * menjadikan PIN itu PIN Owner. Owner boleh tetapkan PIN Staf dalam app.
 * (Pilihan) PIN tambahan boleh ditulis terus di bawah.
 */
const PINS = {
  // "222222": { name: "Owner kedua", role: "owner" },
};
const MAX_FAILS = 10;          // salah PIN berapa kali sebelum dikunci
const LOCK_MINUTES = 10;
const FOLDER_NAME = "Bukti Pembayaran GSB";
const SHEET_NAME = "Pesanan";
const MAX_IMAGE_CHARS = 3000000;          // ~2 MB gambar

// Harga disemak semula di sini supaya jumlah tak boleh diubah oleh pelanggan
const PRICES = {
  "Set A Ayam Gepuk": 10,
  "Set B Ayam Gepuk": 12,
  "Set Nasi Ayam Penyet": 10,
  "Sambal": 2,
  "Nasi": 2,
};
const MAIN_SETS = ["Set A Ayam Gepuk", "Set B Ayam Gepuk", "Set Nasi Ayam Penyet"];
const HEADERS = ["Masa", "No. Pesanan", "Nama", "Pesanan", "Jumlah (RM)", "Nota", "Bukti Pembayaran", "Status", "ID Gambar", "Item", "Telefon"];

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
  return sh;
}

function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

function clean_(s, max) {
  return String(s || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
}

/** Pelanggan hantar pesanan */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const closed = PropertiesService.getScriptProperties().getProperty("closed") === "1";
    if (d.action === "shop") return json({ ok: true, open: !closed });
    if (closed) return json({ ok: false, closed: true, error: "Kedai tutup" });
    const nama = clean_(d.nama, 60);
    const nota = clean_(d.nota, 300);
    const telefon = String(d.telefon || "").replace(/[^\d+]/g, "").slice(0, 15);
    if (!nama) return json({ ok: false, error: "Nama kosong" });
    if (!/^\+?\d{9,13}$/.test(telefon)) return json({ ok: false, error: "No. telefon tidak sah" });

    // Semak item & kira semula jumlah
    let total = 0, lines = [], items = [], hasMain = false;
    (d.items || []).forEach(function (it) {
      const name = String(it.name), q = Math.floor(Number(it.qty));
      if (!(name in PRICES) || !(q > 0 && q <= 99)) return;
      if (MAIN_SETS.indexOf(name) >= 0) hasMain = true;
      total += PRICES[name] * q;
      lines.push(q + " x " + name);
      items.push({ name: name, qty: q, price: PRICES[name] });
    });
    if (!lines.length) return json({ ok: false, error: "Tiada menu" });
    if (!hasMain) return json({ ok: false, error: "Add-on mesti bersama set utama" });

    // Simpan gambar bukti
    const img = String(d.image || "");
    const m = img.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    if (!m || img.length > MAX_IMAGE_CHARS) return json({ ok: false, error: "Gambar bukti tidak sah" });

    const sh = sheet_();
    const props = PropertiesService.getScriptProperties();
    const seq = Number(props.getProperty("seq") || 0) + 1;   // nombor tak berulang walaupun ada pesanan dipadam
    props.setProperty("seq", String(seq));
    const no = "GSB-" + Utilities.formatDate(new Date(), "Asia/Kuala_Lumpur", "ddMM") + "-" + String(seq).padStart(4, "0");
    const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), "image/" + m[1], no + "." + (m[1] === "jpeg" ? "jpg" : m[1]));
    const file = folder_().createFile(blob);
    // Fail kekal PERIBADI: hanya pemilik akaun Google dan app (dengan PIN) boleh lihat
    const url = "https://drive.google.com/file/d/" + file.getId() + "/view";

    sh.appendRow([new Date(), no, nama, lines.join("\n"), total, nota, url, "Baru", file.getId(), JSON.stringify(items), "'" + telefon]);
    return json({ ok: true, no: no, total: total, url: url });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/** App Rekod Pesanan: senarai & kemas kini status (perlu PIN) */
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
  if (props.getProperty("ownerPin")) all[props.getProperty("ownerPin")] = { name: "Owner", role: "owner" };
  if (props.getProperty("staffPin")) all[props.getProperty("staffPin")] = { name: "Staf", role: "staff" };
  if (!Object.prototype.hasOwnProperty.call(all, pin)) {
    cache.put("fails", String(fails + 1), LOCK_MINUTES * 60);
    return json({ ok: false, error: "PIN salah" });
  }
  const who = all[pin];

  if (p.action === "setpin") {
    if (who.role !== "owner") return json({ ok: false, error: "Hanya owner" });
    const np = String(p.newpin || "");
    if (!/^\d{6,}$/.test(np)) return json({ ok: false, error: "PIN mesti 6 nombor atau lebih" });
    if (p.target === "staff") { if (np === props.getProperty("ownerPin")) return json({ ok: false, error: "PIN staf mesti berbeza dari PIN owner" }); props.setProperty("staffPin", np); }
    else if (p.target === "owner") { props.setProperty("ownerPin", np); }
    else return json({ ok: false, error: "Sasaran tidak sah" });
    return json({ ok: true });
  }
  if (p.action === "setopen") {
    if (who.role !== "owner") return json({ ok: false, error: "Hanya owner" });
    props.setProperty("closed", p.open === "1" ? "0" : "1");
    return json({ ok: true, open: p.open === "1" });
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
    if (who.role !== "owner") return json({ ok: false, error: "Hanya owner boleh padam" });
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const ids = sh.getRange(2, 2, Math.max(sh.getLastRow() - 1, 1), 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        if (ids[i][0] === p.no) {
          const fileId = sh.getRange(i + 2, 9).getValue();
          if (fileId) { try { DriveApp.getFileById(fileId).setTrashed(true); } catch (err) {} }  // ke Trash Drive (boleh dipulihkan 30 hari)
          sh.deleteRow(i + 2);
          return json({ ok: true });
        }
      }
      return json({ ok: false, error: "Pesanan tak dijumpai" });
    } finally { lock.releaseLock(); }
  }

  if (p.action === "status") {
    if (who.role !== "owner") return json({ ok: false, error: "Hanya owner boleh tukar status" });
    const allowed = ["Baru", "Siap", "Diambil", "Batal"];
    if (allowed.indexOf(p.status) < 0) return json({ ok: false, error: "Status tidak sah" });
    const ids = sh.getRange(2, 2, Math.max(sh.getLastRow() - 1, 1), 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (ids[i][0] === p.no) { sh.getRange(i + 2, 8).setValue(p.status); return json({ ok: true }); }
    }
    return json({ ok: false, error: "Pesanan tak dijumpai" });
  }

  const base = { ok: true, user: who.name, role: who.role, prices: PRICES, open: props.getProperty("closed") !== "1" };
  const n = sh.getLastRow() - 1;
  if (n < 1) return json(Object.assign(base, { orders: [] }));
  const toObj = function (r) {
    let items = [];
    try { items = r[9] ? JSON.parse(r[9]) : []; } catch (err) {}
    return { masa: r[0] instanceof Date ? r[0].toISOString() : String(r[0]), no: r[1], nama: r[2],
             pesanan: r[3], jumlah: r[4], nota: r[5], bukti: r[6], status: r[7], imgId: r[8], items: items, telefon: String(r[10] || "") };
  };

  // Laporan jualan (owner sahaja): semua pesanan antara from..to (milisaat)
  if (p.action === "report") {
    if (who.role !== "owner") return json({ ok: false, error: "Hanya owner boleh lihat jualan" });
    const from = Number(p.from), to = Number(p.to);
    const rows = sh.getRange(2, 1, n, HEADERS.length).getValues();
    const orders = rows.filter(function (r) {
      const t = r[0] instanceof Date ? r[0].getTime() : new Date(r[0]).getTime();
      return t >= from && t < to;
    }).map(toObj).reverse();
    return json(Object.assign(base, { orders: orders }));
  }

  const start = Math.max(2, sh.getLastRow() - 199);   // 200 pesanan terkini
  const rows = sh.getRange(start, 1, sh.getLastRow() - start + 1, HEADERS.length).getValues();
  return json(Object.assign(base, { orders: rows.map(toObj).reverse() }));
}
