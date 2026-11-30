import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Battery, Check, ChevronLeft, ChevronRight, Clock3, Moon, Settings2, ShieldCheck, SlidersHorizontal, Sun, Wifi, WifiOff, X } from 'lucide-react';
import type { Dispatch } from 'react';
import type { FileKind } from '../core/files';
import type { Preferences } from '../host/preferences';
import { DockSizeControl, SettingSwitch } from '../apps/Settings';
import type { SettingsSection } from '../apps/Settings';
import { APP_IDS, APP_NAMES } from './windows';
import type { AppId, WindowAction, WindowsState } from './windows';
import { formatMenuClock } from './appearance';

type MenuId = 'system' | 'app' | 'file' | 'edit' | 'view' | 'go' | 'window' | 'help';
type PanelId = MenuId | 'network' | 'battery' | 'controls' | 'clock';
type MenuEntry = { type: 'separator' } | { type: 'item'; label: string; action: () => void; disabled?: boolean; shortcut?: string; checked?: boolean };
const SEPARATOR: MenuEntry = { type: 'separator' };

interface MenuBarProps {
  time: Date;
  active: AppId | null;
  windows: WindowsState;
  preferences: Preferences;
  preferenceError: string | null;
  dark: boolean;
  canCreate: boolean;
  canSave: boolean;
  canSaveAll: boolean;
  canSelectAll: boolean;
  noteCount: number;
  canBack: boolean;
  canForward: boolean;
  finderView: 'list' | 'grid';
  onCreate: (kind: FileKind) => void;
  onSave: () => void;
  onSaveAll: () => void;
  onCloseWindow: () => void;
  onWindowAction: Dispatch<WindowAction>;
  onShowDesktop: () => void;
  onSettings: (section: SettingsSection) => void;
  onPreferenceChange: (patch: Partial<Preferences>) => void;
  onFinderNavigate: (target: 'back' | 'forward' | 'documents') => void;
  onFinderView: (view: 'list' | 'grid') => void;
  onSelectAll: () => void;
  onHelp: () => void;
}

function entry(label: string, action: () => void, options: { disabled?: boolean; shortcut?: string; checked?: boolean } = {}): MenuEntry {
  return { type: 'item', label, action, ...options };
}

