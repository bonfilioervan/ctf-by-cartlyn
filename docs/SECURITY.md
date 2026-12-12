# Keamanan — CTF by Cartlyn

Platform CTF secara sengaja memberi pengguna **eksekusi kode** di dalam lab. Karena itu keamanan dirancang berlapis: walaupun satu lapisan gagal, lapisan lain tetap membatasi dampak.

## 1. Docker Lab (prioritas utama)

### Model ancaman
| Ancaman | Mitigasi |
|---|---|
| Escape container ke host | Non-root (uid 1000), `CapDrop: ALL`, `no-new-privileges`, seccomp & AppArmor default Docker (tidak pernah `unconfined`), tanpa `Privileged`, tanpa bind mount / device host, opsi runtime **gVisor** (`LAB_RUNTIME=runsc`) |
| Eskalasi privilege di dalam lab (SUID, sudo) | `no-new-privileges` membuat bit SUID tidak berpengaruh; semua capability bounding set = 0 (terverifikasi: `CapBnd: 0000000000000000`) |
| Memodifikasi image / persistensi | Root filesystem **read-only**; hanya tmpfs kecil (`/tmp` 64MB, `/home/ctf` 32MB, `/run` 1MB) dengan `nosuid,nodev` |
| DoS sumber daya (fork bomb, memory hog) | `PidsLimit`, `Memory` = `MemorySwap` (tanpa swap), `NanoCpus`, ulimit `nofile`/`nproc`/`core`; **batas keras** di kode (1GB RAM, 2 CPU, 512 PID) yang tidak bisa dilampaui konfigurasi admin |
| Lab menyerang internet / dipakai sebagai proxy | Network bridge **internal** (`Internal: true`, masquerade off) — tidak ada rute keluar |
| Lab menyerang lab user lain | `enable_icc=false` pada network lab; setiap container terpisah, tanpa port publish ke host |
| Lab menyerang API / database | Lab tidak berada di network backend; API bukan bagian dari network lab |
| Kebocoran / sharing flag | Flag dinamis dibangkitkan per instance, disuntik lewat **stdin** `docker exec` (tidak lewat env/argv sehingga tidak terlihat di `docker inspect` maupun `env`), disimpan sebagai HMAC. Submit flag milik user lain → ditolak + audit `security.flag_sharing_suspected` + **peringatan otomatis** ke user (bukan ban) |
| Image berbahaya / supply chain | Hanya image yang didaftarkan Admin (allowlist DB), wajib berlabel `cartlyn.lab=true`, wajib tag tetap (bukan `:latest`), divalidasi regex, **tidak di-pull saat runtime** |
| Lab menumpuk / lupa dimatikan | TTL per image, perpanjangan maksimal 2× TTL, **reaper** tiap 15 detik, pembersihan container yatim saat boot, lab user yang di-ban (manual) langsung dihentikan |
| Banyak lab sekaligus | Kuota per user (`LAB_MAX_PER_USER`), global (`LAB_MAX_GLOBAL`), mutex per user (anti race), rate limit start 5/menit |
| API membobol host lewat Docker socket | Di compose, API memakai **docker-socket-proxy** yang hanya mengizinkan endpoint containers/exec/images/networks; socket di-mount read-only ke proxy saja |

### Terminal web
- WebSocket hanya menerima koneksi dengan **Origin** yang diizinkan (anti Cross-Site WebSocket Hijacking) dan JWT valid dari cookie — diverifikasi di middleware handshake sebelum koneksi diterima.
- Hanya pemilik lab yang `RUNNING` dan belum kedaluwarsa yang bisa membuka shell; shell divalidasi terhadap allowlist.
- Batas: 3 sesi per user, input maks 4KB per pesan, token-bucket ~200 pesan/detik, idle timeout 15 menit, sesi ditutup otomatis saat TTL habis.
- Shell dijalankan sebagai uid 1000 di dalam container.

### Yang sudah diuji di container sungguhan
`id` → uid 1000; semua capability 0; tulis ke `/etc` & `/usr/bin` → *Read-only file system*; `wget` ke internet → *Network is unreachable*; fork 120 proses dengan limit 64 → *can't fork*; flag tidak ada di `env`; reaper menghapus container kedaluwarsa; `docker inspect` memastikan tidak ada port binding.

