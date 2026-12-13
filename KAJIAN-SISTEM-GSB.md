# Kajian Sistem GSB (Gerai Singgoh Betor), A hingga Z

Dikaji pada **13 Dis 2026** (dibaca sahaja, tiada kod diubah).
Tujuan: rekod semua ciri yang **dah ada**, supaya cadangan baru tak berulang.

**Sumber yang dibaca:**
- Repo GitHub `shaifulyusri/ayamgepukgsb`
  - branch `claude/laman-order` (sama dengan `claude/staf-tab-cop`): versi **LIVE** laman order, app Rekod Pesanan, laman cop dan Apps Script
  - branch `claude/gsb-rider`: penghantaran, app GSB Rider dan kod promo (**BELUM LIVE**)
  - branch `main` cuma ada README kosong
- `RANCANGAN.md` dan `CLAUDE.md` dalam repo
- `apps-script/Code.gs` (backend Google Apps Script)
- `/mnt/project-files/pos/gsb-pos-v21.zip` (GSB POS, satu fail `index.html`, ~4,600 baris)

> **Cara guna dokumen ini sebelum beri cadangan:** cari kata kunci dalam bahagian 12 (Indeks cepat).
> Kalau ciri itu ada, jangan cadang lagi. Semak juga bahagian 10 (Owner tak mahu) dan bahagian 11 (Belum diputuskan).

---

## 1. Gambaran besar

Ada **dua sistem berasingan** yang disambungkan:

| Sistem | Untuk apa | Teknologi | Di mana |
|---|---|---|---|
| **Sistem Order Online** | Laman order customer, app Rekod Pesanan (owner/staf), GSB Club (cop), app GSB Rider | HTML di GitHub Pages + Google Apps Script + Google Sheet + Google Drive | `shaifulyusri.github.io/ayamgepukgsb` |
| **GSB POS** | Jualan kaunter, Dapur, laporan, staf, stok, belanja, duit kaunter | Satu fail HTML di Netlify (site "Moonlight Dust") + Supabase (Postgres) | Netlify, Supabase projek `arevqjwhcskviffzaqxt` ("GSB POS SYSTEM") |

**Sambungan antara dua sistem:** Apps Script hantar salinan order online ke Supabase POS (jadual `orders` + `order_items`) dengan `source = online`. Bila owner tekan "Bayaran OK", order masuk Dapur POS. Status POS dibaca balik untuk customer.

**Pautan penting:**
- Laman order (customer): `https://shaifulyusri.github.io/ayamgepukgsb/`
- App Rekod Pesanan (owner & staf, PIN): `.../admin.html`
- Laman cop di gerai (GSB Club): `.../chop.html`
- App GSB Rider (belum live): `.../rider/`
- Panduan kemas kini Apps Script: `.../kemaskini.html`
- Panduan pasang kali pertama: `.../salin-kod.html`
- Contoh reka bentuk kad/cop: `contoh-kad.html`, `contoh-kad-club.html`, `contoh-cop.html`, `contoh-tahap.html`
- Apps Script Web App URL: dalam `config.js` (`API_URL`)

**Cawangan POS untuk order online:** "GSB Ayam Gepuk" (`POS_BRANCH`, boleh tukar dengan Script Property `posBranch`).

---

## 2. Peranan & PIN

### 2a. Sistem Order Online (Apps Script)

| Peranan | Cara dapat | Boleh buat |
|---|---|---|
| **Owner** | PIN pertama (6+ nombor) yang ditaip di app Rekod Pesanan jadi PIN Owner. Boleh tukar (🔑 / Club → Tukar PIN owner). Juga boleh tambah owner lain dalam `PINS` dalam Code.gs | Semua |
| **Staf** | Owner tambah nama + PIN (Club → Staf). PIN lama `staffPin` dikekalkan sebagai "Staf" | Lihat pesanan; sahkan/tolak cop di gerai; tanda hadiah diberi; tanda menu Habis; isi stok ayam |
| **Staf khas cop ("Tab")** | Nama dalam `STAF_COP` dalam Code.gs (sekarang `["Tab"]`) | Macam staf + nampak tab Club, **Terima cop** order online, **Tambah cop terus**. Tak boleh batal cop, urus staf, Excel ahli atau Jualan |
| **Rider** (belum live) | Owner tambah nama + PIN (tab 🛵 Rider) | Hanya app GSB Rider. PIN rider ditolak di app Rekod Pesanan |
| **Customer** | Tiada akaun. Dikenali ikut **no. telefon** | Order, semak kad & status order |

Keselamatan PIN:
- Salah PIN **10 kali** → dikunci **10 minit** (kiraan dikongsi semua orang, bukan setiap peranti).
- PIN tak boleh berulang antara owner, staf dan rider.
- Tindakan berbahaya (Batal order, Padam order, Buang staf/rider) minta **PIN owner sekali lagi** + amaran.
- Peraturan projek: jangan minta owner hantar PIN dalam chat.

