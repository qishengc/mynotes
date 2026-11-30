import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertCircle, ArrowUpRight, LoaderCircle, X } from 'lucide-react';
import { errorMessage } from '../core/errors';
import type { FileKind, Shortcut, TextFile } from '../core/files';
import type { EditorSession, NotesEditor } from '../core/editor';
import { DocumentIcon, FolderIcon } from '../desktop/AppIcon';

function Modal({ title, onClose, busy = false, children, className = '' }: { title: string; onClose: () => void; busy?: boolean; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`app-dialog ${className}`}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <header className="dialog-header"><h2>{title}</h2><button className="icon-button" aria-label="Dismiss dialog" disabled={busy} onClick={onClose}><X /></button></header>
      {children}
    </dialog>
  );
}

export function CreateDialog({ kind, folderName, onCreate, onClose }: { kind: FileKind; folderName: string; onCreate: (name: string, url: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const title = kind === 'folder' ? 'New folder' : kind === 'text' ? 'New text note' : 'New URL shortcut';
  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      <form noValidate onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
          await onCreate(name, url);
          onClose();
        } catch (cause) {
          setError(errorMessage(cause));
        } finally {
          setBusy(false);
        }
      }}>
        <div className="dialog-description">{kind === 'folder' ? <FolderIcon /> : <DocumentIcon shortcut={kind === 'shortcut'} />}<p>Create in <strong>{folderName}</strong>.<br />{kind === 'folder' ? 'A home for your notes and links.' : kind === 'text' ? 'A plain text note, ready for TextEdit.' : 'A link that opens in a real browser tab.'}</p></div>
        <label className="field-label" htmlFor="item-name">Name</label>
        <input id="item-name" aria-describedby="name-hint" autoFocus autoComplete="off" value={name} disabled={busy} onChange={(event) => setName(event.target.value)} placeholder={kind === 'folder' ? 'My ideas' : kind === 'text' ? 'Untitled' : 'A useful link'} />
        <p id="name-hint" className="field-hint">{kind === 'folder' ? 'Names must be unique within this folder.' : `The ${kind === 'text' ? '.txt' : '.url'} extension is added automatically.`}</p>
        {kind === 'shortcut' && <>
          <label className="field-label" htmlFor="shortcut-url">URL</label>
          <input id="shortcut-url" inputMode="url" autoComplete="url" value={url} disabled={busy} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com" />
          <p className="field-hint">Only HTTP and HTTPS addresses are supported.</p>
        </>}
        {error && <div className="inline-error" role="alert"><AlertCircle /><span>{error}</span></div>}
        <footer className="dialog-actions"><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="primary-button" disabled={busy}>{busy && <LoaderCircle className="spin" />}{busy ? 'Creating...' : 'Create'}</button></footer>
      </form>
    </Modal>
  );
}

export function ShortcutDialog({ file, url, onClose }: { file: Shortcut; url: string; onClose: () => void }) {
  return (
    <Modal title="Open URL shortcut" onClose={onClose}>
      <div className="shortcut-dialog-body"><DocumentIcon shortcut /><h3>{file.name}</h3><p>This link will open outside MyNotes in a new browser tab.</p><div className="shortcut-destination">{url}</div></div>
      <footer className="dialog-actions"><button className="secondary-button" onClick={onClose}>Cancel</button><a className="primary-button" href={url} target="_blank" rel="noopener noreferrer" onClick={onClose}>Open in new tab<ArrowUpRight /></a></footer>
    </Modal>
  );
}

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return <Modal title="MyNotes Help" onClose={onClose} className="help-dialog">
    <div className="help-section"><h3>Write and organize</h3><p>Create folders, .txt notes, and URL shortcuts in Finder. Double-click a file, or focus it and press Enter, to open it. TextEdit edits that same note, with autosave and explicit save.</p></div>
    <div className="help-section"><h3>Make room</h3><p>Drag a title bar to move a window. Drag to either side to tile half-screen, or to the top to maximize. Pull a tiled or maximized window away to restore its normal size. The Dock restores minimized windows.</p></div>
    <dl className="shortcut-list"><div><dt>Save the active note</dt><dd>Ctrl / Cmd + S</dd></div><div><dt>Open Preferences</dt><dd>Ctrl / Cmd + ,</dd></div><div><dt>Cancel snapping or dismiss a menu</dt><dd>Esc</dd></div><div><dt>Open the selected Finder item</dt><dd>Enter</dd></div></dl>
    <p className="field-hint">Notes live in this browser only. Do not clear site data; backup and export are not available yet.</p>
    <footer className="dialog-actions"><button className="primary-button" onClick={onClose}>Got it</button></footer>
  </Modal>;
}
export function ConflictDialog({ session, editor, onClose }: { session: EditorSession; editor: NotesEditor; onClose: () => void }) {
  const [saved, setSaved] = useState<TextFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void editor.readSaved(session.id).then((file) => {
      if (alive) setSaved(file);
    }).catch((cause: unknown) => {
      if (alive) setError(errorMessage(cause));
    });
    return () => { alive = false; };
  }, [editor, session.id]);

  async function resolve(choice: 'saved' | 'draft') {
    setBusy(true);
    setError(null);
    const resolved = await editor.resolveConflict(session.id, choice);
    setBusy(false);
    if (resolved) onClose();
    else setError(editor.getSnapshot().sessions.find((item) => item.id === session.id)?.error ?? 'The conflict could not be resolved. Your draft has been kept.');
  }

  return (
    <Modal title="Review note conflict" onClose={onClose} busy={busy} className="conflict-dialog">
      <p className="conflict-description"><strong>{session.name}</strong> has a different saved version. Nothing will be overwritten until you choose. Using the saved version discards your current draft.</p>
      <div className="conflict-versions"><div><h3>Your draft</h3><pre>{session.content || '(Empty note)'}</pre></div><div><h3>Saved version</h3><pre>{saved ? saved.content || '(Empty note)' : 'Loading saved version...'}</pre></div></div>
      {error && <div className="inline-error" role="alert"><AlertCircle /><span>{error}</span></div>}
      <footer className="dialog-actions"><button className="secondary-button" disabled={busy} onClick={onClose}>Keep reviewing</button><button className="secondary-button" disabled={busy || !saved} onClick={() => void resolve('saved')}>Use saved version</button><button className="primary-button danger-button" disabled={busy || !saved} onClick={() => void resolve('draft')}>{busy && <LoaderCircle className="spin" />}Replace with my draft</button></footer>
    </Modal>
  );
}
