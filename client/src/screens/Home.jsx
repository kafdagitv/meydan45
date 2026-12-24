import { useEffect, useRef, useState } from 'react';
import { SERVER } from '../connection.js';
import { best } from '../record.js';
import { ErrorLine, Lamps, Logo, MuteButton, TopicPicker } from '../ui.jsx';

const saved = () => { try { return localStorage.getItem('m45:name') || ''; } catch { return ''; } };
const inviteCode = () => (new URLSearchParams(location.search).get('oda') || '').toUpperCase().slice(0, 5);

export default function Home({ game }) {
  const [name, setName] = useState(saved);
  const [mode, setMode] = useState(inviteCode() ? 'join' : game.homeMode.current); // null | friend | join | solo
  const [code, setCode] = useState(inviteCode);
  const [info, setInfo] = useState(null);
  const [slow, setSlow] = useState(false);
  const nameRef = useRef(null);
  const online = game.status === 'online';

  useEffect(() => {
    if (online) {
      setSlow(false);
      fetch(`${SERVER}/api/info`).then((r) => r.json()).then(setInfo).catch(() => {});
      return;
    }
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
  const create = go((n) => game.request('room:create', { name: n }));
  const join = go((n) => game.request('room:join', { name: n, code }));
  const search = go((n) => game.search(n));

  if (game.searching) return <Searching game={game} onSolo={() => { game.stopSearch(); setMode('solo'); }} />;
  if (mode === 'solo') return <Solo game={game} topics={info?.topics ?? []} name={name.trim()} slow={slow} onBack={() => { game.homeMode.current = null; game.setError(''); setMode(null); }} />;

  return (
    <main className="mx-auto max-w-5xl px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-16">
      <div className="flex justify-end"><MuteButton /></div>
      <div className="grid gap-10 pt-4 md:grid-cols-[1.1fr_1fr] md:items-center md:gap-16 md:pt-14">
        <header>
          <h1><Logo /></h1>
          <Lamps lit={45} ignite className="mt-6 max-w-sm text-me" />
          <p className="mt-6 max-w-sm text-xl leading-snug text-mute">
            Aynı konu, sırayla gelen fotoğraflar. Gördüğünü bil, sırayı rakibe at. Süresi önce biten kaybeder.
          </p>
        </header>

        <section className="space-y-4" aria-label="Oyuna başla">
          <label className="block">
            <span className="mb-1.5 block font-medium text-mute">Oyuncu adın</span>
            <input ref={nameRef} className="field" value={name} maxLength={16} autoComplete="nickname" placeholder="Örneğin Deniz"
              onChange={(e) => { setName(e.target.value); game.setError(''); }} />
          </label>

          {mode === null && (
            <>
              <button className="btn btn-me w-full" disabled={!online} onClick={() => setMode('friend')}>Arkadaşınla oyna</button>
              <button className="btn btn-line w-full" disabled={!online} onClick={search}>Rastgele rakip bul</button>
              <button className="btn btn-line w-full" onClick={() => { game.setError(''); setMode('solo'); }}>Tek başına antrenman</button>
            </>
          )}
          {mode === 'friend' && (
            <>
              <button className="btn btn-me w-full" disabled={!online} onClick={create}>Oda oluştur</button>
              <button className="btn btn-line w-full" onClick={() => setMode('join')}>Oda koduyla katıl</button>
              <button className="min-h-11 w-full text-mute hover:text-ink" onClick={() => setMode(null)}>Geri</button>
            </>
          )}
          {mode === 'join' && (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); join(); }}>
              <label className="block">
                <span className="mb-1.5 block font-medium text-mute">Oda kodu</span>
                <input className="field font-display !text-3xl font-bold tracking-[0.25em]" value={code} maxLength={5} autoCapitalize="characters"
                  autoComplete="off" autoCorrect="off" spellCheck="false"
                  onChange={(e) => { setCode(e.target.value.toLocaleUpperCase('en').replace(/[^A-Z0-9]/g, '')); game.setError(''); }} />
              </label>
              <button className="btn btn-me w-full" disabled={!online || code.length !== 5}>Odaya katıl</button>
              <button type="button" className="min-h-11 w-full text-mute hover:text-ink" onClick={() => setMode(null)}>Geri</button>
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

      <section className="mt-16 grid gap-10 border-t border-edge pt-10 md:grid-cols-2 md:gap-16">
        <div>
          <h2 className="font-display text-4xl font-extrabold">Nasıl oynanır</h2>
          <ul className="mt-4 space-y-3 text-lg leading-snug">
            <li><b className="text-me">Tek konu, iki rakip.</b> İkiniz de aynı konuda yarışırsınız. Arkadaş odasında 5 konuya kadar seçersiniz, her oyunda biri rastgele gelir.</li>
            <li><b className="text-me">Fotoğrafa bak, cevabı yaz.</b> Matematikte işlemin sonucunu, Edebiyatta eserin yazarını, İngilizcede gördüğünün İngilizcesini yaz.</li>
            <li><b className="text-me">45 saniyen var.</b> Saatin sıra sendeyken işler, doğru cevapta durur ve sıra rakibe geçer.</li>
            <li><b className="text-me">Yanlışın cezası zaman.</b> Doğruyu bulana kadar dilediğin kadar deneyebilirsin.</li>
            <li><b className="text-me">Pas sınırsız, bedeli 3 saniye.</b> Pas geçince sürenden 3 saniye düşer, yeni fotoğraf gelir ve sıra sende kalır.</li>
            <li><b className="text-me">Süresi biten kaybeder.</b> Küçük yazım hataları ve Türkçe karakterler sorun olmaz.</li>
          </ul>
        </div>
        {info && (
          <div>
            <h2 className="font-display text-4xl font-extrabold">{info.topics.length} konu, {info.photos} fotoğraf</h2>
            <ul className="mt-4 text-lg sm:columns-2 sm:gap-10">
              {info.topics.map((t) => <li key={t.id} className="flex break-inside-avoid justify-between gap-3 border-b border-edge py-2"><span>{t.name}</span><span className="text-mute tabular-nums">{t.count}</span></li>)}
            </ul>
          </div>
        )}
      </section>
      <p className="mt-10 text-mute"><a className="underline underline-offset-4 hover:text-ink" href={`${SERVER}/kaynaklar`}>Fotoğraf kaynakları ve lisanslar</a></p>
    </main>
  );
}

function Solo({ game, topics, name, slow, onBack }) {
  const online = game.status === 'online';
  const [busy, setBusy] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const start = async (topicId) => {
    setBusy(true);
    const res = await game.request('solo:start', { name, topicId });
    if (!res.ok) setBusy(false);
  };
  return (
    <main className="mx-auto max-w-2xl px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-16">
      <div className="flex items-center justify-between">
        <Logo small />
        <button className="min-h-11 px-3 text-mute hover:text-ink" onClick={onBack}>Geri</button>
      </div>
      <h1 className="mt-8 font-display text-5xl font-black leading-none">Antrenman</h1>
      <p className="mt-3 text-lg leading-snug text-mute">45 saniyede kaç fotoğraf bilebilirsin? Her pas 3 saniye götürür. Konuya dokununca oyun başlar.</p>
      <ErrorLine>{game.error}</ErrorLine>
      {topics.length > 0
        ? <TopicPicker topics={topics} onPick={start} note={best} disabled={!online || busy} />
        : <p role="status" className="mt-5 text-mute">{slow && !online ? 'Sunucu uyanıyor. Bu bir dakikayı bulabilir, sayfayı kapatma.' : 'Konular yükleniyor…'}</p>}
      {topics.some((t) => best(t.id)) && <p className="mt-4 text-mute">Sarı sayılar o konudaki rekorun.</p>}
    </main>
  );
}

function Searching({ game, onSolo }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5">
      <Lamps lit={(sec % 45) + 1} className="text-me" />
      <h1 className="font-display text-5xl font-black" role="status">Rakip aranıyor</h1>
      <p className="text-lg text-mute">
        {sec < 20 ? 'Biri meydana çıktığı anda oyun başlar.' : 'Şu an bekleyen kimse yok. Beklemeye devam edebilir ya da oda açıp bir arkadaşını çağırabilirsin.'}
      </p>
      <button className="btn btn-line" onClick={game.stopSearch}>Aramayı bırak</button>
      {sec >= 20 && <button className="btn btn-line" onClick={onSolo}>Tek başına antrenman yap</button>}
    </main>
  );
}
