/** Validasi environment saat boot — aplikasi menolak start bila konfigurasi tidak aman. */
export function validateEnv(env: Record<string, unknown>): Record<string, unknown> {
  const errors: string[] = [];
  const isProd = env.NODE_ENV === 'production';
  const required = ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'FLAG_PEPPER', 'WEB_ORIGIN'];
  for (const key of required) if (!env[key]) errors.push(`${key} wajib diisi`);

  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'FLAG_PEPPER']) {
    const v = String(env[key] ?? '');
    if (v && v.length < 32) errors.push(`${key} minimal 32 karakter`);
    if (isProd && v.startsWith('change-me')) errors.push(`${key} masih memakai nilai contoh`);
  }
  if (env.JWT_ACCESS_SECRET && env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
    errors.push('JWT_ACCESS_SECRET dan JWT_REFRESH_SECRET harus berbeda');
  }
  if (isProd && String(env.DEV_LOGIN_ENABLED) === 'true') {
    errors.push('DEV_LOGIN_ENABLED tidak boleh true di production');
  }
  if (errors.length) throw new Error(`Konfigurasi environment tidak valid:\n - ${errors.join('\n - ')}`);
  return env;
}

export function devLoginEnabled(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.DEV_LOGIN_ENABLED === 'true';
}

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function labsEnabled(): boolean {
  return process.env.LABS_ENABLED !== 'false';
}
