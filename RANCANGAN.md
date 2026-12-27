# Rancangan (simpan untuk lain kali)

## Siap (Apps Script dah deploy: Version 3, 11 Dis 2026)
- Poster QR "Imbas untuk order" (img/poster-order.jpg/.pdf) dan poster QR GSB Club / cop di gerai (img/poster-chop.jpg/.pdf).
- DuitNow QR di laman order (img/duitnow-qr.jpg).
- 1 set utama = 1 cop (add-on tak dikira), 12 cop = 1 set percuma.
- Cop order online masuk sebagai permintaan; owner tekan "Terima cop" selepas semak bayaran.
- Cop di gerai: staf/owner tekan "Sahkan cop". Laman cop tunjuk set utama sahaja.
- Owner tambah cop terus (Club → Tambah cop terus).
- Staf ada nama + PIN sendiri. Log Cop rekod siapa sahkan + masa. Owner dapat notif.
- Butang "Hadiah dah diberi".
- (14 Dis 2026) Ayat promo order online + link laman order di hujung mesej WhatsApp customer: cop disahkan / Tambah cop terus / 👑 Terima cop online (kini tawar buka WhatsApp), Pesanan SIAP, WhatsApp ahli / Ingatkan cop.
- Customer semak kad sendiri di laman order (no. telefon).
- Menu: tambah / buang / tukar harga, butang Habis (owner & staf).
- Cop luput: kad belum penuh hangus jika tiada pembelian 3 bulan. Senarai "Cop hampir luput" + WhatsApp ingatkan.
- Senarai ahli + carian + Excel ahli.
- Customer semak status order hari ini (sekali dengan kad).
- Waktu buka & tutup automatik (owner pilih jam, AM/PM). Butang manual tetap boleh.
- Hari cuti mingguan: owner tekan hari (Isnin–Ahad), tak perlu taip.
- Stok ayam harian (owner & staf isi): 1 set utama = 1 ayam, kongsi semua set. Tinggal 0 = semua set HABIS. Tukar hari pukul 6 pagi.
- Warna laman order & laman cop: pilihan 2 (lembut).
- Butang "Order sama macam last time" di laman order (ingat dalam telefon customer).
- Pengumuman di laman order (owner tulis dalam app, kosongkan untuk buang).
- Banner laman order: owner tukar dari app (gambar landscape, saiz disesuaikan), boleh guna banner asal semula.
- Nombor WhatsApp order: owner tukar dari app (order online + nombor bawah laman order).
- Lokasi gerai: owner tampal link Google Maps dalam app (staf tak nampak). Link lokasi masuk dalam mesej WhatsApp order (selepas bukti pembayaran).
- Logo atas laman order dikemaskan.
- Ruang yang belum diisi menyala merah bila customer tekan Hantar.
- GSB Club & semak order: butang buka/tutup di bawah banner (warna hitam emas berkilau).
- App Rekod Pesanan reka bentuk baru (lembut): atas merah, kad krim, suis buka/tutup kedai,
  "Tetapan kedai" kumpul 5 butang owner, kotak Ayam tinggal, kad pesanan kemas, menu di bawah skrin.
- Logo atas app Rekod Pesanan tenang: tak berpusing, bayang lembut, kilauan halus setiap 7 saat.
- App sentiasa muat skrin telefon: A−/A+ besarkan huruf sahaja (bukan zoom), had 85%–140%.
- Order online masuk GSB POS (Supabase, cawangan "GSB Ayam Gepuk"): order baru masuk POS sebagai "Menunggu bayaran".
  Owner tekan "🍳 Bayaran OK, hantar ke Dapur" dalam Rekod Pesanan, baru order muncul di Dapur (paparan Online)
  dan dikira dalam jualan POS. Cara bayar ikut pilihan customer (DuitNow QR / Transfer).
  Batal / Siap / Diambil dalam Rekod Pesanan turut dikemas kini dalam POS.
  Customer semak order: status ikut POS (Menunggu semakan bayaran → Bayaran diterima → Sedang dibuat → Siap, boleh ambil → Selesai).
  Kunci: secret key Supabase disimpan owner dalam Script Properties (posKey). Uji: jalankan fungsi ujiPOS dalam Apps Script.
- Staf khas "Tab" (STAF_COP dalam Code.gs): nampak tab Club, boleh Terima cop order online & Tambah cop terus.
  Tak boleh batal cop, urus staf, Excel ahli atau Jualan. Live 14 Dis 2026 (Apps Script Version 5).
