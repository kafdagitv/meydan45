import { useEffect, useRef, useState } from 'react';
import { photoUrl, useClock } from '../connection.js';
import { best } from '../record.js';
import { play } from '../sound.js';
import { ErrorLine, Lamps, MuteButton } from '../ui.jsx';
import { useViewport } from '../viewport.js';

export default function Match({ game }) {
  const { state } = game;
  const { times, phaseLeft } = useClock(state);
  if (state.phase === 'countdown' && !state.players.some((p) => p.correct || p.timeMs < state.totalMs)) {
    return state.mode === 'solo' ? <SoloIntro state={state} left={phaseLeft} /> : <Versus state={state} left={phaseLeft} />;
  }
  return <Board game={game} times={times} phaseLeft={phaseLeft} />;
}

function useSecondSound(ms, name, enabled) {
  const sec = Math.ceil((ms ?? 0) / 1000);
  useEffect(() => { if (enabled && sec > 0) play(name); }, [sec, name, enabled]);
  return sec;
}

function SoloIntro({ state, left }) {
  const sec = useSecondSound(left, 'count', left <= 3000);
  const record = best(state.topic?.id);
  return (
    <main className="fit flex flex-col items-center justify-center bg-me px-6 text-center text-stage">
      <p className="text-lg font-medium">Konu</p>
      <h1 className="font-display text-6xl font-black leading-[0.95] text-balance md:text-8xl">{state.topic?.name}</h1>
      <p className="mt-5 text-lg font-medium">{record ? `Rekorun ${record} doğru` : 'Bu konuda ilk denemen'}</p>
      <p className="font-display text-8xl font-black tabular-nums" aria-live="polite">{sec || 1}</p>
    </main>
  );
}

function Versus({ state, left }) {
  const sec = useSecondSound(left, 'count', left <= 3000);
  const me = state.players[state.you];
  const rival = state.players[1 - state.you];
  const name = 'flex flex-1 items-center justify-center px-6 text-center font-display text-5xl font-black text-stage break-all md:text-7xl';
  return (
    <main className="fit flex flex-col">
      <p className={`${name} bg-me`}>{me.name}</p>
      <section className="bg-stage px-6 py-8 text-center">
        <p className="text-lg text-mute">Konu</p>
        <h1 className="font-display text-6xl font-black leading-[0.95] text-balance md:text-8xl">{state.topic?.name}</h1>
        <p className="mt-5 text-lg text-mute">{state.turn === state.you ? 'İlk fotoğraf sana' : 'İlk fotoğraf rakibe'}</p>
        <p className="font-display text-6xl font-black tabular-nums" aria-live="polite">{sec || 1}</p>
      </section>
      <p className={`${name} bg-rival`}>{rival.name}</p>
    </main>
  );
}

