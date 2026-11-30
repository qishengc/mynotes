import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotesEditor } from './editor';
import { NotesError } from './errors';
import type { NotesStorage, TextFile } from './files';
import type { Draft, DraftJournal } from '../host/draft-journal';

const editors: NotesEditor[] = [];

function fixture() {
  const first: TextFile = { id: 'first', parentId: 'documents', name: 'First.txt', kind: 'text', content: '', version: 0, createdAt: 1, modifiedAt: 1 };
  const second: TextFile = { ...first, id: 'second', name: 'Second.txt' };
  const records = new Map<string, TextFile>([[first.id, first], [second.id, second]]);
  const drafts = new Map<string, Draft>();
  function persist(id: string, content: string, expected: number): TextFile {
    const current = records.get(id);
    if (!current) throw new NotesError('storage', 'Missing note');
    if (current.version !== expected) throw new NotesError('conflict', 'Changed in another tab');
    const saved = { ...current, content, version: current.version + 1 };
    records.set(id, saved);
    return saved;
  }
  const saveText = vi.fn(async (id: string, content: string, expected: number) => persist(id, content, expected));
  const storage: NotesStorage = {
    list: async () => [...records.values()],
    read: async (id) => {
      const file = records.get(id);
      if (!file) throw new NotesError('storage', 'Missing note');
      return file;
    },
    create: async () => { throw new Error('Creation is not used by the editor'); },
    saveText,
  };
  const journal: DraftJournal = {
    list: () => [...drafts.values()],
    write: vi.fn((draft) => { drafts.set(draft.fileId, { ...draft }); }),
    remove: vi.fn((id) => { drafts.delete(id); }),
  };
  function makeEditor() {
    const editor = new NotesEditor(storage, journal, 400);
    editors.push(editor);
    return editor;
  }
  return { first, second, records, drafts, persist, saveText, storage, journal, makeEditor };
}

afterEach(() => {
  editors.splice(0).forEach((editor) => editor.dispose());
  vi.useRealTimers();
});

