import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, PointerEvent, ReactNode } from 'react';
import { Minus, X, Maximize2, Minimize2 } from 'lucide-react';
import { APP_NAMES, snapTargetForDrag } from './windows';
import type { AppId, Bounds, DesktopWindow, SnapTarget, Viewport, WindowAction } from './windows';

const RESIZE_EDGES = ['n', 'e', 's', 'w', 'ne', 'se', 'sw', 'nw'] as const;
type GestureKind = 'drag' | typeof RESIZE_EDGES[number];

interface Gesture {
  kind: GestureKind;
  pointerId: number;
  captureTarget: HTMLElement;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  grabX: number;
  grabY: number;
  bounds: Bounds;
  moved: boolean;
  snapTarget: SnapTarget | null;
}

function snapBounds(target: SnapTarget) {
  return {
    x: target === 'right' ? '50%' : 0,
    y: 1,
    width: target === 'top' ? '100%' : '50%',
    height: 'calc(100% - 2px)',
  };
}

interface WindowProps {
  id: AppId;
  title: string;
  window: DesktopWindow;
  viewport: Viewport;
  active: boolean;
  zIndex: number;
  dispatch: Dispatch<WindowAction>;
  onClose: () => void;
  closing?: boolean;
  closeOnEscape?: boolean;
  children: ReactNode;
}