- Senarai ahli & Excel ahli simpan SEMUA customer yang ada no. telefon (pangkalan data pelanggan), termasuk yang cop luput / tiada cop.
  Excel ada lajur Status: Aktif / Cop luput / Cop menunggu / Tiada cop. Live 14 Dis 2026.
- Penghantaran + app GSB Rider (LIVE 14 Dis 2026):
  Laman order: pilih Ambil sendiri / Hantar. Hantar = caj RM5 (owner boleh ubah), tiada minimum, kawasan Daerah Kuala Terengganu
  (+~1.5 km: tepi pantai, Pulau Duyung, Seberang Takir; Kuala Nerus/Gong Badak & Marang disekat). Pin GPS + alamat penuh.
  Pilihan Hantar hanya keluar bila suis "Penghantaran" owner BUKA dan ada sekurang-kurangnya 1 rider online (app GSB Rider dibuka, 3 minit).
  Status customer (7 langkah): Terima bayaran → Terima order → Order sedang dibuat → Order dah siap → Rider dah pick up → Rider sedang menghantar → Selesai.
  Kad rider untuk customer: gambar, nama, jenis motor, no. plat (TIADA no. telefon rider; butang hubungi kedai). Peta live lokasi rider.
  "Rider sedang hantar order lain dulu" bila rider ada order lain sedang dihantar. Customer beri rating 1-5 bintang selepas selesai.
  App GSB Rider (rider/, ikon latar biru): PIN rider sendiri, profil (gambar, motor, plat), auto 30 saat + bunyi order baru,
  Ambil order (had 5 serentak), Pick up (wajib gambar), Sedang menghantar, Selesai (wajib gambar bukti). Gambar dikecilkan dalam telefon.
  Susunan hantar: paling dekat dulu dari lokasi semasa, kemudian dari rumah itu ke rumah paling dekat seterusnya. Peta + Waze / Google Maps.
  GPS dihantar setiap 5 saat bila ada order dalam tangan (berhenti bila app ditutup / skrin dikunci).
  App Pesanan GSB (owner): suis Penghantaran, tab 🛵 Rider: peta live semua rider, order hantar + gambar pick up/hantar + rating,
  trip & bayaran rider (RM5 setiap trip, BAYAR_TRIP) ikut hari/minggu/bulan, tambah/buang rider (nama + PIN).
  Rider: tab Rekod (Hari ini/Semalam/Minggu/Bulan): order selesai, pendapatan, gambar bukti, muat turun penyata Gambar/PDF
  atau kongsi ke WhatsApp owner. Owner bayar rider setiap hari selepas kedai tutup (tab Rider → Hari ini).
  Gambar profil rider: Snap (kamera depan, bingkai muka gaya pasport: merah = belum sesuai, hijau = auto snap) atau Upload.
  Kedua-dua mesti lulus pengesanan muka (face-api tiny detector, lib/face, dalam telefon). Rider boleh padam gambar.
  Rider tak boleh Ambil order selagi profil (gambar muka, motor, plat) belum lengkap (disemak di server juga).
- Kod promo (LIVE 14 Dis 2026): owner cipta dalam Tetapan kedai → 🏷️ Kod promo. Jenis: potong RM, potong %,
  atau free hantar. Minimum order (harga makanan, tanpa caj hantar), suis ON/OFF, padam, kiraan dipakai.
  Customer taip kod di laman order; server semak semula. Promo ditanggung kedai: bayaran rider tetap RM5. POS: discount + discount_name.
  Tarikh tamat pilihan (hujung hari itu, waktu Malaysia). Setiap no. telefon boleh guna satu kod sekali sahaja.
- Butang "⏰ Lambat sikit" dalam GSB Rider (LIVE 14 Dis 2026): rider pilih sebab (jalan sesak / hujan / hal lain).
  Customer nampak "Rider lambat sikit kerana …" di status order; owner nampak tag ⏰ di order & tab Rider. Hilang bila Selesai / rider buang.
- Notifikasi push GSB Rider (LIVE 14 Dis 2026): telefon rider berbunyi untuk order Hantar baru (bila bayaran disahkan) walaupun app ditutup.
  Web Push + kunci VAPID dijana sendiri oleh Apps Script (Script Properties "vapid"), tiada akaun Firebase. Android: Chrome.
  iPhone: iOS 16.4+ dan mesti buka dari ikon Skrin Utama. Kali pertama buka app: skrin "🔔 Benarkan notifikasi". Bunyi dalam app kekal.
  Rider yang ada notifikasi kira "online" (Hantar keluar) sampai tekan Keluar atau 6 jam selepas kali terakhir buka app.