### 2b. GSB POS (Supabase)

| Peranan | Cara masuk | Boleh buat |
|---|---|---|
| **Owner** | Emel + kata laluan (boleh jemput owner lain melalui link jemputan, owner tetapkan kata laluan sendiri) | Semua cawangan, laporan, menu, staf, kelulusan, sandaran |
| **Kaunter** (`cashier`) | Link jemputan WhatsApp, tiada kata laluan. Setiap link daftar 1 peranti | Jualan, Hari Ini, belanja sendiri, cadang item, minta diskaun/ubah order/stok |
| **Kaunter + Dapur** | Tanda kedua-dua peranan | Macam Kaunter + tab Dapur |
| **Dapur sahaja** (`kitchen`) | Jemputan | Paparan Dapur sahaja |
| **Akses semua cawangan** | Pilihan "Kedua-dua cawangan" | Boleh tukar cawangan |

- Staf dikunci di luar **Waktu Operasi** (boleh masuk 15 minit sebelum buka untuk isi modal). Owner tak pernah dikunci. Skrin kunci ada **game lompat** kecil.
- Owner boleh "Keluarkan semua peranti" staf, atau buat jemputan untuk peranti baru.

---

## 3. Laman Order customer (`index.html`) — LIVE

**Paparan atas:**
- Logo, nama "Ayam Gepuk GSB", tagline.
- **Pengumuman** (📢🔥) bila owner tulis dalam app.
- Kotak **Kedai TUTUP** (atau "📅 Hari ini CUTI") dengan waktu order dan hari cuti mingguan. Butang Hantar jadi "Kedai tutup".
- **Banner** (owner boleh tukar dari app; disimpan dalam telefon customer ikut versi).
- Butang hitam-emas berkilau **"👑 GSB Club & semak order saya"** (buka/tutup).

**GSB Club & semak order (dalam laman order):**
- Peraturan: 1 set = 1 cop, 12 cop = 1 set percuma, add-on tak dikira.
- Taip no. telefon → nampak:
  - **Status order 24 jam terakhir** (maks 5). Label ikut POS jika ada: ⏳ Menunggu semakan bayaran → 💳 Bayaran diterima → 🍳 Sedang dibuat → ✅ Siap, boleh ambil → 👍 Selesai / ✖ Dibatalkan. Tanpa POS: Sedang disediakan / Siap / Dah diambil / Dibatalkan.
  - **Kad GSB Club** ikut tahap (Ahli → Silver kad ke-2 → Gold kad ke-4 → Black kad ke-6), cop tanda betul, 🎁 di petak ke-12.
  - Tarikh cop luput, cop yang dah hangus, cop yang sedang menunggu pengesahan.
- No. telefon diisi sendiri dari telefon customer (localStorage).

**Menu:**
- Set utama + Add On (add-on mesti bersama set utama).
- Menu & harga datang dari app owner. Label **HABIS** dan butang + dikunci bila habis.
- **Stok ayam harian**: "🍗 Tinggal X set lagi hari ini". Tak boleh tambah lebih dari baki.
- **🔁 Order sama macam last time** (ingat dalam telefon customer), isi ikut baki stok.

**Maklumat pesanan:**
- Nama, No. Telefon (WhatsApp). Diingat dalam telefon.
- **⏰ Masa ambil:** Secepat mungkin / Pilih masa (jam, minit 15-minit, AM/PM; lalai sejam dari sekarang, utamakan PM).
- 🛍️ Ambil sendiri di gerai + butang **📍 Lokasi gerai (Google Maps)** (bila owner isi link).
- Nota (pilihan).

**Cara bayaran:**
- **📱 DuitNow QR** (gambar QR + muat turun QR) atau **🏦 Bank Transfer** (CIMB, SINGGOH BETOR SINI ENTERPRISE, 8603921286, butang 📋 Salin). Maklumat bank ditulis terus dalam kod.
- **Muat naik bukti bayaran** (wajib). Gambar dikecilkan automatik (1280px, JPEG 70%).

**Hantar:**
- Kotak yang belum diisi **menyala merah** + mesej + toast senarai yang belum diisi.
- Skrin **"✅ Semak pesanan anda"** (Ubah / Betul, Hantar).
- Order + bukti disimpan ke Sheet/Drive, kemudian **WhatsApp kedai terus terbuka** dengan mesej penuh: No. Pesanan, item, jumlah, nama, telefon, cara, bayaran, masa ambil, nota, link bukti, **link lokasi gerai**.
- Jika simpan gagal: mesej WhatsApp dibuka dan bukti dimuat turun untuk dilampirkan.
- Server semak semula: kedai buka, menu wujud, habis, stok ayam, add-on, harga dikira semula ikut menu semasa.
- Nombor WhatsApp kedai (lalai 011-3519 9411) boleh ditukar owner dari app.

---

## 4. App Rekod Pesanan / "Pesanan GSB" (`admin.html`) — LIVE

