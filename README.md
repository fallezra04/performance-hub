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
- **Login Google (opsional)** — halaman `/login` memakai Supabase Auth. Sesi disimpan sebagai cookie http-only oleh `@supabase/ssr`, callback ditukar di server, dan data latihan dipisahkan per akun di browser. Selama provider Google belum diaktifkan, aplikasi tetap bisa dipakai lewat **mode tamu**.
- **Mode demo** — 12 minggu data lari sintetis untuk demonstrasi tanpa kredensial Strava.
- **Penyimpanan lokal per akun** — profil, aktivitas, metrik, rencana, dan chat disimpan di `localStorage`. Tamu memakai key lama; akun Google memakai key berakhiran user id. Token Strava disimpan di server pada tabel Supabase `app_store` (fallback file lokal bila Supabase belum siap).

## Arsitektur

Satu aplikasi Next.js (App Router) yang menggabungkan UI dan API — tidak ada server Express terpisah.

```
Browser
├─ React 19 + Tailwind 4 (App Router)
│  ├─ mesin aturan TypeScript (builder, validator, beban, pace)
│  ├─ Supabase Auth (cookie sesi via @supabase/ssr)
│  ├─ localStorage per akun
│  └─ fetch ke /api/*
└─ Next.js route handlers
   ├─ /proxy.ts         → refresh sesi Supabase
   ├─ /auth/*           → callback OAuth Google, keluar, mode tamu
   ├─ /api/strava/*     → Strava API v3
   ├─ /api/ai/*         → Gemini API
   └─ /api/*            → Supabase (tabel app_store)
```

Keputusan penting:

- **Rahasia tidak pernah sampai ke browser.** `STRAVA_CLIENT_SECRET`, `GEMINI_API_KEY`, dan `SUPABASE_SECRET_KEY` hanya dibaca di route handler server. `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` memang publik dan hanya dipakai untuk Supabase Auth.
- **Aturan di kode, bukan di prompt.** Prompt bisa gagal dipatuhi; validator tidak.
- **Data latihan milik pengguna browser.** Tidak ada sinkronisasi antar perangkat; menghapus data browser berarti menghapus profil dan rencana. Setiap akun Google punya key `localStorage` sendiri, dan data tamu dipindahkan ke akun pertama yang masuk. Hanya token OAuth Strava yang hidup di Supabase agar callback OAuth tetap bekerja setelah restart server.
- **Sesi login di cookie, bukan localStorage.** `@supabase/ssr` menyimpan token di cookie http-only; `src/proxy.ts` memperbarui sesi di setiap navigasi.
- **Callback OAuth kembali ke halaman utama** (`/?strava=ok&key=...`), bukan deep link aplikasi Android. Callback Google memakai `/auth/callback?next=/`.

## Struktur folder

```
.
├─ package.json              # skrip root (delegasi ke workspace web)
├─ supabase/
│  └─ migrations/            # SQL tabel app_store (jalankan via SQL Editor)
└─ web/
   ├─ src/app/               # layout, halaman utama, login, globals.css, route handler
   │  ├─ login/              # halaman masuk Google / tamu
   │  ├─ auth/               # callback OAuth dan signout
   │  └─ api/
   │     ├─ auth/guest/      # aktifkan mode tamu
   │     ├─ health/
   │     ├─ strava/{authorize,callback,status,activities,disconnect}/
   │     └─ ai/{plan,chat}/
   ├─ src/components/        # shell, onboarding, today, plan, session, activities, coach, settings, login
   ├─ src/lib/
   │  ├─ engines/            # load, pace, plan-builder, plan-rules, daily, session-spec
   │  ├─ supabase/           # client browser, server, proxy refresh, config, provider check
   │  ├─ auth.ts             # tipe viewer, pesan error, validasi next path
   │  ├─ data.ts             # localStorage per akun, sync, demo seed, alur rencana & chat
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

Bila `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` terisi, halaman pertama adalah `/login`. Tekan **Lanjutkan dengan Google** atau **Lanjut sebagai tamu**; tamu tetap bisa mencoba seluruh fitur tanpa akun.

Tanpa kredensial Strava, buat profil lalu pilih **Pakai data demo** di layar koneksi untuk mencoba seluruh alur.

### Mencoba dari HP

Pastikan HP dan komputer berada di jaringan Wi-Fi yang sama, lalu buka alamat **Network** yang dicetak `next dev` (mis. `http://192.168.100.43:3000`).

