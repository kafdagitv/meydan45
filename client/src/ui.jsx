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

/** Konu düğmeleri. `selected` verilmezse seçili durum gösterilmez; `note` düğmenin yanına sayı yazar. */
export function TopicPicker({ topics, selected, max, onPick, note, disabled, anyLabel = 'Rastgele' }) {
  return (
    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Konu seç">
      {[{ id: null, name: anyLabel }, ...topics].map((t) => {
        const on = t.id ? Boolean(selected?.includes(t.id)) : selected?.length === 0;
        const full = t.id && !on && max && selected.length >= max;
        const extra = t.id && note?.(t.id);
        return (
          <button key={t.id ?? '-'} type="button" aria-pressed={selected === undefined ? undefined : on} disabled={disabled || Boolean(full)} onClick={() => onPick(t.id)}
            className={`min-h-11 rounded-md border-2 px-3 font-medium disabled:opacity-45 ${on ? 'border-me bg-me text-stage' : 'border-edge hover:border-mute'}`}>
            {t.name}{extra ? <b className="ml-2 text-me tabular-nums"><span className="sr-only">, rekorun </span>{extra}</b> : null}
          </button>
        );
      })}
    </div>
  );
}
