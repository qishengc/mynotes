import { useState } from 'react';
import { AlertCircle, Check, CloudOff, LoaderCircle, Plus, Save } from 'lucide-react';
import type { EditorSession, EditorSnapshot, NotesEditor } from '../core/editor';
import { AppIcon, DocumentIcon } from '../desktop/AppIcon';

export function SaveIndicator({ session }: { session: EditorSession }) {
  const status = session.status;
  return (
    <span className={`save-indicator status-${status}`} role="status" aria-label={`Save status: ${status}`}>
      {status === 'saved' ? <Check /> : status === 'saving' ? <LoaderCircle className="spin" /> : status === 'error' || status === 'conflict' ? <AlertCircle /> : <span className="unsaved-dot" />}
      {status === 'saved' ? 'Saved' : status === 'saving' ? 'Saving...' : status === 'conflict' ? 'Review conflict' : status === 'error' ? 'Not saved' : 'Unsaved changes'}
    </span>
  );
}

export function TextEdit({ editor, snapshot, closing, onNew, onReview }: { editor: NotesEditor; snapshot: EditorSnapshot; closing: boolean; onNew: () => void; onReview: (id: string) => void }) {
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const session = snapshot.sessions.find((item) => item.id === snapshot.activeId);
  if (!session) return (
    <div className="textedit-empty app-empty"><AppIcon app="textedit" /><h2>A blank page is a good beginning.</h2><p>Open a .txt note in Finder, or start a new one.</p><button className="primary-button" onClick={onNew}><Plus />New text note</button><span className="empty-hint">Plain text. A clear head. A place to begin.</span></div>
  );
  const words = session.content.trim().match(/\S+/gu)?.length ?? 0;
  return (
    <div className="textedit-app">
      <nav className="document-tabs" aria-label="Open notes">{snapshot.sessions.map((item) => <button
        key={item.id}
        className={item.id === session.id ? 'selected' : ''}
        aria-pressed={item.id === session.id}
        onClick={() => {
          editor.activate(item.id);
          setCursor({ line: 1, column: 1 });
        }}
        disabled={closing}
        title={item.name}
      ><DocumentIcon /><span>{item.name}</span>{item.content !== item.savedContent && <span className="tab-unsaved-dot" aria-label="Unsaved" />}</button>)}</nav>
      <div className="textedit-toolbar"><span className="textedit-format">Plain text<span className="toolbar-separator" />UTF-8</span><div><SaveIndicator session={session} /><button className="toolbar-button save-button" disabled={closing || session.status === 'saving'} onClick={() => session.status === 'conflict' ? onReview(session.id) : void editor.save(session.id)}><Save />{session.status === 'error' ? 'Retry save' : session.status === 'conflict' ? 'Review' : 'Save'}</button></div></div>
      {session.recovered && <div className="recovery-banner"><Check />Recovered your unsaved changes from the last reload.</div>}
      {(session.error || session.recoveryWarning) && <div className="editor-error" role="alert"><AlertCircle /><div>{session.error && <p>{session.error}</p>}{session.recoveryWarning && <p>{session.recoveryWarning}</p>}</div>{session.status === 'conflict' && <button className="secondary-button" onClick={() => onReview(session.id)}>Review versions</button>}</div>}
      <div className="writing-surface"><textarea
        key={session.id}
        className="note-content"
        aria-label="Note content"
        spellCheck={false}
        value={session.content}
        disabled={closing}
        placeholder="Let a thought find its way onto the page..."
        onChange={(event) => editor.edit(session.id, event.target.value)}
        onSelect={(event) => {
          const before = event.currentTarget.value.slice(0, event.currentTarget.selectionStart);
          const lines = before.split('\n');
          setCursor({ line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 });
        }}
      /></div>
      <footer className="textedit-statusbar"><span>{words} {words === 1 ? 'word' : 'words'}<span className="status-separator">·</span>{Array.from(session.content).length} characters</span><span className="cursor-position">Ln {cursor.line}, Col {cursor.column}</span><span title="Your note is stored in this browser, not in a cloud account."><CloudOff size={12} />Local only</span></footer>
    </div>
  );
}
