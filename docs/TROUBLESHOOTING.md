# Troubleshooting

**`pnpm db:deploy` gagal: Can't reach database server**
MySQL belum siap. Cek `docker compose ps` (status *healthy*), dan `DATABASE_URL` memakai port **3307**.

**`Authentication plugin 'caching_sha2_password'` / `RSA public key is not available`**
Sudah ditangani (`allowPublicKeyRetrieval` di adapter). Pastikan memakai `DATABASE_URL` dari `.env.example`.

**`prisma migrate dev` membuat migrasi baru setelah `migrate deploy`**
Migrasi awal disertakan sebagai SQL. Jika Prisma mendeteksi selisih kecil (mis. urutan index), biarkan ia membuat migrasi lanjutan — data tidak hilang. Untuk mulai bersih: `pnpm db:reset` lalu `pnpm db:seed`.

**`pnpm: command not found`**
Aktifkan lewat Corepack (sudah termasuk di Node.js 20.11+): `corepack enable`, lalu ulangi `pnpm install`. Proyek ini **tidak lagi memakai npm/yarn** — jangan jalankan `npm install` di root, itu akan membuat `package-lock.json` yang konflik dengan `pnpm-lock.yaml`.

**Lab: "Docker daemon tidak tersedia"**
Pastikan Docker Desktop berjalan. Di Linux, user yang menjalankan API harus punya akses ke `/var/run/docker.sock` (grup `docker`). Di Windows, API otomatis memakai `//./pipe/docker_engine`.

**Lab: "Image ... tidak ditemukan di host"**
Jalankan `pnpm labs:build` (atau `docker compose --profile labs build`), lalu cek di Admin → Lab Images → *Verifikasi*.

**Lab gagal start: network / iptables**
Hapus network lama lalu restart API: `docker network rm cartlyn_labs`.

**Terminal: "Origin tidak diizinkan" / "Tidak terautentikasi"**
`WEB_ORIGIN` di `apps/api/.env` harus sama persis dengan URL yang kamu buka (mis. `http://localhost:3000`, bukan `127.0.0.1`). Login ulang bila sesi kedaluwarsa.

**Script entrypoint lab error `\r` di Windows**
Pastikan file `.sh` ber-line-ending LF (sudah diatur `.gitattributes`; jika mengedit manual, set VS Code ke LF).

**Port 3000/4000/3307 sudah dipakai**
Ubah `PORT` (API), `next dev -p`, atau mapping port MySQL di `docker-compose.yml`, lalu sesuaikan `.env`.
