import { useEffect, useState } from 'react';
import { SERVER } from '../connection.js';
import { ErrorLine, Logo } from '../ui.jsx';

export default function Lobby({ game }) {
  const { state } = game;
  const me = state.players[state.you];
  const rival = state.players[1 - state.you];
  const host = state.you === 0;
  const [topics, setTopics] = useState([]);
  useEffect(() => { fetch(`${SERVER}/api/info`).then((r) => r.json()).then((i) => setTopics(i.topics)).catch(() => {}); }, []);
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
        <Seat player={me} mine />
        {rival ? <Seat player={rival} /> : (
          <div className="flex min-h-20 items-center justify-center rounded-lg border-2 border-dashed border-edge p-5 text-center text-lg text-mute">Rakibin katılması bekleniyor</div>
        )}
      </section>

      <section>
        <h2 className="font-display text-3xl font-extrabold">Konu: <span className="text-me" data-testid="topic">{state.topic?.name ?? 'Rastgele'}</span></h2>
        {host ? (
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Konu seç">
            {[{ id: null, name: 'Rastgele' }, ...topics].map((t) => {
              const on = (state.topic?.id ?? null) === t.id;
              return (
                <button key={t.id ?? '-'} aria-pressed={on} onClick={() => game.request('room:topic', { topicId: t.id })}
                  className={`min-h-11 rounded-md border-2 px-3 font-medium ${on ? 'border-me bg-me text-stage' : 'border-edge hover:border-mute'}`}>{t.name}</button>
              );
            })}
          </div>
        ) : <p className="mt-1 text-mute">Konuyu odayı kuran seçiyor.</p>}
      </section>

      <div className="sticky bottom-0 -mx-5 mt-auto bg-stage px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <ErrorLine>{game.error}</ErrorLine>
        <button className={`btn w-full ${me.ready ? 'bg-stage' : ''} ${me.ready ? 'btn-line' : 'btn-me'}`} disabled={!rival} onClick={() => game.request('room:ready', { ready: !me.ready })}>
          {!rival ? 'Rakip bekleniyor' : me.ready ? 'Hazırsın, rakip bekleniyor (vazgeç)' : 'Hazırım'}
        </button>
      </div>
    </main>
  );
}

function Seat({ player, mine }) {
  return (
    <div className={`min-w-0 rounded-lg p-4 text-stage sm:p-5 ${mine ? 'bg-me' : 'bg-rival'}`}>
      <p className="font-semibold sm:flex sm:justify-between sm:gap-3">
        <span className="block truncate">{player.name}{mine && ' (sen)'}</span>
        <span className="block shrink-0 font-medium">{!player.connected ? 'Bağlantı yok' : player.ready ? 'Hazır' : 'Hazır değil'}</span>
      </p>
    </div>
  );
}
