import { useEffect, useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import { AlertCircle, ShieldCheck, X } from 'lucide-react';
import { Finder } from './apps/Finder';
import { ConflictDialog, CreateDialog, HelpDialog, ShortcutDialog } from './apps/Dialogs';
import { Safari, Terminal } from './apps/ShellApps';
import { TextEdit } from './apps/TextEdit';
import { errorMessage, NotesError } from './core/errors';
import { DOCUMENTS_ID, normalizeUrl } from './core/files';
import type { FileKind, FileNode, NotesStorage, Shortcut } from './core/files';
import type { NotesEditor } from './core/editor';
import { Settings } from './apps/Settings';
import type { SettingsSection } from './apps/Settings';
import { AppIcon, FolderIcon } from './desktop/AppIcon';
import { Window } from './desktop/Window';
import { activeWindow, APP_IDS, APP_NAMES, constrainBounds, DOCK_APP_IDS, initialWindows, windowsReducer } from './desktop/windows';
import type { AppId, Viewport } from './desktop/windows';
import { DEFAULT_PREFERENCES, readPreferences, writePreferences } from './host/preferences';
import type { Preferences } from './host/preferences';
import { ACCENTS, WALLPAPERS } from './desktop/appearance';
import { MenuBar } from './desktop/MenuBar';

function initialPreferences(): { values: Preferences; error: string | null } {
  try {
    return { values: readPreferences(), error: null };
  } catch (cause) {
    return { values: { ...DEFAULT_PREFERENCES }, error: errorMessage(cause) };
  }
}

interface DesktopStyle extends CSSProperties {
  '--dock-icon-size': string;
  '--accent': string;
  '--accent-hover': string;
  '--selection': string;
  '--wallpaper-filter': string;
}

interface AppProps {
  storage: NotesStorage;
  editor: NotesEditor;
}

export function App({ storage, editor }: AppProps) {
  const [preferenceState, setPreferenceState] = useState(initialPreferences);
  const preferences = preferenceState.values;
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('dock');
  const [helpOpen, setHelpOpen] = useState(false);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const windowLayerRef = useRef<HTMLElement>(null);
  const [viewport, setViewport] = useState<Viewport>(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const [windows, dispatch] = useReducer(windowsReducer, viewport, initialWindows);
  const [files, setFiles] = useState<FileNode[]>([]);
  const [loadState, setLoadState] = useState<{ status: 'loading' | 'ready' | 'error'; error: string | null }>({ status: 'loading', error: null });
  const [retry, setRetry] = useState(0);
  const [history, setHistory] = useState({ folders: [DOCUMENTS_ID], index: 0 });
  const [finderView, setFinderView] = useState<'list' | 'grid'>('list');
  const [create, setCreate] = useState<{ kind: FileKind; folderId: string } | null>(null);
  const [shortcut, setShortcut] = useState<{ file: Shortcut; url: string } | null>(null);
  const [conflictId, setConflictId] = useState<string | null>(null);
  const [closingEditor, setClosingEditor] = useState(false);
  const [notice, setNotice] = useState<string | null>(preferenceState.error);
  const [time, setTime] = useState(() => new Date());
  const snapshot = useSyncExternalStore(editor.subscribe, editor.getSnapshot);
  const active = activeWindow(windows);
  const folderId = history.folders[history.index];
  const folderName = files.find((file) => file.id === folderId)?.name ?? 'Documents';
  const activeNote = snapshot.sessions.find((session) => session.id === snapshot.activeId);
  const conflictedNote = snapshot.sessions.find((session) => session.id === conflictId);

  useLayoutEffect(() => {
    const layer = windowLayerRef.current;
    if (!layer) throw new Error('The desktop window area is missing.');
    const desktop = layer.parentElement;
    if (!desktop) throw new Error('The desktop container is missing.');
    const resized = () => {
      const next = { width: Math.max(1, layer.clientWidth), height: Math.max(1, desktop.clientHeight - layer.offsetTop) };
      setViewport(next);
      dispatch({ type: 'viewport', viewport: next });
    };
    resized();
    const observer = new ResizeObserver(resized);
    observer.observe(layer);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const clock = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(clock);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemDark(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => editor.subscribeSaved((saved) => {
    setFiles((current) => current.map((file) => file.id === saved.id ? saved : file));
  }), [editor]);

  useEffect(() => {
    let alive = true;
    setLoadState({ status: 'loading', error: null });
    void storage.list().then((loaded) => {
      if (!alive) return;
      if (!loaded.some((file) => file.id === DOCUMENTS_ID && file.kind === 'folder' && file.parentId === null)) {
        throw new NotesError('storage', 'The Documents workspace is missing from browser storage. Your data has not been reset. Please retry.');
      }
      setFiles(loaded);
      const warnings = editor.recover(loaded);
      if (warnings.length) setNotice(warnings.join(' '));
      if (editor.getSnapshot().sessions.length) dispatch({ type: 'open', id: 'textedit' });
      setLoadState({ status: 'ready', error: null });
    }).catch((cause: unknown) => {
      if (alive) setLoadState({ status: 'error', error: errorMessage(cause) });
    });
    return () => { alive = false; };
  }, [storage, editor, retry]);

  useEffect(() => {
    const saveShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === ',') {
        event.preventDefault();
        openSettings('dock');
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && active === 'textedit' && snapshot.activeId) {
        event.preventDefault();
        if (activeNote?.status === 'conflict') setConflictId(snapshot.activeId);
        else void editor.save(snapshot.activeId);
      }
    };
    window.addEventListener('keydown', saveShortcut);
    return () => window.removeEventListener('keydown', saveShortcut);
  }, [editor, active, snapshot.activeId, activeNote?.status, windows.windows.settings, viewport]);

  function navigate(id: string) {
    if (id === folderId) return;
    setHistory((current) => ({ folders: [...current.folders.slice(0, current.index + 1), id], index: current.index + 1 }));
  }

  function updatePreferences(patch: Partial<Preferences>) {
    const values = { ...preferences, ...patch };
    let error: string | null = null;
    try {
      writePreferences(values);
    } catch (cause) {
      error = errorMessage(cause);
      if (cause instanceof NotesError && cause.code === 'validation') {
        setPreferenceState((current) => ({ ...current, error }));
        return;
      }
    }
    setPreferenceState({ values, error });
    if (error) setNotice(error);
    else setNotice((current) => current === preferenceState.error ? null : current);
  }

  function openSettings(section: SettingsSection) {
    setSettingsSection(section);
    const current = windows.windows.settings;
    if (!current.maximized && !current.snappedSide) {
      const area = windowLayerRef.current;
      if (!area) throw new Error('The desktop window area is missing.');
      const usable = { width: area.clientWidth, height: area.clientHeight };
      const bounds = constrainBounds(current.bounds, usable);
      dispatch({
        type: 'bounds',
        id: 'settings',
        viewport,
        bounds: {
          ...bounds,
          x: Math.max(0, Math.min(bounds.x, usable.width - bounds.width - 8)),
          y: Math.max(0, Math.min(bounds.y, usable.height - bounds.height - 8)),
        },
      });
    }
    dispatch({ type: 'open', id: 'settings' });
  }

  function showSaveFailure(message: string) {
    const failed = editor.getSnapshot().sessions.find((session) => session.status === 'error' || session.status === 'conflict');
    if (failed) editor.activate(failed.id);
    dispatch({ type: 'focus', id: 'textedit' });
    setNotice(message);
  }

  async function saveAllNotes() {
    if (!await editor.saveAll()) showSaveFailure('Some notes could not be saved. Your edits have been kept; review TextEdit before closing.');
  }

  function selectAll() {
    const input = active === 'textedit'
      ? document.querySelector<HTMLTextAreaElement>('[data-app="textedit"] .note-content')
      : document.querySelector<HTMLInputElement>('[data-app="safari"] input');
    if (!input) {
      setNotice('Open a text note or a website address field before selecting text.');
      return;
    }
    input.focus();
    input.select();
  }

  function openNew(kind: FileKind) {
    if (loadState.status !== 'ready') {
      setNotice('Your workspace is not available yet. Open Finder and retry browser storage.');
      dispatch({ type: 'open', id: 'finder' });
      return;
    }
    setCreate({ kind, folderId });
  }

  function openFile(file: FileNode) {
    if (file.kind === 'folder') navigate(file.id);
    else if (file.kind === 'text') {
      editor.open(file);
      dispatch({ type: 'open', id: 'textedit' });
    } else {
      try {
        setShortcut({ file, url: normalizeUrl(file.url) });
      } catch (cause) {
        setNotice(errorMessage(cause));
      }
    }
  }

  async function closeApp(id: AppId) {
    if (id !== 'textedit') {
      dispatch({ type: 'close', id });
      return;
    }
    if (closingEditor) return;
    setClosingEditor(true);
    const saved = await editor.saveAll();
    setClosingEditor(false);
    if (saved) dispatch({ type: 'close', id });
    else showSaveFailure('TextEdit stayed open because a note could not be saved. Your edits have been kept; resolve the error before closing.');
  }

  function appContent(id: AppId) {
    if (id === 'finder') return <Finder
      files={files}
      folderId={folderId}
      loading={loadState.status === 'loading'}
      error={loadState.error}
      canBack={history.index > 0}
      canForward={history.index < history.folders.length - 1}
      view={finderView}
      onViewChange={setFinderView}
      onBack={() => setHistory((current) => ({ ...current, index: Math.max(0, current.index - 1) }))}
      onForward={() => setHistory((current) => ({ ...current, index: Math.min(current.folders.length - 1, current.index + 1) }))}
      onNavigate={navigate}
      onOpen={openFile}
      onNew={openNew}
      onRetry={() => setRetry((current) => current + 1)}
    />;
    if (id === 'textedit') return <TextEdit editor={editor} snapshot={snapshot} closing={closingEditor} onNew={() => openNew('text')} onReview={setConflictId} />;
    if (id === 'terminal') return <Terminal />;
    if (id === 'settings') return windows.windows.settings.open ? <Settings
      section={settingsSection}
      onSectionChange={setSettingsSection}
      preferences={preferences}
      error={preferenceState.error}
      onChange={updatePreferences}
      onClose={() => dispatch({ type: 'close', id: 'settings' })}
      time={time}
      files={files}
      workspaceReady={loadState.status === 'ready'}
    /> : null;
    return <Safari />;
  }

  const titles: Record<AppId, string> = {
    finder: folderName,
    textedit: activeNote?.name ?? 'TextEdit',
    terminal: 'Qisheng - zsh - 80x24',
    safari: 'Safari',
    settings: 'System Settings',
  };
  const dark = preferences.appearance === 'dark' || preferences.appearance === 'system' && systemDark;
  const accent = ACCENTS[preferences.accent];
  const desktopStyle: DesktopStyle = {
    '--dock-icon-size': `${preferences.dockIconSize}px`,
    '--accent': accent.color,
    '--accent-hover': accent.hover,
    '--selection': dark ? accent.darkSelection : accent.selection,
    '--wallpaper-filter': WALLPAPERS[preferences.wallpaper].filter,
  };

  return (
    <div className="desktop" style={desktopStyle} data-theme={dark ? 'dark' : 'light'} data-reduced-motion={preferences.reducedMotion} data-dock-magnification={preferences.dockMagnification}>
      <div className="wallpaper" aria-hidden="true"><div className="wallpaper-fold fold-one" /><div className="wallpaper-fold fold-two" /><div className="wallpaper-fold fold-three" /><div className="wallpaper-grain" /></div>
      <MenuBar
        time={time}
        active={active}
        windows={windows}
        preferences={preferences}
        preferenceError={preferenceState.error}
        dark={dark}
        canCreate={loadState.status === 'ready'}
        canSave={active === 'textedit' && !!activeNote && activeNote.status !== 'saving' && !closingEditor}
        canSaveAll={snapshot.sessions.length > 0 && !closingEditor}
        canSelectAll={active === 'safari' || active === 'textedit' && !!activeNote && !closingEditor}
        noteCount={files.filter((file) => file.kind === 'text').length}
        canBack={history.index > 0 && loadState.status === 'ready'}
        canForward={history.index < history.folders.length - 1 && loadState.status === 'ready'}
        finderView={finderView}
        onCreate={openNew}
        onSave={() => {
          if (snapshot.activeId) {
            if (activeNote?.status === 'conflict') setConflictId(snapshot.activeId);
            else void editor.save(snapshot.activeId);
          }
        }}
        onSaveAll={() => void saveAllNotes()}
        onCloseWindow={() => { if (active) void closeApp(active); }}
        onWindowAction={dispatch}
        onShowDesktop={() => APP_IDS.forEach((id) => {
          if (windows.windows[id].open) dispatch({ type: 'minimize', id });
        })}
        onSettings={openSettings}
        onPreferenceChange={updatePreferences}
        onFinderNavigate={(target) => {
          if (target === 'documents') {
            navigate(DOCUMENTS_ID);
            dispatch({ type: 'open', id: 'finder' });
          } else setHistory((current) => ({ ...current, index: target === 'back' ? Math.max(0, current.index - 1) : Math.min(current.folders.length - 1, current.index + 1) }));
        }}
        onFinderView={setFinderView}
        onSelectAll={selectAll}
        onHelp={() => setHelpOpen(true)}
      />

      <div className="desktop-icons"><button className="desktop-folder" onClick={() => {
        navigate(DOCUMENTS_ID);
        dispatch({ type: 'open', id: 'finder' });
      }} aria-label="Open Documents"><FolderIcon /><span>Documents</span></button></div>

      <main className="window-layer" aria-label="MyNotes desktop" ref={windowLayerRef}>
        {APP_IDS.map((id) => <Window
          key={id}
          id={id}
          title={titles[id]}
          window={windows.windows[id]}
          viewport={viewport}
          active={active === id}
          zIndex={10 + windows.order.indexOf(id)}
          dispatch={dispatch}
          onClose={() => void closeApp(id)}
          closing={id === 'textedit' && closingEditor}
          closeOnEscape={id === 'settings'}
        >{appContent(id)}</Window>)}
      </main>

      {notice && <div className="desktop-notice" role="alert"><AlertCircle /><span>{notice}</span><button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice(null)}><X /></button></div>}

      <div className="desktop-signature"><ShieldCheck size={12} /><span>MyNotes<span className="signature-dot">·</span>Local workspace</span></div>
      <nav className="dock" aria-label="Dock">
        {DOCK_APP_IDS.map((id) => <button key={id} className={`dock-item ${windows.windows[id].open ? 'running' : ''} ${active === id ? 'active' : ''}`} aria-label={APP_NAMES[id]} title={APP_NAMES[id]} onClick={() => dispatch({ type: 'open', id })}><span className="dock-tooltip">{APP_NAMES[id]}</span><AppIcon app={id} /><span className="dock-running-dot" /></button>)}
      </nav>

      {create && <CreateDialog
        key={`${create.folderId}-${create.kind}`}
        kind={create.kind}
        folderName={files.find((file) => file.id === create.folderId)?.name ?? 'Documents'}
        onClose={() => setCreate(null)}
        onCreate={async (name, url) => {
          const file = await storage.create({ kind: create.kind, parentId: create.folderId, name, url });
          setFiles((current) => [...current, file]);
          if (file.kind === 'text') {
            editor.open(file);
            dispatch({ type: 'open', id: 'textedit' });
          }
        }}
      />}
      {shortcut && <ShortcutDialog file={shortcut.file} url={shortcut.url} onClose={() => setShortcut(null)} />}
      {conflictedNote && <ConflictDialog session={conflictedNote} editor={editor} onClose={() => setConflictId(null)} />}
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
    </div>
  );
}