Next.js memblokir aset dev (`/_next/*`) dari origin selain localhost, sehingga halaman akan tampil kosong tanpa JavaScript. Karena itu `web/next.config.ts` mengumpulkan sendiri semua alamat IPv4 mesin dan memasukkannya ke `allowedDevOrigins`; cukup jalankan ulang `npm run dev` setelah IP berubah. Untuk domain tunnel atau hostname lain, isi `ALLOWED_DEV_ORIGINS` (dipisah koma, tanpa `http://` dan tanpa port).

Pemblokiran ini hanya berlaku saat `next dev`. Pada `npm run build && npm start` aplikasi bisa diakses dari perangkat lain tanpa konfigurasi tambahan, selama firewall mengizinkan port yang dipakai.

## Build produksi

```powershell
npm run build
npm start
```

`npm run build` menjalankan `next build` di workspace `web`. Hasil build diverifikasi pada Next.js 16.4.6.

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
| `PUBLIC_BASE_URL` | live | URL publik aplikasi. Strava redirect ke `<PUBLIC_BASE_URL>/api/strava/callback`. Kosongkan saat lokal agar memakai origin request. |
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

### Strava OAuth

1. Buat API application di <https://www.strava.com/settings/api>.
2. Set **Authorization Callback Domain** ke host aplikasi. Strava menolak `localhost`, jadi untuk pengujian gunakan tunnel HTTPS (mis. `cloudflared tunnel --url http://localhost:3000`) dan set `PUBLIC_BASE_URL` ke URL tunnel.
3. Setelah izin diberikan, browser kembali ke halaman utama, aplikasi menandai Strava terhubung, lalu menyinkronkan aktivitas.

### Supabase

Token Strava disimpan di tabel `app_store` (PostgreSQL/JSONB) memakai secret key di server. Tanpa konfigurasi Supabase, aplikasi otomatis memakai `web/.data/store.json`.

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

2. Buka **SQL Editor** di dashboard Supabase, tempel isi `supabase/migrations/20261211000000_app_store.sql`, lalu **Run**.

3. Restart `npm run dev` (variabel `.env` dibaca saat server start), lalu cek:

   ```powershell
   Invoke-RestMethod "http://localhost:3000/api/health?deep=1"
   ```

   `storage.backend` harus `supabase` dan `supabase.reachable` bernilai `true`.

Catatan keamanan:

- `SUPABASE_SECRET_KEY` melewati RLS. Hanya boleh ada di `.env` server, jangan diberi prefix `NEXT_PUBLIC_`, dan jangan di-commit.
- Tabel `app_store` mengaktifkan RLS tanpa policy, sehingga publishable/anon key tidak bisa membaca token. Hanya secret key (route handler) yang punya akses.
- Bila SQL belum dijalankan, server mencatat peringatan `PGRST205` lalu memakai file lokal agar aplikasi tetap bisa dipakai.
- `SUPABASE_JWKS_URL` opsional; `@supabase/ssr` menemukan JWKS otomatis dari project URL saat memverifikasi token.

### Login Google (Supabase Auth)

Halaman `/login` menawarkan **Lanjutkan dengan Google** (Supabase Auth) dan **Lanjut sebagai tamu**. Login Google butuh konfigurasi sekali di Google Cloud Console dan dashboard Supabase; tanpa itu tombol Google dinonaktifkan dan mode tamu tetap tersedia.

1. **Google Cloud Console** → *APIs & Services* → *Credentials* → *Create credentials* → *OAuth client ID* → **Web application**.
   - *Authorized JavaScript origins*: `http://localhost:3000` dan URL produksi.
   - *Authorized redirect URIs*: `https://<project-ref>.supabase.co/auth/v1/callback`.
   - Salin **Client ID** dan **Client Secret**.
