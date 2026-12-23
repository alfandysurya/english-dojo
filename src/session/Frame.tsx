// The full-screen frame of lessons, reviews, games and placement: a way out, how far you are, and a dock at the bottom.
import { useEffect, type ReactNode } from 'react';
import { ScrollRestoration } from 'react-router-dom';
import { Button, Icon, IconButton, Meter } from '../ui';

/** Keeps the dock above the phone's keyboard, which covers the page on an iPhone. */
function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => document.documentElement.style.setProperty('--ed-keyboard', `${Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))}px`);
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); document.documentElement.style.removeProperty('--ed-keyboard'); };
  }, []);
}

export interface FrameProps { onLeave?: () => void; leaveLabel?: string; at?: number; total?: number; children: ReactNode; dock?: ReactNode }
export function Frame({ onLeave, leaveLabel = 'Leave', at = 0, total, children, dock }: FrameProps) {
  useKeyboardInset();
  return (
    <div className="ed-session">
      <main id="main" tabIndex={-1}>
        {onLeave && (
          <header className="ed-top">
            <IconButton icon="close" label={leaveLabel} className="ed-round" onClick={onLeave} />
            {total !== undefined && <><div className="ed-top-meter"><Meter value={at} max={Math.max(1, total)} label="Progress" /></div><span className="ed-count"><b>{at}</b> / {total}</span></>}
          </header>
        )}
        {children}
      </main>
      {dock}
      <ScrollRestoration />
    </div>
  );
}

export const Dock = ({ children }: { children: ReactNode }) => <div className="ed-dock">{children}</div>;

/** The result of an answer, with the button that goes on. Nothing moves on by itself. */
export function Sheet({ right, title, end, children, onContinue, label = 'Continue' }: { right: boolean; title?: string; end?: ReactNode; children?: ReactNode; onContinue: () => void; label?: string }) {
  return (
    <div className="ed-dock ed-sheet">
      <div className="ed-sheet-head" role="status">
        <i data-tone={right ? 'success' : 'danger'}><Icon name={right ? 'check' : 'close'} strokeWidth={2.4} /></i>
        <b>{title ?? (right ? 'Right' : 'Not quite')}</b>
        {end && <span data-tone={right ? 'success' : 'danger'}>{end}</span>}
      </div>
      {children}
      {/* Focus moves here, so Enter goes on. */}
      <Button size="lg" block autoFocus onClick={onContinue} onKeyDown={(e) => { if (e.repeat) e.preventDefault(); }}>{label}</Button>
    </div>
  );
}
