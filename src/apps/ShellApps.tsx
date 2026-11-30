import { useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Globe2, LockKeyhole, PanelLeft, ShieldCheck } from 'lucide-react';
import { errorMessage } from '../core/errors';
import { browserAddress, requestExternalTab } from '../host/external-links';
import { AppIcon } from '../desktop/AppIcon';

export function Terminal() {
  return (
    <div className="terminal-app">
      <div className="terminal-screen"><p className="terminal-welcome">MyNotes Terminal</p><p className="terminal-muted">A quiet place for future commands.</p><p className="terminal-notice">This is a simulated console. Commands are not available yet.<br />Nothing here runs on your computer.</p><div className="terminal-prompt"><span className="terminal-user">qisheng@mynotes</span><span className="terminal-path">~</span><span>%</span><span className="terminal-caret" aria-hidden="true" /></div></div>
      <footer className="terminal-statusbar"><span>Simulated session</span><span>zsh<span className="status-separator">·</span>80 x 24</span></footer>
    </div>
  );
}

export function Safari() {
  const [address, setAddress] = useState('');
  const [destination, setDestination] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="safari-app">
      <div className="safari-toolbar"><span className="safari-chrome-icons" aria-hidden="true"><PanelLeft /><ArrowLeft className="disabled-icon" /><ArrowRight className="disabled-icon" /></span><form noValidate className="address-bar" onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        try {
          const url = browserAddress(address);
          setAddress(url);
          setDestination(url);
          requestExternalTab(url);
        } catch (cause) {
          setError(errorMessage(cause));
        }
      }}><LockKeyhole aria-hidden="true" /><input aria-label="Website address" autoComplete="url" inputMode="url" spellCheck={false} value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Search is not enabled · Enter a website address" /><button aria-label="Go to website" title="Open in a real browser tab" type="submit"><ArrowUpRight /></button></form><Globe2 className="safari-toolbar-globe" aria-hidden="true" /></div>
      <div className="safari-tabbar"><span><AppIcon app="safari" />Start Page</span></div>
      <main className="safari-startpage"><div className="safari-start-content"><AppIcon app="safari" className="startpage-compass" /><span className="eyebrow">A WINDOW TO THE WEB</span><h2>A world out there.<br />Your thoughts, right here.</h2><p>Enter an address above to open a real browser tab.<br />This little Safari is a shell, not an embedded browser.</p>{error && <div className="inline-error" role="alert">{error}</div>}{destination && <div className="safari-destination" role="status"><span>A new tab was requested. If it did not open:</span><a href={destination} target="_blank" rel="noopener noreferrer">Open {new URL(destination).hostname}<ArrowUpRight /></a></div>}<span className="safari-privacy"><ShieldCheck />Your MyNotes workspace stays on this browser.</span></div></main>
    </div>
  );
}
