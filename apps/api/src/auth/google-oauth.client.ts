import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
}

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

/**
 * Klien OAuth 2.0 / OpenID Connect Google (Authorization Code + PKCE + state).
 * Dipisah sebagai provider agar mudah di-mock pada testing.
 */
@Injectable()
export class GoogleOAuthClient {
  createPkce() {
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const state = randomBytes(24).toString('base64url');
    return { verifier, challenge, state };
  }

  buildAuthUrl(state: string, codeChallenge: string): string {
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? '',
      redirect_uri: process.env.GOOGLE_CALLBACK_URL ?? '',
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
      access_type: 'online',
    });
    return `${AUTH_URL}?${params.toString()}`;
  }

  async exchangeCode(code: string, codeVerifier: string): Promise<GoogleProfile> {
    const tokenRes = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID ?? '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
        redirect_uri: process.env.GOOGLE_CALLBACK_URL ?? '',
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }),
    });
    if (!tokenRes.ok) throw new Error(`Google token exchange gagal (${tokenRes.status})`);
    const token = (await tokenRes.json()) as { access_token?: string };
    if (!token.access_token) throw new Error('Google tidak mengembalikan access_token');

    const infoRes = await fetch(USERINFO_URL, { headers: { Authorization: `Bearer ${token.access_token}` } });
    if (!infoRes.ok) throw new Error(`Google userinfo gagal (${infoRes.status})`);
    const info = (await infoRes.json()) as Record<string, unknown>;
    if (!info.sub || !info.email) throw new Error('Profil Google tidak lengkap');
    return {
      sub: String(info.sub),
      email: String(info.email).toLowerCase(),
      emailVerified: info.email_verified === true,
      name: String(info.name ?? info.email),
      picture: info.picture ? String(info.picture) : undefined,
    };
  }
}
