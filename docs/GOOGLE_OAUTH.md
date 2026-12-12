# Setup Google OAuth

1. Buka **Google Cloud Console** → pilih/buat project.
2. **APIs & Services → OAuth consent screen**: pilih *External*, isi nama aplikasi "CTF by Cartlyn", email support, scope `openid`, `email`, `profile`. Tambahkan email kamu sebagai *test user* selama status *Testing*.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URIs: `http://localhost:3000/api/auth/google/callback`
4. Salin **Client ID** dan **Client secret** ke `apps/api/.env`:
   ```env
   GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxx
   GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback
   ADMIN_EMAILS=email.kamu@gmail.com
   ```
5. Restart API. Tombol **Lanjutkan dengan Google** akan muncul di halaman login.

Catatan:
- Redirect URI melewati Next.js (port 3000) agar cookie sesi terset pada origin frontend.
- Hanya akun dengan email terverifikasi yang diterima.
- Untuk production ganti semua `http://localhost:3000` dengan domain HTTPS kamu.
