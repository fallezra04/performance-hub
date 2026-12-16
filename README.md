# Performance Hub (Web)

Aplikasi web untuk membaca riwayat latihan lari dari Strava, menghitung beban latihan, lalu menyusun rencana lari dengan mesin aturan. Ada dua mode: **kejar lomba** (periodisasi 5K sampai marathon) dan **latihan harian** (jadwal mingguan easy run, long run, kualitas, dan hari istirahat). Pada mode lomba, Gemini hanya memperkaya detail sesi; rencana deterministik selalu tersedia sebagai fallback.

Aplikasi ini adalah versi web dari proyek skripsi Teknik Informatika. Fokusnya tetap sama: **periodisasi yang dapat diuji**. Setiap rencana wajib lolos invarian sebelum disimpan, baik rencana buatan mesin aturan maupun hasil AI.

## Fitur

- **Onboarding profil** — umur, jenis kelamin, berat, mode latihan, jarak/fokus, tanggal lomba (khusus mode lomba), target waktu, hari latihan, riwayat cedera.
- **Strava OAuth + sinkronisasi inkremental** — token ditukar di server Next.js, aktivitas ditarik dengan throttle 1 req/detik.
- **Beban latihan** — TRIMP Banister (fallback `relative_effort`), CTL 42 hari, ATL 7 hari, ACWR 7:28, monotoni.
- **Rencana periodisasi (mode lomba)** — base/build/peak/deload/taper, volume naik maksimal 10% per minggu, long run ≤ 35%, maksimal 2 sesi kualitas, minimal 1 hari istirahat.
- **Jadwal harian (mode harian)** — blok 8 minggu dengan deload tiap minggu ke-4, long run otomatis di hari terakhir yang tersedia, kualitas maksimal 2 sesi, dan minimal 1 hari istirahat penuh. Setiap hari bisa diubah (easy, long, tempo, interval, recovery, cross, istirahat) lalu diterapkan ke minggu berikutnya. Tombol **Perpanjang 4 minggu** menambah blok baru.
- **AI Coach** — chat dengan konteks profil, mode, beban, rencana aktif, dan aktivitas terakhir; menolak diagnosis medis.
- **Pemilihan model AI** — model Gemini free tier bisa diganti dari tab Coach atau Pengaturan. Pilihan disimpan di `localStorage` dan dikirim bersama setiap permintaan; server memvalidasi id dan memakai model default bila tidak dikenal.
- **Pengaturan dengan simpan/batal** — perubahan profil dan model AI di tab Pengaturan ditahan sebagai draft. Bilah **Simpan perubahan / Batalkan** muncul selama ada perubahan, dan perpindahan tab memunculkan dialog simpan, buang, atau tetap di halaman.
- **AI sebagai enricher** — `/api/ai/plan` menerima draft rule-based mode lomba; hasil AI hanya dipakai bila lolos validator. Timeout, kuota habis, atau JSON rusak → draft dipakai. Jadwal harian selalu dibuat mesin aturan agar pola mingguan konsisten.
- **Login email & password** — halaman `/login` memakai Supabase Auth: masuk dengan email/password atau daftar akun baru. Sesi disimpan sebagai cookie oleh `@supabase/ssr` dan data latihan disinkronkan per akun ke Supabase dengan cache browser. Aplikasi tetap bisa dipakai lewat **mode tamu** tanpa akun.
- **Mode demo** — 12 minggu data lari sintetis untuk demonstrasi tanpa kredensial Strava.
- **Penyimpanan cloud per akun** — profil, aktivitas, metrik, rencana, dan chat disimpan sebagai satu dokumen JSONB di tabel Supabase `user_app_data` dengan Row Level Security per user, lalu di-cache di `localStorage`. Mode tamu tetap lokal. Token Strava disimpan di server pada tabel `app_store` (fallback file lokal bila Supabase belum siap).

## Arsitektur

Satu aplikasi Next.js (App Router) yang menggabungkan UI dan API — tidak ada server Express terpisah.

