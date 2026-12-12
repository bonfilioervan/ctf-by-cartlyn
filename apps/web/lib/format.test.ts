import { describe, expect, it } from 'vitest';
import { duration, hasRole } from './format';
import { rankFor } from './rank';

describe('format & rank (web)', () => {
  it('duration', () => {
    expect(duration(0)).toBe('00:00:00');
    expect(duration(3661)).toBe('01:01:01');
    expect(duration(90000)).toBe('1 hari 01:00:00');
  });

  it('hasRole hierarki', () => {
    expect(hasRole('ADMIN', 'MODERATOR')).toBe(true);
    expect(hasRole('CREATOR', 'MODERATOR')).toBe(false);
    expect(hasRole(undefined, 'USER')).toBe(false);
  });

  it('rank sinkron dengan API', () => {
    expect(rankFor(0).name).toBe('Script Kiddie');
    expect(rankFor(1500).name).toBe('Elite');
    expect(rankFor(200).progress).toBeCloseTo(0.5);
  });
});
