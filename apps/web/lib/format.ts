export const CATEGORIES = ['WEB', 'CRYPTO', 'FORENSICS', 'PWN', 'REVERSE', 'OSINT', 'LINUX', 'MISC'] as const;
export const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD', 'INSANE'] as const;
export type Category = (typeof CATEGORIES)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type Role = 'USER' | 'CREATOR' | 'MODERATOR' | 'ADMIN';

export const ROLE_WEIGHT: Record<Role, number> = { USER: 0, CREATOR: 1, MODERATOR: 2, ADMIN: 3 };
export const hasRole = (role: Role | undefined, min: Role) => Boolean(role && ROLE_WEIGHT[role] >= ROLE_WEIGHT[min]);

export const DIFF_LABEL: Record<Difficulty, string> = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard', INSANE: 'Insane' };

export function relTime(input: string | Date): string {
  const d = new Date(input).getTime();
  const diff = Math.round((d - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat('id', { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(diff, 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
  return new Date(input).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function dateTime(input: string | Date): string {
  return new Date(input).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function duration(sec: number): string {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? `${d} hari ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** datetime-local input <-> ISO */
export function toLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}
