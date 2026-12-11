// Kad GSB Club untuk customer: 1 set = 1 cop, 12 cop = 1 set PERCUMA
const GSB_TIERS = {ahli:{nama:"AHLI", c:"k2"}, silver:{nama:"SILVER", c:"k4"}, gold:{nama:"GOLD", c:"k3"}, black:{nama:"BLACK", c:"k1"}};
const gsbTier = kad => kad >= 6 ? "black" : kad >= 4 ? "gold" : kad >= 2 ? "silver" : "ahli";
function gsbEsc(s){ return String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function gsbKad(cop, nama, hadiah, luput, hangus){
  cop = Math.max(0, Number(cop) || 0);
  let kad = cop ? Math.floor((cop - 1) / 12) + 1 : 1, cur = cop ? ((cop - 1) % 12) + 1 : 0;
  if(cur === 12 && hadiah){ kad++; cur = 0; }          // hadiah dah dituntut: mula kad baru
  const T = GSB_TIERS[gsbTier(kad)];
  const tick = '<svg viewBox="0 0 24 24"><path d="M4.5 12.5l5 5L19.5 6.5"/></svg>';
  let cops = ""; for(let i = 1; i <= 12; i++) cops += i === 12 && cur < 12 ? '<div class="cop gift">🎁</div>' : `<div class="cop ${i <= cur ? "on" : ""}">${i <= cur ? tick : ""}</div>`;
  return `<div class="kad ${T.c}">
    <div class="hd"><img src="img/logo-clear.png" alt=""><div class="t"><b>GSB CLUB</b><small>Kad ke-${kad}</small></div><span class="tier">${T.nama}</span></div>
    <div class="cops">${cops}</div>
    <div class="ft"><div>Ahli<b>${gsbEsc(nama || "Anda")}</b></div><div class="hadiah">🎁 12 COP = 1 SET PERCUMA<small>Set A · Set B · Nasi Ayam Penyet</small></div><div class="r">Cop<b>${cur} / 12</b></div></div>
  </div>
  <p class="kadmsg">${cur === 12 ? "🎉 Kad penuh! Anda dapat <b>1 SET PERCUMA</b>. Beritahu staf pilihan anda." : `Lagi <b>${12 - cur} set</b> untuk 1 SET PERCUMA.`}
  ${luput && cur > 0 && cur < 12 ? `<br>⏰ Cop luput pada <b>${new Date(luput).toLocaleDateString("ms-MY", {day:"numeric", month:"short", year:"numeric"})}</b> jika tiada pembelian.` : ""}
  ${hangus ? `<br>⌛ ${hangus} cop lama dah luput (tiada pembelian 3 bulan).` : ""}
  ${kad > 1 || cur > 0 ? `<br><small>Tahap: <b>${T.nama}</b> · Ahli → Silver (kad ke-2) → Gold (kad ke-4) → Black (kad ke-6)</small>` : ""}</p>`;
}
// Semak kad di server (Apps Script baru). Pulangkan null jika belum tersedia.
async function gsbSemak(telefon){
  if(typeof API_URL === "undefined" || !API_URL) return null;
  const r = await fetch(API_URL, {method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, body: JSON.stringify({action:"kad", telefon})});
  const o = await r.json();
  return o && o.ok && typeof o.cop === "number" ? o : (o && o.error === "No. telefon tidak sah" ? {bad: true} : null);
}
