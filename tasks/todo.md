# Verifikasi Lipsync Studio

## 1. Memilih dan mengamati avatar

Ukuran sedang, tanpa prasyarat. Berkas `index.html`, `src/app.mjs`, `app.js`, `test.mjs`.

- [x] Pemilihan manual, ganti file, indikator viseme, kamera dan tab terhubung ke kontrol studio.
- [x] Jalankan `npm test` dan `npm run build`. Pemeriksaan visual dilakukan terpisah.

## 2. Memutar kalimat

Ukuran sedang, perlu 1. Berkas `index.html`, `src/app.mjs`, `src/studio.mjs`, `app.js`, `test.mjs`.

- [x] Pilihan suara tunggal dan batas teks sesuai sumber. Bedakan demo, JSON dan ucapan baru.
- [x] Jalankan `npm test`, `npm run build`, uji pemutaran dan penggeseran waktu dengan simulasi tanpa memakai kuota.

## Pemeriksaan dua alur

- [ ] Periksa fokus keyboard dan tata letak di lebar 320, 768, 1024 dan 1440 px. Bandingkan dengan desain yang disetujui.

## 3. Dokumentasi dan verifikasi produksi

Ukuran kecil, perlu 1 dan 2. Berkas `README.md`, `tasks/todo.md`.

- [x] Cocokkan petunjuk dengan label di UI. Jalankan `node scripts/package-web.mjs` dan periksa isi dist.
- [ ] Pastikan tes lulus dan domain menyajikan HTML serta JavaScript versi baru setelah push.
