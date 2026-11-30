import { errorMessage, NotesError } from './errors';
import type { FileNode, NotesStorage, TextFile } from './files';
import type { Draft, DraftJournal } from '../host/draft-journal';

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error' | 'conflict';

export interface EditorSession {
  id: string;
  name: string;
  content: string;
  savedContent: string;
  baseVersion: number;
  status: SaveStatus;
  error: string | null;
  recoveryWarning: string | null;
  recovered: boolean;
}

export interface EditorSnapshot {
  sessions: readonly EditorSession[];
  activeId: string | null;
}

function sessionFor(file: TextFile): EditorSession {
  return {
    id: file.id,
    name: file.name,
    content: file.content,
    savedContent: file.content,
    baseVersion: file.version,
    status: 'saved',
    error: null,
    recoveryWarning: null,
    recovered: false,
  };
}

export class NotesEditor {
  private readonly sessions = new Map<string, EditorSession>();
  private readonly listeners = new Set<() => void>();
  private readonly savedListeners = new Set<(file: TextFile) => void>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly inFlight = new Map<string, Promise<boolean>>();
  private snapshot: EditorSnapshot = { sessions: [], activeId: null };

  constructor(
    private readonly storage: NotesStorage,
    private readonly journal: DraftJournal,
    private readonly delay = 400,
  ) {}

  getSnapshot = (): EditorSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  subscribeSaved(listener: (file: TextFile) => void): () => void {
    this.savedListeners.add(listener);
    return () => this.savedListeners.delete(listener);
  }

  private publish(activeId = this.snapshot.activeId): void {
    this.snapshot = { sessions: [...this.sessions.values()], activeId };
    this.listeners.forEach((listener) => listener());
  }

  open(file: TextFile): void {
    if (!this.sessions.has(file.id)) this.sessions.set(file.id, sessionFor(file));
    this.publish(file.id);
  }

  activate(id: string): void {
    if (this.sessions.has(id)) this.publish(id);
  }

  recover(files: FileNode[]): string[] {
    const warnings: string[] = [];
    let drafts: Draft[];
    try {
      drafts = this.journal.list();
    } catch (error) {
      return [errorMessage(error)];
    }
    for (const draft of drafts) {
      if (this.sessions.has(draft.fileId)) continue;
      const file = files.find((item) => item.id === draft.fileId);
      if (file?.kind !== 'text') {
        warnings.push('A recovery draft belongs to an unavailable note. It has been retained, not discarded.');
        continue;
      }
      if (file.content === draft.content) {
        try {
          this.journal.remove(file.id);
        } catch (error) {
          warnings.push(errorMessage(error));
        }
        continue;
      }
      const conflict = file.version !== draft.baseVersion || file.content !== draft.baseContent;
      this.sessions.set(file.id, {
        ...sessionFor(file),
        content: draft.content,
        baseVersion: draft.baseVersion,
        recovered: true,
        status: conflict ? 'conflict' : 'unsaved',
        error: conflict ? 'The saved note changed while this draft was pending. Review both versions before saving.' : null,
      });
      this.publish(file.id);
      if (!conflict) this.schedule(file.id);
    }
    return warnings;
  }

  private draftFor(session: EditorSession): Draft {
    return {
      fileId: session.id,
      content: session.content,
      baseContent: session.savedContent,
      baseVersion: session.baseVersion,
      updatedAt: Date.now(),
    };
  }

  private journalSession(session: EditorSession, clear = false): EditorSession {
    try {
      if (clear) this.journal.remove(session.id);
      else this.journal.write(this.draftFor(session));
      return { ...session, recoveryWarning: null };
    } catch (error) {
      return { ...session, recoveryWarning: errorMessage(error) };
    }
  }