```
Browser
├─ React 19 + Tailwind 4 (App Router)
│  ├─ mesin aturan TypeScript (builder, validator, beban, pace)
│  ├─ Supabase Auth + PostgREST (baca/tulis user_app_data)
│  ├─ cache localStorage (offline + sinkronisasi tertunda)
│  └─ fetch ke /api/*
└─ Next.js route handlers
   ├─ /proxy.ts         → refresh sesi Supabase
   ├─ /auth/*           → konfirmasi email, keluar, mode tamu
   ├─ /api/strava/*     → Strava API v3
   ├─ /api/ai/*         → Gemini API
   └─ /api/*            → Supabase (tabel app_store)
```

Keputusan penting:

- **Rahasia tidak pernah sampai ke browser.** `STRAVA_CLIENT_SECRET`, `GEMINI_API_KEY`, dan `SUPABASE_SECRET_KEY` hanya dibaca di route handler server. `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` memang publik dan hanya dipakai untuk Supabase Auth.
- **Aturan di kode, bukan di prompt.** Prompt bisa gagal dipatuhi; validator tidak.
- **Data latihan milik pengguna.** Setiap akun menyimpan satu dokumen AppData di tabel `public.user_app_data`; policy RLS `auth.uid() = user_id` membuat publishable key hanya bisa menyentuh baris milik sesi yang sedang login. Browser menyimpan cache `localStorage` agar aplikasi tetap jalan saat offline, lalu mengunggah perubahan dengan debounce ±0,8 detik. Tamu tetap 100% lokal. Hanya token OAuth Strava yang disimpan terpisah di `app_store` karena hanya server yang boleh membacanya.
- **Sesi login di cookie, bukan localStorage.** `@supabase/ssr` menyimpan token di cookie agar server dan browser memakai sesi yang sama; `src/proxy.ts` memperbarui sesi di setiap navigasi.
- **Callback OAuth kembali ke halaman utama** (`/?strava=ok&key=...`), bukan deep link aplikasi Android. Konfirmasi email dan tautan Supabase Auth memakai `/auth/callback?next=/`.

## Struktur folder

```
.
├─ package.json              # skrip root (delegasi ke workspace web)
├─ supabase/
│  └─ migrations/            # SQL app_store + user_app_data (jalankan via SQL Editor)
└─ web/
   ├─ src/app/               # layout, halaman utama, login, globals.css, route handler
   │  ├─ login/              # halaman masuk / daftar akun email & password
   │  ├─ auth/               # konfirmasi email dan signout
   │  └─ api/
   │     ├─ auth/signup/     # daftar akun langsung aktif (opsional)
   │     ├─ auth/guest/      # aktifkan mode tamu
   │     ├─ health/
   │     ├─ strava/{authorize,callback,status,activities,disconnect}/
   │     └─ ai/{plan,chat}/
   ├─ src/components/        # shell, onboarding, today, plan, session, activities, coach, settings, login
   ├─ src/lib/
   │  ├─ engines/            # load, pace, plan-builder, plan-rules, daily, session-spec
   │  ├─ supabase/           # client browser, server, proxy refresh, config
   │  ├─ auth.ts             # tipe viewer, pesan error, validasi next path
   │  ├─ data.ts             # cache localStorage per akun, demo seed, alur rencana & chat
   │  ├─ cloud.ts            # baca/tulis AppData ke Supabase + pesan error
   │  ├─ plan-edit.ts        # ubah sesi harian, terapkan pola, peringatan jadwal
   │  ├─ api-client.ts       # pemanggilan API dari browser
   │  └─ types.ts
   ├─ src/proxy.ts           # refresh cookie sesi Supabase
   ├─ src/server/            # config, supabase, store token, Strava, AI, prompt, validasi
   ├─ .env.example
   └─ next.config.ts
```

## Prasyarat

- Node.js 20.9+ (diuji pada Node 24).
- npm 10+.
- Akun Strava + API application (client id/secret) untuk mode live.
- Gemini API key (opsional; tanpa key, AI nonaktif dan rencana tetap dibuat oleh rule engine).
- Project Supabase (opsional; tanpa itu token OAuth disimpan di file lokal).

## Menjalankan

Dari root project:

```powershell
npm install
Copy-Item web\.env.example web\.env
# isi STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, GEMINI_API_KEY bila tersedia
npm run dev
```

Buka <http://localhost:3000>.

