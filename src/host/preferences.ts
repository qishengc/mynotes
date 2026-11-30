import { NotesError } from '../core/errors';

export const DEFAULT_DOCK_SIZE = 33;
export const MIN_DOCK_SIZE = 20;
export const MAX_DOCK_SIZE = 56;
export const PREFERENCES_KEY = 'mynotes.preferences.v1';

type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;
const browserStorage = () => window.localStorage;

export interface Preferences {
  dockIconSize: number;
  dockMagnification: boolean;
  reducedMotion: boolean;
  appearance: 'light' | 'dark' | 'system';
  accent: 'blue' | 'purple' | 'green' | 'rose';
  wallpaper: 'coast' | 'twilight' | 'meadow';
  clockFormat: '12h' | '24h';
  showDate: boolean;
  showSeconds: boolean;
  showNetwork: boolean;
  showBattery: boolean;
}

export const DEFAULT_PREFERENCES: Readonly<Preferences> = {
  dockIconSize: DEFAULT_DOCK_SIZE,
  dockMagnification: true,
  reducedMotion: false,
  appearance: 'light',
  accent: 'blue',
  wallpaper: 'coast',
  clockFormat: '12h',
  showDate: true,
  showSeconds: false,
  showNetwork: true,
  showBattery: true,
};

export function validateDockSize(size: number): number {
  if (!Number.isSafeInteger(size) || size < MIN_DOCK_SIZE || size > MAX_DOCK_SIZE) {
    throw new NotesError('validation', `Choose a Dock size between ${MIN_DOCK_SIZE} and ${MAX_DOCK_SIZE} pixels.`);
  }
  return size;
}

export function validatePreferences(value: unknown): Preferences {
  if (typeof value !== 'object' || value === null
    || !('dockIconSize' in value) || typeof value.dockIconSize !== 'number'
    || !('dockMagnification' in value) || typeof value.dockMagnification !== 'boolean'
    || !('reducedMotion' in value) || typeof value.reducedMotion !== 'boolean'
    || !('appearance' in value) || (value.appearance !== 'light' && value.appearance !== 'dark' && value.appearance !== 'system')
    || !('accent' in value) || (value.accent !== 'blue' && value.accent !== 'purple' && value.accent !== 'green' && value.accent !== 'rose')
    || !('wallpaper' in value) || (value.wallpaper !== 'coast' && value.wallpaper !== 'twilight' && value.wallpaper !== 'meadow')
    || !('clockFormat' in value) || (value.clockFormat !== '12h' && value.clockFormat !== '24h')
    || !('showDate' in value) || typeof value.showDate !== 'boolean'
    || !('showSeconds' in value) || typeof value.showSeconds !== 'boolean'
    || !('showNetwork' in value) || typeof value.showNetwork !== 'boolean'
    || !('showBattery' in value) || typeof value.showBattery !== 'boolean') {
    throw new NotesError('validation', 'These preferences are invalid. Choose one of the available settings.');
  }
  return {
    dockIconSize: validateDockSize(value.dockIconSize),
    dockMagnification: value.dockMagnification,
    reducedMotion: value.reducedMotion,
    appearance: value.appearance,
    accent: value.accent,
    wallpaper: value.wallpaper,
    clockFormat: value.clockFormat,
    showDate: value.showDate,
    showSeconds: value.showSeconds,
    showNetwork: value.showNetwork,
    showBattery: value.showBattery,
  };
}

export function readPreferences(storage: () => PreferenceStorage = browserStorage): Preferences {
  try {
    const raw = storage().getItem(PREFERENCES_KEY);
    if (raw === null) return { ...DEFAULT_PREFERENCES };
    const preferences: unknown = JSON.parse(raw);
    if (typeof preferences !== 'object' || preferences === null
      || !('version' in preferences) || preferences.version !== 1
      || !('dockIconSize' in preferences) || typeof preferences.dockIconSize !== 'number') {
      throw new NotesError('validation', 'The saved preferences are invalid.');
    }
    return validatePreferences({ ...DEFAULT_PREFERENCES, ...preferences });
  } catch (cause) {
    throw new NotesError('storage', 'Saved preferences could not be loaded. The default Dock size is in use. Your notes have not been changed.', { cause });
  }
}

export function writePreferences(preferences: Preferences, storage: () => PreferenceStorage = browserStorage): void {
  const valid = validatePreferences(preferences);
  try {
    storage().setItem(PREFERENCES_KEY, JSON.stringify({ version: 1, ...valid }));
  } catch (cause) {
    throw new NotesError('storage', 'Preferences changed in this tab, but could not be saved. Enable browser storage and retry. Your notes have not been changed.', { cause });
  }
}