- Caj hantar & bayaran rider boleh ubah oleh owner (⚙️ Tetapan kedai → 🛵 Caj hantar & bayaran rider), asal RM5/RM5. LIVE 14 Dis 2026.
  Bayaran rider dikunci setiap trip masa Selesai (lajur "Bayaran Rider"), jadi kadar baru tak ubah rekod lama.
- Tetapan rider (LIVE 14 Dis 2026): gambar muka, jenis motor, no. plat, nama bank & no. akaun (wajib sebelum boleh Ambil order).
  Bank & akaun hanya untuk owner (tab Rider, butang 📋 Salin), tak pernah dihantar kepada customer.
- Bayar rider harian (LIVE 14 Dis 2026): tab Rider → 💸 Bayar rider (Hari ini / Semalam): nama, trip, jumlah, bank + Salin, butang "✅ Dah bayar"
  (butang "Silap tekan" jika tertekan). Disimpan ikut bulan (Script Properties "rbayar:yyyy-mm"). Rider nampak "✅ Dibayar RMx" / "⏳ Belum dibayar" di tab Rekod.
- Gambar pick up & bukti hantar (LIVE 14 Dis 2026): kamera telefon terus dibuka, gambar dikecilkan, rider semak pratonton dan tekan
  "✅ OK, simpan" (atau "🔄 Ambil semula"). Langkah tak boleh siap tanpa gambar. Owner nampak kedua-dua gambar + masa (lajur Masa Pick Up / Masa Hantar).
- Akaun bank & DuitNow QR kedai (LIVE 14 Dis 2026): owner tukar di ⚙️ Tetapan kedai → 🏦. Laman order guna nilai baru (asal: CIMB 8603921286).
- Privasi rider (LIVE 14 Dis 2026): app GSB Rider hanya terima order baru (tanpa no. telefon customer) + order rider itu sendiri.
  Order, akaun bank, rekod & bayaran rider lain tak dihantar langsung (disemak di server). Rider boleh ubah tetapan sendiri bila-bila; owner nampak terus.
- Kunci salah PIN ikut telefon (LIVE 14 Dis 2026): 10 kali salah dari satu telefon = telefon itu sahaja dikunci 10 minit.
  Pengaman: 100 salah dari mana-mana dalam 10 minit = semua dikunci sementara (serangan). App hantar id rawak telefon (gsb_dev).
- PIN staf & rider nampak dalam app owner (LIVE 14 Dis 2026): Club → Staf dan Rider → Akaun rider, disorok "••••••", tekan 👁 Lihat
  (auto sorok selepas 15 saat). Hanya owner; staf & rider tak terima PIN orang lain dari server.
- PIN staf dan PIN rider boleh sama (LIVE 14 Dis 2026): app Rekod Pesanan semak PIN owner & staf sahaja, app GSB Rider semak PIN rider sahaja.
  Staf dengan staf, rider dengan rider tetap mesti lain. PIN owner tetap tak boleh dikongsi sesiapa.
- Butang "📤 Kongsi link app staf" dalam ⚙️ Tetapan → Staf (LIVE 14 Dis 2026): tunjuk "📲 Link app Pesanan GSB untuk staf" + link, dan butang kongsi ke WhatsApp, sama susun atur macam Akaun rider.
- App GSB Rider berasingan dari app Pesanan GSB (LIVE 14 Dis 2026): skop app Pesanan GSB dihadkan kepada admin.html sahaja,
  jadi link /rider/ (dan laman order) tak lagi terbuka dalam app Pesanan GSB. Telefon yang dah pasang mungkin perlu pasang semula app Pesanan GSB.
- Bar bertugas dalam app GSB Rider (LIVE 14 Dis 2026): di bawah bar kedai. 🔴 TIDAK BERTUGAS + butang "▶ Mula bertugas", 🟢 SEDANG BERTUGAS + "Tamat tugas".
  Hanya rider yang sedang bertugas dikira online (pilihan GSB Rider di laman order, notifikasi order baru, boleh Ambil order). Auto tamat selepas 12 jam. Butang Keluar juga tamatkan tugas.
