/**
 * Dynamic scoring (gaya CTFd): nilai challenge turun seiring jumlah solve.
 * value = ((min - initial) / decay^2) * solves^2 + initial, dibatasi minimal `min`.
 * `solves` = jumlah solver SEBELUM solver saat ini (solver pertama mendapat nilai penuh).
 */
export function dynamicPoints(initial: number, min: number, decay: number, solves: number): number {
  if (decay <= 0) return initial;
  const s = Math.max(0, solves);
  const value = ((min - initial) / (decay * decay)) * (s * s) + initial;
  return Math.max(min, Math.ceil(value));
}

export const FIRST_BLOOD_BONUS = 0.1;

/** XP praktik: poin challenge, +10% bonus first blood. */
export function practiceXp(points: number, firstBlood: boolean): number {
  return Math.round(points * (firstBlood ? 1 + FIRST_BLOOD_BONUS : 1));
}

/** XP kompetisi: setengah dari nilai dinamis saat solve, +10% first blood. */
export function competitionXp(points: number, firstBlood: boolean): number {
  return Math.round((points / 2) * (firstBlood ? 1 + FIRST_BLOOD_BONUS : 1));
}

export type CompetitionPhase = 'UPCOMING' | 'RUNNING' | 'ENDED';

export function competitionPhase(startsAt: Date, endsAt: Date, now = new Date()): CompetitionPhase {
  if (now < startsAt) return 'UPCOMING';
  if (now > endsAt) return 'ENDED';
  return 'RUNNING';
}
