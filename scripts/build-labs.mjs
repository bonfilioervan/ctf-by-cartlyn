#!/usr/bin/env node
// Build semua image lab di folder labs/*. Pakai: pnpm labs:build  [-- --base alpine:3.20]
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'labs');
const baseIdx = process.argv.indexOf('--base');
const base = baseIdx > -1 ? process.argv[baseIdx + 1] : process.env.LAB_BASE_IMAGE;

let failed = 0;
for (const name of readdirSync(root)) {
  const dir = join(root, name);
  const metaFile = join(dir, 'lab.json');
  if (!existsSync(join(dir, 'Dockerfile')) || !existsSync(metaFile)) continue;
  const { image } = JSON.parse(readFileSync(metaFile, 'utf8'));
  const args = ['build', '-t', image];
  if (base) args.push('--build-arg', `BASE_IMAGE=${base}`);
  args.push(dir);
  console.log(`\n▶ docker ${args.join(' ')}`);
  try {
    execFileSync('docker', args, { stdio: 'inherit' });
    console.log(`✔ ${image}`);
  } catch {
    console.error(`✖ Gagal build ${image}`);
    failed++;
  }
}
process.exit(failed ? 1 : 0);
