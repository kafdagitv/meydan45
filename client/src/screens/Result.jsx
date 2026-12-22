import { useEffect } from 'react';
import { photoUrl } from '../connection.js';
import { play } from '../sound.js';
import { ErrorLine, Lamps } from '../ui.jsx';

const secs = (ms) => (ms / 1000).toFixed(1).replace('.', ',');

export default function Result({ game }) {
  const { state } = game;
  const { winner, reason, photoId, answer } = state.result;
  const won = winner === state.you;
  const me = state.players[state.you];
  const rival = state.players[1 - state.you];
  const loser = state.players[1 - winner];
  useEffect(() => { play(won ? 'win' : 'lose'); }, [won]);

  const why = {
    time: won ? `${rival.name} oyuncusunun süresi bitti.` : 'Süren bitti.',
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

        {photoId && reason === 'time' && (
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
          <p role="status" className="min-h-7 font-medium">
            {rival.left ? 'Rakibin ayrıldı.' : !rival.connected ? 'Rakibin bağlantısı yok. Dönmezse ana menüden yeni maç açabilirsin.' : rival.rematch && !me.rematch ? 'Rakibin yeniden oynamak istiyor.' : me.rematch ? 'Rakibin onayı bekleniyor.' : ''}
          </p>
          <ErrorLine>{game.error}</ErrorLine>
          <button className={`btn w-full ${won ? 'bg-stage text-ink' : 'btn-me'}`} disabled={rival.left || me.rematch} onClick={() => game.request('room:rematch')}>Yeniden oyna</button>
          <button className={`btn w-full border-2 ${won ? 'border-stage/50' : 'border-edge'}`} onClick={game.leave}>Ana menüye dön</button>
        </div>
      </div>
    </main>
  );
}
