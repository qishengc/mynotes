import { describe, expect, it } from 'vitest';
import { normalizeName, normalizeUrl } from './files';
import { browserAddress } from '../host/external-links';

describe('file names', () => {
  it('keeps Unicode names and adds only the required extension', () => {
    expect(normalizeName('  想法  ', 'folder')).toBe('想法');
    expect(normalizeName('Cafe\u0301', 'text')).toBe('Café.txt');
    expect(normalizeName('Meeting.TXT', 'text')).toBe('Meeting.TXT');
    expect(normalizeName('Research', 'shortcut')).toBe('Research.url');
  });

  it.each(['', '  ', '.', '..', '.txt', '.TXT', 'a/b', 'a\\b', 'bad\u0000name', 'question?'])('rejects an invalid name: %j', (name) => {
    expect(() => normalizeName(name, 'text')).toThrow();
  });

  it('includes the extension in the name length limit', () => {
    expect(() => normalizeName('a'.repeat(117), 'text')).toThrow('120');
    expect(normalizeName('a'.repeat(116), 'text')).toHaveLength(120);
    expect(normalizeName('💡'.repeat(116), 'text')).toBe(`${'💡'.repeat(116)}.txt`);
  });
});

describe('external destinations', () => {
  it('accepts and normalizes supported destinations', () => {
    expect(normalizeUrl(' HTTPS://Example.COM/notes?q=one ')).toBe('https://example.com/notes?q=one');
    expect(normalizeUrl('http://example.com')).toBe('http://example.com/');
    expect(browserAddress('example.com/notes')).toBe('https://example.com/notes');
  });

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'file:///C:/secret', '//example.com', 'https://', 'https://a b.com', 'https://user:password@example.com', 'https://example.com/\nnext'])('rejects unsafe or invalid shortcuts: %s', (url) => {
    expect(() => normalizeUrl(url)).toThrow();
  });

  it('does not turn a dangerous browser scheme into an external link', () => {
    expect(() => browserAddress('javascript:alert(1)')).toThrow();
    expect(() => browserAddress('')).toThrow();
  });
});
