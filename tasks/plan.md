# Lipsync Studio

Rujukan [desain yang disetujui](../SPEC-lipsync-studio.md). Urutan mengikuti alur pengguna.

1. Buka halaman dan pilih GLB. Tampilkan nama file, pratinjau responsif dan kamera. Susun pengaturan dalam tab Suara, Gerak, Uji viseme. Pertahankan ID yang menghubungkan HTML dan Three.js.
2. Ketik dan putar suara. Beri pilihan tunggal, hitungan karakter sesuai mode, peringatan kuota, kontrol pemutar serta indikator sumber waktu. Gunakan elemen audio yang sama agar perpindahan tab tidak memulai ulang audio.
3. Periksa hasil langkah 1 dan 2 di desktop serta HP. Sesuaikan panduan, periksa paket statis lalu verifikasi hasil deployment.

Urutan ini menjaga perubahan yang menyentuh elemen yang sama tetap konsisten. Uji batas teks bisa terpisah dari pemeriksaan tampilan. Hindari regresi dengan tes GLB manual, pemeriksaan elemen, simulasi TTS dan pembandingan tampilan terhadap mockup. Tidak ada perubahan API, pengaturan Vercel, atau dependensi aplikasi.
