# API Reference

Base URL: `http://localhost:4000/api` (atau `http://localhost:3000/api` lewat proxy Next.js).
Auth: cookie httpOnly `ctl_at` (access) & `ctl_rt` (refresh). Semua request non-GET wajib header `Origin` sesuai `WEB_ORIGIN`.
Role: 🌐 publik · 👤 login · ✍️ CREATOR+ · 🛡️ MODERATOR+ · 👑 ADMIN

## Auth
| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | /auth/providers | 🌐 | `{google, devLogin}` |
| GET | /auth/me | 🌐 | user + rank, atau `null` |
| GET | /auth/google | 🌐 | redirect ke Google (PKCE + state) |
| GET | /auth/google/callback | 🌐 | callback OAuth → set cookie → redirect `/dashboard` |
| GET | /auth/dev/users | 🌐 dev | daftar akun seed (hanya dev) |
| POST | /auth/dev/login | 🌐 dev | `{username}` |
| POST | /auth/refresh | 🌐 | rotasi refresh token |
| POST | /auth/logout | 🌐 | cabut sesi |

## User & dashboard
| GET | /users/:username | 🌐 | profil publik: rank, pool XP (`xp`/`learningXp`/`competitionXp`/`totalXp`), solve per kategori, achievement & sertifikat |
|---|---|---|---|
| PATCH | /me | 👤 | `{displayName?, username?, bio?}` |
| GET | /me/dashboard | 👤 | ringkasan dashboard: pool XP terpisah, lab aktif, rekomendasi, `counts: {certificates, achievements, warnings}` |

## Practice & challenge
| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | /challenges?category&difficulty&status&q | 🌐 | daftar practice |
| GET | /challenges/:slug | 🌐 | detail (hint **selalu gratis**, tapi konten terkunci sampai dibuka; menyertakan ringkasan feedback) |
| POST | /challenges/:id/submit | 👤 | `{flag}` → `{correct, points, xpAwarded, xpCategory, firstBlood, totalXp, rank, rankUp, achievements, ...}` (10/menit) — poin penuh, tanpa potongan hint |
| POST | /challenges/hints/:hintId/unlock | 👤 | buka hint (gratis) → `{id, content, free: true}` |
| POST | /challenges/:id/feedback | 👤 | `{rating: 1-5, message?}` — wajib sudah solve challenge ini |

## Creator Studio & review
| GET | /studio/challenges | ✍️ | challenge milik sendiri (admin: semua) |
|---|---|---|---|
| GET | /studio/challenges/:id | ✍️ | detail untuk edit (tanpa flag) |
| POST | /studio/challenges | ✍️ | buat draft |
| PUT | /studio/challenges/:id | ✍️ | ubah (DRAFT/REJECTED) |
| POST | /studio/challenges/:id/submit-review | ✍️ | → PENDING_REVIEW |
| DELETE | /studio/challenges/:id | ✍️ | hapus (atau arsip bila sudah ada solve) |
| GET | /moderation/challenges | 🛡️ | antrian review |
| PATCH | /moderation/challenges/:id/approve | 🛡️ | `{note?}` |
| PATCH | /moderation/challenges/:id/reject | 🛡️ | `{note}` wajib |

## Learning
| GET | /learning/paths | 🌐 | daftar path + progres |
|---|---|---|---|
| GET | /learning/paths/:slug | 🌐 | daftar lesson |
| GET | /learning/paths/:slug/lessons/:lesson | 🌐 | konten + quiz (tanpa jawaban) |
| POST | /learning/lessons/:id/complete | 👤 | `{answers:number[]}` |
| POST | /learning/paths | 🛡️ | buat path |
| PUT | /learning/paths/:id | 🛡️ | ubah path |
| POST | /learning/paths/:id/lessons | 🛡️ | buat lesson + quiz |
| PUT | /learning/paths/:pathId/lessons/:id | 🛡️ | ubah lesson |
| DELETE | /learning/lessons/:id | 🛡️ | hapus lesson |

## Kompetisi
Kompetisi **selalu terbuka** (tanpa jadwal/season) — tidak ada field `startsAt`/`endsAt`/`freezeAt`/`maxParticipants`. Submit pertama otomatis men-join peserta.

| GET | /competitions | 🌐 | daftar (`{id, slug, title, description, isPublic, participantCount, challengeCount, joined}`) |
|---|---|---|---|
| GET | /competitions/:slug | 🌐 | detail; challenge **selalu terlihat**, termasuk anonim |
| GET | /competitions/:slug/scoreboard | 🌐 | scoreboard live (tidak ada freeze) |
| GET | /competitions/:slug/challenges/:challengeSlug | 🌐 | detail challenge kompetisi |
| POST | /competitions/:id/join | 👤 | daftar manual (opsional — submit juga auto-join) |
| POST | /competitions/:id/challenges/:challengeId/submit | 👤 | `{flag}` → XP masuk pool **Competition** (terpisah dari Practice/Learning) |
| POST / PUT | /competitions, /competitions/:id | 👑 | buat / ubah `{title, slug, description, isPublic}` |
| GET / POST | /competitions/:id/admin/challenges | 👑 | daftar / tambah `{challengeId, initialPoints, minPoints, decay}` |
| DELETE | /competitions/:id/admin/challenges/:challengeId | 👑 | lepas challenge |

