# Checklist Production

1. **Secret baru** untuk `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `FLAG_PEPPER` (≥48 byte acak):
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
   ⚠️ Mengganti `FLAG_PEPPER` membuat semua flag lama tidak valid — set ulang flag challenge.
2. `NODE_ENV=production`, `DEV_LOGIN_ENABLED=false` (API menolak start jika masih true).
3. **HTTPS** di depan Next.js (Caddy/Nginx/Traefik). Cookie otomatis `Secure`. Satu domain: `https://ctf.domainmu.com` untuk web dan path `/api` + `/socket.io` di-proxy ke API, lalu set `NEXT_PUBLIC_WS_URL=https://ctf.domainmu.com` dan `WEB_ORIGIN=https://ctf.domainmu.com` (build ulang image web).
4. Google OAuth: tambahkan origin & redirect URI production.
5. **Isolasi lab**:
   - Jalankan Docker lab di **host terpisah** dari database & API (DOCKER_HOST ke host lab melalui socket proxy + TLS).
   - Aktifkan **gVisor**: install `runsc`, daftarkan runtime di Docker, set `LAB_RUNTIME=runsc`.
   - Pertimbangkan *user namespace remap* pada daemon Docker host lab.
   - Atur `LAB_MAX_GLOBAL` sesuai kapasitas RAM (≈ jumlah × memoryMb).
6. Database: user MySQL dengan hak minimal untuk aplikasi, backup terjadwal, jangan ekspos port 3306.
7. Rate limit global bisa diatur via `RATE_LIMIT_PER_MIN`. Jika di belakang lebih dari satu proxy, sesuaikan `trust proxy` di `src/bootstrap.ts`.
8. Pantau audit log `security.*` (flag sharing, refresh token reuse, OAuth state mismatch) di Admin Console.
9. Hapus/ubah challenge contoh dari seed (solusinya ada di `docs/SEED_DATA.md`), atau set `SEED_ON_START=false`.
10. Skala horizontal API: kuota lab per user memakai mutex in-memory — untuk lebih dari satu instance API, pakai sticky session untuk WebSocket dan pindahkan mutex ke Redis/lock DB.