- Tetapan owner → 🛒 Pesanan online (LIVE 14 Dis 2026): "📲 Link order online GSB untuk customer:" + link laman order + butang kongsi ke WhatsApp.
- Lokasi tepat wajib (LIVE 14 Dis 2026): customer GSB Rider hanya boleh guna lokasi GPS tepat (ketepatan ≤150 m). Lokasi anggaran / ditolak = GSB Rider
  tak boleh dihantar, keluar arahan hidupkan "Precise location" (Android & iPhone). Pin boleh dilaras sedikit sahaja (≤150 m). Server pun semak.
  Rider: "▶ Mula bertugas" juga perlukan lokasi tepat.
- Notifikasi order baru untuk owner & staf (LIVE 14 Dis 2026): app Pesanan GSB minta "Benarkan notifikasi" setiap kali dibuka sehingga dibenarkan.
  Setiap order baru (Ambil sendiri & GSB Rider) bunyikan telefon owner & staf walaupun app ditutup (Web Push, kunci VAPID sama).
- Gambar bukti hantar untuk customer (LIVE 14 Dis 2026): bila order GSB Rider Selesai, "Semak order" tunjuk gambar yang rider tangkap masa hantar
  (hanya gambar hantar, bukan pick up), dengan masa. Hanya untuk no. order + no. telefon yang sama.
- Rating keseluruhan rider (LIVE 14 Dis 2026): owner nampak ⭐ purata keseluruhan setiap rider (Tetapan → Akaun rider & tab Rider), selain rating
  setiap order. Rider nampak rating keseluruhan dia sendiri sahaja di kad atas app GSB Rider.
- Link dalam Tetapan boleh terus ditekan (LIVE 14 Dis 2026): link order online, link app staf dan link app rider dibuka terus bila ditekan.
- Padam automatik gambar rider lebih 2 bulan (LIVE 14 Dis 2026, Apps Script versi 11): gambar pick up & hantar (bukan resit bayaran) dipindah ke Tong Sampah Drive
  bila order lebih 60 hari. Rekod order kekal, lajur gambar jadi "dipadam". Berjalan sendiri sekali sehari bila owner buka app
  (40 gambar setiap kali), atau Run padamGambarRider dalam editor untuk padam semua sekali gus.
- Mesej notifikasi gagal dengan langkah ikut punca (LIVE 14 Dis 2026): bila staf/owner/rider tekan benarkan notifikasi
  tapi gagal, app tunjuk langkah betulkan (buka dalam Chrome bukan WhatsApp, buka sekatan site dalam Chrome,
  hidupkan notifikasi Chrome dalam tetapan telefon, iPhone guna Add to Home Screen).
- Satu akaun rider untuk satu telefon (LIVE 14 Dis 2026, Apps Script versi 12): telefon yang terbaru login kekal, telefon lama terkeluar sendiri
  dengan mesej "Akaun ini telah login di telefon lain". Notifikasi order hanya ke telefon terbaru.
