import { useEffect, useRef, useState } from 'react';
import { photoUrl, useClock } from '../connection.js';
import { play } from '../sound.js';
import { Cover, ErrorLine, MuteButton, Ticks } from '../ui.jsx';
import { useViewport } from '../viewport.js';

export default function Match({ game }) {
  const { state } = game;
  const { times, phaseLeft } = useClock(state);
  if (state.phase === 'countdown' && !state.players.some((p) => p.correct || p.timeMs < state.totalMs)) {
    return <Versus state={state} left={phaseLeft} />;
  }
  return <Board game={game} times={times} phaseLeft={phaseLeft} />;
}

function useSecondSound(ms, name, enabled) {
  const sec = Math.ceil((ms ?? 0) / 1000);
  useEffect(() => { if (enabled && sec > 0) play(name); }, [sec, name, enabled]);
  return sec;
}

function Versus({ state, left }) {
  const sec = useSecondSound(left, 'count', left <= 3000);
  const me = state.players[state.you];
  const rival = state.players[1 - state.you];
  const name = 'wide flex min-h-0 flex-1 items-center justify-center px-6 text-center text-[clamp(2.2rem,9vw,5.5rem)] text-deep [overflow-wrap:anywhere]';
  return (
    <main className="fit flex flex-col overflow-hidden">
      <p className={`${name} from-left bg-me pb-6`}>{me.name}</p>
      <section className="slant relative z-10 shrink-0 bg-deep px-4 py-14">
        <div className="mx-auto flex max-w-3xl items-center justify-center gap-4 sm:gap-8">
          {state.topic && <span className="tile block size-20 shrink-0 rounded-md sm:size-44 [@media(max-height:430px)]:size-20"><Cover topic={state.topic} /></span>}
          <div className="min-w-0">
            <h1 className="wide text-[clamp(1.2rem,5.6vw,3.75rem)] text-balance">{state.topic?.name}</h1>
            <p className="mt-2 font-medium text-mute sm:mt-3 sm:text-lg">{state.turn === state.you ? 'İlk fotoğraf sana' : 'İlk fotoğraf rakibe'}</p>
          </div>
          <p className="clock w-[0.7em] shrink-0 text-center text-7xl sm:text-9xl" aria-live="polite">{sec || 1}</p>
        </div>
      </section>
      <p className={`${name} from-right bg-rival pt-6`}>{rival.name}</p>
    </main>
  );
}

