# 🟥⬛ CTF by Cartlyn

Platform **Capture The Flag** full-stack dengan tiga mode bermain, sistem XP & rank, komunitas, dan **Docker lab terisolasi** yang bisa diakses lewat terminal web langsung dari browser.

| Layer | Teknologi |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, xterm.js |
| Backend | NestJS 11, TypeScript, Socket.IO (terminal), dockerode |
| Database | MySQL 8 + Prisma ORM 6 |
| Infrastruktur | Docker, Docker Compose, docker-socket-proxy |
| Package manager | **pnpm** (workspaces) |
| Auth | Google OAuth 2.0 (OIDC + PKCE), JWT di cookie httpOnly, refresh token rotation |

---

## ✨ Fitur

- **Learning Mode** — learning path → lesson (markdown) → quiz (jawaban divalidasi di server) → lab Docker → challenge latihan. Lulus quiz memberi **Learning XP** (pool terpisah). Menuntaskan seluruh lesson sebuah path menerbitkan **Sertifikat** otomatis (bisa diverifikasi publik lewat nomor serial).
- **Practice Mode** — challenge per kategori (Web, Crypto, Forensics, Pwn, Reverse, OSINT, Linux, Misc) & difficulty, **hint selalu GRATIS** (tidak memotong poin), first blood bonus, filter & pencarian, feedback per-challenge (wajib sudah solve).
- **Competition Mode** — kompetisi jeopardy yang **selalu terbuka** (tanpa jadwal/season) sehingga bisa dimainkan kapan saja: submit otomatis membuatmu join, **dynamic scoring** (nilai turun per solve), first blood, scoreboard live, challenge khusus kompetisi.
- **XP & Rank** — tiga pool XP yang **terpisah**: Practice, Learning, dan Competition (`User.xp/learningXp/competitionXp`), dijumlahkan jadi `totalXp` untuk rank & leaderboard. 7 tier rank (Script Kiddie → Legend), XP sekali per challenge per mode (anti-farming).
- **Leaderboard** — **global all-time**, bisa difilter per pool XP (overall / practice / learning / competition).
- **Challenge system** — Creator Studio (draft → review → terbit), review Moderator (tidak boleh review milik sendiri), flag di-hash HMAC-SHA256, **flag dinamis per instance lab** + deteksi flag sharing.
- **Terminal web & Docker lab** — start/stop/perpanjang lab, kuota per user & global, TTL auto-hapus, terminal xterm.js via WebSocket ke `docker exec`.
- **Achievement** — katalog 12 achievement berbasis metrik (solve, first blood, lesson, path, kompetisi, rank, writeup), dievaluasi & diberikan otomatis.
- **Notifikasi** — notifikasi in-app (bell icon) untuk rank up, achievement, sertifikat, peringatan, dan pengumuman sistem.
- **Dashboard** — dashboard pemain (rank, breakdown XP per pool, progres, lab aktif, rekomendasi, jumlah sertifikat/achievement/peringatan) & Admin Console (statistik, user/role, lab image, lab aktif, kompetisi, konten learning, feedback, audit log).
- **Community** — forum (diskusi, pertanyaan, writeup terkunci sampai solve, pengumuman), komentar, vote, laporan → moderasi (sembunyikan konten / **peringatan** / ban manual).
- **Keamanan perilaku** — pelanggaran (brute-force, flag sharing) memicu **peringatan OTOMATIS**, **bukan ban otomatis**. Ban hanya bisa dilakukan manual oleh Moderator/Admin.
- **Role** — `USER` < `CREATOR` < `MODERATOR` < `ADMIN`, ditegakkan di API (guard) dan UI.
- **Security** — lihat [docs/SECURITY.md](docs/SECURITY.md).

---

## 🚀 Menjalankan secara lokal (VS Code)

### Prasyarat
- **Node.js 20.11+** (disarankan 22, lihat `.nvmrc`)
- **Docker Desktop** (Windows/macOS) atau Docker Engine (Linux) — untuk MySQL & lab
- VS Code (ekstensi yang direkomendasikan akan ditawarkan otomatis)

### Langkah