PWA (boleh **📲 Pasang App**), service worker cache (`gsb-admin-v36`), sentiasa ambil versi terbaru.

**Atas skrin:** logo tenang (kilauan halus setiap 7 saat), nama pengguna, 🔑 PIN (owner), **💡 skrin sentiasa menyala** (Wake Lock), ↻ muat semula, Keluar.
**Saiz paparan:** A− / Asal / A+ (huruf sahaja, 85%–140%, muat skrin telefon).
Muat semula automatik setiap **20 saat**, dan bila app dibuka semula.

**Butang kedai (atas):**
- **Suis Kedai BUKA / TUTUP** (owner tekan; staf nampak status). Tunjuk "Auto tutup/buka jam …" dan "Hari ini cuti".
- **⚙️ Tetapan kedai** (owner) kumpul:
  - **Waktu buka & tutup automatik** (pilih jam, AM/PM; boleh lepas tengah malam) + **hari cuti mingguan** (tekan Isnin–Ahad). Butang manual menang sampai waktu jadual seterusnya.
  - 🏷️ Kod promo (belum live, lihat bahagian 7)
  - **Pengumuman** laman order (maks 200 huruf; kosongkan untuk buang)
  - **🖼️ Tukar banner** laman order (gambar landscape, boleh guna banner asal semula)
  - **Nombor WhatsApp order**
  - **Lokasi gerai** (link Google Maps; staf tak nampak)

**Nav bawah:** 🧾 Pesanan · 📊 Jualan (owner) · 👑 Club (owner + staf khas, ada lencana kiraan) · 🛵 Rider (owner, belum live) · 🍗 Menu

### 4a. Tab 🧾 Pesanan
- Statistik: Pesanan hari ini, **Jualan hari ini** (owner), Belum siap (Baru) **atau** 🍗 Ayam tinggal X/Y.
- **🔍 Cari** nama / telefon / no. order.
- **Pilih tarikh** (‹ 📅 ›) + ringkasan "X order · Jualan RM".
- Tab penapis: Aktif · Baru · Siap · Diambil · Semua.
- Kad pesanan: no. pendek, status, masa, nama + telefon, label (Hantar, Dapur POS, cop), item, nota, alamat (hantar), **gambar bukti kecil**, jumlah, butang.
- **🔔 Bunyi + getar + kotak "Order baru!"** bila ada order baru.
- Butang owner: **🍳 Bayaran OK, hantar ke Dapur** · 👑 Terima cop (+N) · ✔ Siap · ✔ Dah diambil · ↺ Tanda baru · Batal · 🎁 Hadiah dah diberi.
- Butang staf: 🎁 Hadiah dah diberi (+ 👑 Terima cop untuk staf khas). Cop di gerai: **✔ Sahkan cop (+N)** / ✖ Tolak.
- **Butiran pesanan** (tekan kad): gambar bukti besar, kad GSB Club order itu (cop ditambah, naik tahap, hadiah), siapa sahkan cop + masa, siapa beri hadiah, **💬 WhatsApp pelanggan**, **⬇ Gambar / ⬇ PDF bukti**, **🗑 Padam** (gambar ke Trash Drive), ↺ Batal cop, ↺ Batal tanda hadiah. Klik kanan disekat untuk staf.
- **WhatsApp pelanggan** (dibuka, owner tekan hantar sendiri): mesej "Pesanan SIAP" + status kad Club, naik tahap, tahniah set percuma.
- Batal/Siap/Diambil turut dikemas kini dalam POS (jika order dah masuk POS).

### 4b. Tab 📊 Jualan (owner)
- Harian / Mingguan / Bulanan, ‹ ›.
- Jumlah jualan, bilangan pesanan, purata, **jualan ikut menu** (unit + RM + bar), senarai resit (batal dicoret).
- Muat turun **PDF**, **Gambar (PNG)**, **Excel** (3 helaian: Ringkasan, Ikut Menu, Senarai Resit).
- Hanya order dalam Sheet (order online + cop), bukan jualan kaunter POS.

### 4c. Tab 👑 Club (GSB Club)
- **➕ Tambah cop terus** (nama, telefon, 1–24 cop) + tawar hantar WhatsApp ke customer.
- **⏳ Perlu tindakan:** permintaan cop di gerai (✔ Sahkan) dan order online (👑 Terima).
- **⏰ Cop hampir luput** (≤14 hari) + butang **💬 Ingatkan** (WhatsApp).
- **👥 Senarai ahli** (semua customer yang ada no. telefon, termasuk cop luput) + carian + **⬇ Excel ahli** (owner; lajur Tahap, Kad ke, Cop, Hadiah layak/diberi/belum tebus, Cop menunggu, Pembelian terakhir, Luput pada, **Status: Aktif / Cop luput / Cop menunggu / Tiada cop**).
- Profil ahli: kad, jumlah cop, hadiah layak, belum tebus, tarikh luput, sejarah order, 💬 WhatsApp ahli, ➕ Tambah cop, 🎁 tanda hadiah.
- **📊 Cop bulan ini ikut siapa sahkan.**
- **📜 Log Cop** (siapa chop siapa, label BARU). Owner dapat **notif + bunyi** bila staf sahkan cop.
- **👥 Staf** (owner): tambah/buang staf (nama + PIN), 🔑 Tukar PIN owner.