Bila `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` terisi, halaman pertama adalah `/login`. Masuk dengan akun yang sudah terdaftar, buat akun baru lewat tab **Daftar**, atau tekan **Lanjut sebagai tamu**; tamu tetap bisa mencoba seluruh fitur tanpa akun.

Tanpa kredensial Strava, buat profil lalu pilih **Pakai data demo** di layar koneksi untuk mencoba seluruh alur.

### Mencoba dari HP

Pastikan HP dan komputer berada di jaringan Wi-Fi yang sama, lalu buka alamat **Network** yang dicetak `next dev` (mis. `http://192.168.100.17:3000`, bukan `localhost`).

- `next dev` mendengarkan semua antarmuka jaringan. Bila halaman sama sekali tidak terbuka, periksa firewall Windows untuk `node.exe` pada profil jaringan yang aktif (Private/Public), dan pastikan router tidak mengaktifkan *client/AP isolation*.
- Next.js memblokir aset dev (`/_next/*`) dari origin selain localhost, sehingga halaman tampil kosong tanpa JavaScript. `web/next.config.ts` mengumpulkan sendiri semua alamat IPv4 mesin plus nama komputer (`http://nama-pc:3000` dan `http://nama-pc.local:3000`) ke `allowedDevOrigins`; cukup jalankan ulang `npm run dev` setelah IP berubah. Untuk domain tunnel atau hostname lain, isi `ALLOWED_DEV_ORIGINS` (dipisah koma, tanpa `http://` dan tanpa port).
- Login email/password, tombol **Lanjut sebagai tamu**, dan **Keluar** selalu memakai host yang sedang dibuka. Sebelumnya redirect server memakai `localhost`, sehingga di HP tombol tamu/keluar berakhir di alamat `localhost` milik HP itu sendiri.
- Cek cepat dari HP: buka `http://<IP-LAN>:3000/api/health`. Bila JSON `{"ok":true,...}` tampil, jaringan sudah benar dan masalahnya ada di aplikasi; bila tidak, masalahnya di jaringan/firewall.
- Login lewat `http://` (bukan HTTPS) tetap bekerja karena cookie sesi Supabase tidak memakai flag `secure`; cookie tamu hanya diberi `secure` bila halaman memang dibuka lewat HTTPS.

Pemblokiran aset dev hanya berlaku saat `next dev`. Pada `npm run build && npm start` aplikasi bisa diakses dari perangkat lain tanpa konfigurasi tambahan, selama firewall mengizinkan port yang dipakai.

## Build produksi

```powershell
npm run build
npm start
```

`npm run build` menjalankan `next build` di workspace `web`. Hasil build diverifikasi pada Next.js 16.4.6.

### Deploy ke Vercel

1. Impor repo GitHub, lalu set **Root Directory** ke `web` (framework terdeteksi otomatis sebagai Next.js).
2. Isi **Environment Variables** untuk Production (dan Preview): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `AUTH_AUTO_CONFIRM`, plus `GEMINI_API_KEY`/`STRAVA_*` bila dipakai. File `web/.env` tidak ikut ter-commit, jadi variabel harus diisi manual di dashboard.
   - Nama variabel harus sama persis: `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `GEMINI_API_KEY`.
   - Setelah menambah atau mengubah environment variable, **Redeploy** (Deployments → ⋯ → Redeploy). Deployment lama tetap memakai env lama.
   - Cek cepat: `https://domain-kamu/api/health` harus menampilkan `"strava":"configured"` dan `"ai":"configured"`. Bila `"strava":"disabled"`, tombol Hubungkan Strava akan kembali ke aplikasi dengan pesan "Konfigurasi Strava belum lengkap: …".
   - Alternatif tanpa menyalin manual: login sekali (`npx vercel login`), link project (`cd web; npx vercel link`), lalu jalankan `powershell -File scripts/push-vercel-env.ps1` dari root repo. Script membaca `web/.env` dan mengirim 12 variabel (Strava, Gemini, Supabase, auth) ke Production dan Preview; nilai ditampilkan tersamar. Pakai `-DryRun` untuk melihat daftarnya lebih dulu.
