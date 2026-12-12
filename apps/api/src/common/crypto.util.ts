import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

function pepper(): string {
  const p = process.env.FLAG_PEPPER;
  if (!p || p.length < 16) throw new Error('FLAG_PEPPER belum dikonfigurasi (minimal 16 karakter)');
  return p;
}

/** Flag bersifat case-sensitive; hanya whitespace di tepi yang dibuang. */
export function normalizeFlag(flag: string): string {
  return flag.trim();
}

/** Flag tidak pernah disimpan plaintext: HMAC-SHA256 dengan server-side pepper. */
export function hashFlag(flag: string): string {
  return createHmac('sha256', pepper()).update(normalizeFlag(flag)).digest('hex');
}

export function verifyFlag(input: string, storedHash: string): boolean {
  if (!storedHash) return false;
  const a = Buffer.from(hashFlag(input), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Flag dinamis per-instance lab (mencegah flag sharing). */
export function generateDynamicFlag(): string {
  return `cartlyn{${randomBytes(12).toString('hex')}}`;
}