### 4d. Tab 🍗 Menu
- **Stok ayam hari ini** (owner & staf): 1 set utama = 1 ayam, dikongsi semua set. 0 = semua set HABIS. Kosong = tiada had. Hari bertukar **6 pagi**.
- **Butang Habis / Ada** setiap menu (owner & staf).
- Owner: ubah nama, penerangan, harga, jenis (**Set · dapat cop** atau **Add-on**), tambah/buang menu, 💾 Simpan (maks 40 menu, mesti ada 1 set utama). Terus berubah di laman order, laman cop dan jualan.

---

## 5. GSB Club (sistem cop) — LIVE

- **1 set utama = 1 cop**, add-on tak dikira. **12 cop = 1 set percuma** (Set A, Set B atau Nasi Ayam Penyet).
- **Tahap ahli** ikut kad ke berapa: Ahli (1) · Silver (2–3) · Gold (4–5) · Black (6+). Warna kad berbeza.
- **Cop online:** masuk sebagai permintaan. Owner/staf khas tekan **Terima cop** selepas semak bayaran.
- **Cop di gerai (`chop.html`)**: customer imbas **poster QR GSB Club** di gerai → isi nama + telefon + bilangan set → "⭐ Minta Cop" → tunjuk skrin kepada staf → staf **Sahkan cop**. Amaran jika minta lagi dalam 10 minit. Laman cop tunjuk kad customer sendiri.
- **Tambah cop terus** oleh owner / staf khas.
- **Luput:** kad yang belum penuh hangus jika **tiada pembelian 90 hari** (kad penuh & tahap kekal).
- **Hadiah dah diberi** direkod (siapa + masa); owner boleh batal.
- Rekod lama sebelum sistem cop dipasang dikira automatik (`copSince`).

---

## 6. Sambungan Order Online → GSB POS — LIVE

- Order online baru → POS sebagai **"Menunggu bayaran"** (`pending_payment`, `unpaid`), nota "🌐 Online GSB-…".
- Owner tekan **🍳 Bayaran OK, hantar ke Dapur** → POS `new` + `paid` → muncul di Dapur **paparan Online** (ada bunyi "New order" sejak V19) dan dikira dalam jualan POS.
- Cara bayar ikut pilihan customer: DuitNow QR → `duitnow_qr`, Bank Transfer → `transfer`.
- Batal → `cancelled`; Siap → `ready`; Diambil → `completed`.
- Menu dipadankan ikut **nama**, kemudian ikut **keterangan set** (cth. "Nasi + Ayam Gepuk + Kobis + Timun").
- Jika POS gagal, order customer tetap berjaya; "Bayaran OK" cuba hantar semula.
- Kunci: `posKey` (secret key Supabase) dalam **Script Properties**. Uji: jalankan **`ujiPOS`** dalam Apps Script (senarai menu yang tak sepadan).
- Rekod Pesanan tunjuk "✅ Dah masuk Dapur POS · no. POS · status Dapur".
- Status Dapur dibaca balik untuk customer (cache 15 saat).

---

## 7. Penghantaran, app GSB Rider & kod promo — **BELUM LIVE** (branch `claude/gsb-rider`)

> Siap dan diuji (51/51 ujian lulus) tetapi belum dipasang. Thread "Bina penghantaran dan app GSB Rider" masih aktif dan sedang menerima permintaan baru (lihat 7e).

### 7a. Laman order (tambahan)
- **🚚 Cara terima order:** 🛍️ Ambil sendiri / 🛵 **Hantar (+RM5)**. Pilihan Hantar **hanya keluar** bila suis Penghantaran owner BUKA **dan** ada ≥1 rider online.
- Kawasan: **Daerah Kuala Terengganu** (+~1.5 km: tepi pantai, Pulau Duyung, Seberang Takir). Kuala Nerus/Gong Badak & Marang disekat. Disemak di telefon dan server.
- **📍 Guna lokasi saya** (GPS) + peta (Leaflet/OpenStreetMap), **seret pin 🏠**, tekan peta untuk letak pin. Mesej "luar kawasan".
- Alamat penuh wajib. Masa ambil jadi "Masa hantar".
- Caj RM5 (`CAJ_HANTAR`, tiada minimum) masuk jumlah dan mesej WhatsApp (dengan link pin Google Maps).
- **Jejak order Hantar** (7 langkah): Terima bayaran → Terima order → Order sedang dibuat → Order dah siap → Rider dah pick up → Rider sedang menghantar → Selesai. Auto kemas kini (5 saat semasa menghantar, 15 saat lain).
- **Kad rider:** gambar, nama, jenis motor, no. plat (**tiada no. telefon rider**). Butang 💬 Hubungi kedai.
- **Peta live lokasi rider** + "dikemas kini X saat lalu".
- "Rider sedang hantar order lain dulu" / "Rider sedang ke kedai untuk ambil order".
- **Rating rider 1–5 bintang** selepas selesai (sekali sahaja).

