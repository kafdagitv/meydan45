import { useState } from 'react';
import { ErrorLine, Logo } from '../ui.jsx';

export default function Lobby({ game }) {
  const { state } = game;
  const me = state.players[state.you];
  const rival = state.players[1 - state.you];
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/?oda=${state.code}`;

  const share = async () => {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: 'Meydan 45', text: `Seni meydana çağırıyorum! Oda kodu: ${state.code}`, url: link }); } catch { /* vazgeçti */ }
      return;
    }
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { game.setError(`Bağlantı kopyalanamadı: ${link}`); }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-5 px-5 py-5 sm:gap-8">
      <div className="flex items-center justify-between">
        <Logo small />
        <button className="min-h-11 px-3 text-mute hover:text-ink" onClick={game.leave}>Odadan çık</button>
      </div>

      <section className="rounded-lg bg-panel p-4 text-center sm:p-6">
        <h1 className="text-mute">Oda kodu</h1>
        <p className="font-display text-7xl font-black tracking-[0.12em] pl-[0.12em]" data-testid="code">{state.code}</p>
        <button className="btn btn-line mt-4" onClick={share}>{copied ? 'Bağlantı kopyalandı' : 'Davet bağlantısını paylaş'}</button>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <Seat player={me} mine>
          {!me.rerolled && !me.ready && (
            <button className="mt-3 min-h-11 font-medium underline underline-offset-4" onClick={() => game.request('room:reroll')}>Alanı değiştir (1 hak)</button>
          )}
        </Seat>
        {rival ? <Seat player={rival} /> : (
          <div className="flex min-h-36 items-center justify-center rounded-lg border-2 border-dashed border-edge p-5 text-center text-lg text-mute">Rakibin katılması bekleniyor</div>
        )}
      </section>

      <ErrorLine>{game.error}</ErrorLine>
      <button className={`btn w-full ${me.ready ? 'btn-line' : 'btn-me'}`} disabled={!rival} onClick={() => game.request('room:ready', { ready: !me.ready })}>
        {!rival ? 'Rakip bekleniyor' : me.ready ? 'Hazırsın, rakip bekleniyor (vazgeç)' : 'Hazırım'}
      </button>
    </main>
  );
}

function Seat({ player, mine, children }) {
  return (
    <div className={`min-w-0 rounded-lg p-4 text-stage sm:p-5 ${mine ? 'bg-me' : 'bg-rival'}`}>
      <p className="font-semibold sm:flex sm:justify-between sm:gap-3">
        <span className="block truncate">{player.name}{mine && ' (sen)'}</span>
        <span className="block shrink-0 font-medium">{!player.connected ? 'Bağlantı yok' : player.ready ? 'Hazır' : 'Hazır değil'}</span>
      </p>
      <p className="mt-4 font-medium">{mine ? 'Senin alanın' : 'Rakibin alanı'}</p>
      <p className="font-display text-3xl font-black leading-none sm:text-4xl">{player.area}</p>
      {children}
    </div>
  );
}