3. `PUBLIC_BASE_URL` boleh diisi URL produksi (`https://domain-kamu`), atau dibiarkan kosong. Nilai `localhost` otomatis diabaikan dan diganti host permintaan, sehingga redirect Strava/login tetap benar dari domain mana pun.
   - Di [strava.com/settings/api](https://www.strava.com/settings/api), isi **Authorization Callback Domain** dengan host produksi tanpa `https://` dan tanpa path (mis. `nama-proyek.vercel.app` atau `domain-kamu`). Bila hanya diisi `localhost`, callback dari domain Vercel akan ditolak Strava. Pakai domain **Production**, karena URL *preview* berubah setiap deploy sehingga tidak bisa dipakai sebagai callback tetap.
4. Di Supabase → **Authentication → URL Configuration**, set **Site URL** ke domain produksi dan tambahkan `https://domain-kamu/auth/callback` (juga `http://localhost:3000/auth/callback` untuk pengembangan) ke **Redirect URLs**.
5. **Deployment Protection**: secara default Vercel memberi *Standard Protection* pada URL `*.vercel.app`. Akibatnya semua permintaan (termasuk dari HP) dijawab `302` ke `vercel.com/sso-api` dan aplikasi tidak pernah termuat — ini bukan bug aplikasi. Buka **Project → Settings → Deployment Protection**, lalu matikan *Vercel Authentication* untuk Production (atau gunakan custom domain yang tidak terkena proteksi). Setelah itu `/login` bisa dibuka tanpa login Vercel.
6. Jika memakai `AUTH_AUTO_CONFIRM=1`, `SUPABASE_SECRET_KEY` wajib ada di server Vercel; bila `0`, atur SMTP Supabase agar email konfirmasi terkirim.

Untuk demo AI tanpa memanggil Gemini, set `MOCK_AI=1` di `web/.env`. Endpoint AI akan mengembalikan draft apa adanya (tetap divalidasi) dan chat memberi balasan contoh.

### Memilih model AI

Daftar model ada di `web/src/lib/ai-models.ts` dan dipakai bersama oleh UI dan server. Pilihan disimpan di `localStorage` (`kv.aiModel`) sehingga hanya berlaku di browser tersebut. Permintaan ke `/api/ai/plan` dan `/api/ai/chat` menyertakan field `model`; server memakai `GEMINI_MODEL` hanya bila field itu kosong atau tidak dikenal.

Model free tier yang tersedia di aplikasi:

| Model | Kelas | Catatan |
| --- | --- | --- |
| `gemini-3-flash-preview` | cepat | Gemini 3 Flash (preview di API). |
| `gemini-3.1-flash-lite` | cepat | Lite generasi 3.1, cadangan hemat kuota. |
| `gemini-3.5-flash-lite` | cepat | Default; paling cepat dan hemat kuota. |
| `gemini-3.6-flash` | lambat | Penalaran lebih dalam, 20–40 detik per jawaban. |
| `gemini-3.8-flash` | lambat | Paling kuat di free tier, 20–50 detik per jawaban. |

Kuota free tier dihitung per model per hari. Bila muncul HTTP 429, ganti model atau tunggu kuota pulih. Rencana mode lomba akan otomatis kembali ke rule engine, sedangkan chat menampilkan pesan error di UI.

Model yang sudah tidak tersedia untuk pengguna baru (mis. `gemini-2.5-flash`) akan ditolak Google dengan HTTP 404, jadi server mengubah pesan itu menjadi saran untuk memilih model lain.

## Konfigurasi

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `PUBLIC_BASE_URL` | live | URL publik aplikasi. Dipakai untuk tautan balik Strava (`<PUBLIC_BASE_URL>/api/strava/callback`). Nilai `localhost` diabaikan dan host diambil dari permintaan, jadi aman dibiarkan saat uji LAN atau di Vercel. |
| `STRAVA_CLIENT_ID` | live | Client ID API application Strava. |
| `STRAVA_CLIENT_SECRET` | live | Client secret; hanya dibaca di server. |
| `GEMINI_API_KEY` | opsional | Tanpa key, AI nonaktif dan rencana memakai rule engine. |
| `GEMINI_MODEL` | opsional | Model default di server bila request tidak mengirim `model`. Default `gemini-3.5-flash-lite`. |
| `MOCK_AI` | opsional | `1` untuk balasan AI deterministik saat demo. |
| `ALLOWED_DEV_ORIGINS` | opsional | Origin tambahan untuk `next dev` (hostname saja, dipisah koma). IP LAN terdeteksi otomatis. |
| `DATA_DIR` | opsional | Lokasi penyimpanan token OAuth cadangan bila Supabase tidak tersedia. Default `./.data`. |
| `SUPABASE_URL` | opsional | URL project, mis. `https://<ref>.supabase.co`. Tanpa ini penyimpanan memakai file lokal. |
| `SUPABASE_PUBLISHABLE_KEY` | opsional | Key publik (`sb_publishable_...`). Aman di klien dan dipakai server untuk cek koneksi. |
| `SUPABASE_SECRET_KEY` | opsional | Key rahasia (`sb_secret_...`) untuk menulis ke tabel `app_store`. Hanya server. |
| `SUPABASE_JWKS_URL` | opsional | JWKS Auth. `@supabase/ssr` menemukannya otomatis dari project URL; isi hanya bila memakai JWKS kustom. |
| `NEXT_PUBLIC_SUPABASE_URL` | login | URL project yang sama, dibaca browser untuk Supabase Auth. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | login | Publishable key yang sama, dibaca browser. Bukan secret key. |
| `AUTH_AUTO_CONFIRM` | opsional | `1` membuat pendaftaran akun langsung aktif tanpa email konfirmasi (butuh `SUPABASE_SECRET_KEY`). Untuk produksi biarkan `0`. |

### Strava OAuth

1. Buat API application di <https://www.strava.com/settings/api>.
2. Set **Authorization Callback Domain** ke host aplikasi. Strava menolak `localhost`, jadi untuk pengujian gunakan tunnel HTTPS (mis. `cloudflared tunnel --url http://localhost:3000`) dan set `PUBLIC_BASE_URL` ke URL tunnel.
   - Untuk memastikan host mana yang harus diisi, buka `https://<domain-kamu>/api/strava/authorize?key=demo-browser-key&dry=1`; respons JSON menampilkan `callbackDomain`. Isi kolom Strava dengan nilai itu (tanpa `https://`, tanpa path).
   - Bila Strava menjawab `{"resource":"Application","field":"redirect_uri","code":"invalid"}`, artinya `callbackDomain` di atas belum sama dengan isi setelan Strava.
3. Setelah izin diberikan, browser kembali ke halaman utama, aplikasi menandai Strava terhubung, lalu menyinkronkan aktivitas.

### Supabase

Token Strava disimpan di tabel `app_store` (PostgreSQL/JSONB) memakai secret key di server. Data latihan pengguna disimpan di tabel `user_app_data` dan diakses browser lewat sesi Supabase + RLS. Tanpa konfigurasi Supabase, aplikasi otomatis memakai `web/.data/store.json` untuk token dan `localStorage` untuk data latihan (mode tamu).

Langkah aktivasi:

1. Isi `web/.env`:

   ```dotenv
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   SUPABASE_SECRET_KEY=sb_secret_...
   SUPABASE_JWKS_URL=https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

2. Jalankan kedua migrasi di **SQL Editor** dashboard Supabase (atau `supabase db push`):

   - `supabase/migrations/20261211000000_app_store.sql` — token Strava, RLS tanpa policy, hanya secret key.
   - `supabase/migrations/20261214000000_user_app_data.sql` — data latihan per user, RLS `auth.uid() = user_id`.

3. Restart `npm run dev` (variabel `.env` dibaca saat server start), lalu cek:

   ```powershell
   Invoke-RestMethod "http://localhost:3000/api/health?deep=1"
   ```

   `storage.backend` harus `supabase` dan `supabase.reachable` bernilai `true`.

Catatan keamanan:

- `SUPABASE_SECRET_KEY` melewati RLS. Hanya boleh ada di `.env` server, jangan diberi prefix `NEXT_PUBLIC_`, dan jangan di-commit.
- Tabel `app_store` mengaktifkan RLS tanpa policy, sehingga publishable/anon key tidak bisa membaca token. Hanya secret key (route handler) yang punya akses.
- Tabel `user_app_data` memberi akses `select/insert/update/delete` hanya ke role `authenticated`, dengan policy yang mencocokkan `auth.uid()` ke `user_id`. Role `anon` dicabut total, jadi tamu dan pengunjung tanpa sesi tidak bisa membaca tabel.
- Bila SQL belum dijalankan, browser menampilkan pesan "Tabel cloud belum dibuat" dan data tetap aman di `localStorage`; server token memakai file lokal agar aplikasi tetap bisa dipakai.
- `SUPABASE_JWKS_URL` opsional; `@supabase/ssr` menemukan JWKS otomatis dari project URL saat memverifikasi token.

### Login email & password (Supabase Auth)

Halaman `/login` punya dua tab: **Masuk** (email + password) dan **Daftar** (nama, email, password, ulangi password), plus tombol **Lanjut sebagai tamu**. Akun dan password dikelola Supabase Auth; aplikasi tidak pernah menyimpan password sendiri. Akun yang sama bisa dipakai untuk masuk dari perangkat mana pun.

1. **Supabase Dashboard** → *Authentication* → *Providers* → **Email**: pastikan provider email aktif.
2. **Authentication** → *URL Configuration*:
   - *Site URL*: `http://localhost:3000` (ganti dengan URL produksi saat deploy).
   - *Redirect URLs*: `http://localhost:3000/auth/callback` dan `https://<domain-produksi>/auth/callback`. URL ini dipakai tautan konfirmasi email.
3. Isi `web/.env` lalu restart `npm run dev`:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   SUPABASE_SECRET_KEY=sb_secret_...   # hanya bila memakai AUTH_AUTO_CONFIRM=1
   AUTH_AUTO_CONFIRM=0                 # 1 = pendaftaran langsung aktif (demo)
   ```

4. Buka <http://localhost:3000/login> → tab **Daftar** → isi data → akun dibuat.
5. Verifikasi: `GET /api/health` → `auth.configured` bernilai `true`.

Cara kerja pendaftaran:

- **`AUTH_AUTO_CONFIRM=1`** (disarankan untuk demo/skripsi) — formulir memanggil `POST /api/auth/signup`. Route ini membuat akun lewat Supabase Admin API dengan `email_confirm: true`, lalu langsung membuat sesi cookie lewat `signInWithPassword`, sehingga pengguna masuk tanpa email konfirmasi. Route ini butuh `SUPABASE_SECRET_KEY`, dibatasi 5 percobaan / 10 menit per IP, dan menolak email duplikat dengan pesan yang jelas.
- **`AUTH_AUTO_CONFIRM=0`** (default, cocok untuk produksi) — formulir memanggil `supabase.auth.signUp` di browser. Supabase mengirim email konfirmasi; tautannya kembali ke `/auth/callback`, sesi dibuat di server, lalu pengguna diarahkan ke aplikasi. Selama email belum dikonfirmasi, login ditolak dengan pesan "Email belum dikonfirmasi".

Perilaku akun:

- **Mode tamu** menyetel cookie `ph_guest` (30 hari) dan memakai key `localStorage` lama `performancehub.web.v1`. Data tamu tidak pernah dikirim ke cloud. Masuk ke akun menghapus cookie tamu.
- Saat akun pertama kali masuk, data tamu dipindahkan ke key `performancehub.web.v1.user.<uuid>` lalu diunggah ke cloud bila akun itu belum punya data. Akun berikutnya memakai key masing-masing.
- **Sinkronisasi cloud** berjalan otomatis: perubahan lokal disimpan ke `localStorage` seketika dan diunggah ke `user_app_data` setelah ±0,8 detik. Buka akun yang sama di perangkat lain untuk memuat data terbaru; tombol **Sinkronkan sekarang** di Pengaturan memaksa muat/unggah dan menampilkan status (memuat, menyimpan, tersimpan, atau gagal).
- **Konflik data** memakai aturan "perubahan lokal tertunda menang". Saat halaman dibuka, data cloud dimuat bila perangkat ini tidak punya perubahan yang belum terunggah; bila ada perubahan tertunda, perubahan itu yang diunggah. Untuk akun baru yang cloud-nya masih kosong, data tamu yang baru dipindahkan ikut diunggah. Setelah itu berlaku last-write-wins per akun.
- **Keluar** (`POST /auth/signout`, tombol di Pengaturan) hanya menghapus sesi. Profil, rencana, dan riwayat akun tetap tersimpan di cloud dan cache perangkat, lalu pulih saat masuk lagi. Di mode tamu, tombol **Keluar dari mode tamu** menghapus cookie `ph_guest` dan kembali ke `/login`; data tamu di browser tidak dihapus.
- **Hapus semua data** menghapus cache `localStorage` dan baris cloud milik akun. Tamu hanya menghapus data perangkat.
- Pesan error Supabase diterjemahkan ke langkah perbaikan: email/password salah, email belum dikonfirmasi, email sudah terdaftar, password terlalu lemah, terlalu banyak percobaan, tabel belum dibuat, akses RLS ditolak, sesi kedaluwarsa, atau jaringan bermasalah.
- Bila Supabase Auth belum dikonfigurasi, aplikasi berjalan seperti sebelumnya tanpa gate login (semua orang otomatis tamu).


## API

| Method | Path | Fungsi |
| --- | --- | --- |
| GET | `/login` | Halaman masuk / daftar akun email & password, atau mode tamu. |
| GET | `/auth/callback` | Menukar code/token konfirmasi Supabase menjadi sesi cookie, lalu redirect ke `next`. |
| POST | `/auth/signout` | Menghapus sesi Supabase dan cookie tamu, kembali ke `/login`. |
| POST | `/api/auth/signup` | Membuat akun langsung aktif + sesi (hanya bila `AUTH_AUTO_CONFIRM=1`). |
| POST | `/api/auth/guest` | Menyetel cookie tamu 30 hari lalu redirect ke `/`. |
| GET | `/api/health` | Status server, versi, mode AI, konfigurasi auth, dan backend penyimpanan. `?deep=1` mem-ping Supabase. |
| GET | `/api/strava/authorize` | Mengalihkan ke halaman izin Strava. |
| GET | `/api/strava/callback` | Menukar code, menyimpan token, redirect ke `/?strava=...`. |
| GET | `/api/strava/status` | Cek apakah token tersedia. |
| GET | `/api/strava/activities` | Tarik aktivitas sejak waktu tertentu. |
| POST | `/api/strava/disconnect` | Hapus token tersimpan. |
| POST | `/api/ai/plan` | Perkaya draft rencana; hasil divalidasi ulang. Body opsional `model`. |
| POST | `/api/ai/chat` | Chat coach dengan konteks latihan. Body opsional `model`. |

## Penyimpanan data

**Akun** — satu dokumen `AppData` (profil, aktivitas, metrik, rencana, chat, kv) disimpan di `public.user_app_data`:

| Kolom | Isi |
| --- | --- |
| `user_id` | UUID Supabase Auth, primary key. |
| `data` | Dokumen JSONB berisi seluruh `AppData` (versi skema 1). |
| `created_at`, `updated_at` | Waktu dibuat/diubah; `updated_at` diperbarui trigger. |

RLS membatasi `select/insert/update/delete` ke baris dengan `user_id = auth.uid()`, sehingga setiap akun hanya bisa membaca datanya sendiri meski memakai publishable key. Browser mengakses tabel lewat `web/src/lib/cloud.ts`.

**Cache browser** — `localStorage` tetap dipakai agar aplikasi langsung terbuka dan tetap bisa dipakai offline:

- Tamu: `performancehub.web.v1` (tidak pernah diunggah).
- Akun: `performancehub.web.v1.user.<uuid-supabase>`.
- Metadata sinkronisasi: `<key>.meta` (`pending`, `localUpdatedAt`, `syncedAt`).
- Saat akun pertama masuk, data tamu dipindahkan otomatis ke key akun tersebut lalu diunggah bila cloud akun masih kosong.

**Token Strava** disimpan di server: tabel Supabase `app_store` bila `SUPABASE_URL` + `SUPABASE_SECRET_KEY` terisi, atau file `DATA_DIR/store.json` sebagai fallback. Tabel ini RLS tanpa policy; hanya secret key yang bisa membacanya. Sesi login berada di cookie yang dikelola `@supabase/ssr`, bukan di `localStorage`.

Status backend aktif bisa dilihat di `GET /api/health` → `storage.backend` (`supabase` atau `file`) beserta `storage.lastError` bila Supabase gagal diakses.

### Cara memindahkan data lama

Data `localStorage` lama tidak perlu diekspor manual:

1. Pastikan kedua migrasi Supabase sudah dijalankan dan `NEXT_PUBLIC_SUPABASE_*` terisi.
2. Buka aplikasi, masuk dengan akun (atau daftar dulu) dari browser yang menyimpan data lama.
3. Data tamu (atau data akun di perangkat itu) otomatis diunggah ke `user_app_data`.
4. Buka akun yang sama di perangkat lain; data dimuat dari cloud.

Bila sebelumnya sudah ada data cloud untuk akun tersebut, data cloud dipakai dan data tamu di perangkat itu tidak menimpanya (key tamu tetap dibersihkan setelah migrasi); perubahan lokal yang belum terunggah tetap diunggah terlebih dahulu.

## Pengujian

```powershell
cd web
npx tsc --noEmit     # typecheck
npm run build        # build produksi
```

Pemeriksaan manual yang sudah dilakukan: halaman login (desktop/mobile, mode masuk & daftar), validasi formulir, redirect gate ke `/login`, mode tamu lewat cookie `ph_guest`, signout, onboarding mode lomba dan harian, mode demo, dashboard, jadwal mingguan, ubah sesi per hari, terapkan pola ke minggu berikutnya, perpanjang jadwal, rencana lomba, detail sesi, aktivitas, coach, pengaturan, dan sinkronisasi (mock AI).

Login email/password diuji end-to-end dengan Chrome headless (17/17 lulus):

- Daftar akun baru lewat tab **Daftar** dengan `AUTH_AUTO_CONFIRM=1` → sesi cookie langsung aktif dan halaman utama terbuka.
- Onboarding + data demo → dokumen muncul di `user_app_data` milik user tersebut (RLS lolos).
- **Keluar** → halaman utama terkunci lagi; login ulang di konteks browser baru (tanpa cache) → profil dan jadwal dimuat dari cloud.
- Password salah → pesan "Email atau password salah."; daftar dengan email yang sama → pesan "Email sudah terdaftar".
- Tombol **Keluar dari mode tamu** di Pengaturan menghapus cookie tamu dan kembali ke `/login`; halaman utama terkunci lagi sesudahnya.
- Tombol **Lanjut sebagai tamu** tetap berfungsi, tidak ada pageerror/console error tak terduga. User uji dihapus kembali (cascade).

Alur yang sama diuji dari origin LAN (emulasi Pixel 7, `http://<IP-LAN>:3100`, 8/8 lulus): daftar, sesi bertahan setelah reload, cookie Supabase tersimpan di host LAN, tombol **Keluar dari akun** kembali ke `/login` di host LAN, halaman utama terkunci sesudahnya, tombol tamu diarahkan ke host LAN (bukan `localhost`), dan tidak ada 404 aset (`favicon.ico`/`icon.svg` tersedia).

Sinkronisasi cloud diuji end-to-end memakai dua user Supabase sementara dan browser Chrome headless:

- RLS: user hanya bisa insert/select/update/delete barisnya sendiri; user lain tidak melihat atau mengubah baris tersebut; permintaan tanpa sesi ditolak; `updated_at` bergerak setelah upsert.
- Migrasi: data tamu di `localStorage` otomatis diunggah ke `user_app_data` saat login pertama, lalu key tamu dibersihkan.
- Multi-perangkat: perangkat kedua tanpa cache memuat profil dari cloud, perubahan (mode demo, 44 aktivitas) tersimpan otomatis ke cloud, dan perangkat ketiga menerima data terbaru.
- Tidak ada error console atau request gagal selama alur tersebut. User dan baris uji dihapus kembali (cascade).

Login Strava live, Gemini live, dan alur email konfirmasi (`AUTH_AUTO_CONFIRM=0`) belum diuji karena menunggu kredensial/SMTP.

## Catatan akademik

Rencana latihan di aplikasi ini adalah saran berbasis aturan dan bukan pengganti pelatih bersertifikat atau tenaga medis. Validator menjamin konsistensi struktur dan beban, bukan keselamatan individual. Riwayat cedera hanya memicu peringatan, tidak mengubah diagnosis.