## Leaderboard
`GET /leaderboard?pool=overall|practice|learning|competition` 🌐 — **global all-time** (tidak ada periode mingguan/bulanan). `pool` default `overall` (urut berdasarkan `totalXp`); pilihan lain mengurutkan berdasarkan pool XP spesifik (`xp`/`learningXp`/`competitionXp`).

## Achievement, Sertifikat, Notifikasi, Peringatan, Feedback
| GET | /achievements | 🌐 | katalog achievement + progres (jika login) |
|---|---|---|---|
| GET | /me/certificates | 👤 | sertifikat milik sendiri |
| GET | /certificates/:serial | 🌐 | verifikasi publik sertifikat |
| GET | /notifications?unread | 👤 | `{items, unread}` |
| POST | /notifications/read-all | 👤 | tandai semua dibaca |
| POST | /notifications/:id/read | 👤 | tandai satu dibaca |
| GET | /me/warnings | 👤 | riwayat peringatan milik sendiri |
| GET | /moderation/warnings | 🛡️ | seluruh peringatan (otomatis + manual) |
| POST | /feedback | 👤 | `{rating?: 1-5, message}` — feedback umum (rate-limited 3/menit) |
| GET | /admin/feedback | 👑 | seluruh feedback masuk |

## Community & moderasi
Tidak ada ban otomatis — pelanggaran memicu **peringatan otomatis**; ban hanya lewat aksi manual moderator/admin.

| GET | /community/posts?tag&q&page | 🌐 | |
|---|---|---|---|
| GET | /community/posts/:id | 🌐 | writeup terkunci bila belum solve |
| POST | /community/posts | 👤 | `{title, body, tag, challengeId?}` |
| PATCH / DELETE | /community/posts/:id | 👤 | pemilik (delete: juga moderator) |
| POST | /community/posts/:id/comments | 👤 | `{body}` |
| POST | /community/posts/:id/vote | 👤 | `{value: -1|0|1}` |
| POST | /community/reports | 👤 | `{targetType, targetId, reason}` |
| GET | /moderation/reports?status | 🛡️ | |
| PATCH | /moderation/reports/:id | 🛡️ | `{action: dismiss|hide|warn|ban, resolution?}` |
| PATCH | /moderation/posts/:id | 🛡️ | `{pinned?, locked?, hidden?}` |
| PATCH | /moderation/comments/:id/hide · /unhide | 🛡️ | |
| POST | /moderation/users/:id/warn | 🛡️ | `{reason}` — peringatan manual langsung ke user |
| POST | /moderation/users/:id/ban · /unban | 🛡️ | `{reason}` — tindakan manual (bukan otomatis) |

## Lab
| GET | /labs/status | 🌐 | docker online, kapasitas |
|---|---|---|---|
| GET | /labs/images | 👤 | image aktif |
| GET | /labs/mine | 👤 | riwayat instance |
| GET | /labs/:id | 👤 | detail instance |
| POST | /labs | 👤 | `{labImageId, challengeId?}` (5/menit) |
| POST | /labs/:id/extend | 👤 | perpanjang |
| DELETE | /labs/:id | 👤 | stop & hapus |
| GET | /admin/labs/active | 👑 | instance aktif |
| DELETE | /admin/labs/active/:id | 👑 | kill |
| POST | /admin/labs/cleanup | 👑 | hapus container yatim |
| GET / POST / PUT | /admin/labs/images[/:id] | 👑 | kelola allowlist image |
| GET | /admin/labs/images/:id/verify | 👑 | cek image ada & berlabel |

## Admin
`GET /admin/stats` (termasuk `warnings7d`, `certificates`, `feedback`) · `GET /admin/users?q` · `PATCH /admin/users/:id/role {role}` · `GET /admin/audit-logs?action=prefix` — 👑

## Health
`GET /health` 🌐

## WebSocket terminal
Namespace Socket.IO `/terminal` (transport websocket, cookie `ctl_at`, Origin wajib cocok).

| Event (client → server) | Payload |
|---|---|
| `term:open` (ack) | `{instanceId, cols, rows}` → `{ok, error?}` |
| `term:input` | string (≤4096) |
| `term:resize` | `{cols, rows}` |
| `term:close` | — |

| Event (server → client) | Payload |
|---|---|
| `term:data` | string output |
| `term:exit` | alasan (shell ditutup / idle / waktu habis) |
| `term:error` | pesan |
