import { useId } from 'react';
import type { AppId } from './windows';

export function AppIcon({ app, className = '' }: { app: AppId; className?: string }) {
  const id = useId();
  return (
    <svg className={`app-icon ${className}`} viewBox="0 0 64 64" aria-hidden="true">
      {app === 'finder' && <>
        <defs>
          <linearGradient id={`${id}-finder-blue`} x2="0" y2="1"><stop stopColor="#68d8ff" /><stop offset="1" stopColor="#2a8bef" /></linearGradient>
          <linearGradient id={`${id}-finder-white`} x2="0" y2="1"><stop stopColor="#fafcff" /><stop offset="1" stopColor="#dce4ed" /></linearGradient>
        </defs>
        <rect x="3" y="3" width="58" height="58" rx="14" fill={`url(#${id}-finder-blue)`} />
        <path d="M34 3h13a14 14 0 0 1 14 14v30a14 14 0 0 1-14 14H32V39H25c0-12 5-25 9-36" fill={`url(#${id}-finder-white)`} />
        <path d="M18 24v7m27-7v7" stroke="#183b5d" strokeWidth="3" strokeLinecap="round" />
        <path d="M15 41c10 9 25 9 35-1M32 38v16" fill="none" stroke="#183b5d" strokeWidth="2" strokeLinecap="round" />
      </>}
      {app === 'terminal' && <>
        <defs><linearGradient id={`${id}-terminal-black`} x2="0" y2="1"><stop stopColor="#36383d" /><stop offset="1" stopColor="#151619" /></linearGradient></defs>
        <rect x="3" y="3" width="58" height="58" rx="13" fill="#cbd0d5" />
        <rect x="5.5" y="5.5" width="53" height="53" rx="10.5" fill={`url(#${id}-terminal-black)`} stroke="#08090a" />
        <path d="m15 18 10 8-10 8m16 1h14" fill="none" stroke="#f6f7fa" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </>}
      {app === 'safari' && <>
        <defs><linearGradient id={`${id}-safari-blue`} x2="0" y2="1"><stop stopColor="#54d2f8" /><stop offset="1" stopColor="#126de7" /></linearGradient></defs>
        <rect x="3" y="3" width="58" height="58" rx="14" fill="#f8fbff" />
        <circle cx="32" cy="32" r="25" fill={`url(#${id}-safari-blue)`} stroke="#dbe5f0" />
        {Array.from({ length: 24 }, (_, index) => <path key={index} d="M32 9v3" stroke="#fff" opacity=".85" strokeWidth={index % 3 === 0 ? 1.4 : .8} transform={`rotate(${index * 15} 32 32)`} />)}
        <path d="m45 18-9 19-17 10 9-19z" fill="#f7fafc" />
        <path d="m45 18-9 19-8-9z" fill="#f2595f" />
        <path d="m19 47 9-19 8 9z" fill="#e2edf5" />
      </>}
      {app === 'textedit' && <>
        <defs><linearGradient id={`${id}-textedit-paper`} x2="0" y2="1"><stop stopColor="#fff" /><stop offset="1" stopColor="#e6edf3" /></linearGradient></defs>
        <rect x="3" y="3" width="58" height="58" rx="14" fill="#e7ecf2" />
        <path d="M15 9h29l7 7v39H15z" fill={`url(#${id}-textedit-paper)`} stroke="#bdc9d6" strokeWidth=".8" />
        <path d="M44 9v8h7" fill="#d7e1ec" />
        <path d="M21 23h22M21 29h22M21 35h17M21 41h13M21 47h19" stroke="#94a7bc" strokeWidth="1.4" />
        <g transform="rotate(35 43 34)">
          <path d="M39 15h8v35h-8z" fill="#efa737" /><path d="M39 15h4v35h-4z" fill="#ffd163" />
          <path d="m39 50 4 8 4-8" fill="#ead5b2" /><path d="m41.5 55 1.5 3 1.5-3" fill="#455266" />
          <path d="M39 15v-5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v5" fill="#ed8f9c" /><path d="M39 15h8v4h-8" fill="#bec6cc" />
        </g>
      </>}
    </svg>
  );
}

export function FolderIcon({ className = '' }: { className?: string }) {
  return (
    <svg className={`folder-icon ${className}`} viewBox="0 0 48 40" aria-hidden="true">
      <path d="M3 8a4 4 0 0 1 4-4h11l5 5h18a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" fill="#449be6" />
      <path d="M3 13h42v20a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" fill="#80caff" />
      <path d="M3 18h42v15a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" fill="#66b4f4" />
      <path d="M4 14h40" stroke="#b4e7ff" strokeWidth="1" />
    </svg>
  );
}

export function DocumentIcon({ shortcut = false }: { shortcut?: boolean }) {
  return (
    <svg className="document-icon" viewBox="0 0 32 36" aria-hidden="true">
      <path d="M7 2h14l7 7v24H7a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3z" fill="#fff" stroke="#b7bfd0" />
      <path d="M21 2v7h7" fill="#e5e9f2" stroke="#b7bfd0" />
      {shortcut
        ? <path d="m12 20 4-4a3 3 0 0 1 4 4l-3 3m-1-5-4 4a3 3 0 0 0 4 4l3-3" fill="none" stroke="#689bdd" strokeWidth="1.7" strokeLinecap="round" />
        : <path d="M10 16h12M10 21h12M10 26h8" stroke="#a9b6ca" strokeWidth="1.5" strokeLinecap="round" />}
    </svg>
  );
}
