import { useEffect, useState } from 'react';
import { photoUrl } from '../connection.js';
import { play } from '../sound.js';
import { ErrorLine, Ticks } from '../ui.jsx';

const secs = (ms) => (ms / 1000).toFixed(1).replace('.', ',');

export default function Result({ game }) {
  const { state } = game;
  const { winner, reason, photoId, answer } = state.result;
  const won = winner === state.you;
  const me = state.players[state.you];
  const rival = state.players[1 - state.you];
  useEffect(() => { play(won ? 'win' : 'lose'); }, [won]);

  const why = {
    time: won ? `${rival.name} oyuncusunun süresi bitti.` : 'Süren bitti.',
    quit: won ? `${rival.name} oyundan ayrıldı.` : 'Oyundan ayrıldın.',
    left: won ? `${rival.name} geri dönmedi.` : 'Bağlantın zamanında geri gelmedi.',
  }[reason];

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden">
      {won && <Confetti />}
      <header className={`relative px-5 pt-10 pb-9 text-deep sm:pt-14 ${won ? 'bg-me' : 'bg-rival'}`}>
        <div className="mx-auto max-w-2xl">
          <h1 className="wide text-[clamp(2.9rem,13vw,6rem)]" data-testid="result">{won ? 'Kazandın' : 'Kaybettin'}</h1>
          <p className="mt-3 text-xl font-semibold">{why} Konu: {state.topic?.name}.</p>
        </div>
      </header>

      <div className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-5 py-6">
        <dl className="grid grid-cols-2 gap-2 sm:gap-3">
          {[me, rival].map((p, i) => (
            <div key={i} className={`min-w-0 rounded-md bg-deep p-4 ${i === 0 ? 'text-me' : 'text-rival'}`}>
              <dt className="truncate text-lg font-bold">{p.name}</dt>
              <dd className="mt-2 flex items-end gap-2"><span className="clock text-7xl sm:text-8xl">{p.correct}</span><span className="font-bold">doğru</span></dd>
              <dd className="mt-3 text-mute">{secs(p.timeMs)} sn kaldı</dd>
              <dd><Ticks lit={Math.ceil(p.timeMs / 1000)} className="mt-2 h-2" /></dd>
            </div>
          ))}
        </dl>

        {photoId && reason === 'time' && (
          <figure className="flex items-center gap-4">
            <img src={photoUrl(photoId)} alt="" className="max-h-32 max-w-[45%] rounded-md object-contain" />
            <figcaption className="min-w-0 text-mute">Son fotoğrafın cevabı<b className="mt-1 block text-2xl leading-tight font-extrabold text-ink [overflow-wrap:anywhere]">{answer}</b></figcaption>
          </figure>
        )}

        <div className="mt-auto space-y-4">
          <p role="status" className="min-h-7 font-semibold">
            {rival.left ? 'Rakibin ayrıldı.' : !rival.connected ? 'Rakibin bağlantısı yok. Dönmezse ana menüden yeni maç açabilirsin.' : rival.rematch && !me.rematch ? 'Rakibin yeniden oynamak istiyor.' : me.rematch ? 'Rakibin onayı bekleniyor.' : ''}
          </p>
          <ErrorLine>{game.error}</ErrorLine>
          <button className="btn btn-me w-full" disabled={rival.left || me.rematch} onClick={() => game.request('room:rematch')}>Yeniden oyna</button>
          <button className="btn btn-line w-full" onClick={game.leave}>Ana menüye dön</button>
        </div>
      </div>
    </main>
  );
}

/** Kazanınca duvarın kareleri bir kez dökülür. */
function Confetti() {
  const [bits] = useState(() => Array.from({ length: 36 }, (_, i) => ({
    left: `${Math.random() * 100}%`, width: 10 + Math.random() * 16, background: ['#ffcb1f', '#ff8abb', '#ffffff', '#3be08f'][i % 4],
    '--time': `${1.8 + Math.random() * 1.6}s`, '--wait': `${Math.random() * 0.9}s`, '--spin': `${Math.random() * 900 - 450}deg`,
  })));
  return <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden="true">{bits.map((b, i) => <span key={i} className="fall aspect-square" style={b} />)}</div>;
}