  edit(id: string, content: string): void {
    const current = this.sessions.get(id);
    if (!current || current.content === content) return;
    const conflict = current.status === 'conflict';
    const saving = this.inFlight.has(id);
    const next: EditorSession = {
      ...current,
      content,
      recovered: false,
      status: conflict ? 'conflict' : saving ? 'saving' : content === current.savedContent ? 'saved' : 'unsaved',
      error: conflict ? current.error : null,
    };
    this.sessions.set(id, this.journalSession(next, !saving && content === next.savedContent));
    this.publish();
    if (!conflict && !saving) this.schedule(id);
  }

  private schedule(id: string): void {
    this.clearTimer(id);
    this.timers.set(id, setTimeout(() => {
      this.timers.delete(id);
      void this.save(id);
    }, this.delay));
  }

  private clearTimer(id: string): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) clearTimeout(timer);
    this.timers.delete(id);
  }

  save(id: string): Promise<boolean> {
    this.clearTimer(id);
    const existing = this.inFlight.get(id);
    if (existing) return existing;
    const operation = this.performSave(id);
    this.inFlight.set(id, operation);
    void operation.then(() => {
      this.inFlight.delete(id);
      this.publish();
    });
    return operation;
  }

  private async performSave(id: string): Promise<boolean> {
    let current = this.sessions.get(id);
    if (!current) return true;
    if (current.status === 'conflict') return false;
    while (current.content !== current.savedContent) {
      const content = current.content;
      const version = current.baseVersion;
      this.sessions.set(id, { ...current, status: 'saving', error: null });
      this.publish();
      let saved: TextFile;
      try {
        saved = await this.storage.saveText(id, content, version);
      } catch (error) {
        const latest = this.sessions.get(id)!;
        this.sessions.set(id, this.journalSession({
          ...latest,
          status: error instanceof NotesError && error.code === 'conflict' ? 'conflict' : 'error',
          error: errorMessage(error),
        }));
        this.publish();
        return false;
      }
      const latest = this.sessions.get(id)!;
      const next: EditorSession = {
        ...latest,
        savedContent: saved.content,
        baseVersion: saved.version,
        status: latest.content === saved.content ? 'saved' : 'saving',
        error: null,
      };
      current = this.journalSession(next, next.content === next.savedContent);
      this.sessions.set(id, current);
      this.savedListeners.forEach((listener) => listener(saved));
      this.publish();
    }
    this.sessions.set(id, { ...current, status: 'saved', error: null });
    this.publish();
    return true;
  }

  async saveAll(): Promise<boolean> {
    const results = await Promise.all([...this.sessions.keys()].map((id) => this.save(id)));
    return results.every(Boolean);
  }

  hasPendingChanges(): boolean {
    return this.inFlight.size > 0 || [...this.sessions.values()].some((session) => session.content !== session.savedContent);
  }

  async readSaved(id: string): Promise<TextFile> {
    const file = await this.storage.read(id);
    if (file.kind !== 'text') {
      throw new NotesError('storage', 'The saved note is unavailable. Keep your draft and retry.');
    }
    return file;
  }

  async resolveConflict(id: string, choice: 'draft' | 'saved'): Promise<boolean> {
    const current = this.sessions.get(id);
    if (!current) return false;
    try {
      const saved = await this.readSaved(id);
      const next: EditorSession = {
        ...current,
        content: choice === 'saved' ? saved.content : current.content,
        savedContent: saved.content,
        baseVersion: saved.version,
        status: choice === 'saved' || current.content === saved.content ? 'saved' : 'unsaved',
        error: null,
        recovered: false,
      };
      // Write the deliberate resolution before clearing, so a failed cleanup cannot resurrect the old draft.
      let journaled = this.journalSession(next);
      if (next.content === next.savedContent) journaled = this.journalSession(journaled, true);
      this.sessions.set(id, journaled);
      this.publish();
      return choice === 'saved' ? true : await this.save(id);
    } catch (error) {
      this.sessions.set(id, { ...current, status: 'conflict', error: errorMessage(error) });
      this.publish();
      return false;
    }
  }

  dispose(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
    this.listeners.clear();
    this.savedListeners.clear();
  }
}