function Board({ game, times, phaseLeft }) {
  const { state, fx } = game;
  const { you, turn, phase } = state;
  const solo = state.mode === 'solo';
  const height = useViewport();
  const compact = height < 560;
  const myTurn = turn === you && phase === 'playing';
  const [text, setText] = useState('');
  const [misses, setMisses] = useState([]);
  const [notice, setNotice] = useState(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const input = useRef(null);
  const low = phase === 'playing' && times[turn] <= 10_000;
  useSecondSound(times[turn], 'tick', low);

  useEffect(() => { setText(''); setMisses([]); }, [state.question?.id]);
  useEffect(() => { if (myTurn) { play('turn'); input.current?.focus({ preventScroll: true }); } }, [myTurn]);
  useEffect(() => {
    if (!fx) return;
    if (fx.type === 'wrong') setMisses((m) => [...m, fx.text].slice(-3));
    // Pas yazısı 2 saniye durur; bu arada cevap verilirse hemen kalkar.
    setNotice(fx.type === 'pass' ? { text: `${fx.by === you ? 'Pas geçtin' : 'Rakip pas geçti'}. Cevap: ${fx.answer}` } : null);
  }, [fx, you]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 2000);
    return () => clearTimeout(id);
  }, [notice]);

  const submit = (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!myTurn || !value) return;
    game.request('game:answer', { questionId: state.question.id, text: value });
    setText('');
    input.current?.focus();
  };
  const pass = () => {
    game.request('game:pass', { questionId: state.question.id });
    input.current?.focus();
  };
  const resign = () => {
    if (confirmResign) return game.request('game:resign');
    setConfirmResign(true); // yanlışlıkla dokunulursa oyun bitmesin
    setTimeout(() => setConfirmResign(false), 4000);
  };
  const keepKeyboard = (e) => e.preventDefault(); // düğmeye basınca mobil klavye kapanmasın

  const active = state.players[turn];
  const right = phase === 'reveal';
  const wrongNow = fx?.type === 'wrong' && misses.length > 0;

  const flag = !solo && (
    <button type="button" className={`btn shrink-0 ${confirmResign ? 'bg-bad text-stage !px-3' : `btn-line !border-mute/60 ${compact ? '!px-2' : '!px-3'}`}`} disabled={phase === 'paused'}
      aria-label={confirmResign ? 'Pes etmeyi onayla' : 'Pes et'} onPointerDown={keepKeyboard} onClick={resign}>
      {confirmResign ? 'Pes et?' : (
        <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true"><path d="M5 3v18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><path d="M6.500 4c3-1.500 5.500 1.500 8.500.6 1.500-.4 3-.9 4.500-.6v9.500c-1.500-.3-3 .2-4.500.6-3 .9-5.500-2.100-8.500-.6z" fill="#fff" /></svg>
      )}
    </button>
  );

  return (
    <main className="fit flex flex-col overflow-hidden pt-[env(safe-area-inset-top)]">
      <div className={`mx-auto grid w-full max-w-5xl gap-2 p-2 sm:gap-4 sm:p-4 ${solo ? '' : 'grid-cols-2'}`}>
        {(solo ? [you] : [you, 1 - you]).map((i) => (
          <Player key={i} player={state.players[i]} mine={i === you} ms={times[i]} active={i === turn && phase !== 'paused'} running={i === turn && phase === 'playing'} compact={compact} />
        ))}
      </div>

      <section className="relative mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col items-center justify-center px-2 text-center sm:px-4">
        {phase === 'paused' && <Paused state={state} left={phaseLeft} />}
        {phase === 'countdown' && (
          <>
            <p className="text-lg text-mute">Oyun devam ediyor</p>
            <p className="font-display text-8xl font-black">{Math.ceil(phaseLeft / 1000) || 1}</p>
          </>
        )}
        {state.question && (
          <>
            <h1 className={`shrink-0 font-semibold ${compact ? 'pb-1 text-base' : 'pb-2 text-lg sm:text-2xl'} ${turn === you ? 'text-me' : 'text-rival'}`}>
              {turn === you ? state.topic.prompt : `${active.name} cevaplıyor`}
            </h1>
            <div className="relative min-h-0 w-full flex-1">
              <Photo key={state.question.id} id={state.question.id} right={right} />
              <div className="absolute inset-x-0 bottom-2 flex justify-center px-2 text-xl font-semibold sm:text-2xl" aria-live="polite">
                {right ? (
                  <span className="rise rounded-md bg-ok px-4 py-1.5 text-stage" data-testid="correct">Doğru: {state.answer}</span>
                ) : wrongNow ? (
                  <span key={fx.key} className="shake flex flex-wrap justify-center gap-x-3 rounded-md bg-stage/90 px-4 py-1.5 text-bad" data-testid="wrong">
                    {misses.map((m, i) => <s key={i} className={i < misses.length - 1 ? 'opacity-60' : ''}>{m}</s>)}
                  </span>
                ) : notice ? <span className="rounded-md bg-stage/90 px-4 py-1.5 text-lg" data-testid="notice">{notice.text}</span> : null}
              </div>
            </div>
            {!compact && <p className="h-6 max-w-full shrink-0 truncate pt-1 text-xs text-mute">{state.question.credit && `Foto: ${state.question.credit}`}</p>}
          </>
        )}
      </section>

      <form onSubmit={submit} className={`transition-colors ${right ? 'bg-ok/25' : wrongNow && turn === you ? 'bg-bad/20' : 'bg-panel'}`}>
        <div className="mx-auto max-w-3xl p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <ErrorLine>{game.error}</ErrorLine>
          <div className="flex gap-2">
            {compact && (
              <button type="button" className="btn btn-line shrink-0 !border-mute/60 !px-2 text-base" disabled={!myTurn || state.players[you].passes < 1} onPointerDown={keepKeyboard} onClick={pass}>
                Pas ({state.players[you].passes})
              </button>
            )}
            {compact && flag}
            <input ref={input} value={text} maxLength={60} onChange={(e) => setText(e.target.value)} aria-label="Cevabın"
              className={`field min-w-0 flex-1 ${compact ? '!px-3' : ''} ${myTurn ? '!border-me' : ''}`} placeholder={myTurn ? 'Cevabını yaz' : phase === 'playing' && !solo ? 'Rakip cevaplıyor' : ''}
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" enterKeyHint="send" inputMode={state.topic.numeric ? 'numeric' : 'text'} />
            <button className={`btn btn-me shrink-0 ${compact ? (solo ? '!px-4' : '!px-3') : ''}`} disabled={!myTurn || !text.trim()} onPointerDown={keepKeyboard} aria-label="Cevapla">
              {compact && !solo ? <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true"><path d="M4 12h15M13 5.500 19.500 12 13 18.500" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg> : 'Cevapla'}
            </button>
          </div>
          {!compact && <div className="mt-2 flex items-center justify-between gap-2">
            <button type="button" className="btn btn-line flex-1 whitespace-nowrap !border-mute/60 !px-2" aria-label={`Pas geç (${state.players[you].passes} hak)`} disabled={!myTurn || state.players[you].passes < 1} onPointerDown={keepKeyboard} onClick={pass}>
              {solo ? `Pas geç (${state.players[you].passes} hak)` : `Pas (${state.players[you].passes})`}
            </button>
            {flag}
            <MuteButton />
            {confirmLeave
              ? <button type="button" className="min-h-11 rounded-md px-3 text-sm font-semibold text-bad" onClick={() => game.leave(solo ? 'solo' : null)}>{solo ? 'Antrenmanı bitir' : 'Çık ve kaybet'}</button>
              : <button type="button" className="min-h-11 rounded-md px-3 text-sm font-medium text-mute hover:text-ink" onClick={() => { setConfirmLeave(true); setTimeout(() => setConfirmLeave(false), 4000); }}>Oyundan çık</button>}
          </div>}
        </div>
      </form>
    </main>
  );
}

