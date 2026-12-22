import { useState } from 'react';
import { useTopics } from '../topics.js';
import { Cover, ErrorLine, Logo, TopicGrid } from '../ui.jsx';

export default function Lobby({ game }) {
  const { state } = game;
  const me = state.players[state.you];
  const rival = state.players[1 - state.you];
  const host = state.you === 0;
  const topics = useTopics();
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
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col px-5 pt-4">
      <div className="flex items-center justify-between">
        <Logo small />
        <button className="min-h-11 px-3 font-semibold text-mute hover:text-ink" onClick={game.leave}>Odadan çık</button>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="flex flex-col justify-between gap-4 rounded-md bg-deep p-4 sm:p-5">
          <h1 className="font-semibold text-mute">Oda kodu <span className="sr-only">{state.code}</span></h1>
          <p className="flex gap-1.5" data-testid="code" aria-hidden="true">
            {[...state.code].map((c, i) => <span key={i} className="wide flex aspect-[4/5] flex-1 items-center justify-center rounded-sm bg-ink text-[clamp(2rem,9vw,3.25rem)] text-deep">{c}</span>)}
          </p>
          <button className="btn btn-line w-full" onClick={share}>{copied ? 'Bağlantı kopyalandı' : 'Davet bağlantısını paylaş'}</button>
        </section>
        <section className="grid min-h-36 grid-cols-2 gap-2" aria-label="Oyuncular">
          <Seat player={me} mine />
          {rival ? <Seat player={rival} /> : (
            <div className="flex items-center justify-center rounded-md border-2 border-dashed border-edge p-4 text-center font-medium text-mute">Rakibin katılması bekleniyor</div>
          )}
        </section>
      </div>

      <section className="mt-8 flex-1">
        <div className="mb-4 flex items-center gap-4">
          {!host && state.topic && <span className="tile block size-20 shrink-0 rounded-md"><Cover key={state.topic.id} topic={state.topic} /></span>}
          <div>
            <h2 className="wide text-2xl sm:text-3xl">Konu: <span data-testid="topic">{state.topic?.name ?? 'Rastgele'}</span></h2>
            {!host && <p className="mt-1.5 text-mute">Konuyu odayı kuran seçiyor.</p>}
          </div>
        </div>
        {host && <TopicGrid topics={topics} random selected={state.topic?.id ?? null} label="Konu seç" onPick={(topicId) => game.request('room:topic', { topicId })} />}
      </section>

      <div className="sticky bottom-0 -mx-5 mt-6 bg-stage px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <ErrorLine>{game.error}</ErrorLine>
        <button className={`btn w-full ${me.ready ? 'btn-line' : 'btn-me'}`} disabled={!rival} onClick={() => game.request('room:ready', { ready: !me.ready })}>
          {!rival ? 'Rakip bekleniyor' : me.ready ? 'Hazırsın, rakip bekleniyor (vazgeç)' : 'Hazırım'}
        </button>
      </div>
    </main>
  );
}

function Seat({ player, mine }) {
  return (
    <div className={`flex min-w-0 flex-col justify-between gap-3 rounded-md p-4 text-deep ${mine ? 'bg-me' : 'bg-rival'}`}>
      <p className="font-semibold">{!player.connected ? 'Bağlantı yok' : player.ready ? 'Hazır' : 'Hazır değil'}</p>
      <p>
        <span className="wide block truncate py-1 text-2xl">{player.name}</span>
        {mine && <span className="font-medium">Sen</span>}
      </p>
    </div>
  );
}
