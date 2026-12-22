# Lipsync Studio — rancangan antarmuka V1

Rancangan disetujui, mengacu pada [alur yang sudah tersedia](README.md) di commit d79dd48.

## Tujuan

Pengguna dapat memilih GLB sendiri, mengetik satu kalimat, lalu mengamati mulut saat kalimat diputar. Pengaturan teknis tetap bisa dijangkau tanpa menutupi wajah. Antarmuka memakai bahasa Indonesia.

## Pengalaman pengguna

Saat ini judul muncul dua kali dan kontrol berbagi panel gulir setinggi maksimal 46% layar. Dua kotak centang mengatur tiga mode suara. Uji viseme dan pencahayaan bercampur.

- **Awal.** Satu judul Lipsync Studio. Tombol utama Pilih file .glb dengan penjelasan bahwa file dibaca di perangkat. Tidak ada avatar bawaan. Saat memuat, tampilkan nama file dan status. Jika gagal, jelaskan masalah dan sediakan pilihan ulang.
- **Setelah memilih.** Header berisi nama file dan Ganti GLB. Di desktop, pratinjau mengisi sekitar dua pertiga lebar layar. Letakkan jumlah viseme yang cocok, pilihan Wajah/Badan dan pemutar di tepi area ini. Jangan tutupi mulut. Tampilkan pemutar hanya untuk audio yang bisa diputar ulang.
- **Suara.** Tampilkan kolom kalimat, jumlah karakter, pilihan tunggal Perangkat (awal), ElevenLabs atau Tanpa suara, serta kontrol yang berlaku untuk mode aktif. Bedakan Ucapkan dan Berhenti dari Putar contoh dan Buka JSON. Jelaskan bahwa rekaman contoh tetap. Pertahankan isi teks saat berpindah mode.
- **Gerak.** Kelompokkan klip, jeda gerak, ekspresi, arah pandang dan pencahayaan. Jeda gerak tidak menjeda rekaman.
- **Uji viseme.** Tampilkan tombol bentuk mulut, laporan kecocokan model, kontrol manual dan reset. Panel tetap dapat diakses bila sebagian viseme hilang.
- **Umpan balik.** Bedakan waktu per karakter, awal kata dan perkiraan. Tampilkan status siap, menunggu, bermain, dijeda, selesai atau gagal sesuai kondisi. Gunakan teks dan ikon selain warna. Bedakan tombol untuk mengulang audio dari permintaan suara baru yang memakai kuota.
- **Visual.** Tema grafit, latar pratinjau biru keabu-abuan, aksen hijau limau pada aksi utama dan pilihan aktif. Pertahankan kontras pada tema terang. Gunakan jarak kelipatan 4 px dan kontrol sentuh utama minimal 44 px. Avatar dan nama file di mockup hanya ilustrasi.
- **HP.** Pratinjau di atas panel. Jaga agar wajah terlihat saat memutar. Saat mengetik, pastikan keyboard tidak membuat teks atau tombol utama tak terjangkau. Hindari gulir horizontal dan panel gulir bertumpuk.

## Struktur dan konvensi

HTML dan CSS di `index.html`, interaksi dan tampilan Three.js 0.179.1 di `src/app.mjs`. Pertahankan ID kontrol yang digunakan aplikasi bila memungkinkan dan pola yang sudah ada seperti `$('stop').onclick=()=>stop()`. Gunakan elemen HTML semantik, label yang terhubung dengan input dan variabel warna CSS. `app.js` dihasilkan oleh esbuild 0.25.10. Logika waktu tetap di `src/sync.mjs`.

## Kriteria penerimaan dan pengujian

- Pada lebar 320, 768, 1024 dan 1440 px, pilih avatar, ganti file, ketik, putar dan hentikan tanpa kontrol terpotong. Pada 1440 × 900, pengguna bisa memulai uji tanpa menggulir. Periksa Zen, fokus keyboard, panah antartab, label pembaca layar dan kontras teks normal minimal 4,5 banding 1.
- Muat ulang tanpa permintaan GLB. Uji pembatalan dan file rusak. Model contoh yang dipilih manual melaporkan 21 viseme dan 8 klip. Pindah tab tidak mengulang audio atau menghapus pengaturan.
- Tampilkan batas ElevenLabs 400 karakter di Vercel dan 2.500 di server lokal. Jika melewati batas, pertahankan teks dan jelaskan cara memperbaikinya sebelum meminta suara. Pilihan mode, putar ulang, demo dan impor JSON tidak boleh mengirim permintaan TTS baru.
- Jalankan `npm ci`, `npm test` (tes Node di `test.mjs` dan `test-tts.mjs`), `npm run build`, `node scripts/package-web.mjs` dan `node server.mjs`. Verifikasi di http://127.0.0.1:3000 dengan contoh lokal serta respons simulasi. Proyek belum memiliki perintah lint atau pemeriksaan tipe tersendiri.

## Batas perubahan

- Selalu pertahankan pemilihan GLB manual, fungsi audio, pencahayaan, animasi dan dukungan JSON. Uji sebelum commit.
- Minta persetujuan sebelum menambah dependensi, mengubah API, konfigurasi deployment atau menggunakan kuota nyata untuk pengujian.
- Jangan menyimpan kunci di klien atau Git, mengunggah model pengguna ke server, atau mengubah bundel secara manual.
- Di luar lingkup tampilan ini ada perubahan algoritme sinkronisasi, pembuatan avatar dan integrasi LLM baru.

## Keputusan desain

Gunakan mockup grafit dan hijau limau, dengan avatar di kiri dan kontrol di kanan.
