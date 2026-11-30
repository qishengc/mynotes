import { Component, StrictMode } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { NotesEditor } from './core/editor';
import { BrowserDraftJournal } from './host/draft-journal';
import { IndexedDbNotesStorage } from './storage/indexed-db';
import './styles.css';

const storage = new IndexedDbNotesStorage();
const editor = new NotesEditor(storage, new BrowserDraftJournal());

window.addEventListener('beforeunload', (event) => {
  if (editor.hasPendingChanges()) {
    event.preventDefault();
    event.returnValue = '';
  }
});

class DesktopBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MyNotes desktop error:', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const pending = editor.getSnapshot().sessions.filter((session) => session.content !== session.savedContent);
    return <main className="fatal-error"><h1>The desktop could not be displayed.</h1><p>Do not clear browser storage. You can copy any pending edits below before reloading.</p>{pending.map((session) => <section key={session.id}><h2>{session.name}</h2><textarea readOnly value={session.content} aria-label={`Pending edits for ${session.name}`} /></section>)}<button className="primary-button" onClick={() => window.location.reload()}>Reload MyNotes</button></main>;
  }
}

const root = document.getElementById('root');
if (!root) throw new Error('MyNotes could not find its application container.');
createRoot(root).render(<StrictMode><DesktopBoundary><App storage={storage} editor={editor} /></DesktopBoundary></StrictMode>);
