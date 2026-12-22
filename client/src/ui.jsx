import { useEffect, useState } from 'react';
import { isMuted, setMuted } from './sound.js';
import { coverSources, groupsOf } from './topics.js';

/** 45 saniyelik çubuk: her saniye bir çentik söner. */
export function Ticks({ lit, total = 45, className = '' }) {
  return (
    <div className={`flex gap-px sm:gap-0.5 ${className}`} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => <span key={i} className={`h-full flex-1 bg-current transition-opacity ${i < lit ? '' : 'opacity-20'}`} />)}
    </div>
  );
}

export function Logo({ small = false }) {
  return (
    <span className={`wide inline-flex items-center gap-[0.18em] ${small ? 'text-2xl' : 'text-[clamp(2.5rem,12.4vw,4.4rem)] lg:text-[clamp(3.4rem,4.7vw,5rem)]'}`}>
      Meydan <span className="bg-me px-[0.14em] py-[0.09em] text-deep">45</span>
    </span>
  );
}

export function MuteButton() {
  const [m, setM] = useState(isMuted());
  return (
    <button type="button" onClick={() => { setMuted(!m); setM(!m); }} aria-pressed={m}
      className="min-h-11 rounded-md px-3 text-sm font-semibold text-mute hover:text-ink">
      {m ? 'Ses kapalı' : 'Ses açık'}
    </button>
  );
}

export function ErrorLine({ children }) {
  return children ? <p role="alert" className="font-semibold text-bad">{children}</p> : null;
}

/** Konunun kapak fotoğrafı. Sitedeki kopya yoksa oyun sunucusundaki denenir. */
export function Cover({ topic, className, lazy }) {
  const list = coverSources(topic);
  const [i, setI] = useState(0);
  return i < list.length
    ? <img key={list[i]} src={list[i]} alt="" draggable="false" loading={lazy ? 'lazy' : undefined} className={className} onError={() => setI(i + 1)} />
    : null;
}

/** Fotoğraf duvarı: ışık kareden kareye gezer. */
export function Wall({ topics, count, className = '', speed = 1700 }) {
  const [lit, setLit] = useState(7 % count);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setLit((n) => (n + 1 + Math.floor(Math.random() * (count - 1))) % count), speed);
    return () => clearInterval(id);
  }, [count, speed]);
  const tiles = Array.from({ length: count }, (_, i) => topics[(i * 7) % topics.length]);
  return (
    <div className={`wall ${className}`} aria-hidden="true">
      {tiles.map((t, i) => (
        <div key={i} className="tile" data-lit={i === lit}>
          <Cover topic={t} />
          <span className="absolute inset-x-0 bottom-0 bg-me px-2 py-1 text-xs leading-tight font-bold text-deep sm:text-sm">{t.name}</span>
        </div>
      ))}
    </div>
  );
}

/** Konu kareleri; `random` verilirse ilk kare rastgele seçimdir. */
export function TopicGrid({ topics, selected, onPick, random = false, disabled, label }) {
  const groups = groupsOf(topics);
  const [group, setGroup] = useState(null);
  const shown = group ? topics.filter((t) => t.group === group) : topics;
  const cell = (on) => `group flex flex-col overflow-hidden rounded-md text-left disabled:opacity-55 ${on ? 'bg-me text-deep ring-4 ring-me' : 'bg-panel hover:bg-ink hover:text-deep'}`;
  return (
    <>
      <div className="scroller -mx-5 px-5 py-1" role="group" aria-label="Konuları süz">
        {[null, ...groups].map((g) => (
          <button key={g ?? '-'} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}
            className={`min-h-11 shrink-0 rounded-md px-4 font-semibold ${group === g ? 'bg-ink text-deep' : 'text-mute hover:text-ink'}`}>{g ?? 'Hepsi'}</button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6" role="group" aria-label={label}>
        {random && !group && (
          <button type="button" className={cell(selected === null)} aria-pressed={selected === null} disabled={disabled} onClick={() => onPick(null)}>
            <span className="wide flex aspect-[4/3] w-full items-center justify-center bg-deep text-5xl text-me" aria-hidden="true">?</span>
            <span className="flex min-h-11 items-center px-2 py-1.5 text-[0.8125rem] leading-tight font-bold [font-stretch:88%] sm:px-3 sm:text-base">Rastgele</span>
          </button>
        )}
        {shown.map((t) => (
          <button key={t.id} type="button" className={cell(selected === t.id)} aria-pressed={selected === undefined ? undefined : selected === t.id} disabled={disabled} onClick={() => onPick(t.id)}>
            <span className="tile block aspect-[4/3] w-full"><Cover topic={t} lazy /></span>
            <span className="flex min-h-11 items-center px-2 py-1.5 text-[0.8125rem] leading-tight font-bold hyphens-auto [font-stretch:88%] sm:px-3 sm:text-base">{t.name}</span>
          </button>
        ))}
      </div>
    </>
  );
}