export function MenuBar({ time, active, windows, preferences, preferenceError, dark, canCreate, canSave, canSaveAll, canSelectAll, noteCount, canBack, canForward, finderView, onCreate, onSave, onSaveAll, onCloseWindow, onWindowAction, onShowDesktop, onSettings, onPreferenceChange, onFinderNavigate, onFinderView, onSelectAll, onHelp }: MenuBarProps) {
  const [open, setOpen] = useState<PanelId | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [month, setMonth] = useState(() => new Date(time.getFullYear(), time.getMonth(), 1));
  const root = useRef<HTMLElement>(null);
  const [menuLeft, setMenuLeft] = useState(8);
  const activeName = active ? APP_NAMES[active] : 'MyNotes';
  const activeState = active ? windows.windows[active] : null;
  const openWindows = APP_IDS.filter((id) => windows.windows[id].open);
  const menus: Record<MenuId, MenuEntry[]> = {
    system: [
      entry('Preferences...', () => onSettings('dock'), { shortcut: 'Ctrl / Cmd + ,' }),
      entry('About MyNotes', () => onSettings('about')),
      SEPARATOR,
      entry('Show Desktop', onShowDesktop, { disabled: !openWindows.some((id) => !windows.windows[id].minimized) }),
    ],
    app: [
      entry('Preferences...', () => onSettings('dock')),
      SEPARATOR,
      entry(`Hide ${activeName}`, () => active && onWindowAction({ type: 'minimize', id: active }), { disabled: !active }),
      entry('Close Window', onCloseWindow, { disabled: !active }),
    ],
    file: [
      entry('New text note', () => onCreate('text'), { disabled: !canCreate }),
      entry('New folder', () => onCreate('folder'), { disabled: !canCreate }),
      entry('New URL shortcut', () => onCreate('shortcut'), { disabled: !canCreate }),
      SEPARATOR,
      entry('Save', onSave, { disabled: !canSave, shortcut: 'Ctrl / Cmd + S' }),
      entry('Save All Notes', onSaveAll, { disabled: !canSaveAll }),
      SEPARATOR,
      entry('Close Window', onCloseWindow, { disabled: !active }),
    ],
    edit: [entry('Select All', onSelectAll, { disabled: !canSelectAll })],
    view: [
      entry('List view', () => onFinderView('list'), { disabled: active !== 'finder', checked: finderView === 'list' }),
      entry('Icon view', () => onFinderView('grid'), { disabled: active !== 'finder', checked: finderView === 'grid' }),
      SEPARATOR,
      entry('Show Desktop', onShowDesktop),
      entry('Appearance Settings...', () => onSettings('appearance')),
    ],
    go: [
      entry('Back', () => onFinderNavigate('back'), { disabled: active !== 'finder' || !canBack }),
      entry('Forward', () => onFinderNavigate('forward'), { disabled: active !== 'finder' || !canForward }),
      SEPARATOR,
      entry('Documents', () => onFinderNavigate('documents')),
    ],
    window: [
      entry('Minimize', () => active && onWindowAction({ type: 'minimize', id: active }), { disabled: !active }),
      entry(activeState?.maximized ? 'Restore Size' : 'Maximize', () => active && onWindowAction({ type: 'maximize', id: active }), { disabled: !active }),
      entry('Tile Left', () => active && onWindowAction({ type: 'snap', id: active, target: 'left' }), { disabled: !active }),
      entry('Tile Right', () => active && onWindowAction({ type: 'snap', id: active, target: 'right' }), { disabled: !active }),
      SEPARATOR,
      ...openWindows.map((id) => entry(APP_NAMES[id], () => onWindowAction({ type: 'open', id }), { checked: active === id })),
    ],
    help: [
      entry('MyNotes Help & Shortcuts', onHelp),
      entry('About MyNotes', () => onSettings('about')),
    ],
  };
  const isMenu = (id: PanelId): id is MenuId => id in menus;

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const position = () => {
      const trigger = root.current?.querySelector<HTMLElement>(`[data-trigger="${open}"]`);
      if (trigger) setMenuLeft(Math.max(8, Math.min(trigger.getBoundingClientRect().left, window.innerWidth - 272)));
    };
    position();
    window.addEventListener('resize', position);
    const panel = root.current?.querySelector<HTMLElement>(`[data-panel="${open}"]`);
    const first = panel?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)');
    (first ?? panel)?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(null);
    };
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('resize', position);
      document.removeEventListener('pointerdown', outside);
    };
  }, [open]);

  function close(returnFocus = false) {
    if (returnFocus && open) root.current?.querySelector<HTMLButtonElement>(`[data-trigger="${open}"]`)?.focus();
    setOpen(null);
  }

  function toggle(id: PanelId) {
    if (id === 'clock' && open !== 'clock') setMonth(new Date(time.getFullYear(), time.getMonth(), 1));
    setOpen(open === id ? null : id);
  }

  function settings(section: SettingsSection) {
    close(true);
    onSettings(section);
  }

  function renderMenu(id: MenuId) {
    if (open !== id) return null;
    return <div className="menubar-dropdown" style={{ left: menuLeft }} data-panel={id} role="menu" aria-label={id === 'system' ? 'MyNotes menu' : `${id} menu`} onKeyDown={(event) => {
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)'));
      const index = items.findIndex((item) => item === document.activeElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      }
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        (event.key === 'Home' ? items[0] : items.at(-1))?.focus();
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        const ids: MenuId[] = ['system', 'app', 'file', 'edit', 'view', 'go', 'window', 'help'];
        setOpen(ids[(ids.indexOf(id) + (event.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length]);
      }
      if (event.key === 'Tab') close(true);
    }}>{menus[id].map((item, index) => item.type === 'separator' ? <div key={index} className="menu-divider" role="separator" /> : <button key={`${item.label}-${index}`} role={item.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-label={item.label} aria-checked={item.checked} disabled={item.disabled} tabIndex={-1} onClick={() => {
      close(true);
      item.action();
    }}><span className="menu-check" aria-hidden="true">{item.checked && <Check />}</span><span>{item.label}</span>{item.shortcut && <small>{item.shortcut}</small>}</button>)}</div>;
  }

  const dayOffset = month.getDay();
  const days = Array.from({ length: 42 }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index - dayOffset + 1));
  const fullDate = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(time);

  return <header className="menubar" ref={root} onKeyDown={(event) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  }}>
    <div className="menubar-left">
      <div className="menubar-menu"><button className="menu-mark" title="MyNotes menu" aria-label="MyNotes menu" aria-haspopup="menu" aria-expanded={open === 'system'} data-trigger="system" onClick={() => toggle('system')} onKeyDown={(event) => {
        if (event.key === 'ArrowDown') { event.preventDefault(); setOpen('system'); }
      }}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2h7l4 4v12H5z" fill="currentColor" /><path d="M12 2v5h4M8 10h5M8 13h5" fill="none" stroke="#637887" strokeWidth="1.1" /></svg></button>{renderMenu('system')}</div>
      <div className="menubar-menu app-menu"><button className="menubar-label app-menu-label" aria-haspopup="menu" aria-expanded={open === 'app'} data-trigger="app" onClick={() => toggle('app')} onMouseEnter={() => open && isMenu(open) && setOpen('app')}>{activeName}</button>{renderMenu('app')}</div>
      <nav className="app-menus" aria-label="Application menus">{(['file', 'edit', 'view', 'go', 'window', 'help'] as const).map((id) => <div className="menubar-menu" key={id}><button className="menubar-label" data-trigger={id} aria-haspopup="menu" aria-expanded={open === id} onClick={() => toggle(id)} onMouseEnter={() => open && isMenu(open) && setOpen(id)} onKeyDown={(event) => {
        if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(id); }
      }}>{id[0].toUpperCase() + id.slice(1)}</button>{renderMenu(id)}</div>)}</nav>
    </div>
    <div className="menubar-right">
      {preferences.showNetwork && <button className="status-button" aria-label="Network status" title={online ? 'Browser reports online' : 'Browser reports offline'} aria-expanded={open === 'network'} data-trigger="network" onClick={() => toggle('network')}>{online ? <Wifi /> : <WifiOff />}</button>}
      {preferences.showBattery && <button className="status-button battery-button" aria-label="Battery information" title="System battery information is not available" aria-expanded={open === 'battery'} data-trigger="battery" onClick={() => toggle('battery')}><Battery /></button>}
      <button className="status-button" aria-label="Control Center" title="Control Center" aria-expanded={open === 'controls'} data-trigger="controls" onClick={() => toggle('controls')}><SlidersHorizontal /></button>
      <button className="clock-button" aria-label="Clock and calendar" aria-expanded={open === 'clock'} data-trigger="clock" onClick={() => toggle('clock')}><time dateTime={time.toISOString()} title={time.toLocaleString('en-US')}>{formatMenuClock(time, preferences)}</time></button>
    </div>

    {(open === 'network' || open === 'battery' || open === 'controls' || open === 'clock') && <section className={`status-panel panel-${open}`} data-panel={open} role="dialog" aria-label={open === 'controls' ? 'Control Center' : open === 'clock' ? 'Calendar' : open === 'network' ? 'Network status' : 'Battery information'} aria-modal="false" tabIndex={-1}>
      <div className="status-panel-header"><h2>{open === 'controls' ? 'Control Center' : open === 'clock' ? 'Today' : open === 'network' ? 'Network' : 'Battery'}</h2><button className="icon-button" aria-label="Close popover" onClick={() => close(true)}><X /></button></div>
      {open === 'network' && <><div className="status-information"><span className={`status-tile-icon ${online ? 'is-online' : ''}`}>{online ? <Wifi /> : <WifiOff />}</span><div><strong>{online ? 'Browser reports online' : 'Browser reports offline'}</strong><p>Your notes work locally in either state.</p></div></div><p className="status-panel-note">This does not verify Internet access. MyNotes cannot read Wi-Fi network names or change your system connection.</p><button className="panel-link" onClick={() => settings('menu')}>Menu Bar Settings...</button></>}
      {open === 'battery' && <><div className="status-information"><span className="status-tile-icon"><Battery /></span><div><strong>No battery reading available</strong><p>MyNotes does not simulate a charge level.</p></div></div><p className="status-panel-note">Use your device's system controls for battery and power settings. You can hide this information shortcut in Settings.</p><button className="panel-link" onClick={() => settings('menu')}>Menu Bar Settings...</button></>}
      {open === 'controls' && <>
        <div className="control-tiles"><button className={`control-tile ${dark ? 'selected' : ''}`} aria-pressed={dark} onClick={() => onPreferenceChange({ appearance: dark ? 'light' : 'dark' })}>{dark ? <Moon /> : <Sun />}<span>Dark appearance<small>{dark ? 'On' : 'Off'}</small></span></button><button className="control-tile" onClick={() => setOpen('network')}>{online ? <Wifi /> : <WifiOff />}<span>Connection<small>{online ? 'Browser online' : 'Browser offline'}</small></span></button></div>
        <section className="control-card"><DockSizeControl size={preferences.dockIconSize} onChange={(dockIconSize) => onPreferenceChange({ dockIconSize })} /><SettingSwitch label="Dock magnification" checked={preferences.dockMagnification} onChange={(dockMagnification) => onPreferenceChange({ dockMagnification })} /><SettingSwitch label="Reduce motion" checked={preferences.reducedMotion} onChange={(reducedMotion) => onPreferenceChange({ reducedMotion })} /></section>
        <div className="control-local"><ShieldCheck /><span>{noteCount} {noteCount === 1 ? 'note' : 'notes'} in your local workspace</span></div>
        {preferenceError && <div className="inline-error" role="alert"><AlertCircle /><span>{preferenceError}</span><button className="settings-text-button" onClick={() => onPreferenceChange({})}>Retry saving</button></div>}
        <button className="panel-link" onClick={() => settings('appearance')}><Settings2 />Open Settings...</button>
      </>}
      {open === 'clock' && <>
        <p className="calendar-full-date">{fullDate}</p><div className="calendar-heading"><h3>{new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(month)}</h3><div><button className="icon-button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft /></button><button className="icon-button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight /></button></div></div>
        <div className="calendar-grid" aria-label="Month calendar">{['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => <span className="calendar-weekday" key={day}>{day}</span>)}{days.map((day) => <span key={day.getTime()} className={`${day.getMonth() !== month.getMonth() ? 'outside-month' : ''} ${day.toDateString() === time.toDateString() ? 'today' : ''}`} aria-current={day.toDateString() === time.toDateString() ? 'date' : undefined}>{day.getDate()}</span>)}</div>
        <div className="calendar-footer"><button className="settings-text-button" onClick={() => setMonth(new Date(time.getFullYear(), time.getMonth(), 1))}>Today</button><span><Clock3 />{Intl.DateTimeFormat().resolvedOptions().timeZone}</span></div><button className="panel-link" onClick={() => settings('menu')}>Clock Settings...</button>
      </>}
    </section>}
  </header>;
}
