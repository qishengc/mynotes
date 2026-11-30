import type { Preferences } from '../host/preferences';

export const ACCENTS = {
  blue: { label: 'Blue', color: '#317de5', hover: '#246acb', selection: '#e2edff', darkSelection: '#263f65' },
  purple: { label: 'Purple', color: '#7754d9', hover: '#6544c0', selection: '#efe9ff', darkSelection: '#403157' },
  green: { label: 'Green', color: '#247b65', hover: '#1a6552', selection: '#e0f2e9', darkSelection: '#24493e' },
  rose: { label: 'Rose', color: '#b84e78', hover: '#a33e65', selection: '#fbe5ed', darkSelection: '#573242' },
} satisfies Record<Preferences['accent'], { label: string; color: string; hover: string; selection: string; darkSelection: string }>;

export const WALLPAPERS = {
  coast: { label: 'Coast', filter: 'none' },
  twilight: { label: 'Twilight', filter: 'hue-rotate(55deg) saturate(.9) brightness(.72)' },
  meadow: { label: 'Meadow', filter: 'hue-rotate(-45deg) saturate(.8)' },
} satisfies Record<Preferences['wallpaper'], { label: string; filter: string }>;

export function formatMenuClock(time: Date, preferences: Preferences): string {
  return new Intl.DateTimeFormat('en-US', {
    ...(preferences.showDate ? { weekday: 'short', month: 'short', day: 'numeric' } as const : {}),
    hour: 'numeric',
    minute: '2-digit',
    ...(preferences.showSeconds ? { second: '2-digit' } as const : {}),
    hour12: preferences.clockFormat === '12h',
  }).format(time);
}
