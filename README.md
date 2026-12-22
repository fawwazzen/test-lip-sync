# Tes lipsync Indonesia

Paket ini memuat avatar jas ulang tahun, halaman uji, kode sumber, dan server lokal. Bagian pipi di sisi luar bibir telah dihaluskan. Model masih memiliki 8 klip dan 21 viseme. Semua fungsi demo lokal dapat dicoba tanpa kunci API.

## Mulai tanpa biaya API

1. Ekstrak ZIP dan buka terminal di folder hasil ekstraksi. Gunakan Node.js yang mendukung `--env-file`, misalnya Node.js 22 atau 24.
2. Jalankan `node server.mjs`. Tidak perlu menginstal paket npm untuk mencoba halaman.
3. Buka [halaman lokal](http://127.0.0.1:3000) di browser yang mendukung WebGL 2. Klik **Pilih file .glb** dan pilih avatar dari perangkatmu setiap kali halaman dibuka. Untuk contoh, pilih `Model-Ultah-Jas-Sinkron.glb` dan tunggu indikator **21 dari 21 viseme cocok**.
4. Klik **Coba audio lokal**. Contoh ini memakai suara sintetis bahasa Indonesia dari eSpeak NG dengan penanda waktu yang disiapkan untuk rekaman tersebut.
5. Jeda pemutar audio, lalu geser posisi rekaman. Pada detik 0,92 di kata “Bima” bibir menutup untuk M. Pada detik 1,05 bibir membuka untuk A. **Jeda gerak** hanya mengatur animasi badan.

Jika sudah memiliki respons lengkap dari ElevenLabs, pilih **Buka JSON ElevenLabs**. File diproses di perangkat. MP3 saja tidak memuat deretan waktu karakter yang diperlukan. Gunakan respons JSON lengkap dari satu permintaan.

## Gunakan ElevenLabs

1. Salin `.env.example` menjadi `.env` di folder yang sama dengan server. Di PowerShell, jalankan `Copy-Item .env.example .env`.
2. Isi `ELEVENLABS_API_KEY` dan `ELEVENLABS_VOICE_ID` di salinan itu. Pilih suara yang memiliki akses di akunmu. Model bawaan pada contoh ini adalah `eleven_multilingual_v2`.
3. Hentikan server lama dengan Ctrl+C. Jalankan `node --env-file=.env server.mjs` dan buka ulang halaman lokal.
4. Centang **Suara ElevenLabs**, ketik kalimat pendek lalu klik **Ucapkan**. Permintaan ini mengirim teks ke ElevenLabs dan dapat memakai kuota akun. Pemutar audio bisa mengulang hasil yang sama tanpa meminta suara lagi.

Simpan kunci hanya di server. Jangan menaruhnya di HTML, JavaScript yang dikirim ke browser, atau repositori. Server contoh mendengarkan koneksi lokal di 127.0.0.1. Untuk aplikasi publik, gunakan autentikasi serta batas permintaan dan kuota per pengguna di backend milikmu.

## Pasang di situs yang sudah ada

Taruh `index.html` dan `app.js` di direktori publik yang sama. Pengguna memilih GLB sendiri di browser. Simpan kode server dan file konfigurasi di luar direktori publik. Situs yang sudah memiliki `POST /api/tts` dapat memakai rute itu. Halaman mengirim JSON dengan satu properti `text`. Contoh implementasi backend ada di fungsi `convert` dalam `server.mjs`.

Backend meminta `POST /v1/text-to-speech/{voice_id}/with-timestamps` dan mengembalikan ketiga properti dari respons yang sama tanpa mengubah waktu atau memangkas audio.

| Properti | Pemakaian di halaman |
| --- | --- |
| `audio_base64` | Audio MP3 yang diputar di elemen audio |
| `normalized_alignment` | Waktu karakter teks yang sudah dinormalisasi, prioritas pertama |
| `alignment` | Waktu karakter cadangan bila data normalisasi tidak tersedia atau tidak valid |

Kedua objek timing berisi `characters`, `character_start_times_seconds` dan `character_end_times_seconds`. Pertahankan satuan detik dan urutan karakter. Lihat [dokumentasi resmi ElevenLabs](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps).

### Jika tampilan web sudah dibuat sendiri

- `src/sync.mjs` dapat dipakai langsung sebagai modul JavaScript. Panggil `chooseTimeline(teks, respons, audio.duration)` setelah metadata pemutar siap. Gunakan `atTime(plan.cues, audio.currentTime + offsetMs / 1000)` sebelum menggambar setiap frame.
- `atTime` menghasilkan kode dan bobot transisi. Fungsi `targets` serta `writePose` di `src/app.mjs` mengubah kode A menjadi `Viseme_A`, MBP menjadi `Viseme_MBP`, dan seterusnya. Terapkan bobot yang sama pada Face, Teeth dan Tongue.
- Lihat `setupAnim` dan `tick` untuk memainkan gerak badan. Saat audio aktif, saring trek morph wajah dari klip, jalankan mixer, lalu perbarui mulut dan render. Koreksi pakaian tetap berjalan.
- Untuk mengubah aplikasi, sunting berkas dalam `src`, lalu jalankan `npm install` dan `npm run build`. Paket sudah menyertakan hasil build. Gunakan `node test.mjs` untuk memeriksa pemetaan dan waktu secara lokal.

## Membaca hasil

**Perkiraan** berarti timing yang dapat dipakai tidak tersedia. Periksa apakah backend meneruskan kedua objek timing. Suara perangkat juga memakai perkiraan. Jika yang terdengar berbeda dari yang diketik, terutama angka dan singkatan, cek apakah indikator menampilkan `normalized_alignment`.

**Geser bibir** dimulai dari 0 ms. Jika semua bunyi terasa sedikit terlambat secara konsisten, coba +20 ms. Jika bibir terlalu cepat, coba −20 ms. Jika selisih makin besar sepanjang kalimat, cek kembali pasangan audio dan timing sebelum menggeser nilai ini.

ElevenLabs memberikan waktu karakter. Pengelompokan bunyi seperti ng, ny, kh, sy dan pilihan e pepet atau e taling bersifat perkiraan. Tulis ê atau é untuk membantu pemilihan viseme. Pada mode ElevenLabs, kedua tanda diubah menjadi e saat teks dikirim ke server. Hasil aktual bergantung pada cara suara melafalkan teks.

Pengujian dilakukan dengan audio lokal serta respons simulasi MP3 dan JSON. Belum ada panggilan dengan akun ElevenLabs pengguna.
