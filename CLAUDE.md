# Etika kerja projek Ayam Gepuk GSB

Owner guna telefon, cakap Melayu. Jawab ringkas, langkah satu-satu, link boleh tekan.

## Wajib sebelum beri cadangan
1. Baca `RANCANGAN.md` dari atas sampai bawah: semua yang dah siap dan yang owner tolak ada di situ.
2. Semak kod (`index.html`, `admin.html`, `chop.html`, `apps-script/Code.gs`) untuk pastikan ciri itu belum ada.
3. Jangan ulang cadangan yang dah siap atau dah ditolak owner.
4. Beri cadangan satu-satu.
5. Owner nak tengok **gambar contoh dulu** sebelum apa-apa diubah. Ubah hanya bila owner kata "buat".
6. Kalau tak pasti owner maksudkan apa, tanya atau minta screenshot. Jangan teka.

## Selepas siap kerja
- Tambah ciri baru dalam `RANCANGAN.md` (bahagian Siap), dan yang owner tolak dalam "Owner tak mahu".
- Jangan sekali-kali minta owner hantar PIN dalam chat.

## Penting: laman live dikaburkan (sejak 27 Dis 2026, v18.13)
- `index.html`, `admin.html`, `tiktok/index.html` (dan fail uji) dalam branch ini ialah HASIL BINAAN. JANGAN edit terus.
- Kod sumber yang boleh dibaca TIDAK disimpan di repo public ini. Ia dalam folder projek: `simpanan/sumber-live/` (index.html, admin.html, tiktok/, alat/).
- Cara ubah: edit sumber, naikkan versi (V dalam index.html, versi.json, CACHE dalam sw.js), jalankan `alat/bina-uji.cjs` untuk link percubaan dan `alat/bina-live.cjs` untuk live, uji, salin hasil `keluar/` ke sini.
- `config.js`, `kad.js`, `kawasan.js`, `kawasan-zon.js` turut dibungkus dalam hasil: kalau diubah, bina semula.
- Undur ke versi sebelum ini: branch `claude/simpanan-2026-12-26` (v18.12x).
- Apps Script = 4 fail, ikut susunan: Code.gs, Zon.gs ("Untitled 2.gs"), Kunci.gs (halaman pasang: kunci.html), Kawal.gs (mesti paling bawah; salinan dalam folder projek `keselamatan/`, jangan letak dalam repo public).
