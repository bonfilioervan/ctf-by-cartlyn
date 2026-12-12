import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { parse as parseCookie } from 'cookie';
import { Duplex } from 'stream';
import { StringDecoder } from 'string_decoder';
import type { Namespace, Socket } from 'socket.io';
import { AuditService } from '../audit/audit.service';
import { resolveUserFromToken } from '../common/guards';
import { ACCESS_COOKIE, AuthUser } from '../common/types';
import { PrismaService } from '../prisma/prisma.service';
import { DockerService } from './docker.service';
import { LabsService } from './labs.service';

const MAX_INPUT = 4096;
const IDLE_MS = 15 * 60_000;
const MAX_SESSIONS_PER_USER = 3;

interface TermSession {
  stream: Duplex;
  exec: { resize(o: { h: number; w: number }): Promise<unknown> };
  idle?: NodeJS.Timeout;
  expiry?: NodeJS.Timeout;
  inputBucket: { tokens: number; at: number };
}

const allowedOrigins = () =>
  (process.env.WEB_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);

/**
 * Terminal web (xterm.js ↔ socket.io ↔ docker exec TTY).
 * Keamanan: auth JWT dari cookie, cek Origin (anti Cross-Site WebSocket Hijacking),
 * verifikasi kepemilikan lab, limit ukuran & laju input, idle timeout, auto-close saat lab kedaluwarsa.
 */
@WebSocketGateway({
  namespace: '/terminal',
  transports: ['websocket'],
  maxHttpBufferSize: 16 * 1024,
  cors: { origin: allowedOrigins(), credentials: true },
})
export class TerminalGateway implements OnGatewayInit, OnGatewayDisconnect {
  private readonly logger = new Logger(TerminalGateway.name);
  private readonly sessions = new Map<string, TermSession>();
  private readonly perUser = new Map<string, number>();

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly labs: LabsService,
    private readonly docker: DockerService,
    private readonly audit: AuditService,
  ) {}

  /** Autentikasi di middleware handshake: koneksi baru diterima SETELAH user terverifikasi (tanpa race). */
  afterInit(ns: Namespace) {
    ns.use(async (client, next) => {
      try {
        const origin = (client.handshake.headers.origin ?? '').replace(/\/$/, '');
        if (!allowedOrigins().includes(origin)) return next(new Error('Origin tidak diizinkan'));
        const cookies = parseCookie(client.handshake.headers.cookie ?? '');
        const user = await resolveUserFromToken(cookies[ACCESS_COOKIE], this.jwt, this.prisma);
        if (!user) return next(new Error('Tidak terautentikasi'));
        const count = this.perUser.get(user.id) ?? 0;
        if (count >= MAX_SESSIONS_PER_USER) return next(new Error('Terlalu banyak sesi terminal terbuka'));
        this.perUser.set(user.id, count + 1);
        client.data.user = user;
        next();
      } catch {
        next(new Error('Autentikasi gagal'));
      }
    });
  }

  handleDisconnect(client: Socket) {
    const user = client.data.user as AuthUser | undefined;
    if (user) this.perUser.set(user.id, Math.max(0, (this.perUser.get(user.id) ?? 1) - 1));
    this.closeSession(client.id);
  }

  private closeSession(id: string) {
    const s = this.sessions.get(id);
    if (!s) return;
    clearTimeout(s.idle);
    clearTimeout(s.expiry);
    try {
      s.stream.end();
      s.stream.destroy();
    } catch {
      /* noop */
    }
    this.sessions.delete(id);
  }

  private bumpIdle(client: Socket, s: TermSession) {
    clearTimeout(s.idle);
    s.idle = setTimeout(() => {
      client.emit('term:exit', 'Sesi ditutup karena idle 15 menit');
      this.closeSession(client.id);
      client.disconnect(true);
    }, IDLE_MS);
  }

  @SubscribeMessage('term:open')
  async open(@ConnectedSocket() client: Socket, @MessageBody() body: { instanceId?: string; cols?: number; rows?: number }) {
    const user = client.data.user as AuthUser | undefined;
    if (!user) return client.disconnect(true);
    if (this.sessions.has(client.id)) return { ok: false, error: 'Terminal sudah terbuka' };
    if (typeof body?.instanceId !== 'string' || body.instanceId.length > 40) return { ok: false, error: 'instanceId tidak valid' };
    const cols = clampInt(body.cols, 20, 400, 100);
    const rows = clampInt(body.rows, 5, 200, 30);
    try {
      const target = await this.labs.resolveForTerminal(user.id, body.instanceId);
      const { exec, stream } = await this.docker.openShell(target.containerId, target.shell, cols, rows);
      const session: TermSession = { stream, exec, inputBucket: { tokens: 200, at: Date.now() } };
      this.sessions.set(client.id, session);
      const decoder = new StringDecoder('utf8');
      stream.on('data', (chunk: Buffer) => client.emit('term:data', decoder.write(chunk)));
      stream.on('end', () => {
        client.emit('term:exit', 'Shell ditutup');
        this.closeSession(client.id);
      });
      stream.on('error', () => this.closeSession(client.id));
      const msLeft = target.expiresAt.getTime() - Date.now();
      session.expiry = setTimeout(() => {
        client.emit('term:exit', 'Waktu lab habis');
        this.closeSession(client.id);
      }, Math.max(1000, msLeft));
      this.bumpIdle(client, session);
      await this.audit.log({ actorId: user.id, action: 'lab.terminal_open', targetType: 'lab', targetId: body.instanceId });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }

  @SubscribeMessage('term:input')
  input(@ConnectedSocket() client: Socket, @MessageBody() data: unknown) {
    const s = this.sessions.get(client.id);
    if (!s || typeof data !== 'string' || data.length === 0) return;
    if (data.length > MAX_INPUT) return client.emit('term:error', 'Input terlalu besar');
    // Token bucket sederhana: ~200 pesan/detik, cukup untuk paste namun mencegah flood.
    const now = Date.now();
    s.inputBucket.tokens = Math.min(200, s.inputBucket.tokens + ((now - s.inputBucket.at) / 1000) * 200);
    s.inputBucket.at = now;
    if (s.inputBucket.tokens < 1) return;
    s.inputBucket.tokens -= 1;
    s.stream.write(data);
    this.bumpIdle(client, s);
  }

  @SubscribeMessage('term:resize')
  async resize(@ConnectedSocket() client: Socket, @MessageBody() body: { cols?: number; rows?: number }) {
    const s = this.sessions.get(client.id);
    if (!s) return;
    await s.exec.resize({ w: clampInt(body?.cols, 20, 400, 100), h: clampInt(body?.rows, 5, 200, 30) }).catch(() => undefined);
  }

  @SubscribeMessage('term:close')
  close(@ConnectedSocket() client: Socket) {
    this.closeSession(client.id);
    return { ok: true };
  }
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : fallback;
  return Math.min(max, Math.max(min, n));
}