- Paparan header GSB RIDER disamakan dengan app Pesanan GSB, dan app ikut saiz tulisan telefon (LIVE 14 Dis 2026).
- Paparan GSB RIDER muat skrin walaupun Chrome dalam mod "Desktop site" (sama macam Pesanan GSB) (BELUM LIVE).
- Baiki Mula bertugas tersangkut "Lokasi tidak dibenarkan" selepas lokasi dihidupkan: app cuba semula GPS setiap kali tekan, dan beri langkah Tetapan tapak Chrome (LIVE 16 Dis 2026).
- Peringatan hidupkan lokasi dulu (LIVE 16 Dis 2026): bila lokasi OFF, bar merah tunjuk "Hidupkan Lokasi (GPS) telefon dulu" + butang kuning Hidupkan lokasi; bila lokasi ON, bar bertukar sendiri ke "Lokasi ON" dan baru butang Mula bertugas keluar.
- Banner khas "Order online ini HANYA untuk cawangan GSB HILIRAN" paling atas borang order (v18.15, 27 Dis 2026), sebab customer tersilap ambil di cawangan lain. Keluar juga dari link TikTok (borang sama).
- Kotak "📍 Lokasi Kedai" di atas laman order (LIVE 17 Dis 2026): latar krim, GSB Hiliran (Kampung Tok Ku, lencana 🛵 Delivery), GSB Outdoor (Taman Sri Manir), GSB Pantai BB (Pantai Batu Buruk). Setiap satu butang Maps + Waze (pin tetap dalam index.html). Tak berkaitan dengan proses order / pick-up.
- Banner kedua tulisan sahaja di bawah banner asal (LIVE 17 Dis 2026): "NASI AYAM GEPUK · PALING SEDAP & BERBALOI!", "Rangup, empuk, sambal pedas padu", dan "Penghantaran RM5 sahaja ke seluruh Kuala Terengganu" (RM ikut caj owner, sorok bila penghantaran OFF). Owner tak mahu ayat "portion banyak".
- Pilih lokasi sendiri bila GPS gagal (LIVE 18 Dis 2026, owner setuju): bila lokasi ditolak / tak tepat / tak dapat, keluar kotak "📌 Pilih lokasi rumah atas peta" (pin bebas, mesti dalam kawasan) atau tampal link Google Maps (koordinat dibaca terus jika ada; link pendek disimpan untuk rider). Order ditanda "📌 Pin dipilih sendiri (bukan GPS)" dalam alamat dan mesej WhatsApp. Arahan iPhone tambah Safari aA → Tetapan Laman Web → Lokasi → Benarkan, dan buka dari TikTok/WhatsApp/Instagram dalam Safari/Chrome.
- Lokasi GSB RIDER dipermudah (LIVE 18 Dis 2026, owner minta): SATU butang "📍 Tetapkan lokasi rumah saya". Cuba GPS tepat, kemudian lokasi biasa/anggaran; lokasi anggaran DITERIMA (pin di lokasi semasa, customer laras). Kalau ditolak, peta terus dibuka untuk letak pin. Pin boleh diseret bebas. Ini menggantikan "Lokasi tepat wajib".
- Lokasi GSB RIDER v18.12h (LIVE 18 Dis 2026, owner minta sebab lokasi mengarut): kembali cara asal, SATU bacaan GPS tepat (≤150 m), tiada lokasi anggaran rangkaian. Bila GPS tak tepat / ditolak: TIADA pin palsu, kotak kuning "👆 Tekan peta tepat di rumah anda"; pin 🏠 muncul selepas customer tekan, baru hijau. Order ditahan sampai customer tekan peta.
- Nama app "GSB RIDER" huruf besar semua: ikon, tajuk, dan semua teks di app rider, Pesanan dan laman order (LIVE 14 Dis 2026).
- Hantar disorok sementara bila semua rider online penuh (LIVE 14 Dis 2026): slot kosong (5 setiap rider online, tolak order dalam tangan)
  mesti lebih daripada order Hantar yang masih menunggu rider (12 jam terakhir). Keluar semula sendiri bila ada ruang.
- Label pilihan penghantaran di laman order & app owner: "🛵 GSB Rider" (dulu "Hantar"). Data dalam sheet kekal "Hantar". LIVE 14 Dis 2026.
- Status kedai di atas app GSB Rider: 🟢 KEDAI BUKA / 🔴 KEDAI TUTUP (ikut jadual automatik atau butang owner). Rider lihat sahaja. LIVE 14 Dis 2026.
- Stok dikongsi Online ↔ GSB POS (LIVE 14 Dis 2026; Apps Script sahaja, fail POS Netlify tak diubah):
  stok ayam harian online kini tolak order online + jualan kaunter POS hari ini (set utama yang sepadan; item lain guna Script Property
  "posAyam", nama dipisah koma). Status Habis / Belum ada stok / Stok Barang 0 dalam POS = menu online HABIS ("HABIS dalam POS").
  Butang Habis/Ada dalam app Pesanan GSB tukar status POS juga. Ayam tinggal 0 → set utama Habis dalam POS; isi stok semula → Ada semula
  (Habis yang staf tekan sendiri dalam POS kekal). Bacaan POS di-cache 30 saat. Pilihan: jalankan pasangSemakStok (semakan setiap 5 minit).
  Uji: ujiStokPOS dalam editor Apps Script.
- Arkib pesanan bulanan (LIVE 14 Dis 2026; Apps Script sahaja): setiap 1 haribulan pukul 5 pagi, pesanan lebih lama
  dari bulan lepas dipindah dari sheet "Pesanan" ke sheet "Arkib yyyy-mm" (satu sheet sebulan). Tiada pesanan dipadam: disalin & disemak dulu.
  "Pesanan" kekal simpan bulan ini + bulan lepas (SIMPAN_BULAN) supaya app Pesanan GSB laju. Sheet "Baki Arkib" simpan baki cop, hadiah kad
  terakhir & kod promo dah guna setiap no. telefon, jadi cop GSB Club, kad customer & promo sekali guna tak berubah.
  Jualan Harian/Mingguan/Bulanan, pilih tarikh dalam Pesanan, Club, rekod & trip rider baca arkib bila tempoh sampai ke bulan lama.
  Order dalam arkib tak boleh diubah status, kecuali tanda hadiah. Pasang: pasangArkib. Uji (tiada apa diubah): ujiArkib. Arkib sekarang: arkibBulanan.
