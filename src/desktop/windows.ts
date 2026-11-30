export type AppId = 'terminal' | 'finder' | 'safari' | 'textedit' | 'settings';
export type SnapTarget = 'top' | 'left' | 'right';
export const DOCK_APP_IDS = ['terminal', 'finder', 'safari', 'textedit'] as const;
export const APP_IDS: readonly AppId[] = [...DOCK_APP_IDS, 'settings'];
export const APP_NAMES: Record<AppId, string> = {
  terminal: 'Terminal',
  finder: 'Finder',
  safari: 'Safari',
  textedit: 'TextEdit',
  settings: 'Settings',
};

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface DesktopWindow {
  open: boolean;
  minimized: boolean;
  maximized: boolean;
  snappedSide: 'left' | 'right' | null;
  bounds: Bounds;
}

export interface WindowsState {
  windows: Record<AppId, DesktopWindow>;
  order: AppId[];
}

export type WindowAction =
  | { type: 'open' | 'focus' | 'close' | 'minimize'; id: AppId }
  | { type: 'maximize'; id: AppId; maximized?: boolean }
  | { type: 'snap'; id: AppId; target: SnapTarget }
  | { type: 'bounds'; id: AppId; bounds: Bounds; viewport: Viewport }
  | { type: 'viewport'; viewport: Viewport };

export function snapTargetForDrag(pointer: { x: number; y: number }, windowTop: number, viewport: Viewport): SnapTarget | null {
  if (pointer.y <= 12) return 'top';
  if (pointer.x <= 12) return 'left';
  if (pointer.x >= viewport.width - 12) return 'right';
  if (windowTop <= 12) return 'top';
  return null;
}

export function constrainBounds(bounds: Bounds, viewport: Viewport): Bounds {
  const availableWidth = Math.max(1, viewport.width - 16);
  const availableHeight = Math.max(1, viewport.height - 16);
  const width = Math.min(availableWidth, Math.max(Math.min(460, availableWidth), bounds.width));
  const height = Math.min(availableHeight, Math.max(Math.min(300, availableHeight), bounds.height));
  const visibleTitleWidth = Math.min(96, width, viewport.width);
  const visibleTitleHeight = Math.min(40, height, viewport.height);
  return {
    width,
    height,
    x: Math.max(visibleTitleWidth - width, Math.min(bounds.x, viewport.width - visibleTitleWidth)),
    y: Math.max(0, Math.min(bounds.y, viewport.height - visibleTitleHeight)),
  };
}

export function initialWindows(viewport: Viewport): WindowsState {
  const make = (bounds: Bounds, open = false): DesktopWindow => {
    const limited = constrainBounds(bounds, viewport);
    return {
      open,
      minimized: false,
      maximized: false,
      snappedSide: null,
      bounds: {
        ...limited,
        x: Math.max(0, Math.min(bounds.x, viewport.width - limited.width - 8)),
        y: Math.max(0, Math.min(bounds.y, viewport.height - limited.height - 8)),
      },
    };
  };
  return {
    windows: {
      finder: make({ x: viewport.width * 0.12, y: 60, width: 890, height: 550 }, true),
      textedit: make({ x: viewport.width * 0.24, y: 92, width: 730, height: 570 }),
      safari: make({ x: viewport.width * 0.18, y: 50, width: 960, height: 580 }),
      terminal: make({ x: viewport.width * 0.2, y: 80, width: 780, height: 480 }),
      settings: make({ x: viewport.width * 0.18, y: 64, width: 810, height: 610 }),
    },
    order: ['finder'],
  };
}

export function activeWindow(state: WindowsState): AppId | null {
  return [...state.order].reverse().find((id) => state.windows[id].open && !state.windows[id].minimized) ?? null;
}

export function windowsReducer(state: WindowsState, action: WindowAction): WindowsState {
  if (action.type === 'viewport') {
    const windows = { ...state.windows };
    for (const id of APP_IDS) {
      windows[id] = { ...windows[id], bounds: constrainBounds(windows[id].bounds, action.viewport) };
    }
    return { ...state, windows };
  }
  const current = state.windows[action.id];
  const update = (window: DesktopWindow, order = state.order): WindowsState => ({
    windows: { ...state.windows, [action.id]: window },
    order,
  });
  const focusedOrder = [...state.order.filter((id) => id !== action.id), action.id];
  switch (action.type) {
    case 'open':
    case 'focus':
      return update({ ...current, open: true, minimized: false }, focusedOrder);
    case 'close':
      return update({ ...current, open: false, minimized: false }, state.order.filter((id) => id !== action.id));
    case 'minimize':
      return update({ ...current, minimized: true });
    case 'maximize':
      return update({ ...current, snappedSide: null, maximized: action.maximized ?? !current.maximized }, focusedOrder);
    case 'snap':
      return update({
        ...current,
        maximized: action.target === 'top',
        snappedSide: action.target === 'top' ? null : action.target,
      }, focusedOrder);
    case 'bounds':
      return update({ ...current, maximized: false, snappedSide: null, bounds: constrainBounds(action.bounds, action.viewport) });
  }
}
