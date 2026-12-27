// ===== Fail tambahan "Kunci" (27 Dis 2026) =====
// Tampal sebagai fail Script BARU bernama "Kunci" dalam projek Apps Script. Code.gs dan Zon TIDAK diubah.
// Fungsi di sini menggantikan json, clean_, jejak_ dan jejakFoto_ dalam Code.gs (cara yang sama dengan fail Zon).
// Kod rahsia setiap order diberi kepada telefon yang buat order sahaja. Tahu no. telefon orang lain tak cukup untuk
// lihat lokasi rumah, lokasi rider atau gambar bukti hantar (status order masih boleh disemak dengan no. telefon).
const VERSI_KUNCI_ = "18.13";              // disemak oleh kunci.html selepas Deploy
function kodOrder_(no, buat) {               // buat = true hanya masa order dihantar (dalam lock)
  const props = PropertiesService.getScriptProperties();
  let k = props.getProperty("kunciOrder");
  if (!k) { if (!buat) return ""; k = Utilities.getUuid() + Utilities.getUuid(); props.setProperty("kunciOrder", k); }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(String(no), k)).slice(0, 24);
}
function kodBetul_(d, no) { const k = kodOrder_(no); return !!k && String(d.kod || "") === k; }
function json(obj) {
  if (obj && obj.ok) {
    if (obj.no && obj.total !== undefined && obj.url !== undefined) obj.kod = kodOrder_(obj.no, true);     // jawapan order baru
    else if (obj.menu && obj.bannerVer !== undefined && obj.open !== undefined && !obj.orders) obj.sv = VERSI_KUNCI_;
  }
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
// Teks yang bermula dengan = atau + tak boleh jadi formula dalam Google Sheet
function clean_(t, max) {
  return String(t || "").replace(/[\u0000-\u001f]/g, " ").trim().replace(/^[=+\s]+/, "").slice(0, max);
}
function jejak_(d) {
  const props = PropertiesService.getScriptProperties();
  const key = phoneKey_(d.telefon), sh = sheet_(), row = findRow_(sh, String(d.no || ""));
  if (!key || !row) return json({ ok: false, error: "Order tak dijumpai" });
  const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  if (phoneKey_(r[10]) !== key) return json({ ok: false, error: "Order tak dijumpai" });
  const out = { ok: true, no: r[1], status: r[7], bayar: !!r[16], hantar: isHantar_(r), rs: String(r[21] || "") };
  const sah = kodBetul_(d, r[1]);              // telefon yang buat order ini
  if (sah) out.lok = String(r[19] || ""); else out.tanpaKod = true;
  if (r[14]) { const ps = posStatusCache_([String(r[14])]); if (ps[String(r[14])]) out.pos = ps[String(r[14])]; }
  if (r[20]) out.rider = riderInfo_(props, r[20]);
  if (r[25]) out.rating = r[25];
  if (sah && out.rs === "selesai" && fotoId_(r[24])) { out.fotoHantar = true; if (r[28]) out.masaHantar = new Date(time_(r[28])).toISOString(); }
  if (out.rs && out.rs !== "selesai") out.lambat = lambat_(r[1]);
  if (out.rs === "pickup" || out.rs === "hantar") {
    const rk = String(r[20]).toLowerCase();
    if (sah) try { out.loc = JSON.parse(CacheService.getScriptCache().get("rp:" + rk) || "null"); } catch (err) {}
    if (out.rs === "pickup") {                // rider sedang hantar order lain dulu?
      const n = sh.getLastRow() - 1, m = Math.min(n, 300);
      out.lain = sh.getRange(n - m + 2, 1, m, HEADERS.length).getValues().some(function (x) {
        return isHantar_(x) && x[1] !== r[1] && x[7] !== "Batal" && String(x[20] || "").toLowerCase() === rk && x[21] === "hantar";
      });
    }
  }
  return json(out);
}
function jejakFoto_(d) {
  const key = phoneKey_(d.telefon), sh = sheet_(), row = findRow_(sh, String(d.no || ""));
  if (!key || !row) return json({ ok: false, error: "Order tak dijumpai" });
  const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  if (phoneKey_(r[10]) !== key || !kodBetul_(d, r[1]) || r[21] !== "selesai" || !fotoId_(r[24])) return json({ ok: false, error: "Tiada gambar" });
  const cache = CacheService.getScriptCache(), ck = "jf:" + r[1], c = cache.get(ck);
  if (c) return json({ ok: true, img: c });
  const b = DriveApp.getFileById(String(r[24])).getBlob(), img = "data:" + b.getContentType() + ";base64," + Utilities.base64Encode(b.getBytes());
  if (img.length < 95000) cache.put(ck, img, 21600);
  return json({ ok: true, img: img });
}
