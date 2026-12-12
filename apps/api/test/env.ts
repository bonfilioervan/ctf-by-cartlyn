import { config } from 'dotenv';
import { join } from 'path';

config({ path: join(__dirname, '..', '.env') });

/** E2E selalu memakai database terpisah agar data development tidak tersentuh. */
export function applyTestEnv() {
  const testUrl = process.env.DATABASE_URL_TEST;
  if (!testUrl) {
    throw new Error('DATABASE_URL_TEST belum di-set (lihat apps/api/.env.example). E2E tidak dijalankan pada database development.');
  }
  process.env.DATABASE_URL = testUrl;
  process.env.NODE_ENV = 'test';
  process.env.DEV_LOGIN_ENABLED = 'true';
  process.env.WEB_ORIGIN = 'http://localhost:3000';
}

applyTestEnv();