export function Window({ id, title, window, viewport, active, zIndex, dispatch, onClose, closing, closeOnEscape = false, children }: WindowProps) {
  const gesture = useRef<Gesture | null>(null);
  const [dragPhase, setDragPhase] = useState<'idle' | 'pressed' | 'dragging'>('idle');
  const [snapTarget, setSnapTarget] = useState<SnapTarget | null>(null);
  const arranged = window.maximized || !!window.snappedSide;
  const bounds = window.maximized
    ? snapBounds('top')
    : window.snappedSide ? snapBounds(window.snappedSide) : window.bounds;
  const previewBounds = snapTarget ? snapBounds(snapTarget) : null;

  const finishGesture = useCallback((cancelled: boolean) => {
    const current = gesture.current;
    if (!current) return;
    gesture.current = null;
    setDragPhase('idle');
    setSnapTarget(null);
    if (current.captureTarget.hasPointerCapture(current.pointerId)) current.captureTarget.releasePointerCapture(current.pointerId);
    if (!cancelled && current.kind === 'drag' && current.moved && current.snapTarget) {
      dispatch({ type: 'snap', id, target: current.snapTarget });
    }
  }, [dispatch, id]);

  useEffect(() => {
    if (!window.open || window.minimized) finishGesture(true);
  }, [window.open, window.minimized, finishGesture]);

  useEffect(() => {
    if (dragPhase === 'idle') return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishGesture(true);
      }
    };
    document.addEventListener('keydown', cancel);
    return () => document.removeEventListener('keydown', cancel);
  }, [dragPhase, finishGesture]);

  function start(event: PointerEvent<HTMLElement>, kind: GestureKind) {
    if (event.button !== 0 || gesture.current || (window.maximized && kind !== 'drag')) return;
    if (kind === 'drag' && event.target instanceof Element && event.target.closest('button, input, a, [data-no-drag]')) return;
    const frame = event.currentTarget.parentElement;
    const area = frame?.parentElement;
    if (!frame || !area) throw new Error('The window gesture area is missing.');
    const frameRect = frame.getBoundingClientRect();
    const areaRect = area.getBoundingClientRect();
    // Preserve the grabbed title-bar point when pulling an arranged window back to its saved size.
    const grabX = arranged && kind === 'drag'
      ? (event.clientX - frameRect.left) / frameRect.width * window.bounds.width
      : event.clientX - frameRect.left;
    event.preventDefault();
    gesture.current = {
      kind,
      pointerId: event.pointerId,
      captureTarget: event.currentTarget,
      startX: event.clientX,
      startY: event.clientY,
      originX: areaRect.left,
      originY: areaRect.top,
      grabX,
      grabY: event.clientY - frameRect.top,
      bounds: kind === 'drag' ? window.bounds : {
        x: frameRect.left - areaRect.left,
        y: frameRect.top - areaRect.top,
        width: frameRect.width,
        height: frameRect.height,
      },
      moved: false,
      snapTarget: null,
    };
    if (kind === 'drag') setDragPhase('pressed');
    event.currentTarget.setPointerCapture(event.pointerId);
    dispatch({ type: 'focus', id });
  }

  function move(event: PointerEvent<HTMLElement>) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    const next = { ...current.bounds };
    if (current.kind === 'drag') {
      if (!current.moved && Math.hypot(dx, dy) < 4) return;
      if (!current.moved) setDragPhase('dragging');
      current.moved = true;
      next.x = event.clientX - current.originX - current.grabX;
      next.y = event.clientY - current.originY - current.grabY;
      current.snapTarget = snapTargetForDrag({
        x: event.clientX - current.originX,
        y: event.clientY - current.originY,
      }, next.y, viewport);
      setSnapTarget(current.snapTarget);
    } else {
      const maxWidth = Math.max(1, viewport.width - 16);
      const maxHeight = Math.max(1, viewport.height - 16);
      const minWidth = Math.min(460, maxWidth);
      const minHeight = Math.min(300, maxHeight);
      if (current.kind.includes('e')) next.width = Math.max(minWidth, Math.min(maxWidth, current.bounds.width + dx));
      if (current.kind.includes('s')) next.height = Math.max(minHeight, Math.min(maxHeight, current.bounds.height + dy));
      if (current.kind.includes('w')) {
        next.width = Math.max(minWidth, Math.min(maxWidth, current.bounds.width - dx));
        next.x = current.bounds.x + current.bounds.width - next.width;
      }
      if (current.kind.includes('n')) {
        next.height = Math.max(minHeight, Math.min(maxHeight, current.bounds.height - dy));
        next.y = current.bounds.y + current.bounds.height - next.height;
      }
    }
    dispatch({ type: 'bounds', id, bounds: next, viewport });
  }

  function end(event: PointerEvent<HTMLElement>, cancelled = false) {
    if (gesture.current?.pointerId === event.pointerId) finishGesture(cancelled);
  }

  return (
    <>
      {previewBounds && window.open && !window.minimized && <div
        className="snap-preview"
        data-testid={`${id}-snap-preview`}
        data-snap-target={snapTarget}
        aria-hidden="true"
        style={{ left: previewBounds.x, top: previewBounds.y, width: previewBounds.width, height: previewBounds.height, zIndex }}
      />}
    <section
      role="dialog"
      aria-label={`${APP_NAMES[id]} window`}
      aria-modal="false"
      data-app={id}
      data-maximized={window.maximized}
      data-snapped={window.snappedSide ?? 'none'}
      data-active={active}
      data-dragging={dragPhase === 'dragging'}
      className={`desktop-window ${id}-window ${active ? 'is-active' : ''}`}
      hidden={!window.open || window.minimized}
      style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height, zIndex }}
      onPointerDownCapture={() => dispatch({ type: 'focus', id })}
      onKeyDown={(event) => {
        if (closeOnEscape && event.key === 'Escape' && dragPhase === 'idle') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <header
        className="window-titlebar"
        data-testid={`${id}-titlebar`}
        onPointerDown={(event) => start(event, 'drag')}
        onPointerMove={move}
        onPointerUp={(event) => end(event)}
        onPointerCancel={(event) => end(event, true)}
        onLostPointerCapture={(event) => end(event, true)}
        onDoubleClick={(event) => {
          if (!(event.target instanceof Element && event.target.closest('button, input, a, [data-no-drag]'))) dispatch({ type: 'maximize', id });
        }}
      >
        <div className="traffic-lights">
          <button className="traffic-light close" aria-label={`Close ${APP_NAMES[id]}`} title="Close" onClick={onClose} disabled={closing}><X /></button>
          <button className="traffic-light minimize" aria-label={`Minimize ${APP_NAMES[id]}`} title="Minimize" onClick={() => dispatch({ type: 'minimize', id })}><Minus /></button>
          <button className="traffic-light maximize" aria-label={`${window.maximized ? 'Restore' : 'Maximize'} ${APP_NAMES[id]}`} title={window.maximized ? 'Restore size' : 'Maximize'} onClick={() => dispatch({ type: 'maximize', id })}>
            {window.maximized ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
        <div className="window-title">{title}</div>
        <div className="titlebar-spacer" />
      </header>
      <div className="window-content">{children}</div>
      {!window.maximized && RESIZE_EDGES.map((edge) => (
        <div
          key={edge}
          className={`resize-handle resize-${edge}`}
          data-testid={`${id}-resize-${edge}`}
          aria-hidden="true"
          onPointerDown={(event) => start(event, edge)}
          onPointerMove={move}
          onPointerUp={(event) => end(event)}
          onPointerCancel={(event) => end(event, true)}
          onLostPointerCapture={(event) => end(event, true)}
        />
      ))}
    </section>
    </>
  );
}
