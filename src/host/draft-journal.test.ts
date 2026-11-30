import { describe, expect, it, vi } from 'vitest';
import { BrowserDraftJournal } from './draft-journal';
import type { Draft } from './draft-journal';

class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

const draft: Draft = { fileId: 'one', content: 'Pending', baseContent: '', baseVersion: 0, updatedAt: 1 };

describe('reload recovery journal', () => {
  it('restores the current tab journal and isolates another tab', () => {
    const local = new MemoryStorage();
    const session = new MemoryStorage();
    new BrowserDraftJournal(() => local, () => session).write(draft);
    const reloaded = new BrowserDraftJournal(() => local, () => session);
    expect(reloaded.list()).toEqual([draft]);
    expect(new BrowserDraftJournal(() => local, () => new MemoryStorage()).list()).toEqual([]);
    reloaded.remove(draft.fileId);
    expect(reloaded.list()).toEqual([]);
  });

  it('leaves malformed recovery data in place and surfaces an error', () => {
    const local = new MemoryStorage();
    const session = new MemoryStorage();
    const journal = new BrowserDraftJournal(() => local, () => session);
    journal.write(draft);
    const key = local.key(0);
    if (!key) throw new Error('Expected a recovery key');
    local.setItem(key, '{broken');
    expect(() => journal.list()).toThrow('recovery');
    expect(local.getItem(key)).toBe('{broken');
  });

  it('does not cache an unpersisted tab identity after session storage fails', () => {
    const local = new MemoryStorage();
    const session = new MemoryStorage();
    vi.spyOn(session, 'setItem').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError'); });
    const journal = new BrowserDraftJournal(() => local, () => session);
    expect(() => journal.write(draft)).toThrow('Keep this page open');
    expect(() => journal.write(draft)).toThrow('Keep this page open');
    expect(local.length).toBe(0);
  });
});