## 2. Autentikasi & sesi
- Google OAuth 2.0 Authorization Code + **PKCE** + parameter **state** (cookie httpOnly 10 menit) — callback dengan state tidak cocok ditolak dan diaudit. Hanya email terverifikasi yang diterima.
- Access token JWT 15 menit, refresh token acak 384-bit 7 hari. Keduanya di cookie **httpOnly**, `SameSite=Lax`, `Secure` di production; refresh token hanya dikirim ke path `/api/auth`.
- Refresh token disimpan sebagai SHA-256, **dirotasi** setiap dipakai. Pemakaian ulang token lama → seluruh *family* sesi dicabut (deteksi pencurian token) + audit.
- User & role dibaca ulang dari database di setiap request → ban dan perubahan role berlaku seketika.
- Dev login hanya aktif bila `DEV_LOGIN_ENABLED=true` **dan** `NODE_ENV≠production`; API menolak start jika dev login aktif di production.

## 3. Otorisasi
- Guard global berurutan: Throttler → Origin (CSRF) → JWT → Role.
- Hierarki role diterapkan di server; UI hanya menyembunyikan menu.
- Creator hanya bisa mengubah challenge miliknya yang berstatus DRAFT/REJECTED; moderator tidak bisa mereview challenge sendiri; moderator tidak bisa ban role setara/lebih tinggi; admin tidak bisa mengubah role/ban dirinya sendiri.

## 4. Flag, anti-cheat & peringatan (tanpa ban otomatis)
- Flag statis disimpan sebagai **HMAC-SHA256** dengan `FLAG_PEPPER` server-side, dibandingkan *constant-time*.
- Hint pada seluruh challenge **selalu gratis** — tidak ada mekanisme "beli hint" yang bisa disalahgunakan untuk memanipulasi poin.
- Rate limit submit 10/menit per IP + lockout 8 jawaban salah/menit per user per challenge (HTTP 429). Lockout dan deteksi flag sharing memicu **peringatan OTOMATIS** (`Warning.automatic = true`, de-dupe per sumber dalam jendela 10 menit) — **platform ini secara sengaja tidak pernah melakukan ban otomatis**; eskalasi ke ban hanya bisa dilakukan manual oleh Moderator/Admin lewat panel moderasi, setelah meninjau konteksnya.
- Jawaban quiz (`answerIndex`) tidak pernah dikirim ke client; `flagHash` tidak pernah ada di respons API (diuji e2e).
- Writeup hanya terbaca setelah solve challenge terkait.
- XP diberikan sekali per challenge **per mode** (context `practice` vs `competitionId` terpisah); unique constraint DB mencegah double-solve akibat race. XP mengalir ke pool terpisah (Practice/Learning/Competition) sehingga tidak ada supresi lintas mode.

## 5. Web hardening
- **CSRF**: setiap request non-GET wajib membawa `Origin`/`Referer` dari `WEB_ORIGIN`.
- **XSS**: markdown dirender tanpa raw HTML, URL hanya `http(s)`/`mailto`/relatif, link eksternal `rel="noopener noreferrer nofollow"`. CSP ketat di Next.js (`frame-ancestors 'none'`, `object-src 'none'`, `connect-src` terbatas). API memakai Helmet dengan CSP `default-src 'none'`.
- **Validasi input**: `ValidationPipe` dengan `whitelist` + `forbidNonWhitelisted` (properti asing ditolak), body JSON maks 256KB, Socket.IO buffer maks 16KB.
- **SQL injection**: semua query lewat Prisma (parameterized); satu raw query memakai `Prisma.sql` template tag.
- **Rate limit** global (default 120/menit) + per endpoint sensitif (login, submit, lab, post).
- **Audit log** untuk login, perubahan role, peringatan (`moderation.warn_user`, `security.auto_warning`), ban manual, review, lab, dan event keamanan (`security.*`) — ditampilkan di Admin Console.
- **Validasi konfigurasi**: API menolak start jika secret < 32 karakter, secret access = refresh, atau masih memakai nilai contoh di production.

## 6. Infrastruktur (compose)
- MySQL & API hanya bind ke `127.0.0.1`.
- Container API & Web: `read_only`, `cap_drop: ALL`, `no-new-privileges`, user non-root.
- Network `dockerapi` internal hanya untuk API ↔ socket proxy.

## 7. Rekomendasi production
Lihat [DEPLOYMENT.md](DEPLOYMENT.md): HTTPS via reverse proxy, gVisor, host Docker khusus lab (terpisah dari host API/DB), rotasi secret, backup database, monitoring audit `security.*`.
