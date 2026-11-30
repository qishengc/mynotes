import { NotesError } from './errors';

export const DOCUMENTS_ID = 'documents';

interface FileBase {
  id: string;
  parentId: string | null;
  name: string;
  createdAt: number;
  modifiedAt: number;
}

export interface Folder extends FileBase {
  kind: 'folder';
}

export interface TextFile extends FileBase {
  kind: 'text';
  content: string;
  version: number;
}

export interface Shortcut extends FileBase {
  kind: 'shortcut';
  url: string;
}

export type FileNode = Folder | TextFile | Shortcut;
export type FileKind = FileNode['kind'];

export interface CreateFile {
  parentId: string;
  kind: FileKind;
  name: string;
  url?: string;
}

export interface NotesStorage {
  list(): Promise<FileNode[]>;
  read(id: string): Promise<FileNode>;
  create(input: CreateFile): Promise<FileNode>;
  saveText(id: string, content: string, expectedVersion: number): Promise<TextFile>;
}

export function isFileNode(value: unknown): value is FileNode {
  if (typeof value !== 'object' || value === null) return false;
  if (!('id' in value) || typeof value.id !== 'string' || !value.id
    || !('parentId' in value) || !(value.parentId === null || typeof value.parentId === 'string')
    || !('name' in value) || typeof value.name !== 'string' || !value.name
    || !('createdAt' in value) || typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt)
    || !('modifiedAt' in value) || typeof value.modifiedAt !== 'number' || !Number.isFinite(value.modifiedAt)
    || !('kind' in value)) return false;
  if (value.kind === 'folder') return true;
  if (value.kind === 'shortcut') return 'url' in value && typeof value.url === 'string';
  return value.kind === 'text'
    && 'content' in value && typeof value.content === 'string'
    && 'version' in value && typeof value.version === 'number'
    && Number.isSafeInteger(value.version) && value.version >= 0;
}

export function normalizeName(input: string, kind: FileKind): string {
  let name = input.trim().normalize('NFC');
  if (!name || name === '.' || name === '..') {
    throw new NotesError('validation', 'Enter a name for this item.');
  }
  if (/[\\/:*?"<>|\u0000-\u001f\u007f]/u.test(name)) {
    throw new NotesError('validation', 'Names cannot contain slashes, control characters, or these characters: : * ? " < > |');
  }
  const extension = kind === 'text' ? '.txt' : kind === 'shortcut' ? '.url' : '';
  if (extension && !name.toLowerCase().endsWith(extension)) name += extension;
  if (Array.from(name).length > 120) {
    throw new NotesError('validation', 'Keep the name to 120 characters or fewer, including its extension.');
  }
  if (extension && name.toLowerCase() === extension) {
    throw new NotesError('validation', 'Enter a name before the file extension.');
  }
  return name;
}

export function normalizeUrl(input: string): string {
  const value = input.trim();
  if (!/^https?:\/\//i.test(value) || /[\u0000-\u0020\u007f]/u.test(value)) {
    throw new NotesError('validation', 'Enter a valid URL starting with https:// or http://.');
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch (cause) {
    throw new NotesError('validation', 'Enter a valid HTTP or HTTPS URL.', { cause });
  }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) {
    throw new NotesError('validation', 'Only HTTP and HTTPS links are supported.');
  }
  if (url.username || url.password) {
    throw new NotesError('validation', 'Links with an embedded username or password are not supported.');
  }
  return url.href;
}

export function childFiles(files: FileNode[], parentId: string): FileNode[] {
  return files.filter((file) => file.parentId === parentId).sort((a, b) => {
    if (a.kind === 'folder' && b.kind !== 'folder') return -1;
    if (b.kind === 'folder' && a.kind !== 'folder') return 1;
    return a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' });
  });
}

export function folderPath(files: FileNode[], id: string): Folder[] {
  const path: Folder[] = [];
  const seen = new Set<string>();
  let current = files.find((file) => file.id === id);
  while (current?.kind === 'folder' && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = files.find((file) => file.id === current?.parentId);
  }
  return path;
}
