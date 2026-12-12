import { generateDynamicFlag, hashFlag, verifyFlag } from './crypto.util';
import { rankFor, RANKS } from './rank.util';
import { competitionPhase, competitionXp, dynamicPoints, practiceXp } from './scoring.util';
import { slugify } from './slug.util';
import { validateEnv } from '../config/env';

beforeAll(() => {
  process.env.FLAG_PEPPER = 'unit-test-pepper-unit-test-pepper-1234';
});

describe('crypto.util', () => {
  it('hash flag deterministik dan bukan plaintext', () => {
    const h = hashFlag('cartlyn{abc}');
    expect(h).toHaveLength(64);
    expect(h).not.toContain('cartlyn');
    expect(hashFlag('cartlyn{abc}')).toBe(h);
  });

  it('verifikasi flag: benar, salah, case-sensitive, trim whitespace', () => {
    const h = hashFlag('cartlyn{Secret}');
    expect(verifyFlag('cartlyn{Secret}', h)).toBe(true);
    expect(verifyFlag('  cartlyn{Secret}\n', h)).toBe(true);
    expect(verifyFlag('cartlyn{secret}', h)).toBe(false);
    expect(verifyFlag('cartlyn{Secret}', '')).toBe(false);
    expect(verifyFlag('x', 'abcd')).toBe(false);
  });

  it('pepper berbeda menghasilkan hash berbeda', () => {
    const a = hashFlag('cartlyn{x}');
    process.env.FLAG_PEPPER = 'another-pepper-another-pepper-12345';
    expect(hashFlag('cartlyn{x}')).not.toBe(a);
    process.env.FLAG_PEPPER = 'unit-test-pepper-unit-test-pepper-1234';
  });

  it('flag dinamis unik & sesuai format', () => {
    const a = generateDynamicFlag();
    const b = generateDynamicFlag();
    expect(a).toMatch(/^cartlyn\{[0-9a-f]{24}\}$/);
    expect(a).not.toBe(b);
  });
});

describe('rank.util', () => {
  it('tier sesuai ambang XP', () => {
    expect(rankFor(0).name).toBe('Script Kiddie');
    expect(rankFor(99).name).toBe('Script Kiddie');
    expect(rankFor(100).name).toBe('Novice');
    expect(rankFor(1500).name).toBe('Elite');
    expect(rankFor(999999).name).toBe('Legend');
    expect(rankFor(-50).xp).toBe(0);
  });

  it('progress menuju rank berikutnya', () => {
    const r = rankFor(200); // Novice 100 → Apprentice 300
    expect(r.nextRank).toBe('Apprentice');
    expect(r.progress).toBeCloseTo(0.5);
    expect(rankFor(RANKS[RANKS.length - 1].minXp).progress).toBe(1);
  });
});

describe('scoring.util', () => {
  it('dynamic scoring: solver pertama nilai penuh, turun, tidak di bawah minimum', () => {
    expect(dynamicPoints(500, 100, 10, 0)).toBe(500);
    const v5 = dynamicPoints(500, 100, 10, 5);
    expect(v5).toBeLessThan(500);
    expect(v5).toBeGreaterThan(100);
    expect(dynamicPoints(500, 100, 10, 10)).toBe(100);
    expect(dynamicPoints(500, 100, 10, 1000)).toBe(100);
  });

  it('nilai monoton turun', () => {
    let prev = Infinity;
    for (let s = 0; s <= 12; s++) {
      const v = dynamicPoints(450, 100, 10, s);
      expect(v).toBeLessThanOrEqual(prev);
      prev = v;
    }
  });

  it('XP practice & kompetisi + first blood bonus', () => {
    expect(practiceXp(100, false)).toBe(100);
    expect(practiceXp(100, true)).toBe(110);
    expect(competitionXp(400, false)).toBe(200);
    expect(competitionXp(400, true)).toBe(220);
  });

  it('fase kompetisi', () => {
    const now = new Date('2026-12-12T00:00:00Z');
    expect(competitionPhase(new Date('2026-12-13'), new Date('2026-12-14'), now)).toBe('UPCOMING');
    expect(competitionPhase(new Date('2026-12-11'), new Date('2026-12-14'), now)).toBe('RUNNING');
    expect(competitionPhase(new Date('2026-12-01'), new Date('2026-12-02'), now)).toBe('ENDED');
  });
});

describe('slug & env', () => {
  it('slugify aman', () => {
    expect(slugify("Caesar's Red Salad!")).toBe('caesar-s-red-salad');
    expect(slugify('<script>alert(1)</script>')).toBe('script-alert-1-script');
    expect(slugify('***')).toBe('item');
  });

  const good = {
    DATABASE_URL: 'mysql://u:p@h/db',
    JWT_ACCESS_SECRET: 'a'.repeat(40),
    JWT_REFRESH_SECRET: 'b'.repeat(40),
    FLAG_PEPPER: 'c'.repeat(40),
    WEB_ORIGIN: 'http://localhost:3000',
  };

  it('env valid diterima', () => {
    expect(() => validateEnv(good)).not.toThrow();
  });

  it('menolak secret pendek, secret sama, dan dev login di production', () => {
    expect(() => validateEnv({ ...good, FLAG_PEPPER: 'short' })).toThrow(/FLAG_PEPPER/);
    expect(() => validateEnv({ ...good, JWT_REFRESH_SECRET: good.JWT_ACCESS_SECRET })).toThrow(/harus berbeda/);
    expect(() => validateEnv({ ...good, NODE_ENV: 'production', DEV_LOGIN_ENABLED: 'true' })).toThrow(/DEV_LOGIN/);
    expect(() => validateEnv({ ...good, NODE_ENV: 'production', FLAG_PEPPER: 'change-me-' + 'x'.repeat(30) })).toThrow(/nilai contoh/);
  });
});
