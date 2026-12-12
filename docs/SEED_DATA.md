# Seed Data (khusus development)

> ⚠️ Dokumen ini berisi **solusi** challenge contoh. Jangan publikasikan jika seed dipakai di server publik — ganti flag atau hapus challenge contoh.

`pnpm db:seed` menghapus seluruh data lalu mengisi ulang (idempotent).

## Akun (login via panel *Development login*)
| Username | Role | Keterangan |
|---|---|---|
| `cartlyn_admin` | ADMIN | akses Admin Console |
| `mod_nova` | MODERATOR | review challenge & laporan |
| `creator_rex` | CREATOR | Creator Studio (punya draft, pending, rejected) |
| `neo_red` | USER | #1 leaderboard overall (totalXp tertinggi, campuran Practice/Learning/Competition XP) |
| `trinity_x` | USER | menuntaskan seluruh path **Kriptografi Dasar** → punya **sertifikat** |
| `cipher_cat`, `byte_bandit` | USER | pemain aktif |
| `byte_bandit` | USER | punya **peringatan otomatis** contoh (spam submit) — bukan ban |
| `newbie01` | USER | pemain baru |
| `spammer_bot` | USER | **di-ban** (tidak bisa login) |

XP tiap akun disimpan di tiga pool terpisah (`xp` Practice, `learningXp`, `competitionXp`) yang dijumlahkan jadi `totalXp`. Jalankan `pnpm db:seed` untuk melihat tabel ringkasan XP tiap user di akhir log.

## Challenge & solusi
Hint pada seluruh challenge **selalu gratis** — membukanya tidak memotong poin solve.

| Slug | Kategori | Solusi |
|---|---|---|
| welcome-to-the-grid | MISC | `cartlyn{welcome_to_the_grid}` |
| base-jumper | CRYPTO | Base64 decode → `cartlyn{b4s3_64_is_n0t_encrypti0n}` |
| caesar-red-salad | CRYPTO | ROT13 → `cartlyn{r0t13_1s_ju5t_a_r0tat10n}` |
| hex-marks-the-spot | FORENSICS | hex → ASCII → `cartlyn{h3x_m4rks_th3_sp0t}` |
| binary-whisper | MISC | biner 8-bit → `cartlyn{b1n4ry}` |
| xor-lover | CRYPTO | XOR kunci 0x42 → `cartlyn{x0r_w1th_s1ngl3_byt3}` |
| reverse-the-logic | REVERSE | XOR 7 lalu balik → `cartlyn{r3v3rs3_th3_l0g1c}` |
| metadata-detective | OSINT | URL-decode User Comment → `cartlyn{3x1f_t3lls_s3cr3ts}` |
| lost-in-home | LINUX (lab, **dinamis**) | `find ~ -name "*flag*" 2>/dev/null` |
| grep-the-haystack | LINUX (lab) | `grep -r "cartlyn{" /opt/archive` → `cartlyn{gr3p_th3_h4yst4ck}` |
| robots-never-lie | WEB (lab, **dinamis**) | `wget -qO- 127.0.0.1:8080/robots.txt` → path tersembunyi |
| log-hunter | FORENSICS (lab) | request `data=` berstatus 200 → base64 -d → `cartlyn{l0gs_n3v3r_f0rg3t}` |
| red-night-cipher-stack | CRYPTO (khusus kompetisi) | base64 → ROT13 → `cartlyn{l4y3rs_up0n_l4y3rs}` |
| red-night-double-hex | FORENSICS (khusus kompetisi) | hex → base64 → `cartlyn{d0ubl3_tr0ubl3}` |
| sqli-sandbox-pending | WEB | status PENDING_REVIEW (demo moderasi) |
| draft-steg-cat, rejected-guessy | — | DRAFT / REJECTED (demo Creator Studio) |

## Kompetisi
Kompetisi **selalu terbuka** — tidak ada jadwal mulai/selesai/freeze/kuota peserta, bisa dimainkan kapan saja. Menyelesaikan challenge kompetisi memberi XP ke pool **Competition** (terpisah dari Practice/Learning) dan otomatis membuatmu join (tidak perlu memanggil endpoint join secara eksplisit).
- **Cartlyn Red Night CTF** (`red-night-ctf`) — arena jeopardy utama, dynamic scoring, 5 challenge.
- **Cartlyn Beginner Arena** (`beginner-arena`) — arena ramah pemula, 3 challenge mudah.
- **Cartlyn Crypto Wars** (`crypto-wars`) — arena khusus kriptografi, 2 challenge.

## Learning path & Sertifikat
Linux Fundamentals (3 lesson, lab) · Kriptografi Dasar (3 lesson) · Web Security 101 (3 lesson, lab). Menuntaskan seluruh lesson sebuah path menerbitkan **Certificate** otomatis — `trinity_x` sudah menuntaskan Kriptografi Dasar di data seed (lihat `GET /me/certificates` atau halaman `/me/certificates`, verifikasi publik di `/certificates/:serial`).

## Achievement
12 achievement berbasis metrik (first solve, 10/25 solve, first blood, 5 first blood, lesson pertama, path tuntas, kompetisi pertama, 10 solve kompetisi, rank Hacker/Elite, writeup pertama) — dievaluasi otomatis setelah solve/lesson/writeup. Lihat katalog publik di `GET /achievements` atau halaman profil.

## Komunitas, Feedback & Notifikasi
Pengumuman ter-pin (menyebutkan hint gratis & kompetisi selalu terbuka), pertanyaan + komentar, diskusi, writeup XOR (terkunci sampai solve), dan 1 laporan komentar spam (untuk demo moderasi: dismiss/hide/**warn**/ban manual — tidak ada ban otomatis). Juga termasuk contoh feedback challenge & feedback umum, 1 **peringatan otomatis** (`byte_bandit`, dari spam submit), serta beberapa notifikasi in-app contoh (sertifikat, peringatan, selamat datang).
