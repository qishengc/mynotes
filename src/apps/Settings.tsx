import { useId, useRef, useState, useEffect } from 'react';
import { AlertCircle, Check, Clock3, FileText, Folder, Info, Link2, Monitor, Moon, Palette, PanelBottom, Search, ShieldCheck, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import type { FileNode } from '../core/files';
import type { Preferences } from '../host/preferences';
import { DEFAULT_DOCK_SIZE, MAX_DOCK_SIZE, MIN_DOCK_SIZE } from '../host/preferences';
import { ACCENTS, formatMenuClock, WALLPAPERS } from '../desktop/appearance';

export type SettingsSection = 'appearance' | 'dock' | 'menu' | 'about';

const SECTIONS = [
  { id: 'appearance', label: 'Appearance', icon: Palette, keywords: 'theme light dark automatic accent color wallpaper' },
  { id: 'dock', label: 'Desktop & Dock', icon: PanelBottom, keywords: 'size icons magnification animation reduce motion' },
  { id: 'menu', label: 'Menu Bar', icon: Clock3, keywords: 'clock time date seconds network battery status' },
  { id: 'about', label: 'About MyNotes', icon: Info, keywords: 'privacy local browser storage notes files' },
] as const;

export function SettingSwitch({ label, description, checked, onChange }: { label: string; description?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <div className="setting-row"><div><span className="setting-label">{label}</span>{description && <p>{description}</p>}</div><button type="button" className="setting-switch" role="switch" aria-label={label} aria-checked={checked} onClick={() => onChange(!checked)}><span /></button></div>;
}

export function DockSizeControl({ size, onChange, id }: { size: number; onChange: (size: number) => void; id?: string }) {
  const generated = useId();
  const inputId = id ?? generated;
  return <div className="dock-size-control">
    <div className="preference-heading"><label htmlFor={inputId}>Dock size</label><output htmlFor={inputId}>{size} px</output></div>
    <input id={inputId} className="dock-size-slider" type="range" min={MIN_DOCK_SIZE} max={MAX_DOCK_SIZE} step={1} value={size} aria-valuetext={`${size} pixels`} onChange={(event) => onChange(Number(event.target.value))} />
    <div className="range-labels" aria-hidden="true"><span>Small</span><span>Large</span></div>
  </div>;
}

function SettingCard({ title, children }: { title: string; children: ReactNode }) {
  return <section className="settings-card"><h3>{title}</h3>{children}</section>;
}

interface SettingsProps {
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  preferences: Preferences;
  error: string | null;
  onChange: (patch: Partial<Preferences>) => void;
  onClose: () => void;
  time: Date;
  files: FileNode[];
  workspaceReady: boolean;
}

export function Settings({ section, onSectionChange, preferences, error, onChange, onClose, time, files, workspaceReady }: SettingsProps) {
  const [query, setQuery] = useState('');
  const content = useRef<HTMLDivElement>(null);
  const current = SECTIONS.find((item) => item.id === section)!;
  const filtered = SECTIONS.filter((item) => `${item.label} ${item.keywords}`.toLowerCase().includes(query.trim().toLowerCase()));
  const noteCount = files.filter((file) => file.kind === 'text').length;
  const folderCount = files.filter((file) => file.kind === 'folder' && file.parentId !== null).length;
  const linkCount = files.filter((file) => file.kind === 'shortcut').length;

  useEffect(() => {
    content.current?.scrollTo({ top: 0 });
  }, [section]);

  return <div className="settings-app">
    <aside className="settings-sidebar">
      <div className="settings-brand"><span><FileText /></span><div><strong>MyNotes</strong><small>Your own little desktop</small></div></div>
      <div className="settings-search"><Search aria-hidden="true" /><input aria-label="Search settings" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search settings" /></div>
      <nav aria-label="Settings sections">{filtered.map((item) => <button key={item.id} className={section === item.id ? 'selected' : ''} aria-label={item.label} title={item.label} aria-pressed={section === item.id} onClick={() => onSectionChange(item.id)}><span className={`settings-nav-icon nav-${item.id}`}><item.icon /></span><span>{item.label}</span></button>)}</nav>
      {!filtered.length && <p className="settings-search-empty" role="status">No matching settings.</p>}
      <div className="settings-private"><ShieldCheck /><span>Personal, not connected.<br />No account required.</span></div>
    </aside>
    <div className="settings-main">
      <div className="settings-section-header"><current.icon /><h2>{current.label}</h2></div>
      <div className="settings-content" ref={content}>
        {section === 'appearance' && <>
          <p className="settings-intro">Make this a space that feels like yours.</p>
          <SettingCard title="Appearance">
            <div className="appearance-options" role="radiogroup" aria-label="Appearance">
              {([
                { value: 'light', label: 'Light', icon: Sun },
                { value: 'dark', label: 'Dark', icon: Moon },
                { value: 'system', label: 'Automatic', icon: Monitor },
              ] as const).map((option) => <button key={option.value} role="radio" aria-checked={preferences.appearance === option.value} className={`appearance-choice choice-${option.value}`} onClick={() => onChange({ appearance: option.value })}><div className="appearance-miniature" aria-hidden="true"><span /><div><i /><i /><i /></div></div><span><option.icon />{option.label}</span></button>)}
            </div>
            <p className="setting-footnote">Automatic follows your device's light or dark appearance.</p>
          </SettingCard>
          <SettingCard title="Accent color"><div className="accent-options" role="radiogroup" aria-label="Accent color">{(Object.keys(ACCENTS) as Preferences['accent'][]).map((key) => <button key={key} role="radio" aria-label={ACCENTS[key].label} aria-checked={preferences.accent === key} onClick={() => onChange({ accent: key })}><span style={{ background: ACCENTS[key].color }}>{preferences.accent === key && <Check />}</span><small>{ACCENTS[key].label}</small></button>)}</div></SettingCard>
          <SettingCard title="Wallpaper"><div className="wallpaper-options" role="radiogroup" aria-label="Wallpaper">{(Object.keys(WALLPAPERS) as Preferences['wallpaper'][]).map((key) => <button key={key} role="radio" aria-label={WALLPAPERS[key].label} aria-checked={preferences.wallpaper === key} onClick={() => onChange({ wallpaper: key })}><div className="wallpaper-sample" style={{ filter: WALLPAPERS[key].filter }} aria-hidden="true" /><span>{WALLPAPERS[key].label}{preferences.wallpaper === key && <Check />}</span></button>)}</div><p className="setting-footnote">Original gradients. No downloaded or official Apple artwork.</p></SettingCard>
        </>}
        {section === 'dock' && <>
          <p className="settings-intro">Small details. A quieter desktop.</p>
          <SettingCard title="Size"><DockSizeControl id="dock-size" size={preferences.dockIconSize} onChange={(dockIconSize) => onChange({ dockIconSize })} /><p className="setting-footnote">The Dock and your snapped windows adjust together.</p><button className="settings-text-button" onClick={() => onChange({ dockIconSize: DEFAULT_DOCK_SIZE })}>Reset to default</button></SettingCard>
          <SettingCard title="Behavior"><SettingSwitch label="Dock magnification" description="Gently enlarge an icon when you hover over it." checked={preferences.dockMagnification} onChange={(dockMagnification) => onChange({ dockMagnification })} /><SettingSwitch label="Reduce motion" description="Keep animation still. Your device's accessibility setting is also respected." checked={preferences.reducedMotion} onChange={(reducedMotion) => onChange({ reducedMotion })} /></SettingCard>
          <div className="settings-tip"><PanelBottom /><p>Drag to the sides for half-screen windows, or to the top to maximize. Pull the title bar to return to your normal window size.</p></div>
        </>}
        {section === 'menu' && <>
          <p className="settings-intro">Keep the information you want within reach.</p>
          <SettingCard title="Clock"><div className="clock-preview"><Clock3 /><span>{formatMenuClock(time, preferences)}</span><small>Local time</small></div><div className="setting-row"><label className="setting-label" htmlFor="clock-format">Time format</label><select id="clock-format" value={preferences.clockFormat} onChange={(event) => onChange({ clockFormat: event.target.value === '24h' ? '24h' : '12h' })}><option value="12h">12-hour</option><option value="24h">24-hour</option></select></div><SettingSwitch label="Show date" checked={preferences.showDate} onChange={(showDate) => onChange({ showDate })} /><SettingSwitch label="Show seconds" checked={preferences.showSeconds} onChange={(showSeconds) => onChange({ showSeconds })} /></SettingCard>
          <SettingCard title="Status icons"><SettingSwitch label="Show network icon" description="Displays the connection state reported by this browser." checked={preferences.showNetwork} onChange={(showNetwork) => onChange({ showNetwork })} /><SettingSwitch label="Show battery icon" description="An information shortcut, not a simulated battery reading." checked={preferences.showBattery} onChange={(showBattery) => onChange({ showBattery })} /></SettingCard>
          <p className="setting-footnote">Click the clock to see the calendar. Control Center is always available for quick preferences.</p>
        </>}
        {section === 'about' && <>
          <div className="about-mynotes"><span><FileText /></span><h3>MyNotes</h3><p>A little desktop for your thoughts.</p></div>
          <SettingCard title="Your local workspace"><div className="workspace-statistics" aria-label="Workspace items"><span><FileText /><strong>{workspaceReady ? noteCount : '--'}</strong>Notes</span><span><Folder /><strong>{workspaceReady ? folderCount : '--'}</strong>Folders</span><span><Link2 /><strong>{workspaceReady ? linkCount : '--'}</strong>Shortcuts</span></div><p className="setting-footnote">{workspaceReady ? 'These are your actual virtual files, stored in IndexedDB.' : 'Open Finder to connect to your browser storage.'}</p></SettingCard>
          <SettingCard title="Private by default"><div className="privacy-copy"><ShieldCheck /><p>Your notes stay in this browser, on this exact address. No accounts, analytics, cloud sync, or access to your real filesystem.</p></div><p className="setting-footnote">Clearing site data can remove your notes. Backup and export are not available yet. Settings never delete or reset your workspace.</p></SettingCard>
        </>}
      </div>
      <footer className={`settings-footer ${error ? 'has-error' : ''}`}>
        {error ? <><div className="settings-error" role="alert"><AlertCircle /><span>{error}</span></div><button className="secondary-button" onClick={() => onChange({})}>Retry saving</button></> : <span className="settings-save-state" role="status"><Check />Saved in this browser</span>}
        <button className="primary-button" onClick={onClose}>Done</button>
      </footer>
    </div>
  </div>;
}
