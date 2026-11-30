import { NotesError, storageError } from '../core/errors';
import { DOCUMENTS_ID, isFileNode, normalizeName, normalizeUrl } from '../core/files';
import type { CreateFile, FileNode, NotesStorage, TextFile } from '../core/files';

export const DATABASE_NAME = 'mynotes';
export const DATABASE_VERSION = 1;
const STORE = 'files';

type StoredFile = FileNode & { nameKey: string };

function stored(file: FileNode): StoredFile {
  return { ...file, nameKey: file.name.normalize('NFC').toLowerCase() };
}

export class IndexedDbNotesStorage implements NotesStorage {
  private database: Promise<IDBDatabase> | undefined;

  constructor(
    private readonly factory: IDBFactory | undefined = globalThis.indexedDB,
    private readonly name = DATABASE_NAME,
  ) {}

  private open(): Promise<IDBDatabase> {
    if (this.database) return this.database;
    const factory = this.factory;
    if (!factory) {
      return Promise.reject(new NotesError('storage', 'IndexedDB is not available in this browser. Enable browser storage and retry.'));
    }
    const promise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(this.name, DATABASE_VERSION);
      let blocked = false;
      request.onupgradeneeded = () => {
        const database = request.result;
        const files = database.createObjectStore(STORE, { keyPath: 'id' });
        files.createIndex('parent', 'parentId');
        files.createIndex('siblingName', ['parentId', 'nameKey'], { unique: true });
        const now = Date.now();
        files.add(stored({
          id: DOCUMENTS_ID,
          parentId: null,
          kind: 'folder',
          name: 'Documents',
          createdAt: now,
          modifiedAt: now,
        }));
      };
      request.onblocked = () => {
        blocked = true;
        reject(new NotesError('storage', 'Another MyNotes tab is blocking a storage upgrade. Close it, then retry.'));
      };
      request.onerror = () => reject(storageError(request.error));
      request.onsuccess = () => {
        const database = request.result;
        if (blocked) {
          database.close();
          return;
        }
        database.onversionchange = () => {
          database.close();
          this.database = undefined;
        };
        resolve(database);
      };
    });
    this.database = promise;
    void promise.catch(() => {
      if (this.database === promise) this.database = undefined;
    });
    return promise;
  }

  private async transaction<T>(
    mode: IDBTransactionMode,
    execute: (store: IDBObjectStore, complete: (value: T) => void, fail: (error: NotesError) => void, guard: (callback: () => void) => () => void) => void,
  ): Promise<T> {
    try {
      const database = await this.open();
      return await new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STORE, mode);
        let value: T;
        let hasValue = false;
        let failure: NotesError | undefined;
        transaction.oncomplete = () => {
          if (hasValue) resolve(value);
          else reject(new NotesError('storage', 'The storage transaction finished without a result. Please retry.'));
        };
        transaction.onabort = () => reject(failure ?? storageError(transaction.error));
        const complete = (result: T) => {
          value = result;
          hasValue = true;
        };
        const fail = (error: NotesError) => {
          failure = error;
          transaction.abort();
        };
        const guard = (callback: () => void) => () => {
          try {
            callback();
          } catch (error) {
            fail(storageError(error));
          }
        };
        try {
          execute(transaction.objectStore(STORE), complete, fail, guard);
        } catch (error) {
          fail(storageError(error));
        }
      });
    } catch (error) {
      throw storageError(error);
    }
  }

  list(): Promise<FileNode[]> {
    return this.transaction('readonly', (store, complete, fail, guard) => {
      const request = store.getAll();
      request.onsuccess = guard(() => {
        const files: unknown = request.result;
        if (!Array.isArray(files) || !files.every(isFileNode)) {
          fail(new NotesError('storage', 'Browser storage contains an invalid file record. Your data has not been reset.'));
        } else complete(files);
      });
    });
  }

  read(id: string): Promise<FileNode> {
    return this.transaction('readonly', (store, complete, fail, guard) => {
      const request = store.get(id);
      request.onsuccess = guard(() => {
        const file: unknown = request.result;
        if (!file) fail(new NotesError('validation', 'This item no longer exists. Reopen Finder and retry.'));
        else if (!isFileNode(file)) fail(new NotesError('storage', 'This file record is damaged. Your data has not been reset.'));
        else complete(file);
      });
    });
  }

  async create(input: CreateFile): Promise<FileNode> {
    const name = normalizeName(input.name, input.kind);
    const url = input.kind === 'shortcut' ? normalizeUrl(input.url ?? '') : undefined;
    return this.transaction('readwrite', (store, complete, fail, guard) => {
      const parentRequest = store.get(input.parentId);
      parentRequest.onsuccess = guard(() => {
        const parent: unknown = parentRequest.result;
        if (!isFileNode(parent) || parent.kind !== 'folder') {
          fail(new NotesError('validation', 'Choose an existing folder for this item.'));
          return;
        }
        const now = Date.now();
        const base = { id: crypto.randomUUID(), parentId: input.parentId, name, createdAt: now, modifiedAt: now };
        const file: FileNode = input.kind === 'folder'
          ? { ...base, kind: 'folder' }
          : input.kind === 'text'
            ? { ...base, kind: 'text', content: '', version: 0 }
            : { ...base, kind: 'shortcut', url: url! };
        const request = store.add(stored(file));
        request.onsuccess = () => complete(file);
      });
    });
  }

  saveText(id: string, content: string, expectedVersion: number): Promise<TextFile> {
    return this.transaction('readwrite', (store, complete, fail, guard) => {
      const request = store.get(id);
      request.onsuccess = guard(() => {
        const file: unknown = request.result;
        if (!isFileNode(file) || file.kind !== 'text') {
          fail(new NotesError('validation', 'This text note is unavailable. Keep your draft and retry.'));
          return;
        }
        if (file.version !== expectedVersion) {
          fail(new NotesError('conflict', 'This note was changed in another tab. Your draft has been kept; review both versions before saving.'));
          return;
        }
        const updated: TextFile = { ...file, content, version: file.version + 1, modifiedAt: Date.now() };
        const write = store.put(stored(updated));
        write.onsuccess = () => complete(updated);
      });
    });
  }

  async close(): Promise<void> {
    if (!this.database) return;
    const database = await this.database;
    database.close();
    this.database = undefined;
  }
}
