# Ayam Gepuk GSB — Laman Order & Rekod Pesanan

- **Laman order (pelanggan):** `index.html`, iaitu `shaifulyusri.github.io/ayamgepukgsb`
- **App Rekod Pesanan (owner & staf, perlu PIN):** `admin.html`, iaitu `shaifulyusri.github.io/ayamgepukgsb/admin.html`
- **Backend (Google Sheets + Drive):** `apps-script/Code.gs`

## Cara ia berfungsi
1. Pelanggan pilih menu, isi nama, bayar guna DuitNow QR, dan pilih gambar bukti pembayaran. Gambar dikecilkan secara automatik.
2. Pelanggan tekan **Hantar Order & Bukti Bayaran**. Pesanan dan gambar disimpan dalam Google Sheet dan Drive anda, kemudian WhatsApp terus buka chat kedai dengan No. Pesanan.
3. Owner dan staf buka **Rekod Pesanan**, masukkan PIN, dan nampak semua pesanan dengan bukti bayaran. Status boleh ditanda: Baru, Siap, Diambil atau Batal.

Selagi `API_URL` dalam `config.js` kosong, laman order guna cara lama (kongsi gambar ke WhatsApp).

## Tetapan sekali sahaja (lebih kurang 10 minit)
1. Buka **sheets.new**, kemudian namakan sheet itu *Pesanan GSB*.
2. Pilih menu **Extensions → Apps Script**.
3. Padam semua kod di situ, kemudian tampal isi `apps-script/Code.gs`.
4. Tukar PIN dalam `PINS`. Guna 6 nombor atau lebih, dan beri satu PIN untuk setiap orang.
   - `role: "owner"`: boleh lihat, muat turun bukti, dan tukar status pesanan
   - `role: "staff"`: boleh lihat sahaja
5. Tekan **Deploy → New deployment**. Untuk Type, pilih **Web app**.
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
6. Tekan **Deploy**, kemudian **Authorize access**, dan pilih akaun Google anda. Kalau keluar amaran, tekan *Advanced* kemudian *Go to…*.
7. Salin **Web app URL** (bermula dengan `https://script.google.com/macros/s/…/exec`), kemudian letak dalam `config.js`.

## Tambah atau buang staf
Edit `PINS` dalam Apps Script, kemudian **Deploy → Manage deployments → Edit → Version: New version → Deploy**. URL tidak berubah.

## Privasi
- Gambar bukti disimpan **peribadi** dalam folder Drive *Bukti Pembayaran GSB*. Gambar ini hanya boleh dilihat melalui app (perlu PIN) atau oleh akaun Google pemilik.
- Kalau PIN salah 10 kali, sistem dikunci selama 10 minit.

## Tukar menu atau harga
Tukar di **dua** tempat: `MENU` dalam `index.html` dan `PRICES` dalam `apps-script/Code.gs`.
