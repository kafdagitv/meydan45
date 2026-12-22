import { useEffect, useRef, useState } from 'react';
import { SERVER } from '../connection.js';
import { useTopics } from '../topics.js';
import { ErrorLine, Logo, MuteButton, TopicGrid, Wall } from '../ui.jsx';

const saved = () => { try { return localStorage.getItem('m45:name') || ''; } catch { return ''; } };
const inviteCode = () => (new URLSearchParams(location.search).get('oda') || '').toUpperCase().slice(0, 5);

export default function Home({ game }) {
  const [name, setName] = useState(saved);
  const [mode, setMode] = useState(inviteCode() ? 'join' : null); // null | friend | join
  const [code, setCode] = useState(inviteCode);
  const [slow, setSlow] = useState(false);
  const nameRef = useRef(null);
  const online = game.status === 'online';
  const topics = useTopics(online);

  useEffect(() => {
    if (online) return setSlow(false);
    const id = setTimeout(() => setSlow(true), 2500);
    return () => clearTimeout(id);
  }, [online]);

  const go = (action) => () => {
    const n = name.trim();
    if (n.length < 2) {
      game.setError('Önce en az 2 harfli bir isim yaz.');
      nameRef.current?.focus();
      return;
    }
    try { localStorage.setItem('m45:name', n); } catch { /* depolama kapalı */ }
    action(n);
  };
  const create = (topicId) => go(async (n) => {
    const res = await game.request('room:create', { name: n });
    if (res.ok && topicId) game.request('room:topic', { topicId });
  })();
  const join = go((n) => game.request('room:join', { name: n, code }));
  const search = go((n) => game.search(n));

  if (game.searching) return <Searching game={game} topics={topics} />;

  return (
    <main className="overflow-x-clip">
      <div className="lg:grid lg:h-dvh lg:min-h-[42rem] lg:grid-cols-[minmax(28rem,1fr)_1.25fr]">
        <Wall topics={topics} count={20} className="h-[30dvh] min-h-40 grid-cols-5 grid-rows-[repeat(4,minmax(0,1fr))] max-lg:-mx-6 max-lg:h-[34dvh] max-sm:h-[27dvh] max-lg:[&>*:nth-child(n+11)]:hidden max-lg:grid-rows-2 lg:order-2 lg:h-auto lg:grid-cols-4 lg:grid-rows-[repeat(5,minmax(0,1fr))]" />

        <div className="mx-auto flex w-full max-w-lg flex-col justify-center px-5 pt-6 pb-10 sm:pt-9 lg:max-w-xl lg:px-12">
          <h1><Logo /></h1>
          <p className="mt-4 max-w-md text-lg leading-snug text-mute sm:text-xl">
            Aynı konu, sırayla gelen fotoğraflar. Gördüğünü bil, sırayı rakibe at. Süresi önce biten kaybeder.
          </p>

          <section className="mt-6 space-y-4" aria-label="Oyuna başla">
            <label className="block">
              <span className="mb-1.5 block font-semibold">Oyuncu adın</span>
              <input ref={nameRef} className="field" value={name} maxLength={16} autoComplete="nickname" placeholder="Örneğin Deniz"
                onChange={(e) => { setName(e.target.value); game.setError(''); }} />
            </label>

            {mode === null && (
              <>
                <button className="btn btn-me w-full" disabled={!online} onClick={() => setMode('friend')}>Arkadaşınla oyna</button>
                <button className="btn btn-line w-full" disabled={!online} onClick={search}>Rastgele rakip bul</button>
              </>
            )}
            {mode === 'friend' && (
              <>
                <button className="btn btn-me w-full" disabled={!online} onClick={() => create()}>Oda oluştur</button>
                <button className="btn btn-line w-full" onClick={() => setMode('join')}>Oda koduyla katıl</button>
                <button className="min-h-11 w-full font-semibold text-mute hover:text-ink" onClick={() => setMode(null)}>Geri</button>
              </>
            )}
            {mode === 'join' && (
              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); join(); }}>
                <label className="block">
                  <span className="mb-1.5 block font-semibold">Oda kodu</span>
                  <input className="field wide !text-3xl !tracking-[0.2em]" value={code} maxLength={5} autoCapitalize="characters"
                    autoComplete="off" autoCorrect="off" spellCheck="false"
                    onChange={(e) => { setCode(e.target.value.toLocaleUpperCase('en').replace(/[^A-Z0-9]/g, '')); game.setError(''); }} />
                </label>
                <button className="btn btn-me w-full" disabled={!online || code.length !== 5}>Odaya katıl</button>
                <button type="button" className="min-h-11 w-full font-semibold text-mute hover:text-ink" onClick={() => setMode(null)}>Geri</button>
              </form>
            )}
            <ErrorLine>{game.error}</ErrorLine>
            {!online && (
              <p role="status" className="text-mute">
                {slow ? 'Sunucu uyanıyor. Bir süredir kimse oynamadıysa bu bir dakikayı bulabilir, sayfayı kapatma.' : 'Bağlanılıyor…'}
              </p>
            )}
          </section>
        </div>
      </div>

      <section className="bg-deep px-5 py-12 sm:py-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="wide text-3xl sm:text-5xl">{topics.length} konu, {topics.reduce((n, t) => n + t.count, 0)} fotoğraf</h2>
          <p className="mt-3 mb-5 text-lg text-mute">Bir konuya dokun, o konuda oda açılsın.</p>
          <TopicGrid topics={topics} disabled={!online} label="Konu seçip oda aç" onPick={(id) => create(id)} />
        </div>
      </section>

      <section className="px-5 py-12 sm:py-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="wide text-3xl sm:text-5xl">Nasıl oynanır</h2>
          <dl className="mt-7 grid gap-x-10 gap-y-6 text-lg leading-snug sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Fotoğrafı bil', 'Ekrana gelen fotoğrafta ne gördüğünü yaz. Küçük yazım hataları sorun olmaz.'],
              ['Sırayı at', 'Doğru bilince saatin durur, sıra rakibe geçer. Yanlışın cezası yalnızca zamandır.'],
              ['45 saniyeni koru', 'Saatin sadece sıra sendeyken işler. Süresi önce biten kaybeder.'],
              ['2 kez pas geç', 'Takılınca yeni fotoğraf iste. Sıra sende kalır, saat durmaz.'],
            ].map(([t, d]) => <div key={t} className="border-t-4 border-me pt-3"><dt className="text-xl font-extrabold">{t}</dt><dd className="mt-1.5 text-mute">{d}</dd></div>)}
          </dl>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 text-mute">
            <a className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink" href={`${SERVER}/kaynaklar`}>Fotoğraf kaynakları ve lisanslar</a>
            <MuteButton />
          </div>
        </div>
      </section>
    </main>
  );
}

function Searching({ game, topics }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <main className="fit flex flex-col overflow-hidden">
      <Wall topics={topics} count={20} speed={450} className="min-h-0 flex-1 grid-cols-4 grid-rows-[repeat(5,minmax(0,1fr))] sm:grid-cols-5 sm:grid-rows-[repeat(4,minmax(0,1fr))]" />
      <div className="bg-stage px-5 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-lg">
          <h1 className="wide text-4xl sm:text-5xl" role="status">Rakip aranıyor</h1>
          <p className="mt-3 mb-5 text-lg text-mute">
            {sec < 20 ? 'Biri meydana çıktığı anda oyun başlar.' : 'Şu an bekleyen kimse yok. Beklemeye devam edebilir ya da oda açıp bir arkadaşını çağırabilirsin.'}
          </p>
          <button className="btn btn-line w-full" onClick={game.stopSearch}>Aramayı bırak</button>
        </div>
      </div>
    </main>
  );
}