2. **Supabase Dashboard** → *Authentication* → *Providers* → **Google**: aktifkan provider, tempel Client ID/Secret, lalu **Save**.
3. **Authentication** → *URL Configuration*:
   - *Site URL*: `http://localhost:3000` (ganti dengan URL produksi saat deploy).
   - *Redirect URLs*: `http://localhost:3000/auth/callback` dan `https://<domain-produksi>/auth/callback`. Tambahkan URL LAN atau tunnel bila menguji dari HP.
4. Isi `web/.env` lalu restart `npm run dev`:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

5. Buka <http://localhost:3000/login>, tekan **Lanjutkan dengan Google**, setujui izin, dan aplikasi kembali ke halaman utama. Sesi ditukar di `/auth/callback`; parameter `next` (bila ada) hanya menerima path internal agar tidak menjadi open redirect.
6. Verifikasi: `GET /api/health` → `auth.configured` bernilai `true`. Halaman login juga mengecek `GET /auth/v1/settings`; bila provider Google masih mati, muncul peringatan **Provider Google belum diaktifkan di Supabase** sebelum tombol ditekan.

Perilaku akun:

- **Mode tamu** menyetel cookie `ph_guest` (30 hari) dan memakai key `localStorage` lama `performancehub.web.v1`. Login Google menghapus cookie tamu melalui proxy.
- Saat akun Google pertama kali masuk, data tamu dipindahkan ke key `performancehub.web.v1.user.<uuid>`. Akun berikutnya memakai key masing-masing.
- **Keluar** (`POST /auth/signout`, tombol di Pengaturan) hanya menghapus sesi. Profil, rencana, dan riwayat akun tetap tersimpan dan pulih saat masuk lagi.
- Pesan error Supabase diterjemahkan ke langkah perbaikan: provider belum aktif, redirect URI tidak cocok, client secret salah, izin dibatalkan, atau sesi kedaluwarsa.
- Bila Supabase Auth belum dikonfigurasi, aplikasi berjalan seperti sebelumnya tanpa gate login (semua orang otomatis tamu).


## API

| Method | Path | Fungsi |
| --- | --- | --- |
| GET | `/login` | Halaman masuk Google atau tamu. |
| GET | `/auth/callback` | Menukar code OAuth Google menjadi sesi cookie, lalu redirect ke `next`. |
| POST | `/auth/signout` | Menghapus sesi Supabase dan cookie tamu, kembali ke `/login`. |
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

Data pengguna (profil, aktivitas, metrik, rencana, chat) berada di `localStorage`:

- Tamu: `performancehub.web.v1`.
- Akun Google: `performancehub.web.v1.user.<uuid-supabase>`.
- Saat akun Google pertama masuk, data tamu dipindahkan otomatis ke key akun tersebut.

Token Strava disimpan di server: tabel Supabase `app_store` bila `SUPABASE_URL` + `SUPABASE_SECRET_KEY` terisi, atau file `DATA_DIR/store.json` sebagai fallback. Tidak ada penulisan balik ke Strava dan tidak ada tabel lain di Supabase. Sesi login Google berada di cookie http-only yang dikelola `@supabase/ssr`, bukan di `localStorage`.

Status backend aktif bisa dilihat di `GET /api/health` → `storage.backend` (`supabase` atau `file`) beserta `storage.lastError` bila Supabase gagal diakses.

## Pengujian

```powershell
cd web
npx tsc --noEmit     # typecheck
npm run build        # build produksi
```

Pemeriksaan manual yang sudah dilakukan: halaman login (desktop/mobile, error provider), redirect gate ke `/login`, mode tamu lewat cookie `ph_guest`, signout, onboarding mode lomba dan harian, mode demo, dashboard, jadwal mingguan, ubah sesi per hari, terapkan pola ke minggu berikutnya, perpanjang jadwal, rencana lomba, detail sesi, aktivitas, coach, pengaturan, dan sinkronisasi (mock AI). Login Google end-to-end, login Strava live, dan Gemini live belum diuji karena menunggu kredensial/provider.

## Catatan akademik

Rencana latihan di aplikasi ini adalah saran berbasis aturan dan bukan pengganti pelatih bersertifikat atau tenaga medis. Validator menjamin konsistensi struktur dan beban, bukan keselamatan individual. Riwayat cedera hanya memicu peringatan, tidak mengubah diagnosis.
