const num = (key, fallback) => Number(process.env[key] ?? fallback);

export const config = {
  port: num('PORT', 3001),
  databaseUrl: process.env.DATABASE_URL || '',
  // Virgülle ayrılmış izinli adresler; boşsa her adresten bağlantı kabul edilir.
  clientOrigins: (process.env.CLIENT_ORIGIN || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
  game: {
    timeMs: num('GAME_TIME_MS', 45_000),
    passCostMs: num('GAME_PASS_COST_MS', 3000), // pas sınırsızdır, her pas süreden düşer
    introMs: num('GAME_INTRO_MS', 6_000), // eşleşme ekranı
    revealMs: num('GAME_REVEAL_MS', 1_100), // doğru cevaptan sonra sıra geçişi
    resumeMs: num('GAME_RESUME_MS', 3_000), // geri dönüş sayacı
    awayMs: num('GAME_AWAY_MS', 60_000), // oyuncu başına toplam kopma süresi
    maxPauses: num('GAME_MAX_PAUSES', 3),
    restartAwayMs: num('GAME_RESTART_AWAY_MS', 120_000), // sunucu yeniden başlarsa
    lobbyTtlMs: num('LOBBY_TTL_MS', 15 * 60_000),
  },
};