describe('shared text editing', () => {
  it('journals an edit synchronously, then autosaves the same file', async () => {
    vi.useFakeTimers();
    const data = fixture();
    const editor = data.makeEditor();
    editor.open(data.first);
    editor.edit('first', 'A thought\n一个想法');
    expect(data.drafts.get('first')?.content).toBe('A thought\n一个想法');
    expect(editor.getSnapshot().sessions[0].status).toBe('unsaved');
    await vi.advanceTimersByTimeAsync(400);
    expect(data.records.get('first')?.content).toBe('A thought\n一个想法');
    expect(editor.getSnapshot().sessions[0].status).toBe('saved');
    expect(data.drafts.size).toBe(0);
  });

  it('serializes edits arriving during a save using the new committed version', async () => {
    const data = fixture();
    let release = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    data.saveText.mockImplementationOnce(async (id, content, version) => {
      await gate;
      return data.persist(id, content, version);
    });
    const editor = data.makeEditor();
    editor.open(data.first);
    editor.edit('first', 'Older pending edit');
    const saving = editor.save('first');
    editor.edit('first', 'Latest edit');
    release();
    expect(await saving).toBe(true);
    expect(data.saveText.mock.calls).toEqual([['first', 'Older pending edit', 0], ['first', 'Latest edit', 1]]);
    expect(data.records.get('first')?.content).toBe('Latest edit');
    expect(editor.getSnapshot().sessions[0].status).toBe('saved');
  });

  it('keeps per-file drafts intact while switching and reopening notes', async () => {
    const data = fixture();
    const editor = data.makeEditor();
    editor.open(data.first);
    editor.edit('first', 'First file only');
    editor.open(data.second);
    editor.edit('second', 'Second file only');
    editor.open(data.first);
    expect(editor.getSnapshot().activeId).toBe('first');
    expect(editor.getSnapshot().sessions[0].content).toBe('First file only');
    expect(await editor.saveAll()).toBe(true);
    expect(data.records.get('first')?.content).toBe('First file only');
    expect(data.records.get('second')?.content).toBe('Second file only');
    expect(data.drafts.size).toBe(0);
  });

  it('recovers a not-yet-committed draft after a reload', async () => {
    const data = fixture();
    const original = data.makeEditor();
    original.open(data.first);
    original.edit('first', 'Recovered, not lost');
    original.dispose();
    const reopened = data.makeEditor();
    expect(reopened.recover([...data.records.values()])).toEqual([]);
    expect(reopened.getSnapshot().sessions[0]).toMatchObject({ content: 'Recovered, not lost', recovered: true, status: 'unsaved' });
    expect(await reopened.saveAll()).toBe(true);
    expect(data.records.get('first')?.content).toBe('Recovered, not lost');
  });

  it('retains failed writes and refuses a close until retry succeeds', async () => {
    const data = fixture();
    data.saveText.mockRejectedValueOnce(new NotesError('storage', 'Storage is full'));
    const editor = data.makeEditor();
    editor.open(data.first);
    editor.edit('first', 'Important unsaved text');
    expect(await editor.saveAll()).toBe(false);
    expect(editor.getSnapshot().sessions[0]).toMatchObject({ content: 'Important unsaved text', status: 'error', error: 'Storage is full' });
    expect(editor.hasPendingChanges()).toBe(true);
    expect(data.drafts.get('first')?.content).toBe('Important unsaved text');
    expect(await editor.saveAll()).toBe(true);
    expect(editor.hasPendingChanges()).toBe(false);
  });

  it('warns when recovery storage fails rather than pretending edits are durable', async () => {
    const data = fixture();
    vi.spyOn(data.journal, 'write').mockImplementation(() => { throw new NotesError('recovery', 'Recovery unavailable'); });
    const editor = data.makeEditor();
    editor.open(data.first);
    editor.edit('first', 'Still in memory');
    expect(editor.getSnapshot().sessions[0]).toMatchObject({ status: 'unsaved', recoveryWarning: 'Recovery unavailable' });
    expect(editor.hasPendingChanges()).toBe(true);
    expect(await editor.save('first')).toBe(true);
    expect(data.records.get('first')?.content).toBe('Still in memory');
    expect(editor.hasPendingChanges()).toBe(false);
  });

  it('does not discard damaged or orphaned recovery entries', () => {
    const data = fixture();
    data.drafts.set('missing', { fileId: 'missing', content: 'Keep this', baseContent: '', baseVersion: 0, updatedAt: 1 });
    const editor = data.makeEditor();
    expect(editor.recover([...data.records.values()])[0]).toContain('retained');
    expect(data.drafts.has('missing')).toBe(true);
    vi.spyOn(data.journal, 'list').mockImplementation(() => { throw new NotesError('recovery', 'Damaged recovery'); });
    expect(editor.recover([...data.records.values()])).toEqual(['Damaged recovery']);
  });

  it('does not autosave recovered drafts over a changed saved note', async () => {
    vi.useFakeTimers();
    const data = fixture();
    data.drafts.set('first', { fileId: 'first', content: 'My draft', baseContent: '', baseVersion: 0, updatedAt: 1 });
    data.persist('first', 'Other tab', 0);
    const editor = data.makeEditor();
    editor.recover([...data.records.values()]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(data.saveText).not.toHaveBeenCalled();
    expect(editor.getSnapshot().sessions[0].status).toBe('conflict');
    expect(await editor.saveAll()).toBe(false);
    expect(data.records.get('first')?.content).toBe('Other tab');
    expect(await editor.resolveConflict('first', 'draft')).toBe(true);
    expect(data.records.get('first')).toMatchObject({ content: 'My draft', version: 2 });
  });

  it('uses the saved version only after a deliberate conflict resolution', async () => {
    const data = fixture();
    const editor = data.makeEditor();
    editor.open(data.first);
    editor.edit('first', 'My pending text');
    data.persist('first', 'Saved elsewhere', 0);
    expect(await editor.save('first')).toBe(false);
    expect(editor.getSnapshot().sessions[0].content).toBe('My pending text');
    expect(await editor.resolveConflict('first', 'saved')).toBe(true);
    expect(editor.getSnapshot().sessions[0]).toMatchObject({ content: 'Saved elsewhere', status: 'saved' });
    expect(data.drafts.size).toBe(0);
  });
});
