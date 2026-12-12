#!/bin/sh
set -e
echo "[api] menerapkan migrasi database..."
prisma migrate deploy
if [ "$SEED_ON_START" = "true" ]; then
  # Seed hanya bila database masih kosong (tidak menimpa data yang ada).
  COUNT=$(node -e "const {createPrismaClient}=require('./dist/prisma/prisma.service');const p=createPrismaClient();p.user.count().then(c=>{console.log(c);return p.\$disconnect()}).catch(()=>{console.log(0)})")
  if [ "$COUNT" = "0" ]; then
    echo "[api] database kosong → mengisi seed data"
    ts-node --transpile-only prisma/seed.ts
  fi
fi
exec node dist/main.js