### 7b. App GSB Rider (`rider/`, ikon latar biru)
- PWA sendiri (service worker `gsb-rider-v1`), login PIN rider.
- **👤 Profil:** gambar (dikecilkan <8 KB), jenis motor, no. plat. Wajib isi kali pertama.
- Ringkasan: Order baru · Order saya (had 5) · Selesai hari ini.
- Tab: 🆕 Baru · 🛵 Saya · ✅ Rekod.
- Auto **30 saat** + **bunyi** order baru. Skrin sentiasa menyala.
- Hanya order yang **bayaran dah disahkan** keluar. Tunjuk sama ada dapur dah siap.
- Butang: **Ambil order** (had 5 serentak) → **Pick up (wajib gambar)** → **Sedang menghantar** → **Selesai (wajib gambar bukti)**. Boleh **lepaskan** order sebelum mula menghantar. Gambar dikecilkan di telefon.
- **Susunan hantar:** paling dekat dulu dari lokasi semasa, kemudian dari rumah itu ke rumah paling dekat seterusnya (susun semula setiap 20 saat). Peta + butang **Waze / Google Maps**.
- **GPS** dihantar setiap 5 saat bila ada order dalam tangan (berhenti bila app ditutup / skrin dikunci).
- Rider "online" = app dibuka dalam 3 minit terakhir.
- Selesai → Rekod Pesanan "Diambil" + POS `completed`.
- **Tab Rekod:** Hari ini / Semalam / Minggu / Bulan: order selesai, pendapatan (trip × RM5), gambar bukti, **muat turun penyata Gambar/PDF** atau **kongsi ke WhatsApp owner**.

### 7c. App Pesanan GSB (owner, tambahan)
- **Suis 🛵 Penghantaran BUKA/TUTUP** (tunjuk bilangan rider online; amaran jika tiada rider).
- Label 🛵 Hantar + status rider pada kad pesanan; butiran: alamat, link pin customer, rider, status, rating, gambar pick up & hantar.
- **Tab 🛵 Rider:** peta live semua rider (warna berbeza, garis ke rumah customer; kemas kini 10 saat), senarai rider online/offline, **order hantar** ikut Hari ini / Semalam / Minggu / Bulan, **trip & bayaran rider** (RM5 setiap trip, `BAYAR_TRIP`) + purata rating, **tambah/buang rider** (nama + PIN), **📤 kongsi link app GSB Rider**.
- Owner bayar rider setiap hari selepas kedai tutup (tab Rider → Hari ini).

### 7d. Kod promo
- Owner: Tetapan kedai → 🏷️ Kod promo. Jenis: **potong RM**, **potong %**, **free hantar**. **Minimum order** (harga makanan, tanpa caj hantar), suis **ON/OFF**, padam, **kiraan dipakai**. Maks 30 kod.
- Customer: kotak "🏷️ Kod Promo" (keluar hanya bila ada kod ON). Server semak semula semasa hantar.
- Promo ditanggung kedai: bayaran rider tetap RM5. Dalam POS: `discount` + `discount_name`.
- **Tiada:** tarikh tamat, had guna setiap customer, had jumlah guna.

### 7e. Permintaan baru (13 Dis 2026, sedang dibina dalam thread Rider, belum ada dalam kod)
- Gambar profil rider mesti ada **muka** (pengesanan muka dalam telefon); pilihan **Upload** atau **Snap** kamera depan dengan rangka muka gaya gambar pasport (merah bila tak tepat, hijau bila muat, auto ambil gambar).
- Butang **"Lambat sikit"** untuk rider (jalan sesak/hujan); customer dan owner nampak mesej lewat.

---

## 8. GSB POS (`gsb-pos-v21.zip`) — v21 siap, **tunggu deploy 16 Dis 2026**

Satu fail web app (PWA, boleh pasang). Dwibahasa **Bahasa Melayu / English**. Disambung ke Supabase dengan **publishable key** sahaja.

**Tab bawah:** Laporan (owner) · Hari Ini · Kaunter · Dapur (jika ada peranan) · Lagi

