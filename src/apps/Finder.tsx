import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, ChevronUp, Check, HardDrive, LayoutGrid, List, LoaderCircle, Plus, ShieldCheck } from 'lucide-react';
import { childFiles, DOCUMENTS_ID, folderPath } from '../core/files';
import type { FileKind, FileNode } from '../core/files';
import { DocumentIcon, FolderIcon } from '../desktop/AppIcon';

interface FinderProps {
  files: FileNode[];
  folderId: string;
  loading: boolean;
  error: string | null;
  canBack: boolean;
  canForward: boolean;
  view: 'list' | 'grid';
  onViewChange: (view: 'list' | 'grid') => void;
  onBack: () => void;
  onForward: () => void;
  onNavigate: (id: string) => void;
  onOpen: (file: FileNode) => void;
  onNew: (kind: FileKind) => void;
  onRetry: () => void;
}

export function kindLabel(file: FileNode): string {
  return file.kind === 'folder' ? 'Folder' : file.kind === 'text' ? 'Text document' : 'URL shortcut';
}

function sizeLabel(file: FileNode): string {
  if (file.kind !== 'text') return '--';
  const bytes = new TextEncoder().encode(file.content).length;
  return bytes < 1024 ? `${bytes} bytes` : `${(bytes / 1024).toFixed(1)} KB`;
}

function FileIcon({ file }: { file: FileNode }) {
  return file.kind === 'folder' ? <FolderIcon /> : <DocumentIcon shortcut={file.kind === 'shortcut'} />;
}

