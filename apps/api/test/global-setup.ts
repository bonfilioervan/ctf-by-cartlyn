import { execSync } from 'child_process';
import { join } from 'path';
import { applyTestEnv } from './env';

/** Menyiapkan skema (prisma migrate deploy) dan mengisi seed pada database test. */
export default async function globalSetup() {
  applyTestEnv();
  const cwd = join(__dirname, '..');
  const env = { ...process.env };
  if (!process.env.E2E_SKIP_MIGRATE) {
    execSync('npx prisma migrate deploy', { cwd, env, stdio: 'inherit' });
  }
  execSync('npx ts-node --transpile-only prisma/seed.ts', { cwd, env, stdio: 'ignore' });
}
