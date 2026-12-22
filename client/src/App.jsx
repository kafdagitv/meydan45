import { useEffect, useLayoutEffect } from 'react';
import { useGame } from './connection.js';
import Home from './screens/Home.jsx';
import Lobby from './screens/Lobby.jsx';
import Match from './screens/Match.jsx';
import Result from './screens/Result.jsx';
import { unlockAudio } from './sound.js';

export default function App() {
  const game = useGame();
  const { state, status } = game;

  useEffect(() => {
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    return () => { window.removeEventListener('pointerdown', unlockAudio); window.removeEventListener('keydown', unlockAudio); };
  }, []);
  // Davet bağlantısı kullanıldıktan sonra adresi temizle.
  useEffect(() => { if (state && location.search) history.replaceState(null, '', '/'); }, [state]);

  // Ekran değişince sayfa başından göster (ör. aşağıdaki bir konudan oda açılınca kod görünsün).
  const screen = !state ? 'home' : state.phase === 'lobby' || state.phase === 'over' ? state.phase : 'match';
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [screen]);

  if (status === 'replaced') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-5 px-5">
        <h1 className="wide text-4xl">Oyun başka bir pencerede açık</h1>
        <button className="btn btn-me" onClick={() => location.reload()}>Burada devam et</button>
      </main>
    );
  }
  return (
    <>
      {state && status !== 'online' && (
        <p role="status" className="fixed inset-x-0 top-0 z-10 bg-bad px-4 py-2 text-center font-bold text-deep">Bağlantın koptu, yeniden bağlanılıyor…</p>
      )}
      {!state ? <Home game={game} /> : state.phase === 'lobby' ? <Lobby game={game} /> : state.phase === 'over' ? <Result game={game} /> : <Match game={game} />}
    </>
  );
}
