# Arsitektur

```
 Browser ──HTTP──▶ Next.js (3000) ──rewrite /api/*──▶ NestJS API (4000) ──Prisma──▶ MySQL
    │                                                     │
    └──────── WebSocket (Socket.IO /terminal) ───────────▶│──dockerode──▶ docker-socket-proxy ──▶ Docker daemon
                                                                                                  │
                                                                         network internal "cartlyn_labs" (tanpa internet)
                                                                         ├─ cartlyn-lab-<id>  (uid 1000, RO rootfs)
                                                                         └─ cartlyn-lab-<id>
```

- **Same-origin**: frontend mem-proxy `/api/*` ke API sehingga cookie httpOnly `SameSite=Lax` berfungsi tanpa CORS. Hanya WebSocket terminal yang terhubung langsung ke API (cookie localhost berlaku lintas port; Origin divalidasi).
- **Prisma tanpa engine Rust**: memakai `engineType = "client"` (query compiler WASM) + driver adapter `@prisma/adapter-mariadb` (kompatibel MySQL 8). Prisma CLI tetap dipakai untuk migrasi.

## Modul API

| Modul | Tanggung jawab |
|---|---|
| `auth` | Google OAuth (PKCE/state), sesi & refresh rotation, dev login |
| `challenges` | daftar & detail practice, submit flag (dipakai ulang kompetisi), hint (selalu gratis), Creator Studio, review moderator |
| `competitions` | kompetisi selalu terbuka (tanpa jadwal/season), auto-join saat submit pertama, dynamic scoring, scoreboard live, manajemen admin |
| `learning` | learning path, lesson, quiz (validasi server), manajemen konten, pemicu penerbitan sertifikat |
| `xp` | ledger XP per kategori (Practice/Learning/Competition) & rank dari `totalXp` |
| `leaderboard` | global all-time, filter per pool XP (overall/practice/learning/competition) |
| `labs` | orkestrasi container (hardening), kuota, TTL reaper, cleanup yatim, terminal gateway |
| `community` | post, komentar, vote, report, moderasi (warn/hide/ban manual) |
| `users` | profil publik, edit profil, dashboard pemain |
| `admin` | statistik, user & role, audit log |
| `audit` | pencatatan aksi sensitif |
| `notifications` | notifikasi in-app (rank up, achievement, sertifikat, peringatan, sistem) |
| `warnings` | peringatan OTOMATIS (spam/flag sharing, de-dupe 10 menit) & manual oleh moderator — **tidak ada ban otomatis** |
| `achievements` | katalog achievement berbasis metrik, evaluasi & grant otomatis setelah solve/lesson/writeup |
| `certificates` | penerbitan sertifikat otomatis saat learning path tuntas, verifikasi publik via nomor serial |
| `feedback` | feedback per-challenge (wajib sudah solve) & feedback umum (rate-limited) |

## Alur submit flag
1. Guard: rate limit → Origin → JWT (user dimuat ulang dari DB) → role.
2. Sudah solve (untuk context ini)? → `alreadySolved`.
3. Lockout: ≥8 salah dalam 60 detik → 429 + **peringatan otomatis** (bukan ban).
4. Cek flag: statis (HMAC constant-time) atau dinamis (cocokkan hash ke instance lab milik user; milik user lain → audit flag sharing + peringatan otomatis).
5. Catat `Submission`.
6. Jika benar → transaksi: hitung first blood, poin penuh (hint gratis, tidak ada potongan), XP masuk ke pool sesuai kategori (`PRACTICE`/`LEARNING`/`COMPETITION`, independen satu sama lain), buat `Solve` (unique `userId+challengeId+context`), tambah `XpEvent` + kolom pool `User` + `User.totalXp`.
7. Efek samping best-effort: notifikasi rank-up, evaluasi & grant achievement baru.

## Alur lab
`POST /labs` → validasi image (allowlist + label) & kuota → buat `LabInstance(STARTING)` → `createContainer` dengan spesifikasi hardening (`lab-security.ts`) → start → (flag dinamis) `docker exec` + stdin menulis flag ke path label `cartlyn.flag.path` → `RUNNING`. Terminal: Socket.IO `term:open` → verifikasi kepemilikan → `docker exec -it /bin/sh` sebagai uid 1000 → stream dua arah. Reaper tiap 15 detik menghentikan yang kedaluwarsa.

## Model data (ringkas)
`User(xp, learningXp, competitionXp, totalXp)`, `Session` · `Challenge`, `Hint` (gratis — tanpa `cost`), `HintUnlock`, `Submission`, `Solve(context)` · `XpEvent(category)` · `LearningPath`, `Lesson`, `QuizQuestion`, `LessonProgress` · `Competition` (tanpa jadwal/season), `CompetitionChallenge`, `CompetitionParticipant` · `LabImage`, `LabInstance` · `Post`, `Comment`, `PostVote`, `Report` · `Notification` · `Warning` · `Achievement`, `UserAchievement` · `Certificate` · `Feedback` · `AuditLog`. Lihat `apps/api/prisma/schema.prisma`.

## Scoring
- Practice: poin penuh challenge (hint gratis, tidak ada potongan); XP masuk pool `xp` (Practice), bonus +10% untuk first blood.
- Kompetisi (selalu terbuka, tanpa jadwal): `value = max(min, ceil(((min−initial)/decay²)·solves² + initial))` (gaya CTFd); skor dikunci saat solve; XP masuk pool `competitionXp` (independen dari `xp`/`learningXp`), ½ dari nilai poin (+10% first blood).
- Learning: menuntaskan lesson (quiz lulus) memberi XP ke pool `learningXp`, terpisah dari Practice/Competition.
- `User.totalXp = xp + learningXp + competitionXp` — dipakai untuk rank & leaderboard "overall"; leaderboard juga bisa difilter per pool (`practice`/`learning`/`competition`).
- Rank: Script Kiddie 0 · Novice 100 · Apprentice 300 · Hacker 700 · Elite 1500 · Cyber Ninja 3000 · Legend 6000.
- Keamanan komunitas: pelanggaran brute-force/flag-sharing memicu **peringatan otomatis** (tidak pernah ban otomatis); moderator tetap bisa memberi peringatan manual atau ban manual lewat panel moderasi.