### 8a. Kaunter (jualan)
- **+ JUALAN BARU**, menu ikut kategori (accordion, gambar item, pilihan/variant + harga tambahan, label Habis / stok / Dikongsi).
- Troli: tambah/kurang, nama pelanggan, **nota untuk dapur**, **nombor meja** atau Bungkus.
- **Nombor panggilan** (1–999; nombor yang sedang digunakan dikelabukan; staf perlu kelulusan untuk tukar). Tiada untuk cawangan yang guna meja / outdoor.
- **Diskaun** (owner terus; staf minta kelulusan owner).
- Cara bayar: **Tunai** (tunai diterima + baki), **QR** (tunjuk QR besar), **QR Malam** (cawangan tertentu, lepas jam 8 malam), **Transfer**, **ShopeePay** (+ FPX, DuitNow QR untuk order online).
- **Tahan order** (simpan, layan pelanggan lain dahulu) → senarai "Order ditahan" → Teruskan / Padam.
- Skrin resit: nombor order, nombor panggilan, **Cetak resit**, **WhatsApp resit** (Teks / Gambar PNG / PDF; nombor disimpan dalam Pangkalan Data Pelanggan), Jualan Baru.
- **Tambah Belanja** (perkara, RM, kategori, nota).
- **Sejarah aktiviti** (log semua tindakan) + carian.

### 8b. Hari Ini
- Bil. resit hari ini, diskaun hari ini, senarai order hari ini (carian resit / no. panggilan / nama / item), pilih tarikh (owner).
- Butang order: **Tanda selesai**, **Ubah bayaran**, **Tukar nombor panggilan**, **Cetak**, **WhatsApp resit**, **Padam**, **Ubah order** (staf minta kelulusan; boleh ubah sekali selepas lulus; label DIUBAH).
- **Belanja saya hari ini** (ubah / padam).

### 8c. Dapur (KDS)
- Pilih paparan: **Billed Orders** (kaunter) · **Table** (ikut meja) · **Online Orders** (tempahan pelanggan) · **All in One**.
- Kad order dengan pemasa masa menunggu, no. panggilan, meja, nota, label DIUBAH.
- Butang **Sedang dibuat** dan **Siap** (boleh undur). "Siap hari ini" (maks 20).
- **Realtime Supabase** + semak semula setiap 20 saat. **Bunyi** order baru / sedang dibuat / siap (boleh tutup), uji bunyi, **putar skrin**, skrin sentiasa hidup.

### 8d. Laporan (owner)
- Harian / Bulanan / Tahunan, ikut **hari jualan** (ikut Waktu Operasi, boleh lepas tengah malam), satu cawangan atau **semua cawangan**.
- **UNTUNG (jualan − belanja)**, jualan, belanja, purata / order, diskaun, ikut cawangan.
- Graf bar, **carta donat**, item paling laku, kategori, cara bayar, **Kaunter vs Online** (v21), Total Receipt Count, diskaun ikut nama, siapa jual.
- Laporan terperinci (drill down hari/bulan).
- **Muat turun Excel / PDF**: jenis **Ringkas** atau **Audit** (setiap order & belanja).

### 8e. Lagi (tetapan)
- **Item & Menu** (owner): kategori (warna label, kongsi semua cawangan), item (gambar, harga, **harga berbeza setiap cawangan**, pilihan/variant, Ada stok, kongsi). Staf: **Cadang Item / Kategori** (perlu kelulusan).
- **Urus Staf** (jemputan WhatsApp, peranan, cawangan, aktif, peranti) + jemput owner.
- **Pangkalan Data Pelanggan**: cari, kali datang, jumlah belanja, paling kerap dipesan, order lepas, **muat turun PDF pelanggan**.
- **Permintaan** (owner lulus / tolak): ubah order, diskaun, status stok, item/kategori baru, tukar nombor panggilan.
- **Diskaun tersimpan**: Peratus, Jumlah tetap (RM), **Automatik setiap RM10** (maks RM200).
- **Stok Barang**: "Mula kira" item, **+ Masuk** stok, **Betulkan** baki (owner), ditolak sendiri setiap jualan, dipulangkan bila batal, direkod dalam aktiviti. **Status stok**: Ada / Habis (jual semula esok) / Belum ada stok (kekal) / Stok habis; staf perlu kelulusan.
- **Duit kaunter**: tarikh hari jualan, **modal kaunter**, **tunai sebenar dalam laci**, jangkaan tunai automatik, **balance / tak balance**, **disahkan terima oleh**. v21: **staf nampak tunai sahaja** (jumlah QR / ShopeePay / Transfer untuk owner sahaja).
- **Waktu Operasi** setiap cawangan (atau tiada had) → kunci staf + hari jualan.
- **Sandaran data**: Sandar sekarang (fail JSON semua order, menu, belanja, diskaun…), **Pulihkan daripada sandaran**, peringatan setiap 2 minggu.
- **Printer resit Bluetooth** (ESC/POS, sambung semula automatik, cetak ujian, kertas **58 / 80 mm**). iPhone guna skrin cetak telefon.
- Bahasa, uji bunyi, skrin sentiasa hidup, **Tukar Cawangan**, log keluar, pasang app.

**Jadual Supabase:** orders, order_items, menu_items, item_variants, categories, branches, branch_hours, dining_tables, customers, discounts, discount_requests, order_edit_requests, stock_requests, menu_requests, call_requests, held_orders, item_stock, stock_qty, expenses, cash_days, activity_log, profiles, staff, owner_invites.

---