export function Finder({ files, folderId, loading, error, canBack, canForward, view, onViewChange, onBack, onForward, onNavigate, onOpen, onNew, onRetry }: FinderProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [newMenu, setNewMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const items = childFiles(files, folderId);
  const folders = childFiles(files, DOCUMENTS_ID).filter((file) => file.kind === 'folder');
  const path = folderPath(files, folderId);
  const current = path.at(-1);
  const selectedFile = items.find((file) => file.id === selected);

  useEffect(() => {
    setSelected(null);
    setNewMenu(false);
  }, [folderId]);

  useEffect(() => {
    if (!newMenu) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setNewMenu(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [newMenu]);

  function create(kind: FileKind) {
    setNewMenu(false);
    onNew(kind);
  }

  return (
    <div className="finder-app">
      <div className="finder-toolbar">
        <div className="navigation-controls">
          <button className="icon-button" aria-label="Back" title="Back" disabled={!canBack || loading} onClick={onBack}><ArrowLeft /></button>
          <button className="icon-button" aria-label="Forward" title="Forward" disabled={!canForward || loading} onClick={onForward}><ArrowRight /></button>
          <button className="icon-button parent-button" aria-label="Go to parent folder" title="Go to parent folder" disabled={!current?.parentId || loading} onClick={() => current?.parentId && onNavigate(current.parentId)}><ChevronUp /></button>
        </div>
        <span className="toolbar-folder-name"><FolderIcon />{current?.name ?? 'Documents'}</span>
        <div className="finder-toolbar-actions">
          <div className="segmented-control" aria-label="Folder view">
            <button className={view === 'list' ? 'selected' : ''} aria-label="List view" aria-pressed={view === 'list'} onClick={() => onViewChange('list')}><List /></button>
            <button className={view === 'grid' ? 'selected' : ''} aria-label="Icon view" aria-pressed={view === 'grid'} onClick={() => onViewChange('grid')}><LayoutGrid /></button>
          </div>
          <div className="new-menu-container" ref={menuRef}>
            <button className="toolbar-button new-button" aria-label="New item" aria-expanded={newMenu} disabled={loading || !!error} onClick={() => setNewMenu(!newMenu)}><Plus /><span>New</span></button>
            {newMenu && <div className="popover new-menu" role="group" aria-label="Create an item" onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setNewMenu(false);
                menuRef.current?.querySelector('button')?.focus();
              }
            }}>
              <span className="popover-label">CREATE IN THIS FOLDER</span>
              <button onClick={() => create('folder')}><FolderIcon />New folder</button>
              <button onClick={() => create('text')}><DocumentIcon />New text note<span className="menu-extension">.txt</span></button>
              <button onClick={() => create('shortcut')}><DocumentIcon shortcut />New URL shortcut<span className="menu-extension">.url</span></button>
            </div>}
          </div>
        </div>
      </div>

      <div className="finder-layout">
        <aside className="finder-sidebar" aria-label="Finder sidebar">
          <p className="sidebar-heading">Favorites</p>
          <button className={`sidebar-item ${folderId === DOCUMENTS_ID ? 'selected' : ''}`} onClick={() => onNavigate(DOCUMENTS_ID)}><FolderIcon />Documents</button>
          {!!folders.length && <>
            <p className="sidebar-heading">Folders</p>
            <div className="sidebar-folders">
              {folders.map((folder) => <button key={folder.id} className={`sidebar-item ${folderId === folder.id ? 'selected' : ''}`} onClick={() => onNavigate(folder.id)} title={folder.name}><FolderIcon /><span>{folder.name}</span></button>)}
            </div>
          </>}
          <div className="sidebar-location">
            <p className="sidebar-heading">Locations</p>
            <div className="sidebar-item static"><HardDrive />This Browser</div>
          </div>
          <div className="sidebar-footnote"><ShieldCheck /><span>Private by default.<br />Stored on this browser.</span></div>
        </aside>

        <main className="finder-files" aria-label="Folder contents">
          {loading ? <div className="app-empty"><LoaderCircle className="spin muted" size={30} /><h2>Opening Documents...</h2><p>Connecting to your local workspace.</p></div>
            : error ? <div className="app-empty storage-error"><HardDrive size={42} /><h2>Your workspace could not be opened.</h2><p role="alert">{error}</p><button className="primary-button" onClick={onRetry}>Retry storage</button></div>
            : !items.length ? <div className="app-empty finder-empty">
              <FolderIcon className="empty-folder" />
              <h2>A little space for your thoughts.</h2>
              <p>{folderId === DOCUMENTS_ID ? 'Your Documents are ready. Start with a note or a folder.' : 'This folder is empty. Make a little room for an idea.'}</p>
              <div className="empty-actions"><button className="primary-button" onClick={() => create('text')}><Plus />New text note</button><button className="secondary-button" onClick={() => create('folder')}>New folder</button></div>
              <span className="empty-hint">No account. No cloud. Just your notes.</span>
            </div>
            : view === 'list' ? <div className="file-table-scroll">
              <table className="file-table" aria-label="Files">
                <thead><tr><th>Name</th><th className="modified-column">Date Modified</th><th className="kind-column">Kind</th><th className="size-column">Size</th></tr></thead>
                <tbody>{items.map((file) => <tr
                  key={file.id}
                  className={selected === file.id ? 'selected' : ''}
                  tabIndex={0}
                  aria-selected={selected === file.id}
                  aria-label={`${file.name}, ${kindLabel(file)}`}
                  onClick={() => setSelected(file.id)}
                  onDoubleClick={() => onOpen(file)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      onOpen(file);
                    }
                    if (event.key === ' ') {
                      event.preventDefault();
                      setSelected(file.id);
                    }
                    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                      event.preventDefault();
                      const sibling = event.key === 'ArrowDown' ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling;
                      if (sibling instanceof HTMLElement) sibling.focus();
                    }
                  }}
                >
                  <td><span className="file-name"><FileIcon file={file} /><span>{file.name}</span></span></td>
                  <td className="modified-column">{new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(file.modifiedAt)}</td>
                  <td className="kind-column">{kindLabel(file)}</td>
                  <td className="size-column">{sizeLabel(file)}</td>
                </tr>)}</tbody>
              </table>
            </div>
              : <div className="file-grid" aria-label="Files">
                {items.map((file) => <button
                  key={file.id}
                  className={`grid-file ${selected === file.id ? 'selected' : ''}`}
                  aria-label={`${file.name}, ${kindLabel(file)}`}
                  aria-pressed={selected === file.id}
                  onClick={() => setSelected(file.id)}
                  onDoubleClick={() => onOpen(file)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      onOpen(file);
                    }
                  }}
                ><FileIcon file={file} /><span>{file.name}</span></button>)}
              </div>}
        </main>
      </div>

      <div className="finder-pathbar" aria-label="Folder path"><HardDrive size={13} /><span className="path-location">This Browser</span>{path.map((folder) => <span className="path-part" key={folder.id}><ChevronRight size={12} /><button onClick={() => onNavigate(folder.id)}>{folder.name}</button></span>)}</div>
      <footer className="finder-statusbar"><span>{!loading && !error ? `${items.length} ${items.length === 1 ? 'item' : 'items'}${selectedFile ? ` · ${selectedFile.name}` : ''}` : 'Local workspace'}</span><span><Check size={12} />Browser-local storage</span></footer>
    </div>
  );
}
