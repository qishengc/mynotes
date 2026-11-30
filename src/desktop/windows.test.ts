import { describe, expect, it } from 'vitest';
import { activeWindow, constrainBounds, initialWindows, snapTargetForDrag, windowsReducer } from './windows';

describe('desktop window lifecycle', () => {
  const viewport = { width: 1440, height: 764 };

  it('focuses and restores existing apps rather than duplicating windows', () => {
    let state = initialWindows(viewport);
    state = windowsReducer(state, { type: 'open', id: 'textedit' });
    state = windowsReducer(state, { type: 'open', id: 'textedit' });
    expect(state.order.filter((id) => id === 'textedit')).toHaveLength(1);
    expect(activeWindow(state)).toBe('textedit');
    state = windowsReducer(state, { type: 'minimize', id: 'textedit' });
    expect(activeWindow(state)).toBe('finder');
    expect(state.windows.textedit.open).toBe(true);
    state = windowsReducer(state, { type: 'open', id: 'textedit' });
    expect(state.windows.textedit.minimized).toBe(false);
    expect(activeWindow(state)).toBe('textedit');
  });

  it('preserves the normal bounds across maximize and close/restore', () => {
    let state = initialWindows(viewport);
    const bounds = { x: 250, y: 110, width: 700, height: 510 };
    state = windowsReducer(state, { type: 'bounds', id: 'finder', bounds, viewport });
    state = windowsReducer(state, { type: 'maximize', id: 'finder' });
    expect(state.windows.finder.maximized).toBe(true);
    expect(state.windows.finder.bounds).toEqual(bounds);
    state = windowsReducer(state, { type: 'maximize', id: 'finder' });
    state = windowsReducer(state, { type: 'close', id: 'finder' });
    expect(activeWindow(state)).toBe(null);
    state = windowsReducer(state, { type: 'open', id: 'finder' });
    expect(state.windows.finder.bounds).toEqual(bounds);
  });

  it('keeps a reachable title bar after the desktop shrinks without forcing the whole window inside', () => {
    const small = { width: 384, height: 584 };
    const state = windowsReducer(initialWindows(viewport), { type: 'viewport', viewport: small });
    for (const window of Object.values(state.windows)) {
      expect(window.bounds.x + window.bounds.width).toBeGreaterThanOrEqual(96);
      expect(window.bounds.x).toBeLessThanOrEqual(small.width - 96);
      expect(window.bounds.y).toBeGreaterThanOrEqual(0);
      expect(window.bounds.y + 40).toBeLessThanOrEqual(small.height);
    }
    expect(constrainBounds({ x: -900, y: 5000, width: 12, height: 20 }, small)).toMatchObject({ x: -272, y: 544, width: 368, height: 300 });
  });

  it('allows side overflow and placement in the Dock area while keeping the title reachable', () => {
    const bounds = { x: -200, y: 720, width: 700, height: 500 };
    expect(constrainBounds(bounds, viewport)).toEqual(bounds);
    const farRight = constrainBounds({ ...bounds, x: 5000, y: 5000 }, viewport);
    expect(farRight.x).toBe(viewport.width - 96);
    expect(farRight.y).toBe(viewport.height - 40);
    expect(farRight.x + farRight.width).toBeGreaterThan(viewport.width);
    expect(farRight.y + farRight.height).toBeGreaterThan(viewport.height);
  });

  it('restores a maximized window when dragged and commits top snapping idempotently', () => {
    let state = windowsReducer(initialWindows(viewport), { type: 'maximize', id: 'finder' });
    const bounds = { x: 120, y: 210, width: 890, height: 550 };
    state = windowsReducer(state, { type: 'bounds', id: 'finder', bounds, viewport });
    expect(state.windows.finder).toMatchObject({ maximized: false, bounds });
    state = windowsReducer(state, { type: 'maximize', id: 'finder', maximized: true });
    state = windowsReducer(state, { type: 'maximize', id: 'finder', maximized: true });
    expect(state.windows.finder.maximized).toBe(true);
    expect(state.windows.finder.bounds).toEqual(bounds);
  });

  it('previews the matching side edge and preserves top snapping at the corners', () => {
    expect(snapTargetForDrag({ x: 2, y: 220 }, 200, viewport)).toBe('left');
    expect(snapTargetForDrag({ x: 1438, y: 220 }, 200, viewport)).toBe('right');
    expect(snapTargetForDrag({ x: 720, y: 220 }, 200, viewport)).toBe(null);
    expect(snapTargetForDrag({ x: 13, y: 220 }, 200, viewport)).toBe(null);
    expect(snapTargetForDrag({ x: 2, y: 2 }, -18, viewport)).toBe('top');
    expect(snapTargetForDrag({ x: 2, y: 21 }, 1, viewport)).toBe('left');
    expect(snapTargetForDrag({ x: 720, y: 21 }, 1, viewport)).toBe('top');
  });

  it('preserves half-screen placement through minimize, Dock restore, and viewport changes', () => {
    let state = initialWindows(viewport);
    const normal = state.windows.finder.bounds;
    state = windowsReducer(state, { type: 'snap', id: 'finder', target: 'left' });
    expect(state.windows.finder).toMatchObject({ snappedSide: 'left', maximized: false, bounds: normal });
    state = windowsReducer(state, { type: 'minimize', id: 'finder' });
    state = windowsReducer(state, { type: 'open', id: 'finder' });
    expect(state.windows.finder).toMatchObject({ snappedSide: 'left', minimized: false });
    state = windowsReducer(state, { type: 'viewport', viewport: { width: 480, height: 640 } });
    expect(state.windows.finder.snappedSide).toBe('left');
    state = windowsReducer(state, { type: 'snap', id: 'finder', target: 'right' });
    expect(state.windows.finder).toMatchObject({ snappedSide: 'right', maximized: false });
  });

  it('clears half-screen placement when maximizing or manually changing geometry', () => {
    let state = windowsReducer(initialWindows(viewport), { type: 'snap', id: 'finder', target: 'left' });
    state = windowsReducer(state, { type: 'maximize', id: 'finder' });
    expect(state.windows.finder).toMatchObject({ maximized: true, snappedSide: null });
    state = windowsReducer(state, { type: 'snap', id: 'finder', target: 'right' });
    const bounds = { x: 200, y: 200, width: 700, height: 500 };
    state = windowsReducer(state, { type: 'bounds', id: 'finder', bounds, viewport });
    expect(state.windows.finder).toMatchObject({ maximized: false, snappedSide: null, bounds });
    state = windowsReducer(state, { type: 'snap', id: 'finder', target: 'top' });
    expect(state.windows.finder).toMatchObject({ maximized: true, snappedSide: null, bounds });
  });
});