## 9. Tetapan & kunci yang disimpan (rujukan teknikal)

**Script Properties (Apps Script):** `ownerPin`, `staffPin` (lama), `staffList`, `riderList`, `rfoto:<nama>`, `menu`, `stok`, `closed`, `jadual`, `override`, `notis`, `wa`, `maps`, `bannerId`, `bannerVer`, `seq` (no. pesanan), `sheetId`, `copSince`, `posKey`, `posBranch`, `posBranchId`, `hantar`, `promo`.

**Pemalar dalam Code.gs (perlu ubah kod + deploy untuk tukar):** `STAF_COP`, `MAX_FAILS`=10, `LOCK_MINUTES`=10, `LUPUT_HARI`=90, `CAJ_HANTAR`=5, `BAYAR_TRIP`=5, `MAX_ORDER_RIDER`=5, `RIDER_ONLINE_S`=180, `KAWASAN`, `POS_BRANCH`.

**Sheet "Pesanan GSB (Rekod)" → helaian "Pesanan", 26 lajur:** Masa, No. Pesanan (GSB-ddMM-0001), Nama, Pesanan, Jumlah, Nota, Bukti Pembayaran, Status (Baru/Siap/Diambil/Batal), ID Gambar, Item (JSON), Telefon, Cop Disahkan Oleh, Masa Cop Disahkan, Hadiah Diberi, ID POS, No. POS, Bayaran OK Oleh, Cara, Alamat, Lokasi Customer, Rider, Status Rider, Masa Rider, Gambar Pick Up, Gambar Hantar, Rating Rider.

**Drive:** folder peribadi "Bukti Pembayaran GSB" (bukti bayaran, banner, gambar rider). Gambar hanya boleh dilihat melalui app (PIN) atau akaun Google owner.

**Deploy Apps Script:** RANCANGAN catat Version 3 (11 Dis) dan Version 5 (staf Tab & senarai ahli). Cara: Deploy → Manage deployments → Edit → New version (URL kekal).

**Bahan cetak dalam folder projek (bukan sistem, untuk rujukan):** poster QR order & poster QR cop (`img/`), banner 104×36 inci, bunting 24×60 inci, A-stand 60×90 cm, poster TikTok (RM10, cawangan baru 14 Dis, order online & cop), mockup gerai kanopi 10×10, contoh gambar menu, contoh GSB Rider.

---

## 10. Had dan perkara yang perlu tahu (known limitations)

1. **Dua menu berasingan:** menu online (app Rekod Pesanan) dan menu POS tak segerak. Tukar harga di satu tempat tak ubah tempat lain. Padanan ke POS ikut nama/keterangan (`ujiPOS` untuk semak).
2. **Dua "Habis" & dua stok berasingan:** butang Habis + stok ayam harian (online) tak sambung dengan status stok / Stok Barang POS. **Stok ayam online hanya tolak order online**, bukan jualan kaunter POS.
3. **Dua pangkalan pelanggan:** GSB Club (Sheet, ikut telefon) dan Pangkalan Data Pelanggan POS (Supabase). Tak bergabung.
4. **Jualan kaunter POS tak dapat cop automatik.** Customer guna laman cop (QR di gerai) dan staf sahkan.
5. **Rekod Pesanan tak ikut status Dapur POS secara automatik** (owner tekan Siap sendiri). Owner tak minta ubah.
6. **Jualan dalam Rekod Pesanan = order online sahaja.** Laporan penuh ada dalam POS.
7. **WhatsApp tak automatik:** semua mesej (siap, cop, ingatkan) buka WhatsApp dan owner tekan hantar sendiri. Tiada WhatsApp API.
8. **Bayaran disemak manual** (bukti gambar). Tiada payment gateway / semakan automatik. Tiada aliran refund.
9. **Maklumat bank & gambar DuitNow QR** ditulis terus dalam kod (`index.html`). Tukar perlu ubah kod.
10. **Kunci PIN dikongsi:** 10 kali salah oleh sesiapa → semua orang terkunci 10 minit.
11. **Prestasi:** skrin utama ambil 200 pesanan terkini; beberapa kiraan (kad, laporan, trip) baca seluruh Sheet. Lama-lama boleh jadi perlahan.
12. **Caj hantar, bayaran rider, kawasan, had order rider** ialah pemalar dalam kod (owner tak boleh tukar dari app).
13. **GPS rider berhenti** bila app ditutup / skrin dikunci (had pelayar web).
14. **Kod promo** tiada tarikh tamat / had guna setiap customer.
15. **iPhone tak boleh guna printer Bluetooth** POS.
16. Laman order cuma satu cawangan POS ("GSB Ayam Gepuk") untuk order online.
17. "Masa ambil" ialah pilihan masa hari ini sahaja (pre-order dibatalkan owner).

---

## 11. Owner tak mahu / belum diputuskan

**Owner tak mahu (jangan cadang):**
- Anggaran masa tunggu.
- Pre-order.