- Susun semula skrin owner app Pesanan GSB (LIVE 14 Dis 2026; admin.html sahaja, susun atur je, tiada logik berubah):
  tab bawah owner: Pesanan · Menu · Rider · Club · Jualan · ⚙️ Tetapan. Tetapan kedai keluar dari atas skrin ke tab Tetapan, dikumpul:
  Kedai (waktu & cuti, pengumuman, banner, WhatsApp, lokasi) · Bayaran & promo · Penghantaran (caj & bayaran rider) · Staf & PIN owner
  (dulu dalam Club) · Akaun rider + link app (dulu dalam Rider) · Saiz paparan. Butang 🔑 di header dibuang (Tukar PIN owner dalam Tetapan).
  Suis Kedai & Penghantaran hanya di tab Pesanan dan Rider. Tab Rider: pilihan Hari ini/Semalam/Minggu/Bulan di atas, kad: peta, bayar,
  order hantar, trip. Tulisan "Dah dibayar" lebih jelas. Skrin staf tak berubah (Pesanan, Club untuk Tab, Menu).
- 20 Dis 2026: QR bayaran DuitNow ditukar ke QR CIMB "SINGGOH BETOR SINI 1-QR". Owner upload sendiri dalam Tetapan → 🏦 Akaun bank & DuitNow QR kedai, dan QR asal dalam kod (img/duitnow-qr.jpg) juga diganti supaya "Guna QR asal" pun tunjuk QR CIMB. v18.12u, sw v53.
- Butang WhatsApp selepas 👑 Terima cop / ➕ Tambah cop terus (20 Dis 2026, sw v54): dulu app buka WhatsApp sendiri selepas tunggu server, telefon sekat
  sebagai pop-up bila server lambat (>5 saat). Kini keluar kotak "✅ Cop diterima" dengan mesej + butang hijau "💬 Hantar WhatsApp ke customer" (owner tekan sendiri, tak disekat).
  Nombor telefon tak lengkap kini diberitahu (dulu senyap).
- Caj hantar ikut jarak (LIVE 22 Dis 2026, sw v56). Jarak lurus dari GSB Hiliran, ikut pin rumah customer:
  Satu jadual untuk Kuala Terengganu & Kuala Nerus (22 Dis, owner pilih bulatan): hingga 3 km caj Tetapan (RM5), 5 km RM6, 6.5 km RM7, 8 km RM8, 11 km RM9.
  Kuala Nerus ikut sempadan daerah OpenStreetMap. Tiada kawasan khas: Chendering, Batu Enam, Tuan Mandak, Taman Semarak semua ikut bulatan (owner, 22 Dis).
  Lebih 11 km = luar kawasan (Pulau Manis, Tajin, UMT, Gong Datuk). Marang barat DIBUKA 27 Dis 2026 (v18.14, server versi 21, owner minta): semua dalam 11 km ikut bulatan sama. RM8 Telaga Mengkudu, Sena Rendang; RM9 Bukit Payung, Wakaf Dua, Surau Haji Yaakob, Nyior Kembar, Kg Tasek, Pulai Tinggi, Banggol Tasek, Padang Kabar, Binjai Bongkok, Batu 9, Tebakang. Kubang Palas & Gong Kekabu lebih 11 km. Jalur timur 103.134 (selatan Undang) belum dibuka. Pulau Duyong, Kampung Cina = Kuala Terengganu.
  Fail: kawasan-zon.js (borang order sahaja; admin/rider tak muat). Server: fail tambahan apps-script/Zon.gs (owner tampal di telefon sebagai fail Script baru "Zon"),
  menggantikan dalamKawasan_ / caj_ / jadual_ dalam Code.gs (Code.gs tak diubah). shop jadual.zonV = 3 tanda Zon.gs aktif. Pratonton promo hantar percuma
  tunjuk caj RM5; order sebenar tolak caj zon. Tetapan admin: "Caj hantar customer, hingga 3 km" (sw v56).
  Senarai kampung: gsb-rider/senarai-kampung-caj-hantar.md.
