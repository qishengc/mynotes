import { afterEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { DOCUMENTS_ID } from '../core/files';
import { IndexedDbNotesStorage } from './indexed-db';

const connections: IndexedDbNotesStorage[] = [];

function repository(factory = new IDBFactory()) {
  const storage = new IndexedDbNotesStorage(factory);
  connections.push(storage);
  return storage;
}

afterEach(async () => {
  await Promise.all(connections.splice(0).map((storage) => storage.close()));
});

describe('persistent virtual filesystem', () => {
  it('starts with only an empty Documents folder', async () => {
    const files = await repository().list();
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({ id: DOCUMENTS_ID, kind: 'folder', name: 'Documents', parentId: null });
  });

  it('keeps nested notes and shortcut records across connections', async () => {
    const factory = new IDBFactory();
    const storage = repository(factory);
    const folder = await storage.create({ parentId: DOCUMENTS_ID, kind: 'folder', name: '想法' });
    const nested = await storage.create({ parentId: folder.id, kind: 'folder', name: 'Projects' });
    const note = await storage.create({ parentId: nested.id, kind: 'text', name: 'First idea' });
    const link = await storage.create({ parentId: folder.id, kind: 'shortcut', name: 'Reference', url: 'https://example.com/notes' });
    await storage.saveText(note.id, 'A first thought.\n中文也可以。', 0);
    await storage.close();
    const reopened = repository(factory);
    expect(await reopened.read(note.id)).toMatchObject({ parentId: nested.id, content: 'A first thought.\n中文也可以。', version: 1 });
    expect(await reopened.read(link.id)).toMatchObject({ kind: 'shortcut', url: 'https://example.com/notes' });
    expect((await reopened.list()).filter((file) => file.kind === 'text')).toHaveLength(1);
  });

  it('rejects duplicate sibling names atomically while allowing them in other folders', async () => {
    const storage = repository();
    const folder = await storage.create({ parentId: DOCUMENTS_ID, kind: 'folder', name: 'Projects' });
    const results = await Promise.allSettled([
      storage.create({ parentId: DOCUMENTS_ID, kind: 'text', name: 'Idea' }),
      storage.create({ parentId: DOCUMENTS_ID, kind: 'text', name: 'IDEA.txt' }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected?.status === 'rejected' && rejected.reason.message).toContain('already exists');
    await expect(storage.create({ parentId: folder.id, kind: 'text', name: 'Idea' })).resolves.toMatchObject({ name: 'Idea.txt' });
  });

  it('does not create orphaned files or files inside text notes', async () => {
    const storage = repository();
    const note = await storage.create({ parentId: DOCUMENTS_ID, kind: 'text', name: 'Note' });
    await expect(storage.create({ parentId: 'missing', kind: 'folder', name: 'Orphan' })).rejects.toThrow('existing folder');
    await expect(storage.create({ parentId: note.id, kind: 'text', name: 'Child' })).rejects.toThrow('existing folder');
    expect(await storage.list()).toHaveLength(2);
  });

  it('does not write invalid destinations or blank names', async () => {
    const storage = repository();
    await expect(storage.create({ parentId: DOCUMENTS_ID, kind: 'shortcut', name: 'Unsafe', url: 'javascript:alert(1)' })).rejects.toThrow('URL');
    await expect(storage.create({ parentId: DOCUMENTS_ID, kind: 'text', name: ' ' })).rejects.toThrow('name');
    expect(await storage.list()).toHaveLength(1);
  });

  it('rejects stale concurrent writes without overwriting the winning version', async () => {
    const factory = new IDBFactory();
    const first = repository(factory);
    const second = repository(factory);
    const note = await first.create({ parentId: DOCUMENTS_ID, kind: 'text', name: 'Shared' });
    const results = await Promise.allSettled([
      first.saveText(note.id, 'First tab', 0),
      second.saveText(note.id, 'Second tab', 0),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected?.status === 'rejected' && rejected.reason.code).toBe('conflict');
    const saved = await first.read(note.id);
    expect(saved.kind === 'text' && saved.version).toBe(1);
    expect(saved.kind === 'text' && ['First tab', 'Second tab'].includes(saved.content)).toBe(true);
  });

  it('surfaces quota errors and leaves the previous saved content intact', async () => {
    const storage = repository();
    const note = await storage.create({ parentId: DOCUMENTS_ID, kind: 'text', name: 'Important' });
    await storage.saveText(note.id, 'Original', 0);
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
      throw new DOMException('No space', 'QuotaExceededError');
    });
    await expect(storage.saveText(note.id, 'Must not disappear', 1)).rejects.toThrow('storage is full');
    expect(await storage.read(note.id)).toMatchObject({ content: 'Original', version: 1 });
  });

  it('allows a failed database open to be retried', async () => {
    const factory = new IDBFactory();
    vi.spyOn(factory, 'open').mockImplementationOnce(() => {
      throw new DOMException('Blocked by browser settings', 'SecurityError');
    });
    const storage = repository(factory);
    await expect(storage.list()).rejects.toThrow('storage is unavailable');
    expect(await storage.list()).toHaveLength(1);
  });
});
