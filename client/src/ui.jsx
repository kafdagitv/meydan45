import { useState } from 'react';
import { isMuted, setMuted } from './sound.js';

/** 45 lambalık saniye panosu: her saniye bir lamba söner. */
export function Lamps({ lit, total = 45, className = '', ignite = false }) {
  return (
    <div className={`grid gap-[3px] ${ignite ? 'ignite' : ''} ${className}`} style={{ gridTemplateColumns: 'repeat(15, 1fr)' }} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="lamp" data-on={i < lit} style={ignite ? { animationDelay: `${i * 18}ms` } : undefined} />
      ))}
    </div>
  );
}

export function Logo({ small = false }) {
  return (
    <span className={`font-display font-black leading-[0.8] tracking-tight ${small ? 'text-3xl' : 'text-7xl sm:text-8xl'}`}>
      Meydan <span className="text-me">45</span>
    </span>
  );
}

export function MuteButton() {
  const [m, setM] = useState(isMuted());
  return (
    <button
      type="button"
      onClick={() => { setMuted(!m); setM(!m); }}
      className="rounded-md px-3 min-h-11 text-sm font-medium text-mute hover:text-ink"
      aria-pressed={m}
    >
      {m ? 'Ses kapalı' : 'Ses açık'}
    </button>
  );
}

export function ErrorLine({ children }) {
  return children ? <p role="alert" className="text-bad font-medium">{children}</p> : null;
}