function Board({ game, times, phaseLeft }) {
  const { state, fx } = game;
  const { you, turn, phase } = state;
  const height = useViewport();
  const compact = height < 560;
  const myTurn = turn === you && phase === 'playing';
  const [text, setText] = useState('');
  const [misses, setMisses] = useState([]);
  const [notice, setNotice] = useState(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const input = useRef(null);
  const low = phase === 'playing' && times[turn] <= 10_000;
  useSecondSound(times[turn], 'tick', low);

  useEffect(() => { setText(''); setMisses([]); }, [state.question?.id]);
  useEffect(() => { if (myTurn) { play('turn'); input.current?.focus({ preventScroll: true }); } }, [myTurn]);
  useEffect(() => {
    if (!fx) return;
    if (fx.type === 'wrong') setMisses((m) => [...m, fx.text].slice(-3));
    if (fx.type === 'pass') {
      setNotice(`${fx.by === you ? 'Pas geçtin' : 'Rakip pas geçti'}. Cevap: ${fx.answer}`);
      const id = setTimeout(() => setNotice(null), 3500);
      return () => clearTimeout(id);
    }
  }, [fx, you]);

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
  const keepKeyboard = (e) => e.preventDefault(); // düğmeye basınca mobil klavye kapanmasın

  const active = state.players[turn];
  const right = phase === 'reveal';
  const wrongNow = fx?.type === 'wrong' && misses.length > 0;

  return (
    <main className="fit flex flex-col overflow-hidden bg-deep pt-[env(safe-area-inset-top)]">
      <div className="grid shrink-0 grid-cols-2">
        {[you, 1 - you].map((i) => (
          <Player key={i} player={state.players[i]} mine={i === you} ms={times[i]} active={i === turn && phase !== 'paused'} running={i === turn && phase === 'playing'} compact={compact} />
        ))}
      </div>

      <section className="relative mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col items-center justify-center px-3 pt-2 text-center sm:px-4 sm:pt-4">
        {phase === 'paused' && <Paused state={state} left={phaseLeft} />}
        {phase === 'countdown' && (
          <>
            <p className="text-lg text-mute">Oyun devam ediyor</p>
            <p className="clock text-9xl">{Math.ceil(phaseLeft / 1000) || 1}</p>
          </>
        )}
        {state.question && (
          <>
            <h1 className={`shrink-0 font-extrabold ${compact ? 'pb-1 text-base' : 'pb-2 text-xl sm:pb-3 sm:text-3xl'} ${turn === you ? 'text-me' : 'text-rival'}`}>
              {turn === you ? state.topic.prompt : `${active.name} cevaplıyor`}
            </h1>
            <div className="relative min-h-0 w-full flex-1">
              <Photo key={state.question.id} id={state.question.id} right={right} mine={turn === you} />
              <div className="absolute inset-x-0 bottom-3 flex justify-center px-2 text-xl font-extrabold sm:text-3xl" aria-live="polite">
                {right ? (
                  <span className="stamp bg-ok px-4 py-2 text-deep" data-testid="correct">{state.answer}</span>
                ) : wrongNow ? (
                  <span key={fx.key} className="shake flex flex-wrap justify-center gap-x-3 bg-deep px-4 py-2 text-bad" data-testid="wrong">
                    {misses.map((m, i) => <s key={i} className={i < misses.length - 1 ? 'opacity-60' : ''}>{m}</s>)}
                  </span>
                ) : notice ? <span className="bg-ink px-4 py-2 text-lg text-deep">{notice}</span> : null}
              </div>
            </div>
            {!compact && <p className="h-6 max-w-full shrink-0 truncate pt-1 text-xs text-mute">{state.question.credit && `Foto: ${state.question.credit}`}</p>}
          </>
        )}
      </section>

      <form onSubmit={submit} className={`transition-colors ${right ? 'bg-[#0f6f6b]' : wrongNow && turn === you ? 'bg-[#7a1d4a]' : 'bg-stage'}`}>
        <div className="mx-auto max-w-3xl p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <ErrorLine>{game.error}</ErrorLine>
          <div className="flex gap-2">
            {compact && (
              <button type="button" className="btn btn-line shrink-0 !px-3" disabled={!myTurn || state.players[you].passes < 1} onPointerDown={keepKeyboard} onClick={pass}>
                Pas ({state.players[you].passes})
              </button>
            )}
            <input ref={input} value={text} maxLength={60} onChange={(e) => setText(e.target.value)} aria-label="Cevabın"
              data-idle={!myTurn} className="field min-w-0 flex-1" placeholder={myTurn ? 'Cevabını yaz' : phase === 'playing' ? 'Rakip cevaplıyor' : ''}
              autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" enterKeyHint="send" />
            <button className={`btn btn-me shrink-0 ${compact ? '!px-4' : ''}`} disabled={!myTurn || !text.trim()} onPointerDown={keepKeyboard}>Cevapla</button>
          </div>
          {!compact && <div className="mt-3.5 flex items-center justify-between gap-2">
            <button type="button" className="btn btn-line flex-1 whitespace-nowrap" disabled={!myTurn || state.players[you].passes < 1} onPointerDown={keepKeyboard} onClick={pass}>
              Pas geç ({state.players[you].passes})
            </button>
            <MuteButton />
            {confirmLeave
              ? <button type="button" className="min-h-11 rounded-md px-3 text-sm font-semibold text-bad" onClick={game.leave}>Çık ve kaybet</button>
              : <button type="button" className="min-h-11 rounded-md px-3 text-sm font-medium text-mute hover:text-ink" onClick={() => { setConfirmLeave(true); setTimeout(() => setConfirmLeave(false), 4000); }}>Oyundan çık</button>}
          </div>}
        </div>
      </form>
    </main>
  );
}

function Photo({ id, right, mine }) {
  const [status, setStatus] = useState('loading');
  return (
    <>
      <img src={photoUrl(id)} alt="Bilmen gereken fotoğraf" data-testid="photo" data-id={id} draggable="false"
        onLoad={() => setStatus('ok')} onError={() => setStatus('error')}
        className={`absolute inset-0 m-auto max-h-full max-w-full border-4 select-none ${status === 'ok' ? '' : 'opacity-0'} ${right ? 'border-ok' : mine ? 'border-me' : 'border-rival'}`} />
      {status === 'loading' && <p className="absolute inset-0 flex items-center justify-center text-mute">Fotoğraf yükleniyor…</p>}
      {status === 'error' && <p className="absolute inset-0 flex items-center justify-center text-mute">Fotoğraf yüklenemedi. Pas geçebilirsin.</p>}
    </>
  );
}

function Player({ player, mine, ms, active, running, compact }) {
  const low = ms <= 10_000;
  const secs = low ? (Math.floor(ms / 100) / 10).toFixed(1).replace('.', ',') : String(Math.ceil(ms / 1000));
  const skin = active ? (low && running ? 'bg-bad text-deep alarm' : mine ? 'bg-me text-deep' : 'bg-rival text-deep') : `bg-panel ${mine ? 'text-me' : 'text-rival'}`;
  return (
    <article className={`flex min-w-0 flex-col transition-colors ${compact ? 'px-3 py-1.5' : 'gap-2 p-3 sm:gap-3 sm:px-5 sm:py-4'} ${skin}`} data-testid={mine ? 'me' : 'rival'} data-active={active}>
      <div className="flex items-baseline justify-between gap-2 font-bold sm:text-xl">
        <span className="truncate">{player.name}</span>
        <span className="shrink-0 text-sm sm:text-base">{player.connected ? `${player.passes} pas` : 'Koptu'}</span>
      </div>
      <div className="flex items-end justify-between gap-2">
        <p className={`clock ${compact ? 'text-4xl' : 'text-6xl sm:text-8xl'}`} data-testid="clock">{secs}</p>
        <p className={`whitespace-nowrap leading-none font-bold ${compact ? 'text-sm' : 'sm:text-xl'}`}>{player.correct} doğru</p>
      </div>
      {!compact && <Ticks lit={Math.ceil(ms / 1000)} className="h-2.5 sm:h-3.5" />}
    </article>
  );
}

function Paused({ state, left }) {
  const away = state.players[1 - state.you];
  return (
    <div role="status">
      <p className="wide text-4xl sm:text-6xl">Oyun durdu</p>
      <p className="mt-2 text-lg text-mute">
        {away.connected ? 'Bağlantın yenileniyor.' : `${away.name} bağlantısını kaybetti. ${Math.ceil(left / 1000)} saniye içinde dönmezse sen kazanırsın.`}
      </p>
    </div>
  );
}