- 23 Dis 2026: Susunan atas laman order (biasa & dari link TikTok ?bio=1): logo → 👑 GSB Club & semak order → kolom 📍 Lokasi Kedai (tertutup; dalam: lokasi 3 kedai + 2 banner) → terus 1. Pilih menu. v18.12w/x.
- Perlindungan data & kod (laman LIVE 27 Dis 2026, v18.13, sw v57): PIN, pesanan terakhir & gambar bukti dalam telefon staf dienkripsi (AES-GCM, kunci dalam telefon itu);
  kod app, laman order & link TikTok dikaburkan dan dikunci pada domain GSB. Lihat CLAUDE.md untuk cara ubah.
  Kod rahsia setiap order: lokasi rumah, lokasi rider & gambar bukti hanya keluar pada telefon yang buat order. BERKUAT KUASA hanya selepas owner pasang
  fail Apps Script "Kunci" (kunci.html); semak dengan butang "Semak sekarang" di halaman itu.
  DIPASANG 27 Dis 2026: server versi 19, disahkan aktif. Undur server = Version 18.
  Sekatan Marang (server versi 20) digantikan pada hari sama: Marang barat dibuka, server versi 21, laman v18.14.
- Kemas kini keselamatan server (LIVE 27 Dis 2026, server versi 22): fail Apps Script tambahan "Kawal", paling bawah dalam senarai fail. Laman tak berubah (v18.14). Salinan dan butiran dalam folder projek `keselamatan/`, bukan dalam repo ini.

## GSB POS (Netlify "Moonlight Dust", bukan dalam repo ini)
- gsb-pos-v21.zip = V20 + "Kaunter vs Online" (Hari Ini, Laporan + carta donat, Excel)
  + staf tak nampak jumlah QR/ShopeePay/Transfer dalam Duit kaunter (semua cawangan). Siap, tunggu deploy 16 Dis 2026.
  Fail: folder projek pos/gsb-pos-v21.zip. Bunyi "New order" di Dapur untuk order online dah ada sejak V19.
- Rekod Pesanan tak ikut status POS secara automatik (owner tekan Siap sendiri). Owner tak minta ubah.
- Pangkalan Data Pelanggan POS <- GSB Club (20 Dis 2026, Apps Script sahaja, POS tak diubah): setiap 10 minit semua
  customer Rekod Pesanan / Club (nama + telefon) masuk jadual customers POS (berjalan bila app Pesanan GSB dibuka); order online dalam POS disambung ke customer
  (Order lepas & Paling kerap dipesan tunjuk makanan online); Kali datang / Jumlah belanja / Terakhir = order POS + order online
  lama tiada dalam POS. Cop gerai hanya nama + telefon. Uji: ujiPelangganPOS (tiada tukar). Jalan sekarang: jalanPelangganPOS.

- App Pesanan GSB buka laju (20 Dis 2026): pesanan terakhir disimpan dalam telefon dan terus dipapar bila app dibuka,
  kemudian kemas kini sendiri. Semua rekod (Club) diambil di belakang. Gambar bukti disimpan dalam telefon dan dimuat bila nampak.
  Service worker (gsb-admin-v55) buka fail app dari telefon dan ambil versi baru di belakang (app muat semula sendiri bila ada versi baru).
  Apps Script: segerak Pelanggan POS & padam gambar lama jalan dalam permintaan "latar" selepas app dibuka (bukan semasa buka).
  Link percubaan: admin-uji.html (ada jam masa kuning, sw-uji.js).
- Warna borang order ringkas (LIVE 22 Dis 2026, v18.12v): latar krem, kotak putih = isi, merah = tekan, hijau = hantar,
  langkah bernombor 1 Pilih menu, 2 Isi maklumat, 3 Bayar dan hantar bukti. Bahagian atas (logo, lokasi, banner, Club) kekal merah.
  Link percubaan: uji-order.html (order di situ tidak dihantar).

## Owner tak mahu
- Order TAK BOLEH dibatalkan oleh customer. Jangan buat aliran batal / refund customer, jangan sebut "order batal" kepada owner.
- Anggaran masa tunggu.
- Pre-order (dibatalkan).

## Sambung esok (belum diputuskan)
- Gambar menu: setiap set ada gambar kecil (segi empat, saiz sama) di sebelah nama dalam laman order.
  Owner letak gambar dari app (Menu, satu ruang gambar setiap menu), terus masuk laman order.
  Owner risau laman order jadi sesak. Langkah seterusnya: buat GAMBAR CONTOH dulu, belum ubah apa-apa.

