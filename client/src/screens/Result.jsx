import { useEffect, useState } from 'react';
import { photoUrl } from '../connection.js';
import { best, saveBest } from '../record.js';
import { play } from '../sound.js';
import { ErrorLine, Lamps } from '../ui.jsx';

const secs = (ms) => (ms / 1000).toFixed(1).replace('.', ',');

export default function Result({ game }) {
  return game.state.mode === 'solo' ? <SoloResult game={game} /> : <MatchResult game={game} />;
}

function SoloResult({ game }) {
  const { state } = game;
  const { reason, photoId, answer } = state.result;
  const score = state.players[state.you].correct;
  const [old] = useState(() => best(state.topic?.id));
  const record = score > old;
  useEffect(() => { saveBest(state.topic?.id, score); play(record ? 'win' : 'lose'); }, [state.topic?.id, score, record]);
  return (
    <main className={`min-h-dvh px-5 pt-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] ${record ? 'bg-me text-stage' : 'bg-stage'}`}>
      <div className="mx-auto flex max-w-xl flex-col gap-7">
        <header>
          <h1 className="font-display text-7xl font-black leading-[0.85] sm:text-8xl" data-testid="result">{score} doğru</h1>
          <p className="mt-3 text-xl font-medium">
            {record ? (old ? `Yeni rekor! Önceki rekorun ${old} doğruydu.` : 'Bu konudaki ilk rekorun.') : old ? `Rekorun ${old} doğru.` : 'Bir daha dene.'} Konu: {state.topic?.name}.
          </p>
          {reason === 'left' && <p className="mt-2">Uzun süre bağlantı kurulamadığı için antrenman bitti.</p>}
        </header>
        <Lamps lit={Math.min(45, score)} className={record ? '' : 'text-me'} />
        {photoId && (
          <figure className="flex items-center gap-4">
            <img src={photoUrl(photoId)} alt="" className="h-28 max-w-[45%] rounded-md object-contain" />
            <figcaption className="min-w-0 text-lg leading-snug">Son fotoğraf<br /><b className="text-2xl [overflow-wrap:anywhere]">{answer}</b></figcaption>
          </figure>
        )}
        <div className="space-y-3">
          <ErrorLine>{game.error}</ErrorLine>
          <button className={`btn w-full ${record ? 'bg-stage text-ink' : 'btn-me'}`} onClick={() => game.request('room:rematch')}>Yeniden oyna</button>
          <button className={`btn w-full border-2 ${record ? 'border-stage/50' : 'border-edge'}`} onClick={() => game.leave('solo')}>Başka konu seç</button>
          <button className="min-h-11 w-full font-medium opacity-80" onClick={() => game.leave()}>Ana menüye dön</button>
        </div>
      </div>
    </main>
  );
}

function MatchResult({ game }) {
  const { state } = game;
  const { winner, reason, photoId, answer } = state.result;
  const won = winner === state.you;
  const me = state.players[state.you];
  const rival = state.players[1 - state.you];
  const loser = state.players[1 - winner];
  useEffect(() => { play(won ? 'win' : 'lose'); }, [won]);

  const why = {
    time: won ? `${rival.name} oyuncusunun süresi bitti.` : 'Süren bitti.',
    resign: won ? `${rival.name} pes etti.` : 'Pes ettin.',
    quit: won ? `${rival.name} oyundan ayrıldı.` : 'Oyundan ayrıldın.',
    left: won ? `${rival.name} geri dönmedi.` : 'Bağlantın zamanında geri gelmedi.',
  }[reason];

  return (
    <main className={`min-h-dvh px-5 py-10 ${won ? 'bg-me text-stage' : 'bg-stage'}`}>
      <div className="mx-auto flex max-w-xl flex-col gap-7">
        <header>
          <h1 className="font-display text-7xl font-black leading-[0.85] sm:text-8xl" data-testid="result">{won ? 'Kazandın' : 'Kaybettin'}</h1>
          <p className="mt-3 text-xl font-medium">{why} Konu: {state.topic?.name}.</p>
        </header>
        <Lamps lit={Math.ceil(state.players[winner].timeMs / 1000)} className={won ? '' : 'text-rival'} />

        {photoId && ['time', 'resign'].includes(reason) && (
          <figure className="flex items-center gap-4">
            <img src={photoUrl(photoId)} alt="" className="h-28 max-w-[45%] rounded-md object-contain" />
            <figcaption className="text-lg leading-snug">Son fotoğraf<br /><b className="text-2xl">{answer}</b></figcaption>
          </figure>
        )}

        <table className="w-full text-left text-lg">
          <thead><tr className="border-b-2 border-current/30"><th className="py-2 font-semibold">Oyuncu</th><th className="px-2 text-right font-semibold">Doğru</th><th className="text-right font-semibold">Kalan süre</th></tr></thead>
          <tbody>
            {[state.players[winner], loser].map((p, i) => (
              <tr key={i} className="border-b border-current/20 align-top">
                <td className="py-3 [overflow-wrap:anywhere]"><b>{p.name}</b> {i === 0 ? '(kazanan)' : '(kaybeden)'}</td>
                <td className="px-2 py-3 text-right tabular-nums">{p.correct}</td>
                <td className="py-3 text-right tabular-nums">{secs(p.timeMs)} sn</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="space-y-3">
          {state.topics?.length > 1 && <p>Seçili konular: {state.topics.map((t) => t.name).join(', ')}.</p>}
          <p role="status" className="min-h-7 font-medium">
            {rival.left ? 'Rakibin ayrıldı.' : !rival.connected ? 'Rakibin bağlantısı yok. Dönmezse ana menüden yeni maç açabilirsin.' : rival.rematch && !me.rematch ? 'Rakibin sıradaki oyuna hazır.' : me.rematch ? 'Rakibin onayı bekleniyor.' : ''}
          </p>
          <ErrorLine>{game.error}</ErrorLine>
          <button className={`btn w-full ${won ? 'bg-stage text-ink' : 'btn-me'}`} disabled={rival.left || me.rematch} onClick={() => game.request('room:rematch')}>{state.mode === 'friend' ? 'Sıradaki oyun' : 'Yeniden oyna'}</button>
          {state.mode === 'friend' && (
            <button className={`btn w-full border-2 ${won ? 'border-stage/50' : 'border-edge'}`} disabled={rival.left || !rival.connected} onClick={() => game.request('room:lobby')}>Konuları değiştir</button>
          )}
          <button className={`btn w-full border-2 ${won ? 'border-stage/50' : 'border-edge'}`} onClick={game.leave}>Ana menüye dön</button>
        </div>
      </div>
    </main>
  );
}
