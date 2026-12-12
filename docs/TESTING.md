# Testing

## Unit test — `pnpm test`
**API (Jest, 33 test)** — tanpa database:
- `common.spec.ts`: hashing & verifikasi flag (HMAC, case-sensitive, pepper), flag dinamis, rank & progres, dynamic scoring (monoton, batas minimum), XP, slugify, validasi environment (secret pendek, secret sama, dev login di production).
- `lab-security.spec.ts`: spesifikasi container (non-root, CapDrop ALL, no-new-privileges, read-only, tmpfs nosuid/nodev, limit resource, tanpa port/bind/device, network internal, tanpa flag di env, batas keras), validasi nama image, path flag (anti traversal), injeksi flag via stdin, allowlist shell.
- `guards.spec.ts`: OriginGuard (CSRF) & RolesGuard.

**Web (Vitest)** — format durasi, hierarki role, sinkronisasi rank.

## E2E — `pnpm test:e2e`
Menjalankan NestJS sungguhan terhadap **MySQL** (`DATABASE_URL_TEST`, default database `cartlyn_test` yang dibuat otomatis oleh `docker/mysql/init.sql`). Global setup menjalankan `prisma migrate deploy` + seed (`E2E_SKIP_MIGRATE=1` untuk melewati migrate bila skema sudah diterapkan secara manual).

33 skenario (34 dengan `E2E_LABS=1`):
- Keamanan: health + header, CSRF, anonim ditolak, properti asing ditolak, user ban tidak bisa login.
- Auth: `/auth/me` (termasuk pool XP terpisah `xp`/`learningXp`/`competitionXp`/`totalXp`), atribut cookie, refresh rotation + reuse detection, Google OAuth (provider di-mock: state mismatch & callback sukses).
- Practice, XP & hint gratis: tidak membocorkan `flagHash`, hint terkunci sampai dibuka tapi **selalu gratis** (tidak memotong poin), salah→benar→sudah solve, XP practice tidak memengaruhi pool learning/kompetisi, anti brute-force 429 + **peringatan otomatis tercatat (bukan ban)**, leaderboard all-time per pool (`overall`/`practice`/`learning`/`competition`).
- Learning & Sertifikat: jawaban quiz tidak bocor, gagal/lulus, Learning XP (pool terpisah) sekali per lesson, sertifikat diterbitkan otomatis setelah path tuntas & bisa diverifikasi publik lewat nomor serial.
- Achievement & Feedback: katalog achievement publik dengan progres, achievement ter-grant otomatis setelah solve pertama, feedback challenge hanya setelah solve, feedback umum rate-limited.
- Kompetisi: **selalu terbuka** (tanpa field jadwal), challenge terlihat tanpa join (termasuk anonim), submit otomatis join + dynamic scoring + Competition XP terpisah.
- Role: USER ditolak di studio/admin/moderasi, alur creator→review→approve→terbit (hint tanpa `cost`), creator tidak bisa review/ubah setelah terbit.
- Community & moderasi: writeup terkunci, pengumuman hanya moderator, post/komentar/vote, report → **peringatan** (bukan ban) → user tetap bisa login, report → **ban manual** (tindakan manual tetap tersedia) → sesi langsung invalid, moderator tidak bisa ban admin, moderator bisa memberi peringatan manual langsung.
- Admin: statistik (termasuk `warnings7d`/`certificates`/`feedback`), ubah role, melihat seluruh feedback, validasi lab image (tolak `:latest` & injeksi).
- Notifikasi: user menerima notifikasi & bisa menandai dibaca.
- **Docker lab** (`E2E_LABS=1`): start lab sungguhan → flag dinamis tersimpan → kuota 409 → stop.

## Hasil saat pengembangan
- Unit API: 33/33 lulus · Unit Web: 3/3 lulus · E2E: 33/33 lulus (34/34 termasuk Docker lab).
- Uji manual di container sungguhan: hardening (uid, capability, read-only, tanpa internet, pids limit), terminal WebSocket (Origin asing & tanpa cookie ditolak), reaper TTL, deteksi flag sharing, ketiga lab bisa diselesaikan.
- Uji browser (Chrome headless): login dev → dashboard → start lab → terminal → ambil flag → submit (first blood) → stop lab; halaman kompetisi (selalu terbuka), leaderboard (per pool XP), komunitas, profil (achievement & sertifikat), admin, moderasi (warn/hide/ban), studio, tampilan mobile.
