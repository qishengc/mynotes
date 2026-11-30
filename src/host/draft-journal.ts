import { NotesError } from '../core/errors';

export interface Draft {
  fileId: string;
  content: string;
  baseContent: string;
  baseVersion: number;
  updatedAt: number;
}

export interface DraftJournal {
  list(): Draft[];
  write(draft: Draft): void;
  remove(fileId: string): void;
}

const OWNER_KEY = 'mynotes.draft-owner.v1';
const PREFIX = 'mynotes.draft.v1.';

function isDraft(value: unknown): value is Draft {
  if (typeof value !== 'object' || value === null) return false;
  return 'fileId' in value && typeof value.fileId === 'string'
    && 'content' in value && typeof value.content === 'string'
    && 'baseContent' in value && typeof value.baseContent === 'string'
    && 'baseVersion' in value && typeof value.baseVersion === 'number'
    && Number.isSafeInteger(value.baseVersion) && value.baseVersion >= 0
    && 'updatedAt' in value && typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt);
}

export class BrowserDraftJournal implements DraftJournal {
  private owner: string | undefined;

  constructor(
    private readonly local = () => window.localStorage,
    private readonly session = () => window.sessionStorage,
  ) {}

  private keyPrefix(): string {
    if (!this.owner) {
      const storage = this.session();
      const existing = storage.getItem(OWNER_KEY);
      if (existing && !/^[a-f0-9-]{36}$/i.test(existing)) {
        throw new NotesError('recovery', 'Draft recovery metadata is damaged. Keep this page open and save your notes explicitly.');
      }
      const owner = existing ?? crypto.randomUUID();
      if (!existing) storage.setItem(OWNER_KEY, owner);
      this.owner = owner;
    }
    return `${PREFIX}${this.owner}.`;
  }

  list(): Draft[] {
    try {
      const storage = this.local();
      const prefix = this.keyPrefix();
      const drafts: Draft[] = [];
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (!key?.startsWith(prefix)) continue;
        const raw = storage.getItem(key);
        const draft: unknown = raw === null ? null : JSON.parse(raw);
        if (!isDraft(draft) || key !== `${prefix}${draft.fileId}`) {
          throw new NotesError('recovery', 'A recovery draft is damaged. It has not been removed. Keep this page open and save any visible changes.');
        }
        drafts.push(draft);
      }
      return drafts.sort((a, b) => a.updatedAt - b.updatedAt);
    } catch (error) {
      if (error instanceof NotesError) throw error;
      throw new NotesError('recovery', 'Draft recovery is unavailable. Pending edits cannot be recovered after a reload until they are saved.', { cause: error });
    }
  }

  write(draft: Draft): void {
    try {
      this.local().setItem(`${this.keyPrefix()}${draft.fileId}`, JSON.stringify(draft));
    } catch (cause) {
      throw new NotesError('recovery', 'Recovery storage could not keep your latest edit. Keep this page open until the note is saved.', { cause });
    }
  }

  remove(fileId: string): void {
    try {
      this.local().removeItem(`${this.keyPrefix()}${fileId}`);
    } catch (cause) {
      throw new NotesError('recovery', 'The note is saved, but its recovery draft could not be cleared. Keep browser storage enabled.', { cause });
    }
  }
}