**Belum diputuskan (sambung kemudian):**
- **Gambar menu** di laman order: gambar kecil segi empat sama saiz di sebelah nama set, owner letak dari app (satu ruang gambar setiap menu). Owner risau laman sesak. Langkah seterusnya: gambar contoh dulu (`gambar-menu/pilihan-1-gambar-kecil.png`, `pilihan-2-gambar-besar.png` dah dibuat).
- Deploy branch `claude/gsb-rider` (penghantaran, Rider, promo).
- Deploy GSB POS v21 (dijadual 16 Dis 2026).

---

## 12. Indeks cepat: "Dah ada ke?"

| Ciri | Ada? | Di mana |
|---|---|---|
| Butang Habis setiap menu | ✅ Ada | Rekod Pesanan → Menu (owner & staf); POS status stok |
| Stok harian / kiraan stok | ✅ Ada | Stok ayam harian (online); Stok Barang (POS) |
| Buka/tutup kedai automatik | ✅ Ada | Tetapan kedai → waktu; POS Waktu Operasi |
| Hari cuti | ✅ Ada | Tetapan kedai (hari cuti mingguan) |
| Pengumuman / banner | ✅ Ada | Tetapan kedai |
| Tukar menu & harga dari app | ✅ Ada | Rekod Pesanan → Menu; POS Item & Menu |
| Order ulang "last time" | ✅ Ada | Laman order |
| Semak status order customer | ✅ Ada | Laman order → GSB Club & semak order |
| Bunyi order baru | ✅ Ada | Rekod Pesanan, Dapur POS, GSB Rider |
| Kad setia / cop / tahap ahli | ✅ Ada | GSB Club |
| Cop luput + ingatkan WhatsApp | ✅ Ada | Club → Cop hampir luput |
| Excel senarai ahli | ✅ Ada | Club (owner) |
| Laporan jualan PDF/Excel/Gambar | ✅ Ada | Rekod Pesanan → Jualan; POS Laporan |
| Untung (jualan − belanja) | ✅ Ada | POS Laporan |
| Rekod belanja | ✅ Ada | POS Kaunter / Hari Ini |
| Duit kaunter / balance laci | ✅ Ada | POS Lagi → Duit kaunter |
| Staf nama + PIN sendiri | ✅ Ada | Club → Staf; POS Urus Staf |
| Log siapa buat apa | ✅ Ada | Log Cop; POS Sejarah aktiviti |
| Kelulusan owner (diskaun, ubah order, stok, item) | ✅ Ada | POS Permintaan |
| Diskaun | ✅ Ada | POS (%, RM, auto setiap RM10) |
| Kod promo online | 🟡 Siap, belum live | Tetapan kedai → Kod promo |
| Penghantaran + caj | 🟡 Siap, belum live | Laman order (Hantar RM5) |
| App rider, peta live, rating | 🟡 Siap, belum live | `rider/`, tab Rider |
| Bayaran & penyata rider | 🟡 Siap, belum live | Tab Rider (owner), Rekod (rider) |
| Muka wajib pada gambar rider / butang "Lambat sikit" | 🔨 Sedang dibina | Thread Rider |
| Nombor panggilan / meja | ✅ Ada | POS |
| Tahan order | ✅ Ada | POS |
| Printer resit Bluetooth | ✅ Ada | POS (Android) |
| WhatsApp resit | ✅ Ada | POS (Teks/PNG/PDF) |
| Pangkalan data pelanggan | ✅ Ada | POS; senarai ahli Club |
| Sandaran & pulih data | ✅ Ada | POS (owner) |
| Pelbagai cawangan | ✅ Ada | POS (harga ikut cawangan, tukar cawangan) |
| Dwibahasa BM/EN | ✅ Ada | POS sahaja |
| Pasang sebagai app (PWA) | ✅ Ada | Rekod Pesanan, GSB Rider, POS |
| Skrin sentiasa menyala | ✅ Ada | Rekod Pesanan (💡), POS, Rider |
| Saiz huruf A−/A+ | ✅ Ada | Rekod Pesanan |
| Gambar menu di laman order | ❌ Belum (perlu keputusan) | Bahagian 11 |
| Anggaran masa tunggu | 🚫 Owner tak mahu | — |
| Pre-order | 🚫 Owner tak mahu | — |
| WhatsApp automatik (API) | ❌ Tiada | Semua manual |
| Payment gateway / semak bayaran automatik | ❌ Tiada | Bukti gambar |
| Menu / stok / pelanggan disegerak online ↔ POS | ❌ Tiada | Bahagian 10 |
| Cop automatik untuk jualan kaunter POS | ❌ Tiada | Guna laman cop |
| Tarikh tamat kod promo | ❌ Tiada | — |
| Tukar caj hantar / bayaran rider dari app | ❌ Tiada | Pemalar dalam kod |

---

*Kemas kini dokumen ini (dan `RANCANGAN.md`) setiap kali ciri baru siap atau owner tolak sesuatu.*
