import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES } from '../host/preferences';
import { formatMenuClock } from './appearance';

describe('menu-bar clock preferences', () => {
  const time = new Date(2026, 10, 25, 18, 38, 9);

  it('formats the real local time using the selected clock style', () => {
    expect(formatMenuClock(time, { ...DEFAULT_PREFERENCES })).toMatch(/6:38\s*PM/);
    expect(formatMenuClock(time, { ...DEFAULT_PREFERENCES, clockFormat: '24h', showSeconds: true, showDate: false })).toBe('18:38:09');
  });

  it('removes the date without removing the time', () => {
    expect(formatMenuClock(time, { ...DEFAULT_PREFERENCES })).toContain('Nov 25');
    expect(formatMenuClock(time, { ...DEFAULT_PREFERENCES, showDate: false })).not.toContain('Nov');
  });
});
