import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';

/**
 * Bangun konfigurasi pool MariaDB/MySQL dari DATABASE_URL.
 * allowPublicKeyRetrieval diperlukan untuk autentikasi caching_sha2_password (default MySQL 8)
 * ketika koneksi tidak memakai TLS (jaringan internal docker compose / localhost).
 */
export function poolConfigFromUrl(url: string) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : 3306,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ''),
    connectionLimit: Number(u.searchParams.get('connection_limit') ?? 10),
    allowPublicKeyRetrieval: true,
  };
}

export function createPrismaClient(url = process.env.DATABASE_URL as string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaMariaDb(poolConfigFromUrl(url)) });
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({ adapter: new PrismaMariaDb(poolConfigFromUrl(process.env.DATABASE_URL as string)) });
  }

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Terhubung ke database');
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