function Photo({ id, right }) {
  const [status, setStatus] = useState('loading');
  return (
    <>
      <img src={photoUrl(id)} alt="Bilmen gereken fotoğraf" data-testid="photo" data-id={id} draggable="false"
        onLoad={() => setStatus('ok')} onError={() => setStatus('error')}
        className={`absolute inset-0 m-auto max-h-full max-w-full rounded-lg select-none ${status === 'ok' ? '' : 'opacity-0'} ${right ? 'ring-4 ring-ok' : ''}`} />
      {status === 'loading' && <p className="absolute inset-0 flex items-center justify-center text-mute">Fotoğraf yükleniyor…</p>}
      {status === 'error' && <p className="absolute inset-0 flex items-center justify-center text-mute">Fotoğraf yüklenemedi. Pas geçebilirsin.</p>}
    </>
  );
}

function Player({ player, mine, ms, active, running, compact }) {
  const low = ms <= 10_000;
  const secs = low ? (Math.floor(ms / 100) / 10).toFixed(1).replace('.', ',') : String(Math.ceil(ms / 1000));
  const skin = active ? (low && running ? 'bg-bad text-stage alarm' : mine ? 'bg-me text-stage' : 'bg-rival text-stage') : `bg-panel ${low ? 'text-bad' : mine ? 'text-me' : 'text-rival'}`;
  return (
    <article className={`min-w-0 rounded-lg transition-colors ${compact ? 'px-3 py-2' : 'p-3 sm:px-5 sm:py-4'} ${skin}`} data-testid={mine ? 'me' : 'rival'} data-active={active}>
      <div className="flex items-baseline justify-between gap-2 font-semibold">
        <span className="truncate">{player.name}</span>
        <span className="shrink-0 text-sm">{player.connected ? `${player.passes} pas` : 'Koptu'}</span>
      </div>
      <div className="flex items-end justify-between gap-2">
        <p className={`font-display font-black leading-none tabular-nums ${compact ? 'text-4xl' : 'text-6xl sm:text-7xl'}`} data-testid="clock">{secs}</p>
        <p className={`font-medium leading-tight ${compact ? 'pb-1 text-sm' : 'pb-1 sm:text-lg'}`}>{player.correct} doğru</p>
      </div>
      {!compact && <Lamps lit={Math.ceil(ms / 1000)} className="mt-2 max-w-72" />}
    </article>
  );
}

function Paused({ state, left }) {
  const away = state.players[1 - state.you] ?? { connected: true };
  return (
    <div role="status">
      <p className="font-display text-5xl font-black">Oyun durdu</p>
      <p className="mt-2 text-lg text-mute">
        {away.connected ? 'Bağlantın yenileniyor.' : `${away.name} bağlantısını kaybetti. ${Math.ceil(left / 1000)} saniye içinde dönmezse sen kazanırsın.`}
      </p>
    </div>
  );
}
