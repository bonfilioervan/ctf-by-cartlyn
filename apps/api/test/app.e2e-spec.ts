import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.service';
import { GoogleOAuthClient } from '../src/auth/google-oauth.client';

const ORIGIN = 'http://localhost:3000';
let ipCounter = 10;

describe('CTF by Cartlyn API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const google = { createPkce: jest.fn(), buildAuthUrl: jest.fn(), exchangeCode: jest.fn() };

  /** Agent dengan cookie jar + IP unik (rate limit dihitung per IP). */
  function agent() {
    const ip = `10.99.0.${ipCounter++}`;
    const a = request.agent(app.getHttpServer());
    return {
      raw: a,
      get: (url: string) => a.get(url).set('X-Forwarded-For', ip),
      post: (url: string, body?: object) => a.post(url).set('Origin', ORIGIN).set('X-Forwarded-For', ip).send(body ?? {}),
      put: (url: string, body?: object) => a.put(url).set('Origin', ORIGIN).set('X-Forwarded-For', ip).send(body ?? {}),
      patch: (url: string, body?: object) => a.patch(url).set('Origin', ORIGIN).set('X-Forwarded-For', ip).send(body ?? {}),
      del: (url: string) => a.delete(url).set('Origin', ORIGIN).set('X-Forwarded-For', ip),
    };
  }
  async function loginAs(username: string) {
    const a = agent();
    const res = await a.post('/api/auth/dev/login', { username });
    expect(res.status).toBe(200);
    return a;
  }
  const challengeBySlug = (slug: string) => prisma.challenge.findUniqueOrThrow({ where: { slug } });
  const competitionBySlug = (slug: string) => prisma.competition.findUniqueOrThrow({ where: { slug } });

  beforeAll(async () => {
    process.env.LABS_ENABLED = process.env.E2E_LABS === '1' ? 'true' : 'false';
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GoogleOAuthClient)
      .useValue(google)
      .compile();
    app = configureApp(mod.createNestApplication());
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Keamanan dasar', () => {
    it('health check', async () => {
      const res = await request(app.getHttpServer()).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });

    it('CSRF: request mutasi tanpa Origin valid ditolak', async () => {
      const r1 = await request(app.getHttpServer()).post('/api/auth/dev/login').send({ username: 'newbie01' });
      expect(r1.status).toBe(403);
      const r2 = await request(app.getHttpServer()).post('/api/auth/dev/login').set('Origin', 'https://evil.example').send({ username: 'newbie01' });
      expect(r2.status).toBe(403);
    });

    it('endpoint terlindungi menolak anonim', async () => {
      expect((await request(app.getHttpServer()).get('/api/me/dashboard')).status).toBe(401);
    });

    it('validasi input menolak properti asing', async () => {
      const a = await loginAs('newbie01');
      const c = await challengeBySlug('welcome-to-the-grid');
      const res = await a.post(`/api/challenges/${c.id}/submit`, { flag: 'x', admin: true });
      expect(res.status).toBe(400);
    });

    it('user yang diblokir tidak bisa login', async () => {
      const res = await agent().post('/api/auth/dev/login', { username: 'spammer_bot' });
      expect(res.status).toBe(403);
    });
  });

  describe('Autentikasi', () => {
    it('/auth/me mengembalikan user + rank + pool XP terpisah', async () => {
      const a = await loginAs('neo_red');
      const res = await a.get('/api/auth/me');
      expect(res.body.user.username).toBe('neo_red');
      expect(res.body.user.rank.name).toBeDefined();
      expect(typeof res.body.user.xp).toBe('number');
      expect(typeof res.body.user.learningXp).toBe('number');
      expect(typeof res.body.user.competitionXp).toBe('number');
      expect(res.body.user.totalXp).toBe(res.body.user.xp + res.body.user.learningXp + res.body.user.competitionXp);
    });

    it('cookie httpOnly + SameSite', async () => {
      const res = await agent().post('/api/auth/dev/login', { username: 'newbie01' });
      const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
      expect(cookies.find((c) => c.startsWith('ctl_at='))).toMatch(/HttpOnly/);
      expect(cookies.find((c) => c.startsWith('ctl_rt='))).toMatch(/Path=\/api\/auth/);
      expect(cookies.join(';')).toMatch(/SameSite=Lax/);
    });

    it('refresh token rotation + deteksi reuse mencabut seluruh sesi', async () => {
      const res = await agent().post('/api/auth/dev/login', { username: 'cipher_cat' });
      const cookies = ([] as string[]).concat(res.headers['set-cookie']);
      const rt = cookies.find((c) => c.startsWith('ctl_rt='))!.split(';')[0];
      const r1 = await request(app.getHttpServer()).post('/api/auth/refresh').set('Origin', ORIGIN).set('Cookie', rt);
      expect(r1.status).toBe(200);
      const rt2 = ([] as string[]).concat(r1.headers['set-cookie']).find((c) => c.startsWith('ctl_rt='))!.split(';')[0];
      expect(rt2).not.toBe(rt);
      // Pakai ulang token lama → reuse detected
      const r2 = await request(app.getHttpServer()).post('/api/auth/refresh').set('Origin', ORIGIN).set('Cookie', rt);
      expect(r2.status).toBe(401);
      // Token baru ikut dicabut (satu family)
      const r3 = await request(app.getHttpServer()).post('/api/auth/refresh').set('Origin', ORIGIN).set('Cookie', rt2);
      expect(r3.status).toBe(401);
    });

    it('Google OAuth: state mismatch ditolak, callback valid membuat user & sesi', async () => {
      process.env.GOOGLE_CLIENT_ID = 'test-id';
      process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
      google.createPkce.mockReturnValue({ verifier: 'v'.repeat(43), challenge: 'c', state: 'state123' });
      google.buildAuthUrl.mockReturnValue('https://accounts.google.com/o/oauth2/v2/auth?x=1');
      google.exchangeCode.mockResolvedValue({ sub: 'g-123', email: 'oauth.user@gmail.com', emailVerified: true, name: 'OAuth User' });

      const a = request.agent(app.getHttpServer());
      const start = await a.get('/api/auth/google');
      expect(start.status).toBe(302);
      expect(start.headers.location).toContain('accounts.google.com');

      const bad = await a.get('/api/auth/google/callback?code=abc&state=WRONG');
      expect(bad.headers.location).toContain('/login?error=');

      await a.get('/api/auth/google');
      const ok = await a.get('/api/auth/google/callback?code=abc&state=state123');
      expect(ok.status).toBe(302);
      expect(ok.headers.location).toBe(`${ORIGIN}/dashboard`);
      const me = await a.get('/api/auth/me');
      expect(me.body.user.email).toBe('oauth.user@gmail.com');
      expect(me.body.user.role).toBe('USER');
      delete process.env.GOOGLE_CLIENT_ID;
    });
  });

  describe('Practice Mode, XP terpisah & hint gratis', () => {
    it('daftar practice tidak memuat challenge khusus kompetisi / belum approved', async () => {
      const res = await request(app.getHttpServer()).get('/api/challenges');
      const slugs = res.body.map((c: { slug: string }) => c.slug);
      expect(slugs).toContain('base-jumper');
      expect(slugs).not.toContain('red-night-cipher-stack');
      expect(slugs).not.toContain('sqli-sandbox-pending');
      expect(JSON.stringify(res.body)).not.toMatch(/flagHash/);
    });

    it('detail tidak membocorkan flagHash; hint gratis tapi konten terkunci sampai dibuka', async () => {
      const res = await request(app.getHttpServer()).get('/api/challenges/xor-lover');
      expect(res.body.flagHash).toBeUndefined();
      expect(res.body.hints[0].free).toBe(true);
      expect(res.body.hints[0].unlocked).toBe(false);
      expect(res.body.hints[0].content).toBeNull();
      expect((await request(app.getHttpServer()).get('/api/challenges/sqli-sandbox-pending')).status).toBe(404);
    });

    it('submit salah → benar → sudah solve; XP practice (terpisah dari learning/kompetisi) bertambah penuh', async () => {
      const a = await loginAs('newbie01');
      const meBefore = (await a.get('/api/auth/me')).body.user;
      const c = await challengeBySlug('base-jumper');
      const wrong = await a.post(`/api/challenges/${c.id}/submit`, { flag: 'cartlyn{salah}' });
      expect(wrong.body.correct).toBe(false);
      const ok = await a.post(`/api/challenges/${c.id}/submit`, { flag: 'cartlyn{b4s3_64_is_n0t_encrypti0n}' });
      expect(ok.body.correct).toBe(true);
      expect(ok.body.points).toBe(100); // hint gratis → tidak ada potongan poin
      expect(ok.body.xpCategory).toBe('PRACTICE');
      const meAfter = (await a.get('/api/auth/me')).body.user;
      expect(meAfter.xp).toBeGreaterThan(meBefore.xp);
      expect(meAfter.learningXp).toBe(meBefore.learningXp);
      expect(meAfter.competitionXp).toBe(meBefore.competitionXp);
      expect(meAfter.totalXp).toBe(meAfter.xp + meAfter.learningXp + meAfter.competitionXp);
      const again = await a.post(`/api/challenges/${c.id}/submit`, { flag: 'cartlyn{b4s3_64_is_n0t_encrypti0n}' });
      expect(again.body.alreadySolved).toBe(true);
      const ev = await prisma.xpEvent.findFirst({ where: { user: { username: 'newbie01' }, reason: 'solve', category: 'PRACTICE' }, orderBy: { createdAt: 'desc' } });
      expect(ev?.amount).toBe(100);
    });

    it('hint SELALU GRATIS: membuka hint tidak mengurangi poin solve', async () => {
      const a = await loginAs('byte_bandit');
      const c = await challengeBySlug('caesar-red-salad');
      const detail = await a.get('/api/challenges/caesar-red-salad');
      const unlock = await a.post(`/api/challenges/hints/${detail.body.hints[0].id}/unlock`);
      expect(unlock.body.free).toBe(true);
      expect(unlock.body.content).toMatch(/ROT13/);
      const reDetail = await a.get('/api/challenges/caesar-red-salad');
      expect(reDetail.body.hints[0].unlocked).toBe(true);
      const ok = await a.post(`/api/challenges/${c.id}/submit`, { flag: 'cartlyn{r0t13_1s_ju5t_a_r0tat10n}' });
      expect(ok.body.points).toBe(100); // poin penuh walau hint sudah dibuka
    });

    it('anti brute-force: terlalu banyak flag salah → 429 + peringatan OTOMATIS tercatat (bukan ban)', async () => {
      const a = await loginAs('trinity_x');
      const c = await challengeBySlug('reverse-the-logic');
      const statuses: number[] = [];
      for (let i = 0; i < 9; i++) statuses.push((await a.post(`/api/challenges/${c.id}/submit`, { flag: `cartlyn{guess${i}}` })).status);
      expect(statuses.slice(0, 8).every((s) => s === 200)).toBe(true);
      expect(statuses[8]).toBe(429);
      const user = await prisma.user.findUniqueOrThrow({ where: { username: 'trinity_x' } });
      expect(user.isBanned).toBe(false); // tidak ada ban otomatis
      const warning = await prisma.warning.findFirst({ where: { userId: user.id, source: 'spam_submit' }, orderBy: { createdAt: 'desc' } });
      expect(warning).not.toBeNull();
      expect(warning?.automatic).toBe(true);
      const mine = await a.get('/api/me/warnings');
      expect(mine.body.some((w: { source: string }) => w.source === 'spam_submit')).toBe(true);
    });

    it('leaderboard global all-time, bisa difilter per pool XP', async () => {
      const topOverall = await prisma.user.findFirstOrThrow({ where: { isBanned: false }, orderBy: { totalXp: 'desc' } });
      const all = await request(app.getHttpServer()).get('/api/leaderboard');
      expect(all.body.pool).toBe('overall');
      expect(all.body.entries[0].username).toBe(topOverall.username);
      expect(all.body.entries.find((e: { username: string }) => e.username === 'spammer_bot')).toBeUndefined();

      const topLearning = await prisma.user.findFirstOrThrow({ where: { isBanned: false, learningXp: { gt: 0 } }, orderBy: { learningXp: 'desc' } });
      const learning = await request(app.getHttpServer()).get('/api/leaderboard?pool=learning');
      expect(learning.body.entries[0].username).toBe(topLearning.username);
      expect(learning.body.entries[0].score).toBe(topLearning.learningXp);

      const comp = await request(app.getHttpServer()).get('/api/leaderboard?pool=competition');
      expect(comp.status).toBe(200);
      expect((await request(app.getHttpServer()).get('/api/leaderboard?pool=bogus')).status).toBe(400);
    });
  });

  describe('Learning Mode & Sertifikat', () => {
    it('jawaban quiz tidak dikirim ke client; lulus memberi Learning XP (pool terpisah) sekali', async () => {
      const a = await loginAs('byte_bandit');
      const meBefore = (await a.get('/api/auth/me')).body.user;
      const lesson = await a.get('/api/learning/paths/kriptografi-dasar/lessons/xor-dasar');
      expect(lesson.status).toBe(200);
      expect(JSON.stringify(lesson.body.questions)).not.toMatch(/answerIndex/);
      const fail = await a.post(`/api/learning/lessons/${lesson.body.id}/complete`, { answers: [1, 1] });
      expect(fail.body.passed).toBe(false);
      const pass = await a.post(`/api/learning/lessons/${lesson.body.id}/complete`, { answers: [0, 2] });
      expect(pass.body.passed).toBe(true);
      expect(pass.body.xpAwarded).toBe(35);
      const meAfter = (await a.get('/api/auth/me')).body.user;
      expect(meAfter.learningXp).toBe(meBefore.learningXp + 35);
      expect(meAfter.xp).toBe(meBefore.xp); // practice XP tidak tersentuh
      const again = await a.post(`/api/learning/lessons/${lesson.body.id}/complete`, { answers: [0, 2] });
      expect(again.body.alreadyCompleted).toBe(true);
      const path = await a.get('/api/learning/paths/kriptografi-dasar');
      expect(path.body.lessons.find((l: { slug: string }) => l.slug === 'xor-dasar').completed).toBe(true);
    });

    it('sertifikat diterbitkan otomatis setelah menuntaskan seluruh lesson sebuah path, dan bisa diverifikasi publik', async () => {
      const a = await loginAs('trinity_x');
      const mine = await a.get('/api/me/certificates');
      const cert = mine.body.find((c: { path: { slug: string } | null }) => c.path?.slug === 'kriptografi-dasar');
      expect(cert).toBeDefined();
      const verify = await request(app.getHttpServer()).get(`/api/certificates/${cert.serial}`);
      expect(verify.status).toBe(200);
      expect(verify.body.valid).toBe(true);
      expect(verify.body.username).toBe('trinity_x');
      expect((await request(app.getHttpServer()).get('/api/certificates/CART-0000-0000-0000')).status).toBe(404);
    });
  });

  describe('Achievement & Feedback', () => {
    it('katalog achievement publik menampilkan progres; solve pertama memberi achievement FIRST_SOLVE', async () => {
      const catalog = await request(app.getHttpServer()).get('/api/achievements');
      expect(catalog.status).toBe(200);
      expect(catalog.body.find((x: { code: string }) => x.code === 'FIRST_SOLVE')).toBeDefined();

      const a = await loginAs('cipher_cat');
      const c = await challengeBySlug('metadata-detective');
      const res = await a.post(`/api/challenges/${c.id}/submit`, { flag: 'cartlyn{3x1f_t3lls_s3cr3ts}' });
      expect(res.body.correct).toBe(true);
      expect(Array.isArray(res.body.achievements)).toBe(true);
      const own = await a.get('/api/achievements');
      const first = own.body.find((x: { code: string }) => x.code === 'FIRST_SOLVE');
      expect(first.earned).toBe(true);
    });

    it('feedback challenge hanya boleh setelah solve; feedback umum rate-limited', async () => {
      const a = await loginAs('newbie01');
      const unsolved = await challengeBySlug('xor-lover');
      const denied = await a.post(`/api/challenges/${unsolved.id}/feedback`, { rating: 5, message: 'belum solve' });
      expect(denied.status).toBe(403);
      const solved = await challengeBySlug('base-jumper');
      const ok = await a.post(`/api/challenges/${solved.id}/feedback`, { rating: 5, message: 'Mantap!' });
      expect(ok.body.ok).toBe(true);
      const general = await a.post('/api/feedback', { rating: 4, message: 'Platform keren' });
      expect(general.body.ok).toBe(true);
    });
  });

  describe('Competition Mode: selalu terbuka, tanpa jadwal', () => {
    it('kompetisi tidak punya field jadwal dan challenge selalu terlihat (termasuk anonim)', async () => {
      const comp = await request(app.getHttpServer()).get('/api/competitions/red-night-ctf');
      expect(comp.status).toBe(200);
      expect(comp.body.startsAt).toBeUndefined();
      expect(comp.body.endsAt).toBeUndefined();
      expect(comp.body.challenges.length).toBeGreaterThan(0);

      const list = await request(app.getHttpServer()).get('/api/competitions');
      expect(list.body.every((c: Record<string, unknown>) => !('startsAt' in c) && !('endsAt' in c))).toBe(true);
    });

    it('bermain tanpa join eksplisit: submit otomatis join + dynamic scoring + Competition XP terpisah', async () => {
      const a = await loginAs('creator_rex');
      const meBefore = (await a.get('/api/auth/me')).body.user;
      const comp = await competitionBySlug('crypto-wars');
      const c = await challengeBySlug('xor-lover');
      const detail = await a.get('/api/competitions/crypto-wars/challenges/xor-lover');
      expect(detail.status).toBe(200); // terlihat tanpa join dulu

      const res = await a.post(`/api/competitions/${comp.id}/challenges/${c.id}/submit`, { flag: 'cartlyn{x0r_w1th_s1ngl3_byt3}' });
      expect(res.body.correct).toBe(true);
      expect(res.body.xpCategory).toBe('COMPETITION');

      const meAfter = (await a.get('/api/auth/me')).body.user;
      expect(meAfter.competitionXp).toBeGreaterThan(meBefore.competitionXp);
      expect(meAfter.xp).toBe(meBefore.xp); // practice XP tidak ikut naik

      const participant = await prisma.competitionParticipant.findUnique({
        where: { competitionId_userId: { competitionId: comp.id, userId: (await prisma.user.findUniqueOrThrow({ where: { username: 'creator_rex' } })).id } },
      });
      expect(participant).not.toBeNull(); // auto-join tanpa panggil /join

      const sb = await request(app.getHttpServer()).get('/api/competitions/crypto-wars/scoreboard');
      expect(sb.body.rows.find((r: { username: string }) => r.username === 'creator_rex').score).toBeGreaterThan(0);
    });

    it('dynamic scoring menurun seiring jumlah solve', async () => {
      const comp = await request(app.getHttpServer()).get('/api/competitions/red-night-ctf');
      const doubleHex = comp.body.challenges.find((x: { slug: string }) => x.slug === 'red-night-double-hex');
      expect(doubleHex.currentPoints).toBeLessThan(doubleHex.initialPoints);
    });
  });

  describe('Role: Creator → Moderator → publikasi', () => {
    it('USER tidak bisa akses studio/admin/moderasi', async () => {
      const a = await loginAs('newbie01');
      expect((await a.get('/api/studio/challenges')).status).toBe(403);
      expect((await a.get('/api/admin/stats')).status).toBe(403);
      expect((await a.get('/api/moderation/reports')).status).toBe(403);
    });

    it('alur create (hint gratis) → review → approve → muncul di practice', async () => {
      const creator = await loginAs('creator_rex');
      const created = await creator.post('/api/studio/challenges', {
        title: 'E2E Test Challenge',
        description: 'Challenge dibuat oleh test e2e. Flag ada di sini.',
        category: 'MISC',
        difficulty: 'EASY',
        points: 120,
        flag: 'cartlyn{e2e_works}',
        hints: [{ content: 'Baca deskripsinya' }],
      });
      expect(created.status).toBe(201);
      const row = await prisma.challenge.findUniqueOrThrow({ where: { id: created.body.id } });
      expect(row.flagHash).not.toContain('e2e_works');

      expect((await creator.post(`/api/studio/challenges/${created.body.id}/submit-review`)).body.status).toBe('PENDING_REVIEW');
      // Creator tidak boleh mereview
      expect((await creator.patch(`/api/moderation/challenges/${created.body.id}/approve`, {})).status).toBe(403);

      const mod = await loginAs('mod_nova');
      const queue = await mod.get('/api/moderation/challenges');
      expect(queue.body.find((c: { id: string }) => c.id === created.body.id)).toBeDefined();
      expect(JSON.stringify(queue.body)).not.toMatch(/flagHash/);
      expect((await mod.patch(`/api/moderation/challenges/${created.body.id}/reject`, {})).status).toBe(400); // alasan wajib
      expect((await mod.patch(`/api/moderation/challenges/${created.body.id}/approve`, { note: 'Bagus' })).body.status).toBe('APPROVED');

      const list = await request(app.getHttpServer()).get('/api/challenges');
      expect(list.body.find((c: { id: string }) => c.id === created.body.id)).toBeDefined();
      // Setelah terbit, creator tidak bisa mengubah
      const upd = await creator.put(`/api/studio/challenges/${created.body.id}`, {
        title: 'Ubah',
        description: 'Coba ubah setelah terbit.....',
        category: 'MISC',
        difficulty: 'EASY',
        points: 999,
      });
      expect(upd.status).toBe(400);
      const audit = await prisma.auditLog.findFirst({ where: { action: 'moderation.challenge_approve', targetId: created.body.id } });
      expect(audit).not.toBeNull();
    });
  });

  describe('Community & moderasi (warn, hide, ban — tanpa ban otomatis)', () => {
    it('writeup terkunci untuk yang belum solve', async () => {
      const a = await loginAs('newbie01');
      const wu = await prisma.post.findFirstOrThrow({ where: { tag: 'WRITEUP' } });
      const res = await a.get(`/api/community/posts/${wu.id}`);
      expect(res.body.writeupLocked).toBe(true);
      expect(res.body.body).toBeNull();
      const neo = await loginAs('neo_red');
      expect((await neo.get(`/api/community/posts/${wu.id}`)).body.body).toMatch(/0x42/);
    });

    it('USER tidak bisa membuat pengumuman; post & komentar & vote', async () => {
      const a = await loginAs('trinity_x');
      expect((await a.post('/api/community/posts', { title: 'Pengumuman palsu', body: 'Ini bukan dari admin', tag: 'ANNOUNCEMENT' })).status).toBe(403);
      const p = await a.post('/api/community/posts', { title: 'Diskusi e2e test', body: 'Isi diskusi untuk test e2e', tag: 'DISCUSSION' });
      expect(p.status).toBe(201);
      expect((await a.post(`/api/community/posts/${p.body.id}/comments`, { body: 'Komentar pertama' })).status).toBe(201);
      const v = await a.post(`/api/community/posts/${p.body.id}/vote`, { value: 1 });
      expect(v.body.score).toBe(1);
      expect((await a.post(`/api/community/posts/${p.body.id}/vote`, { value: 5 })).status).toBe(400);
    });

    it('report → moderator beri PERINGATAN (bukan ban) → user tetap bisa login', async () => {
      const victim = await loginAs('byte_bandit');
      expect((await victim.get('/api/me/dashboard')).status).toBe(200);
      const mod = await loginAs('mod_nova');
      const reports = await mod.get('/api/moderation/reports');
      const spam = reports.body.find((r: { targetType: string }) => r.targetType === 'COMMENT');
      expect(spam.target.author.username).toBe('byte_bandit');
      const res = await mod.patch(`/api/moderation/reports/${spam.id}`, { action: 'warn', resolution: 'Menjual flag' });
      expect(res.body.ok).toBe(true);
      // tetap bisa login & akses — tidak ada ban otomatis
      expect((await victim.get('/api/me/dashboard')).status).toBe(200);
      const victimUser = await prisma.user.findUniqueOrThrow({ where: { username: 'byte_bandit' } });
      const warning = await prisma.warning.findFirst({ where: { userId: victimUser.id, automatic: false }, orderBy: { createdAt: 'desc' } });
      expect(warning).not.toBeNull();
      expect(warning?.reason).toBe('Menjual flag');
    });

    it('report → moderator BAN manual (tindakan manual tetap tersedia) → sesi user langsung tidak berlaku', async () => {
      const victim = await loginAs('newbie01');
      expect((await victim.get('/api/me/dashboard')).status).toBe(200);
      const mod = await loginAs('mod_nova');
      const p = await victim.post('/api/community/posts', { title: 'Post untuk dihapus', body: 'Konten yang akan dilaporkan dan dihapus dalam test.', tag: 'DISCUSSION' });
      const reportBody = { targetType: 'POST', targetId: p.body.id, reason: 'Pelanggaran berat untuk test ban' };
      const reportRes = await mod.post('/api/community/reports', reportBody);
      expect(reportRes.body.ok).toBe(true);
      const report = await prisma.report.findFirstOrThrow({ where: { targetType: 'POST', targetId: p.body.id, reason: reportBody.reason } });
      const res = await mod.patch(`/api/moderation/reports/${report.id}`, { action: 'ban', resolution: 'Pelanggaran berat' });
      expect(res.body.ok).toBe(true);
      expect((await victim.get('/api/me/dashboard')).status).toBe(401);
      // Moderator tidak bisa ban admin
      const admin = await prisma.user.findUniqueOrThrow({ where: { username: 'cartlyn_admin' } });
      expect((await mod.post(`/api/moderation/users/${admin.id}/ban`, { reason: 'coba-coba' })).status).toBe(403);
    });

    it('moderator bisa memberi peringatan manual langsung ke user', async () => {
      const mod = await loginAs('mod_nova');
      const target = await prisma.user.findUniqueOrThrow({ where: { username: 'cipher_cat' } });
      const res = await mod.post(`/api/moderation/users/${target.id}/warn`, { reason: 'Mohon lebih sopan di forum' });
      expect(res.status).toBe(200);
      const warnings = await mod.get('/api/moderation/warnings');
      expect(warnings.body.some((w: { reason: string }) => w.reason === 'Mohon lebih sopan di forum')).toBe(true);
    });
  });

  describe('Admin', () => {
    it('statistik dashboard (termasuk warnings7d/certificates/feedback) & ubah role', async () => {
      const admin = await loginAs('cartlyn_admin');
      const stats = await admin.get('/api/admin/stats');
      expect(stats.body.users.total).toBeGreaterThan(5);
      expect(stats.body.series).toHaveLength(14);
      expect(typeof stats.body.warnings7d).toBe('number');
      expect(typeof stats.body.certificates).toBe('number');
      expect(typeof stats.body.feedback).toBe('number');
      const target = await loginAs('cipher_cat');
      const u = await prisma.user.findUniqueOrThrow({ where: { username: 'cipher_cat' } });
      expect((await admin.patch(`/api/admin/users/${u.id}/role`, { role: 'CREATOR' })).body.role).toBe('CREATOR');
      const self = await prisma.user.findUniqueOrThrow({ where: { username: 'cartlyn_admin' } });
      expect((await admin.patch(`/api/admin/users/${self.id}/role`, { role: 'USER' })).status).toBe(400);
      // access token lama masih valid hingga kedaluwarsa, tapi role dibaca ulang dari DB:
      expect((await target.get('/api/studio/challenges')).status).toBe(200);
      const logs = await admin.get('/api/admin/audit-logs?action=admin.');
      expect(logs.body[0].action).toBe('admin.role_change');
    });

    it('admin bisa melihat seluruh feedback', async () => {
      const admin = await loginAs('cartlyn_admin');
      const res = await admin.get('/api/admin/feedback');
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);
    });

    it('validasi lab image menolak nama berbahaya & tag latest', async () => {
      const admin = await loginAs('cartlyn_admin');
      const bad = await admin.post('/api/admin/labs/images', { name: 'Bad', image: 'alpine:latest', description: 'tidak boleh latest' });
      expect(bad.status).toBe(400);
      const inj = await admin.post('/api/admin/labs/images', { name: 'Inj', image: 'x:1;rm -rf /', description: 'injeksi' });
      expect(inj.status).toBe(400);
    });
  });

  describe('Notifikasi', () => {
    it('user menerima notifikasi (welcome/warning/dll) dan bisa menandai dibaca', async () => {
      const a = await loginAs('trinity_x');
      const list = await a.get('/api/notifications');
      expect(Array.isArray(list.body.items)).toBe(true);
      expect(list.body.items.length).toBeGreaterThan(0);
      const markAll = await a.post('/api/notifications/read-all');
      expect(markAll.status).toBe(200);
      const after = await a.get('/api/notifications');
      expect(after.body.unread).toBe(0);
    });
  });

  const labsIt = process.env.E2E_LABS === '1' ? it : it.skip;
  describe('Docker Lab (E2E_LABS=1)', () => {
    labsIt('start lab → flag dinamis → submit → stop', async () => {
      const a = await loginAs('trinity_x');
      const c = await challengeBySlug('lost-in-home');
      const started = await a.post('/api/labs', { labImageId: c.labImageId, challengeId: c.id });
      expect(started.status).toBe(201);
      expect(started.body.status).toBe('RUNNING');
      const inst = await prisma.labInstance.findUniqueOrThrow({ where: { id: started.body.id } });
      expect(inst.flagHash).toHaveLength(64);
      const second = await a.post('/api/labs', { labImageId: c.labImageId });
      expect(second.status).toBe(409);
      const stopped = await a.del(`/api/labs/${started.body.id}`);
      expect(stopped.body.ok).toBe(true);
      expect((await prisma.labInstance.findUniqueOrThrow({ where: { id: started.body.id } })).status).toBe('STOPPED');
    });
  });
});