```bash
# 1. Salin konfigurasi environment
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
#    (Windows PowerShell: copy apps\api\.env.example apps\api\.env)

# 2. Jalankan MySQL (port 3307 di localhost)
docker compose up -d mysql

# 3. Install dependency (otomatis menjalankan prisma generate) — proyek ini memakai pnpm
corepack enable   # sekali saja, jika pnpm belum tersedia di sistem kamu
pnpm install

# 4. Buat tabel + isi data contoh
pnpm db:deploy
pnpm db:seed

# 5. Build image Docker lab (sekali saja; butuh koneksi ke Docker Hub untuk alpine)
pnpm labs:build
#    alternatif tanpa Node: docker compose --profile labs build

# 6. Jalankan API (http://localhost:4000) + Web (http://localhost:3000)
pnpm dev
```

Buka **http://localhost:3000** → **Login** → pilih akun di panel *Development login* (mis. `neo_red`, `creator_rex`, `mod_nova`, `cartlyn_admin`).

> Di VS Code semua langkah di atas tersedia sebagai **Tasks** (`Ctrl+Shift+P` → *Run Task*) dan konfigurasi debug di tab **Run and Debug** (`Full stack (API + Web)`).

### Mengaktifkan login Google
Isi `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` di `apps/api/.env`. Panduan lengkap: [docs/GOOGLE_OAUTH.md](docs/GOOGLE_OAUTH.md). Isi `ADMIN_EMAILS` dengan email Google kamu agar otomatis menjadi Admin.

### Full stack di Docker (opsional)
```bash
cp apps/api/.env.example apps/api/.env
docker compose --profile labs build
docker compose --profile full up -d --build
```
API otomatis menjalankan migrasi dan seed (jika database kosong). Akses Docker dari API melewati `docker-socket-proxy` (bukan socket langsung).

---

## 🧪 Testing

```bash
pnpm test             # unit test API (Jest, 33 test) + Web (Vitest)
pnpm test:e2e         # e2e API terhadap MySQL sungguhan (database cartlyn_test), 33 test
E2E_LABS=1 pnpm test:e2e   # + uji Docker lab sungguhan (butuh image lab sudah di-build), 34 test
```
Detail: [docs/TESTING.md](docs/TESTING.md).

---

## 📁 Struktur

```
cartlyn-ctf/
├── apps/
│   ├── api/                 NestJS API
│   │   ├── prisma/          schema.prisma, migrations/, seed.ts
│   │   ├── src/
│   │   │   ├── auth/        Google OAuth (PKCE), sesi, refresh rotation, dev login
│   │   │   ├── challenges/  practice, creator studio, review moderator
│   │   │   ├── competitions/ dynamic scoring, scoreboard, freeze
│   │   │   ├── learning/    path, lesson, quiz
│   │   │   ├── labs/        docker.service, lab-security (hardening), reaper, terminal.gateway
│   │   │   ├── community/   post, komentar, vote, laporan, moderasi, ban
│   │   │   ├── admin/ users/ leaderboard/ xp/ audit/ common/ config/
│   │   └── test/            e2e test
│   └── web/                 Next.js frontend
│       ├── app/             halaman (dashboard, learn, practice, competitions, labs, community, studio, moderation, admin, ...)
│       ├── components/      UI cyberpunk, terminal, lab panel, challenge view, admin tabs
│       └── lib/             api client, hooks, rank, format
├── labs/                    Dockerfile image lab (linux-basics, web-recon, log-forensics)
├── docker/                  init MySQL, entrypoint API
├── docs/                    dokumentasi
├── scripts/build-labs.mjs
└── docker-compose.yml
```

## 📚 Dokumentasi
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — arsitektur, alur data, model database
- [SECURITY.md](docs/SECURITY.md) — model ancaman & kontrol keamanan (terutama Docker lab)
- [API.md](docs/API.md) — daftar endpoint REST & WebSocket
- [SEED_DATA.md](docs/SEED_DATA.md) — akun contoh & solusi challenge (khusus development)
- [GOOGLE_OAUTH.md](docs/GOOGLE_OAUTH.md) — setup Google Cloud Console
- [TESTING.md](docs/TESTING.md) — cakupan test
- [DEPLOYMENT.md](docs/DEPLOYMENT.md) — checklist production
- [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)
