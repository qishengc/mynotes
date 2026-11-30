import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_DOCK_SIZE, DEFAULT_PREFERENCES, PREFERENCES_KEY, readPreferences, writePreferences } from './preferences';

function fixture() {
  const values = new Map<string, string>();
  const storage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
  };
  return { values, storage, access: () => storage };
}

describe('browser Dock preferences', () => {
  it('uses the default for a new browser and restores chosen sizes after reopening', () => {
    const { access } = fixture();
    expect(readPreferences(access).dockIconSize).toBe(DEFAULT_DOCK_SIZE);
    writePreferences({ ...DEFAULT_PREFERENCES, dockIconSize: 20 }, access);
    expect(readPreferences(access).dockIconSize).toBe(20);
    writePreferences({ ...DEFAULT_PREFERENCES, dockIconSize: 56 }, access);
    expect(readPreferences(access).dockIconSize).toBe(56);
    writePreferences({ ...DEFAULT_PREFERENCES }, access);
    expect(readPreferences(access).dockIconSize).toBe(DEFAULT_DOCK_SIZE);
  });

  it('reads a legacy Dock-only preference without losing its size or requiring a reset', () => {
    const { access, values } = fixture();
    const legacy = '{"version":1,"dockIconSize":24}';
    values.set(PREFERENCES_KEY, legacy);
    expect(readPreferences(access)).toMatchObject({ dockIconSize: 24, appearance: 'light', showDate: true });
    expect(values.get(PREFERENCES_KEY)).toBe(legacy);
  });

  it('keeps the complete preference set when saving a later change', () => {
    const { access } = fixture();
    const preferences = { ...DEFAULT_PREFERENCES, dockIconSize: 28, appearance: 'dark' as const, accent: 'purple' as const, showSeconds: true };
    writePreferences(preferences, access);
    const changed = { ...readPreferences(access), reducedMotion: true };
    writePreferences(changed, access);
    expect(readPreferences(access)).toEqual(changed);
  });

  it.each([
    '{broken',
    '{"version":2,"dockIconSize":33}',
    '{"version":1,"dockIconSize":500}',
    '{"version":1,"dockIconSize":"24"}',
    '{"version":1,"dockIconSize":24,"appearance":"invalid"}',
    '{"version":1,"dockIconSize":24,"showSeconds":"true"}',
  ])('reports invalid saved preferences without removing them: %s', (raw) => {
    const { values, access } = fixture();
    values.set(PREFERENCES_KEY, raw);
    expect(() => readPreferences(access)).toThrow('default Dock size is in use');
    expect(values.get(PREFERENCES_KEY)).toBe(raw);
  });

  it('rejects invalid sizes before changing the stored preference', () => {
    const { access, storage } = fixture();
    writePreferences({ ...DEFAULT_PREFERENCES, dockIconSize: 24 }, access);
    storage.setItem.mockClear();
    for (const size of [19, 57, 24.5, Number.NaN]) {
      expect(() => writePreferences({ ...DEFAULT_PREFERENCES, dockIconSize: size }, access)).toThrow('between 20 and 56');
    }
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(readPreferences(access).dockIconSize).toBe(24);
  });

  it('surfaces unavailable storage and failed writes while retaining the last saved choice', () => {
    const { access, storage } = fixture();
    writePreferences({ ...DEFAULT_PREFERENCES, dockIconSize: 24 }, access);
    expect(() => readPreferences(() => { throw new DOMException('Denied', 'SecurityError'); })).toThrow('could not be loaded');
    storage.setItem.mockImplementationOnce(() => { throw new DOMException('Full', 'QuotaExceededError'); });
    expect(() => writePreferences({ ...DEFAULT_PREFERENCES, dockIconSize: 30 }, access)).toThrow('could not be saved');
    expect(readPreferences(access).dockIconSize).toBe(24);
    writePreferences({ ...DEFAULT_PREFERENCES, dockIconSize: 30 }, access);
    expect(readPreferences(access).dockIconSize).toBe(30);
  });
});