- Link khas TikTok (LIVE 18 Dis 2026, v18.12k): /tiktok/ → ?tiktok=1. Lokasi 3 kedai, banner, GSB Club & semak order kekal; menu hingga pembayaran disorok, diganti kotak "Order Walk-in / Hantar GSB RIDER" + butang WhatsApp kedai (mesej "saya nak order (dari TikTok)"). Owner balas dengan link order biasa. App Pesanan GSB → Tetapan: kad "🎵 Link TikTok" + Kongsi. Link order biasa tak berubah.- Link TikTok v18.12l (LIVE 18 Dis 2026): butang lokasi 3 cawangan jadi satu butang hijau WhatsApp "Maps" (mesej "Salam GSB, saya nak Maps location <cawangan> (dari TikTok)"); GSB Club terbuka dulu (boleh ditutup). Laman biasa kekal Maps + Waze.
- Ujian 18 Dis 2026: dari bio TikTok (domain github.io), 12 cara buka WhatsApp (wa.me, api.whatsapp, whatsapp://, intent WhatsApp/Business/Chrome, googlechrome://, JS) SEMUA disekat TikTok. Sociabuzz dari bio GSB pula terus buka Chrome (TikTok bezakan ikut domain).
- Tolak cop order online (18 Dis 2026; admin.html + Apps Script action "tolakcop"): dalam Club → ⏳ Perlu tindakan, order online ada 👑 Terima
  dan ✖ Tolak (kad pesanan: "✖ Tolak cop"). Tolak = cop sahaja tak masuk kad; order, status, bayaran & Dapur POS TAK berubah.
  Disimpan dalam lajur "Cop Disahkan Oleh" sebagai "✖ Ditolak · nama". Kad "✖ Cop ditolak" (30 hari) dengan ↩ Terima untuk tukar keputusan;
  butiran order: "↺ Batal tolak cop" (kembali ke Perlu tindakan). Owner & staf khas. Butang keluar bila Apps Script hantar tolakCop: true.
- Link TikTok v18.12o/p (LIVE 18 Dis 2026): butang "📍 Peta" setiap cawangan buka peta kecil terus dalam laman (Leaflet/OSM), pin logo kedai + nama cawangan, butang ✕ Tutup. Butang order masih kotak salin nombor & mesej.
- Link khas TikTok (LIVE 22 Dis 2026): /tiktok/ (paparan lama diganti; /bio/ dibawa ke sini). Dalam browser TikTok: hanya anak panah + arahan titik 3 → Open in browser.
  Kolom biru "Harga caj penghantaran GSB Rider" (LIVE 22 Dis 2026, buka / tutup): 3 gambar img/caj/*-v2.jpg (ditukar 27 Dis 2026: Marang dibuka; RM5-RM6, RM7-RM9, peta), dimuat bila dibuka. Owner tak mahu tekan gambar untuk besarkan. Tukar gambar bila caj / zon berubah.
  Link yang dipapar / dikongsi dalam Tetapan: /tiktok/?v=2 (?v=2 supaya TikTok tak guna simpanan lama; halaman sama).
  Titik 3 TikTok hitam atas bar hitam (dark mode): arahan "tekan bucu kanan atas, walaupun tak nampak titik" + butang 📋 Salin link (sandaran bila clipboard disekat).
  Lepas dibuka dalam Chrome / Safari: halaman pilihan "📍 Lokasi kedai" (3 cawangan, Maps + Waze) dan "Order online" (🛍️ Pick up order, 🛵 Delivery; satu butang)
  → ../?bio=1 (borang biasa tanpa kolom lokasi kedai). Link order biasa tak berubah.
  Kiraan: buka/orang dalam browser TikTok sahaja; Peta = Maps/Waze ikut cawangan; Order = butang Order online; Club = Semak dalam ?bio=1.
- Permintaan cop di gerai (scan QR GSB Club, chop.html) tetap diterima walaupun kedai TUTUP (19 Dis 2026; Apps Script sahaja).
  Dulu sistem tolak dengan "Kedai tutup", jadi request tak masuk app Pesanan GSB. Order online kekal ikut suis/jadual kedai.
- Kiraan link TikTok (LIVE 19 Dis 2026, v18.12s; perlu Apps Script versi baru): laman TikTok hantar buka / orang (telefon unik sehari) / Peta (ikut cawangan) / Order ke Apps Script action "lawat" (Script Properties lawat:YYYYMMDD, simpan 90 hari). App Pesanan GSB → Tetapan → Link TikTok: jadual Hari ini / 7 hari / 30 hari + semalam (owner sahaja, action "lawatan").
- Pecahan Peta ikut cawangan + kiraan 👑 Club (tekan Semak) (LIVE 19 Dis 2026, v18.12t, sw v51, Apps Script Version 15).
