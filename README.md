# Lip-sync bahasa Indonesia untuk avatar GLB

Pilih avatar, masukkan kalimat di tab **Suara**, lalu klik **Ucapkan**. Untuk mengikuti suara dengan lebih tepat, pilih **ElevenLabs** atau buka JSON yang berisi audio beserta waktu pengucapannya. Mode bawaan **Perangkat** memperkirakan durasi bunyi.

## Coba tanpa API key

Gunakan Node.js 22 atau 24 dan browser dengan WebGL 2. Dari terminal PowerShell, jalankan perintah berikut untuk salinan baru.

```powershell
git clone https://github.com/fawwazzen/test-lip-sync.git
Set-Location test-lip-sync
node server.mjs
```

1. Buka [halaman lokal](http://127.0.0.1:3000) dan klik **Pilih file .glb**. Setiap kali halaman dibuka, pilih lagi avatar dari perangkat. Browser membaca file secara lokal.
2. Untuk pengujian awal, pilih `Model-Ultah-Jas-Sinkron.glb` dari repo. Periksa indikator **21 dari 21 viseme cocok**. Viseme adalah bentuk mulut yang mewakili satu atau beberapa bunyi.
3. Klik **Putar contoh**. Tombol ini selalu memutar rekaman “Halo, Bima…” beserta waktu pengucapannya, meskipun isi kotak teks berubah.
4. Untuk mencoba kalimat sendiri, ketik “Bima makan mi, Papa minum susu.” lalu klik **Ucapkan**. Perhatikan apakah bibir menutup pada B, M, dan P.

## Pakai akun ElevenLabs sendiri

Simpan kunci hanya di server. Jangan masukkan kunci ke halaman, chat, kode sumber, atau `.env.example`. Lihat [pengaturan izin dan kuota API key](https://elevenlabs.io/docs/api-reference/authentication).

### Server lokal

Hentikan server dengan Ctrl+C. Jalankan perintah ini dari folder proyek. File konfigurasi lama akan tetap tersimpan.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Isi `ELEVENLABS_API_KEY` dengan kunci akunmu dan `ELEVENLABS_VOICE_ID` dengan ID suara yang bisa diakses akun tersebut. Simpan file, kemudian jalankan `node --env-file=.env server.mjs`. Git mengabaikan `.env`. Periksa dengan `git check-ignore .env`.

### Vercel

Tambahkan kedua variabel tadi di [Environment Variables proyek Vercel](https://vercel.com/docs/environment-variables/managing-environment-variables) untuk lingkungan yang digunakan, kemudian deploy ulang. File `.env` di laptop hanya berlaku lokal.

| Pengaturan | Lokal | Vercel |
| --- | --- | --- |
| Batas teks per permintaan | 2.500 karakter | 400 karakter |
| Model jika `ELEVENLABS_MODEL_ID` kosong | `eleven_multilingual_v2` | `eleven_flash_v2_5` |

Atur `ELEVENLABS_MODEL_ID` dan ID suara yang sama di kedua lingkungan untuk membandingkan hasil. **Sebelum membuka akses publik**, lindungi endpoint dengan autentikasi dan batas pemakaian. Siapa pun yang bisa mengakses endpoint saat ini bisa memakai kuota pemilik kunci.

### Uji suara

Di tab **Suara**, pilih **ElevenLabs** lalu klik **Ucapkan**. Permintaan baru memakai kuota. Untuk mengulang hasil tanpa permintaan baru, gunakan pemutar di bawah avatar. Jika sudah punya respons JSON lengkap dari ElevenLabs, pilih **Buka JSON**. MP3 saja tidak menyertakan waktu karakter yang dibutuhkan aplikasi.

Pilih **Wajah** untuk memeriksa bibir atau **Badan** untuk melihat animasi. Tab **Gerak** memuat pengaturan ekspresi, animasi dan pencahayaan. Tab **Uji viseme** menampilkan bentuk mulut dan kontrol manual.

## Cara membaca indikator sinkronisasi

| Indikator | Apa yang menggerakkan mulut |
| --- | --- |
| Per karakter | Waktu dari teks yang dinormalisasi penyedia suara (`normalized_alignment`) atau teks asli (`alignment`) dari respons yang sama dengan audio. |
| Per kata | Browser memberi tahu awal kata. Durasi bunyi dalam kata tetap diperkirakan. |
| Perkiraan | Waktu karakter tidak tersedia atau tidak valid. Gerak bisa meleset, terutama pada kalimat panjang. |

- **Selisih tetap sepanjang kalimat** — Mulai dari 0 ms pada **Geser bibir**. Jika bibir terlambat, coba +20 ms. Jika terlalu cepat, coba −20 ms.
- **Selisih makin besar** — Periksa indikator. Dukungan [penanda kata pada suara perangkat](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/boundary_event) berbeda antarbrowser dan suara. Coba ElevenLabs atau JSON dengan waktu karakter. Menggeser semua gerakan dengan nilai tetap tidak memperbaiki perubahan tempo.
- **Bentuk mulut keliru** — Uji tombol A, I, U dan MBP. Periksa apakah GLB memiliki kontrol mulut seperti `Viseme_A` dan `Viseme_MBP`. Model tanpa kontrol yang cocok tidak bisa menampilkan semua bunyi. Gunakan ê untuk e pepet dan é untuk e taling jika perlu.
- **HTTP 503** — Periksa variabel server dan mulai ulang atau deploy ulang. Untuk 429 periksa batas permintaan. Untuk 502 periksa akses suara, model, dan kuota.

## Bisa dipakai dengan berbagai LLM?

Teks bahasa Indonesia dari model bahasa apa pun bisa ditempel ke kotak kalimat. Aplikasi ini belum terhubung langsung ke API LLM atau aliran audio real-time. Model bahasa menghasilkan teks. Mesin text-to-speech menghasilkan suara dan menentukan kapan tiap bunyi terdengar.

Browser mengirim `POST /api/tts` dengan JSON `{"text":"Halo, Bima."}`. Server lokal (`server.mjs`) atau Vercel (`api/tts.js`) memanggil [ElevenLabs dengan waktu karakter](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps). Jika memakai penyedia suara lain, adaptasikan responsnya ke format yang sama.

- `audio_base64` berisi audio MP3 atau WAV.
- `normalized_alignment` atau `alignment` memuat tiga array sejajar yang berisi `characters`, `character_start_times_seconds`, dan `character_end_times_seconds`. Gunakan detik dari rekaman yang sama, termasuk jeda awal.

`src/sync.mjs` mengelompokkan huruf menjadi bunyi bahasa Indonesia. `src/app.mjs` membaca posisi pemutar audio setiap frame dan menerapkan bentuk mulut ke wajah, gigi, dan lidah. Waktu karakter masih merupakan pendekatan terhadap pengucapan fonem.

## Pengembangan

`app.js` sudah disertakan agar demo bisa langsung dijalankan. Setelah mengedit sumber di `src/`, jalankan perintah berikut.

```powershell
npm ci
npm test
npm run build
```

Tes memeriksa model contoh, pemilihan GLB manual, penanda waktu, dan endpoint Vercel dengan respons simulasi. Tes berjalan tanpa memakai kuota ElevenLabs. Untuk menilai hasil visual, ulangi kalimat yang sama dengan avatar dan suara yang akan dipakai.
