/* eslint-disable no-console */
/**
 * Seed data contoh CTF by Cartlyn.
 * Semua challenge contoh BISA diselesaikan — flag statisnya tercatat di docs/SEED_DATA.md (khusus development).
 * Jalankan: pnpm db:seed   (idempotent: menghapus data lalu mengisi ulang)
 */
import 'dotenv/config';
import { Category, CertificateType, Difficulty, NotificationType, PostTag, Prisma, PrismaClient, ReportTarget, Role, XpCategory } from '@prisma/client';
import { randomBytes } from 'crypto';
import { hashFlag } from '../src/common/crypto.util';
import { createPrismaClient } from '../src/prisma/prisma.service';
import { competitionXp, dynamicPoints, practiceXp } from '../src/common/scoring.util';
import { ACHIEVEMENT_CATALOG } from '../src/achievements/achievements.module';

const prisma: PrismaClient = createPrismaClient();
const DAY = 86400_000;
const ago = (ms: number) => new Date(Date.now() - ms);

const b64 = (s: string) => Buffer.from(s).toString('base64');
const hex = (s: string) => Buffer.from(s).toString('hex');
const rot13 = (s: string) =>
  s.replace(/[a-z]/gi, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
const xorHex = (s: string, key: number) => Buffer.from(Buffer.from(s).map((b) => b ^ key)).toString('hex');
const binary = (s: string) => [...Buffer.from(s)].map((b) => b.toString(2).padStart(8, '0')).join(' ');
const serial = () => {
  const s = randomBytes(6).toString('hex').toUpperCase();
  return `CART-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
};

async function wipe() {
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.warning.deleteMany();
  await prisma.feedback.deleteMany();
  await prisma.userAchievement.deleteMany();
  await prisma.achievement.deleteMany();
  await prisma.certificate.deleteMany();
  await prisma.report.deleteMany();
  await prisma.postVote.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.post.deleteMany();
  await prisma.labInstance.deleteMany();
  await prisma.competitionParticipant.deleteMany();
  await prisma.competitionChallenge.deleteMany();
  await prisma.solve.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.competition.deleteMany();
  await prisma.lessonProgress.deleteMany();
  await prisma.quizQuestion.deleteMany();
  await prisma.lesson.deleteMany();
  await prisma.learningPath.deleteMany();
  await prisma.hintUnlock.deleteMany();
  await prisma.hint.deleteMany();
  await prisma.challenge.deleteMany();
  await prisma.labImage.deleteMany();
  await prisma.xpEvent.deleteMany();
  await prisma.session.deleteMany();
  await prisma.user.deleteMany();
}

async function main() {
  console.log('🧹 Menghapus data lama...');
  await wipe();

  console.log('🏅 Seed katalog achievement...');
  await prisma.achievement.createMany({ data: ACHIEVEMENT_CATALOG });
  const achievementsByCode = new Map((await prisma.achievement.findMany()).map((a) => [a.code, a]));

  console.log('👤 Membuat user...');
  const mkUser = (username: string, displayName: string, role: Role, createdDaysAgo = 30, extra: Partial<Prisma.UserCreateInput> = {}) =>
    prisma.user.create({
      data: { username, displayName, email: `${username}@cartlyn.dev`, role, createdAt: ago(createdDaysAgo * DAY), bio: extra.bio ?? null, ...extra },
    });
  const admin = await mkUser('cartlyn_admin', 'Cartlyn Admin', Role.ADMIN, 60, { bio: 'Penjaga grid. Hubungi saya untuk masalah platform.' });
  const mod = await mkUser('mod_nova', 'Nova (Moderator)', Role.MODERATOR, 50, { bio: 'Moderator komunitas & reviewer challenge.' });
  const creator = await mkUser('creator_rex', 'Rex the Creator', Role.CREATOR, 45, { bio: 'Pembuat challenge crypto & web.' });
  const neo = await mkUser('neo_red', 'Neo Red', Role.USER, 40, { bio: 'Follow the red rabbit 🐇' });
  const trinity = await mkUser('trinity_x', 'Trinity X', Role.USER, 35);
  const cipher = await mkUser('cipher_cat', 'Cipher Cat', Role.USER, 20);
  const bandit = await mkUser('byte_bandit', 'Byte Bandit', Role.USER, 10);
  const newbie = await mkUser('newbie01', 'Newbie Hacker', Role.USER, 2, { bio: 'Baru mulai belajar CTF!' });
  await mkUser('spammer_bot', 'Spam Bot', Role.USER, 5, { isBanned: true, banReason: 'Spam di forum komunitas' });

  console.log('🐳 Mendaftarkan lab image...');
  const labLinux = await prisma.labImage.create({
    data: { name: 'Linux Basics', image: 'cartlyn/lab-linux-basics:1.0', description: 'Shell Linux minimal (Alpine) untuk latihan navigasi filesystem, permission, dan pencarian file.', shell: '/bin/sh', memoryMb: 128, cpuMillis: 500, pidsLimit: 64, ttlMinutes: 45 },
  });
  const labWeb = await prisma.labImage.create({
    data: { name: 'Web Recon', image: 'cartlyn/lab-web-recon:1.0', description: 'Container dengan web server lokal (127.0.0.1:8080). Gunakan wget/curl dari terminal untuk recon.', shell: '/bin/sh', memoryMb: 128, cpuMillis: 500, pidsLimit: 64, ttlMinutes: 45 },
  });
  const labLogs = await prisma.labImage.create({
    data: { name: 'Log Forensics', image: 'cartlyn/lab-log-forensics:1.0', description: 'Berisi log server hasil insiden. Analisis dengan grep, awk, sort, uniq, base64.', shell: '/bin/sh', memoryMb: 128, cpuMillis: 500, pidsLimit: 64, ttlMinutes: 60 },
  });

  console.log('🚩 Membuat challenge...');
  type ChSeed = {
    slug: string; title: string; description: string; category: Category; difficulty: Difficulty; points: number;
    flag?: string; dynamicFlag?: boolean; labImageId?: string; practice?: boolean; hints?: string[]; authorId?: string;
    status?: 'APPROVED' | 'PENDING_REVIEW' | 'DRAFT' | 'REJECTED'; reviewNote?: string;
  };
  const mkChallenge = (c: ChSeed) =>
    prisma.challenge.create({
      data: {
        slug: c.slug, title: c.title, description: c.description, category: c.category, difficulty: c.difficulty, points: c.points,
        flagHash: c.flag ? hashFlag(c.flag) : '', dynamicFlag: c.dynamicFlag ?? false, labImageId: c.labImageId,
        availableInPractice: c.practice ?? true, status: c.status ?? 'APPROVED', reviewNote: c.reviewNote, authorId: c.authorId ?? creator.id,
        reviewerId: (c.status ?? 'APPROVED') === 'APPROVED' ? mod.id : null, publishedAt: (c.status ?? 'APPROVED') === 'APPROVED' ? ago(25 * DAY) : null,
        createdAt: ago(28 * DAY),
        // Hint GRATIS — tanpa kolom cost.
        hints: { create: (c.hints ?? []).map((content, i) => ({ content, order: i })) },
      },
    });

  const welcome = await mkChallenge({ slug: 'welcome-to-the-grid', title: 'Welcome to the Grid', category: Category.MISC, difficulty: Difficulty.EASY, points: 50, flag: 'cartlyn{welcome_to_the_grid}', authorId: admin.id,
    description: `Selamat datang di **CTF by Cartlyn**! 🟥⬛\n\nSetiap challenge menyembunyikan sebuah *flag* dengan format \`cartlyn{...}\`.\nTemukan flag lalu kirimkan lewat form di bawah.\n\nUntuk challenge pertama ini, flag-nya kami berikan gratis:\n\n\`\`\`\ncartlyn{welcome_to_the_grid}\n\`\`\`` });
  const base = await mkChallenge({ slug: 'base-jumper', title: 'Base Jumper', category: Category.CRYPTO, difficulty: Difficulty.EASY, points: 100, flag: 'cartlyn{b4s3_64_is_n0t_encrypti0n}',
    description: `Agen kami menyadap pesan berikut dari server musuh:\n\n\`\`\`\n${b64('cartlyn{b4s3_64_is_n0t_encrypti0n}')}\n\`\`\`\n\nSepertinya bukan enkripsi sungguhan... Bisakah kamu membacanya?`,
    hints: ['Perhatikan tanda `=` di akhir string. Encoding apa yang memakai padding seperti itu?', 'Di terminal Linux: `echo "<string>" | base64 -d`'] });
  const caesar = await mkChallenge({ slug: 'caesar-red-salad', title: "Caesar's Red Salad", category: Category.CRYPTO, difficulty: Difficulty.EASY, points: 100, flag: 'cartlyn{r0t13_1s_ju5t_a_r0tat10n}',
    description: `Julius Caesar meninggalkan resep rahasia. Setiap huruf digeser **13** posisi.\n\n\`\`\`\n${rot13('cartlyn{r0t13_1s_ju5t_a_r0tat10n}')}\n\`\`\`\n\nAngka dan simbol tidak ikut digeser.`,
    hints: ['ROT13 adalah kebalikan dari dirinya sendiri: lakukan ROT13 sekali lagi.'] });
  const hexc = await mkChallenge({ slug: 'hex-marks-the-spot', title: 'Hex Marks the Spot', category: Category.FORENSICS, difficulty: Difficulty.EASY, points: 100, flag: 'cartlyn{h3x_m4rks_th3_sp0t}',
    description: `Kami menemukan dump memori berikut. Setiap dua karakter mewakili satu byte.\n\n\`\`\`\n${hex('cartlyn{h3x_m4rks_th3_sp0t}')}\n\`\`\``,
    hints: ['`63` dalam heksadesimal = 99 desimal = huruf `c` di tabel ASCII.'] });
  const bin = await mkChallenge({ slug: 'binary-whisper', title: 'Binary Whisper', category: Category.MISC, difficulty: Difficulty.EASY, points: 75, flag: 'cartlyn{b1n4ry}',
    description: `Lampu indikator server berkedip dalam pola aneh. Tim kami mencatatnya:\n\n\`\`\`\n${binary('cartlyn{b1n4ry}')}\n\`\`\`` });
  const xor = await mkChallenge({ slug: 'xor-lover', title: 'XOR Lover', category: Category.CRYPTO, difficulty: Difficulty.MEDIUM, points: 200, flag: 'cartlyn{x0r_w1th_s1ngl3_byt3}',
    description: `Pesan ini di-XOR dengan **satu byte kunci** yang dirahasiakan. Hasilnya dalam hex:\n\n\`\`\`\n${xorHex('cartlyn{x0r_w1th_s1ngl3_byt3}', 0x42)}\n\`\`\`\n\nIngat: kamu sudah tahu flag diawali \`cartlyn{\`. Itu *known-plaintext*!`,
    hints: ['Byte pertama ciphertext XOR huruf `c` (0x63) = kunci.', 'Di Python: `bytes(b ^ KEY for b in bytes.fromhex(ct))`'] });
  const revFlag = 'cartlyn{r3v3rs3_th3_l0g1c}';
  const revEncoded = [...revFlag].reverse().map((c) => c.charCodeAt(0) ^ 7);
  const rev = await mkChallenge({ slug: 'reverse-the-logic', title: 'Reverse the Logic', category: Category.REVERSE, difficulty: Difficulty.MEDIUM, points: 250, flag: revFlag,
    description: `Developer kami menulis pengecek lisensi di frontend. Ups.\n\n\`\`\`js\nconst secret = [${revEncoded.join(', ')}];\n\nfunction check(input) {\n  const enc = input.split('').reverse().map(c => c.charCodeAt(0) ^ 7);\n  return enc.length === secret.length && enc.every((v, i) => v === secret[i]);\n}\n\`\`\`\n\nInput apa yang membuat \`check()\` mengembalikan \`true\`?`,
    hints: ['XOR bersifat reversible: `(x ^ 7) ^ 7 = x`. Lalu balik urutannya.'] });
  const lost = await mkChallenge({ slug: 'lost-in-home', title: 'Lost in /home', category: Category.LINUX, difficulty: Difficulty.EASY, points: 150, dynamicFlag: true, labImageId: labLinux.id,
    description: `Jalankan **Lab Linux Basics**, lalu buka terminal.\n\nSeseorang menyembunyikan flag di dalam home directory kamu (\`/home/ctf\`). File dan folder yang namanya diawali titik tidak terlihat dengan \`ls\` biasa...\n\n> Flag challenge ini **unik untuk setiap instance lab** — flag milik orang lain tidak akan diterima.`,
    hints: ['Coba `ls -la` untuk menampilkan file tersembunyi.', '`find ~ -name "*flag*" 2>/dev/null`'] });
  const grep = await mkChallenge({ slug: 'grep-the-haystack', title: 'Grep the Haystack', category: Category.LINUX, difficulty: Difficulty.MEDIUM, points: 200, flag: 'cartlyn{gr3p_th3_h4yst4ck}', labImageId: labLinux.id,
    description: `Di dalam lab **Linux Basics** terdapat arsip konfigurasi lama di \`/opt/archive\` berisi ratusan file.\nSalah satunya menyimpan flag. Membuka satu per satu? Tidak efisien. 😉`,
    hints: ['`grep -r "cartlyn{" /opt/archive`'] });
  const robots = await mkChallenge({ slug: 'robots-never-lie', title: 'Robots Never Lie', category: Category.WEB, difficulty: Difficulty.EASY, points: 150, dynamicFlag: true, labImageId: labWeb.id,
    description: `Jalankan **Lab Web Recon**. Sebuah web server berjalan di dalam container pada \`http://127.0.0.1:8080\`.\n\nAdmin yakin panel rahasianya aman karena "tidak ada link ke sana". Tapi crawler mesin pencari diberi tahu untuk tidak mengunjunginya...\n\nGunakan \`wget -qO- <url>\` dari terminal.`,
    hints: ['File standar apa yang memberi tahu crawler path mana yang tidak boleh diindeks?'] });
  const logs = await mkChallenge({ slug: 'log-hunter', title: 'Log Hunter', category: Category.FORENSICS, difficulty: Difficulty.MEDIUM, points: 250, flag: 'cartlyn{l0gs_n3v3r_f0rg3t}', labImageId: labLogs.id,
    description: `Server kami diretas tadi malam. Log akses ada di \`/var/log/cartlyn/access.log\` (lab **Log Forensics**).\n\nPenyerang mengirim payload ter-encode lewat parameter \`?data=\` dan mendapat respon **200**. Temukan payload itu dan decode.`,
    hints: ['`grep "data=" access.log | grep " 200 "`', 'Payload-nya Base64 — decode dengan `base64 -d`.'] });
  const exif = await mkChallenge({ slug: 'metadata-detective', title: 'Metadata Detective', category: Category.OSINT, difficulty: Difficulty.EASY, points: 100, flag: 'cartlyn{3x1f_t3lls_s3cr3ts}',
    description: `Seorang target mengunggah foto liburan. Kami mengekstrak metadata EXIF-nya:\n\n\`\`\`\nUser Comment    : ${encodeURIComponent('cartlyn{3x1f_t3lls_s3cr3ts}')}\n\`\`\`\n\nSelalu bersihkan metadata sebelum mengunggah foto!`,
    hints: ['`%7B` dan `%7D` adalah URL-encoding untuk kurung kurawal.'] });

  // Challenge khusus kompetisi (tidak muncul di Practice)
  const cipherStack = await mkChallenge({ slug: 'red-night-cipher-stack', title: 'Red Night: Cipher Stack', category: Category.CRYPTO, difficulty: Difficulty.HARD, points: 300, practice: false, flag: 'cartlyn{l4y3rs_up0n_l4y3rs}',
    description: `Pesan ini dibungkus berlapis-lapis. Lapisan luar terlihat familiar...\n\n\`\`\`\n${b64(rot13('cartlyn{l4y3rs_up0n_l4y3rs}'))}\n\`\`\`` });
  const doubleHex = await mkChallenge({ slug: 'red-night-double-hex', title: 'Red Night: Double Trouble', category: Category.FORENSICS, difficulty: Difficulty.MEDIUM, points: 200, practice: false, flag: 'cartlyn{d0ubl3_tr0ubl3}',
    description: `Kami menemukan string hex ini di paket jaringan:\n\n\`\`\`\n${hex(b64('cartlyn{d0ubl3_tr0ubl3}'))}\n\`\`\`` });

  await mkChallenge({ slug: 'sqli-sandbox-pending', title: 'SQLi Sandbox', category: Category.WEB, difficulty: Difficulty.MEDIUM, points: 250, status: 'PENDING_REVIEW', flag: 'cartlyn{un10n_s3l3ct_ftw}',
    description: 'Form login berikut rentan SQL injection klasik.\n\n```sql\nSELECT * FROM users WHERE username = \'$u\' AND password = \'$p\'\n```\n\nPayload apa yang membuatmu login sebagai admin? (demo review moderator)' });
  await mkChallenge({ slug: 'draft-steg-cat', title: 'Steg Cat (Draft)', category: Category.FORENSICS, difficulty: Difficulty.HARD, points: 300, status: 'DRAFT', flag: 'cartlyn{m30w_st3g0}', description: 'Draft challenge steganografi — masih dikerjakan creator.' });
  await mkChallenge({ slug: 'rejected-guessy', title: 'Guess My Password', category: Category.MISC, difficulty: Difficulty.EASY, points: 100, status: 'REJECTED', reviewNote: 'Terlalu "guessy" — tidak ada jalur logis menuju flag.', flag: 'cartlyn{hunter2}', description: 'Tebak password saya!' });

  console.log('📚 Membuat learning path...');
  const linuxPath = await prisma.learningPath.create({ data: { slug: 'linux-fundamentals', title: 'Linux Fundamentals', description: 'Kuasai terminal Linux — senjata utama setiap hacker. Navigasi filesystem, permission, dan teknik mencari file.', level: Difficulty.EASY, order: 1 } });
  const cryptoPath = await prisma.learningPath.create({ data: { slug: 'kriptografi-dasar', title: 'Kriptografi Dasar', description: 'Bedakan encoding, hashing, dan enkripsi. Pecahkan cipher klasik dan pahami kenapa XOR begitu penting.', level: Difficulty.EASY, order: 2 } });
  const webPath = await prisma.learningPath.create({ data: { slug: 'web-security-101', title: 'Web Security 101', description: 'Pahami cara kerja HTTP, teknik recon, dan kerentanan web paling umum berdasarkan OWASP Top 10.', level: Difficulty.MEDIUM, order: 3 } });

  type LessonSeed = { slug: string; title: string; content: string; xp: number; challengeId?: string; labImageId?: string; questions: { q: string; options: string[]; answer: number; explanation: string }[] };
  const mkLessons = async (pathId: string, lessons: LessonSeed[]) => {
    const out = [];
    for (const [i, l] of lessons.entries()) {
      out.push(await prisma.lesson.create({ data: { pathId, slug: l.slug, title: l.title, content: l.content, order: i + 1, xpReward: l.xp, challengeId: l.challengeId, labImageId: l.labImageId, questions: { create: l.questions.map((q, j) => ({ question: q.q, options: q.options, answerIndex: q.answer, explanation: q.explanation, order: j })) } } }));
    }
    return out;
  };

  const linuxLessons = await mkLessons(linuxPath.id, [
    { slug: 'navigasi-filesystem', title: 'Navigasi Filesystem', xp: 20, labImageId: labLinux.id, content: `# Navigasi Filesystem\n\nLinux menyusun semua file dalam satu pohon yang berawal dari **root** \`/\`.\n\n| Perintah | Fungsi |\n|---|---|\n| \`pwd\` | direktori saat ini |\n| \`ls -la\` | daftar isi + file tersembunyi |\n| \`cd <dir>\` | pindah direktori |\n| \`cat <file>\` | tampilkan isi file |\n\nFile yang namanya diawali titik (mis. \`.bashrc\`) tidak tampil di \`ls\` biasa — banyak flag disembunyikan begitu.`, questions: [ { q: 'Perintah untuk menampilkan file tersembunyi adalah...', options: ['ls', 'ls -la', 'pwd', 'cd -h'], answer: 1, explanation: 'Flag -a menampilkan dotfile, -l memberi detail.' }, { q: 'Path `/etc/passwd` termasuk path...', options: ['Relatif', 'Absolut'], answer: 1, explanation: 'Diawali / → absolut.' } ] },
    { slug: 'permission-file', title: 'Permission File', xp: 25, content: `# Permission File\n\n\`\`\`\n-rwxr-x--- owner=rwx group=r-x others=---\n\`\`\`\nNotasi oktal: \`r=4, w=2, x=1\` → \`chmod 750\`. Misconfiguration permission adalah celah klasik privilege escalation.`, questions: [ { q: 'Nilai oktal dari `rw-r--r--` adalah...', options: ['755', '644', '600', '777'], answer: 1, explanation: 'rw-=6, r--=4, r--=4 → 644.' }, { q: 'Huruf `x` pada direktori berarti...', options: ['Bisa dihapus', 'Bisa dimasuki (cd)', 'Dieksekusi', 'Tersembunyi'], answer: 1, explanation: 'execute = boleh traverse.' } ] },
    { slug: 'mencari-file', title: 'Mencari File dengan find & grep', xp: 30, challengeId: lost.id, labImageId: labLinux.id, content: `# find & grep\n\n\`\`\`sh\nfind ~ -type f -name ".*"        # file tersembunyi\ngrep -r "cartlyn{" /opt          # cari isi file\n\`\`\`\n\`2>/dev/null\` membuang pesan "Permission denied".\n\n🎯 Selesaikan challenge **Lost in /home**.`, questions: [ { q: 'Cari teks "cartlyn{" rekursif di /opt:', options: ['find /opt cartlyn{', 'grep -r "cartlyn{" /opt', 'cat /opt | find', 'ls -R'], answer: 1, explanation: 'grep -r mencari isi rekursif.' }, { q: 'Fungsi `2>/dev/null`:', options: ['Simpan output', 'Buang stderr', 'Jalankan root', 'Ulang 2x'], answer: 1, explanation: 'fd 2 (stderr) → /dev/null.' } ] },
  ]);
  const cryptoLessons = await mkLessons(cryptoPath.id, [
    { slug: 'encoding-vs-enkripsi', title: 'Encoding vs Enkripsi vs Hashing', xp: 20, challengeId: base.id, content: `# Encoding vs Enkripsi vs Hashing\n\n- **Encoding** (Base64, Hex): representasi, tanpa kunci, bisa dibalik.\n- **Enkripsi** (AES, RSA): kerahasiaan, butuh kunci.\n- **Hashing** (SHA-256): satu arah.\n\n\`\`\`sh\necho "Y2FydGx5bg==" | base64 -d   # → cartlyn\n\`\`\`\n⚠️ Base64 **bukan** keamanan.`, questions: [ { q: 'Mana yang BUKAN enkripsi?', options: ['AES', 'RSA', 'Base64', 'ChaCha20'], answer: 2, explanation: 'Base64 = encoding.' }, { q: 'SHA-256 dirancang untuk...', options: ['Didekripsi', 'Satu arah', 'Kompres', 'Sembunyikan'], answer: 1, explanation: 'Hash satu arah.' } ] },
    { slug: 'caesar-dan-rot13', title: 'Caesar Cipher & ROT13', xp: 25, challengeId: caesar.id, content: `# Caesar & ROT13\n\nCaesar menggeser huruf sejauh n. ROT13 = shift 13 (kebalikan dirinya).\n\n\`\`\`sh\necho "pnegyla" | tr 'A-Za-z' 'N-ZA-Mn-za-m'   # → cartlyn\n\`\`\`\nHanya 25 kemungkinan → brute force mudah.`, questions: [ { q: 'Jumlah kemungkinan kunci Caesar (selain 0)?', options: ['13', '25', '26', '256'], answer: 1, explanation: 'Shift 1–25.' }, { q: 'ROT13 dari "nop"?', options: ['abc', 'nop', 'xyz', 'bcd'], answer: 0, explanation: 'n→a,o→b,p→c.' } ] },
    { slug: 'xor-dasar', title: 'Kekuatan XOR', xp: 35, challengeId: xor.id, content: `# XOR\n\nSifat: \`A ⊕ K ⊕ K = A\`, \`C ⊕ P = K\` (known-plaintext).\n\n\`\`\`python\nct = bytes.fromhex("21...")\nkey = ct[0] ^ ord('c')\nprint(bytes(b ^ key for b in ct))\n\`\`\``, questions: [ { q: '0b1010 ⊕ 0b0110 = ?', options: ['0b1100', '0b0000', '0b1110', '0b0010'], answer: 0, explanation: '1010 XOR 0110 = 1100.' }, { q: 'Jika C = P ⊕ K, maka K = ?', options: ['C ⊕ C', 'P ⊕ P', 'C ⊕ P', 'Tak diketahui'], answer: 2, explanation: 'XOR ciphertext dengan plaintext.' } ] },
  ]);
  await mkLessons(webPath.id, [
    { slug: 'cara-kerja-http', title: 'Cara Kerja HTTP', xp: 20, content: `# HTTP\n\nStatus: 2xx sukses, 3xx redirect, 4xx error client, 5xx server.\nCookie aman: \`HttpOnly\` (anti XSS), \`Secure\` (HTTPS), \`SameSite\` (anti CSRF).`, questions: [ { q: 'Status "Forbidden"?', options: ['401', '403', '404', '500'], answer: 1, explanation: '403 = ditolak.' }, { q: 'Atribut cookie anti pembacaan JS:', options: ['Secure', 'SameSite', 'HttpOnly', 'Path'], answer: 2, explanation: 'HttpOnly.' } ] },
    { slug: 'recon-robots-txt', title: 'Recon: robots.txt', xp: 30, challengeId: robots.id, labImageId: labWeb.id, content: `# Recon\n\n\`robots.txt\` memberi tahu crawler path yang tidak boleh diindeks — ironisnya membocorkan path sensitif.\n\n\`\`\`sh\nwget -qO- http://127.0.0.1:8080/robots.txt\n\`\`\`\n🎯 Coba **Robots Never Lie**.`, questions: [ { q: 'robots.txt adalah mekanisme keamanan yang kuat.', options: ['Benar', 'Salah'], answer: 1, explanation: 'Hanya saran untuk crawler.' } ] },
    { slug: 'sql-injection-konsep', title: 'SQL Injection: Konsep', xp: 35, content: `# SQL Injection\n\nInput \`' OR '1'='1\` membuat kondisi selalu benar. Cegah dengan **parameterized query** (seperti Prisma di platform ini).`, questions: [ { q: 'Pencegahan paling efektif SQLi:', options: ['Sembunyikan error', 'Parameterized query', 'HTTPS', 'Batasi panjang input'], answer: 1, explanation: 'Memisahkan kode SQL dari data.' } ] },
  ]);

  console.log('🏆 Membuat kompetisi (tanpa jadwal — selalu terbuka)...');
  const redNight = await prisma.competition.create({ data: { slug: 'red-night-ctf', title: 'Cartlyn Red Night CTF', description: 'Arena jeopardy yang **selalu terbuka**. **Dynamic scoring**: nilai challenge turun setiap ada yang solve — semakin cepat, semakin besar poinmu. Scoreboard live.', createdById: admin.id } });
  const beginner = await prisma.competition.create({ data: { slug: 'beginner-arena', title: 'Cartlyn Beginner Arena', description: 'Arena ramah pemula. Mainkan kapan saja untuk mengumpulkan Competition XP pertamamu.', createdById: admin.id } });
  const cryptoWars = await prisma.competition.create({ data: { slug: 'crypto-wars', title: 'Cartlyn Crypto Wars', description: 'Arena khusus kriptografi. Buktikan kamu raja cipher.', createdById: admin.id } });

  const link = (competitionId: string, challengeId: string, initialPoints = 500, minPoints = 100, decay = 10) => prisma.competitionChallenge.create({ data: { competitionId, challengeId, initialPoints, minPoints, decay } });
  await link(redNight.id, cipherStack.id, 500, 150, 10);
  await link(redNight.id, doubleHex.id, 400, 100, 10);
  await link(redNight.id, xor.id, 450, 100, 10);
  await link(redNight.id, logs.id, 500, 150, 10);
  await link(redNight.id, rev.id, 450, 100, 10);
  await link(beginner.id, base.id, 300, 100, 10);
  await link(beginner.id, caesar.id, 300, 100, 10);
  await link(beginner.id, hexc.id, 300, 100, 10);
  await link(cryptoWars.id, cipherStack.id, 500, 150, 10);
  await link(cryptoWars.id, xor.id, 450, 100, 10);

  for (const u of [neo, trinity, cipher, bandit, newbie]) await prisma.competitionParticipant.create({ data: { competitionId: redNight.id, userId: u.id, joinedAt: ago(DAY) } });
  for (const u of [neo, trinity, cipher]) await prisma.competitionParticipant.create({ data: { competitionId: beginner.id, userId: u.id, joinedAt: ago(10 * DAY) } });

  console.log('🩸 Mensimulasikan solve, XP (terpisah), achievement...');
  const pools = new Map<string, { xp: number; learningXp: number; competitionXp: number }>();
  const ensure = (id: string) => pools.get(id) ?? pools.set(id, { xp: 0, learningXp: 0, competitionXp: 0 }).get(id)!;
  const solveCount = new Map<string, number>();

  async function addXp(userId: string, amount: number, category: XpCategory, reason: string, refId: string, at: Date) {
    if (amount <= 0) return;
    const p = ensure(userId);
    if (category === XpCategory.PRACTICE) p.xp += amount;
    else if (category === XpCategory.LEARNING) p.learningXp += amount;
    else p.competitionXp += amount;
    await prisma.xpEvent.create({ data: { userId, amount, category, reason, refId, createdAt: at } });
  }

  async function solve(userId: string, challenge: { id: string; points: number }, at: Date, competition?: { id: string; initial: number; min: number; decay: number }) {
    const context = competition?.id ?? 'practice';
    const key = `${context}:${challenge.id}`;
    const before = solveCount.get(key) ?? 0;
    const firstBlood = before === 0;
    const points = competition ? dynamicPoints(competition.initial, competition.min, competition.decay, before) : challenge.points;
    const xp = competition ? competitionXp(points, firstBlood) : practiceXp(points, firstBlood);
    solveCount.set(key, before + 1);
    const s = await prisma.solve.create({ data: { userId, challengeId: challenge.id, context, competitionId: competition?.id, pointsAwarded: points, xpAwarded: xp, firstBlood, createdAt: at } });
    await prisma.submission.create({ data: { userId, challengeId: challenge.id, competitionId: competition?.id, correct: true, createdAt: at } });
    await addXp(userId, xp, competition ? XpCategory.COMPETITION : XpCategory.PRACTICE, firstBlood ? 'solve_first_blood' : 'solve', s.id, at);
  }
  async function lesson(userId: string, lessonId: string, xp: number, at: Date) {
    const p = await prisma.lessonProgress.create({ data: { userId, lessonId, completedAt: at } });
    await addXp(userId, xp, XpCategory.LEARNING, 'lesson_complete', p.id, at);
  }

  // Beginner Arena
  await solve(neo.id, base, ago(29.9 * DAY), { id: beginner.id, initial: 300, min: 100, decay: 10 });
  await solve(trinity.id, base, ago(29.8 * DAY), { id: beginner.id, initial: 300, min: 100, decay: 10 });
  await solve(neo.id, caesar, ago(29.7 * DAY), { id: beginner.id, initial: 300, min: 100, decay: 10 });
  await solve(cipher.id, hexc, ago(29.6 * DAY), { id: beginner.id, initial: 300, min: 100, decay: 10 });
  await solve(neo.id, hexc, ago(29.5 * DAY), { id: beginner.id, initial: 300, min: 100, decay: 10 });

  // Practice
  const practiceSolves: [string, typeof welcome, number][] = [
    [neo.id, welcome, 25], [neo.id, xor, 20], [neo.id, rev, 15], [neo.id, bin, 12], [neo.id, exif, 9], [neo.id, grep, 3],
    [trinity.id, welcome, 24], [trinity.id, caesar, 18], [trinity.id, hexc, 14], [trinity.id, bin, 6], [trinity.id, exif, 2],
    [cipher.id, welcome, 19], [cipher.id, base, 16], [cipher.id, caesar, 8], [cipher.id, xor, 1.5],
    [bandit.id, welcome, 9], [bandit.id, base, 5], [bandit.id, bin, 0.8],
    [newbie.id, welcome, 1.5],
  ];
  for (const [u, c, d] of practiceSolves) await solve(u, c, ago(d * DAY));

  // Red Night (selalu terbuka)
  const rn = (initial: number, min: number) => ({ id: redNight.id, initial, min, decay: 10 });
  await solve(neo.id, cipherStack, ago(0.9 * DAY), rn(500, 150));
  await solve(trinity.id, doubleHex, ago(0.85 * DAY), rn(400, 100));
  await solve(neo.id, doubleHex, ago(0.8 * DAY), rn(400, 100));
  await solve(cipher.id, doubleHex, ago(0.5 * DAY), rn(400, 100));
  await solve(trinity.id, xor, ago(0.4 * DAY), rn(450, 100));
  await solve(bandit.id, doubleHex, ago(0.2 * DAY), rn(400, 100));

  // Learning — trinity menuntaskan SELURUH path kriptografi (→ sertifikat)
  await lesson(neo.id, linuxLessons[0].id, 20, ago(30 * DAY));
  await lesson(neo.id, linuxLessons[1].id, 25, ago(29 * DAY));
  await lesson(neo.id, cryptoLessons[0].id, 20, ago(28 * DAY));
  await lesson(trinity.id, cryptoLessons[0].id, 20, ago(20 * DAY));
  await lesson(trinity.id, cryptoLessons[1].id, 25, ago(19 * DAY));
  await lesson(trinity.id, cryptoLessons[2].id, 35, ago(18 * DAY));
  await lesson(cipher.id, linuxLessons[0].id, 20, ago(4 * DAY));
  await lesson(newbie.id, linuxLessons[0].id, 20, ago(1 * DAY));

  // Terapkan pool XP ke kolom user
  for (const [userId, p] of pools) {
    await prisma.user.update({ where: { id: userId }, data: { xp: p.xp, learningXp: p.learningXp, competitionXp: p.competitionXp, totalXp: p.xp + p.learningXp + p.competitionXp } });
  }

  // Hint yang sudah dibuka (gratis — hanya statistik)
  const xorHints = await prisma.hint.findMany({ where: { challengeId: xor.id }, orderBy: { order: 'asc' } });
  if (xorHints[0]) await prisma.hintUnlock.create({ data: { userId: cipher.id, hintId: xorHints[0].id } });

  console.log('🎓 Menerbitkan sertifikat & achievement...');
  // Sertifikat: trinity menuntaskan path kriptografi
  await prisma.certificate.create({ data: { userId: trinity.id, pathId: cryptoPath.id, type: CertificateType.LEARNING_PATH, title: `Penyelesaian: ${cryptoPath.title}`, serial: serial() } });

  // Grant achievement berdasarkan metrik hasil simulasi (meniru AchievementsService).
  async function grantAchievements(userId: string) {
    const [practice, comp, fb, lessons, writeup, paths, u] = await Promise.all([
      prisma.solve.count({ where: { userId, context: 'practice' } }),
      prisma.solve.count({ where: { userId, context: { not: 'practice' } } }),
      prisma.solve.count({ where: { userId, firstBlood: true } }),
      prisma.lessonProgress.count({ where: { userId } }),
      prisma.post.count({ where: { authorId: userId, tag: 'WRITEUP', hidden: false } }),
      (async () => {
        const all = await prisma.learningPath.findMany({ where: { published: true }, include: { lessons: { select: { id: true } } } });
        const done = new Set((await prisma.lessonProgress.findMany({ where: { userId }, select: { lessonId: true } })).map((x) => x.lessonId));
        return all.filter((pp) => pp.lessons.length > 0 && pp.lessons.every((l) => done.has(l.id))).length;
      })(),
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { totalXp: true } }),
    ]);
    const { rankFor } = await import('../src/common/rank.util');
    const m: Record<string, number> = { solves: practice, competition_solves: comp, first_blood: fb, lessons, path: paths, writeup, rank: rankFor(u.totalXp).level };
    for (const a of ACHIEVEMENT_CATALOG) {
      if ((m[a.metric] ?? 0) >= a.threshold) {
        const ach = achievementsByCode.get(a.code);
        if (ach) await prisma.userAchievement.upsert({ where: { userId_achievementId: { userId, achievementId: ach.id } }, update: {}, create: { userId, achievementId: ach.id } });
      }
    }
  }
  for (const u of [neo, trinity, cipher, bandit, newbie]) await grantAchievements(u.id);

  console.log('💬 Membuat konten komunitas...');
  const ann = await prisma.post.create({ data: { authorId: admin.id, title: '📢 Selamat datang di CTF by Cartlyn — baca aturan dulu!', tag: PostTag.ANNOUNCEMENT, pinned: true, body: '## Aturan Komunitas\n\n1. **Dilarang membagikan flag** di forum. Gunakan tag *Writeup* (terbuka otomatis hanya untuk yang sudah solve).\n2. Jangan menyerang infrastruktur platform.\n3. Hormati sesama. Spam/toxic → peringatan lalu tindakan moderator.\n\nHint sekarang **gratis** dan kompetisi **selalu terbuka**. Happy hacking! 🟥⬛', createdAt: ago(40 * DAY) } });
  const q = await prisma.post.create({ data: { authorId: newbie.id, title: 'Bingung mulai dari mana?', tag: PostTag.QUESTION, body: 'Halo semua, aku baru. Mulai dari Learning yang mana dulu ya? Linux atau Kriptografi?', createdAt: ago(1.2 * DAY) } });
  await prisma.comment.create({ data: { postId: q.id, authorId: neo.id, body: 'Mulai dari **Linux Fundamentals** dulu, lalu Kriptografi Dasar.', createdAt: ago(1.1 * DAY) } });
  const spam = await prisma.comment.create({ data: { postId: q.id, authorId: bandit.id, body: 'Mau flag semua challenge? DM aku, murah! 💸', createdAt: ago(0.5 * DAY) } });
  await prisma.report.create({ data: { reporterId: trinity.id, targetType: ReportTarget.COMMENT, targetId: spam.id, reason: 'Menjual flag — melanggar aturan #1' } });
  await prisma.post.create({ data: { authorId: neo.id, title: 'Writeup: XOR Lover (known-plaintext)', tag: PostTag.WRITEUP, challengeId: xor.id, body: '## Analisis\nCiphertext di-XOR satu byte. Karena flag diawali `c`:\n\n```python\nkey = ct[0] ^ ord("c")   # 0x42\nprint(bytes(b ^ key for b in ct).decode())\n```\nKunci = `0x42`.', createdAt: ago(19 * DAY) } });
  for (const u of [trinity, cipher, bandit]) await prisma.postVote.create({ data: { postId: ann.id, userId: u.id, value: 1 } });
  await prisma.post.update({ where: { id: ann.id }, data: { score: 3 } });

  console.log('⭐ Feedback challenge + ⚠️ peringatan contoh + 🔔 notifikasi...');
  await prisma.feedback.create({ data: { userId: neo.id, challengeId: xor.id, rating: 5, message: 'Challenge XOR favoritku, known-plaintext-nya elegan!' } });
  await prisma.feedback.create({ data: { userId: trinity.id, challengeId: xor.id, rating: 4, message: 'Seru, tapi hint kedua agak kebanyakan.' } });
  await prisma.feedback.create({ data: { userId: cipher.id, challengeId: base.id, rating: 5, message: 'Pas untuk pemula.' } });
  await prisma.feedback.create({ data: { userId: trinity.id, challengeId: null, rating: 5, message: 'Platformnya keren, UI cyberpunk-nya mantap!' } });

  // Peringatan OTOMATIS contoh (bukan ban) untuk byte_bandit.
  await prisma.warning.create({ data: { userId: bandit.id, source: 'spam_submit', reason: 'Terlalu banyak percobaan flag salah pada "Reverse the Logic". Gunakan hint (gratis).', automatic: true, createdAt: ago(0.3 * DAY) } });
  await prisma.notification.create({ data: { userId: bandit.id, type: NotificationType.WARNING, title: '⚠️ Peringatan otomatis', body: 'Terlalu banyak percobaan flag salah. Gunakan hint (gratis).', link: '/settings', createdAt: ago(0.3 * DAY) } });
  await prisma.notification.create({ data: { userId: trinity.id, type: NotificationType.CERTIFICATE, title: '🎓 Sertifikat diterbitkan', body: 'Kamu menuntaskan learning path "Kriptografi Dasar".', link: `/me/certificates`, createdAt: ago(18 * DAY) } });
  await prisma.notification.create({ data: { userId: newbie.id, type: NotificationType.SYSTEM, title: '👋 Selamat datang di CTF by Cartlyn', body: 'Mulai dari Learning Mode, lalu kumpulkan flag pertamamu di Practice!', link: '/learn', read: false } });

  await prisma.auditLog.create({ data: { actorId: admin.id, action: 'seed.initialized', meta: { at: new Date().toISOString() } } });

  const summary = await prisma.user.findMany({ select: { username: true, role: true, xp: true, learningXp: true, competitionXp: true, totalXp: true }, orderBy: { totalXp: 'desc' } });
  console.table(summary);
  console.log('✅ Seed selesai.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
