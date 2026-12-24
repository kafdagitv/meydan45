import { isCorrect } from './answers.js';

/** Bir odada en çok kaç konu seçilebilir. */
export const MAX_TOPICS = 5;

/**
 * Bir maçın tüm kuralları. Süre yalnızca burada, sunucu saatine göre hesaplanır;
 * istemciden gelen hiçbir süre bilgisi kullanılmaz.
 *
 * Aşamalar: lobby → countdown → playing ⇄ reveal → over   (kopmada: paused → countdown)
 */
export class Room {
  constructor({ code, mode, bank, game, history, onChange, onFx, onOver }) {
    Object.assign(this, { code, mode, bank, game, history, onChange, onFx, onOver });
    this.players = [];
    this.phase = 'lobby';
    this.turn = 0;
    this.starter = null;
    this.topicPool = []; // seçilen konular; boşsa bütün konulardan rastgele
    this.playedPool = []; // seçilenlerden bu turda oynananlar
    this.topicId = null;
    this.pastTopics = [];
    this.upcoming = []; // sıradaki fotoğraflar; istemciler önceden yükler
    this.question = null;
    this.used = new Set();
    this.result = null;
    this.turnStartedAt = null;
    this.phaseEndsAt = null;
    this.refreshQuestion = false;
    this.timer = null;
    this.touchedAt = Date.now();
  }

  // ---- oyuncular ----
  addPlayer(token, name) {
    this.players.push({
      token,
      name,
      connected: true,
      ready: false,
      rematch: false,
      left: false,
      ...this.freshScore(),
    });
    this.changed();
  }

  freshScore() {
    return { timeMs: this.game.timeMs, passes: 0, correct: 0, awayMs: this.game.awayMs, pauses: 0, awaySince: null };
  }

  indexOf(token) {
    return this.players.findIndex((p) => p.token === token && !p.left);
  }

  get full() {
    return this.players.length === 2;
  }

  /** Tek başına antrenman: aynı kurallar, sıra hep aynı oyuncuda; kazanan yoktur. */
  get solo() {
    return this.mode === 'solo';
  }

  other(i) {
    return this.solo ? i : 1 - i;
  }

  get active() {
    return ['countdown', 'playing', 'reveal', 'paused'].includes(this.phase);
  }

  setReady(i, ready) {
    if (this.phase !== 'lobby') return;
    this.players[i].ready = ready;
    if (this.full && this.players.every((p) => p.ready && p.connected)) this.start();
    else this.changed();
  }

  /** İki oyuncu da ortak listeye konu ekler ya da çıkarır; null listeyi boşaltır. Liste değişince hazır onayları sıfırlanır. */
  toggleTopic(topicId) {
    if (this.phase !== 'lobby') return;
    if (topicId === null) this.topicPool = [];
    else if (this.topicPool.includes(topicId)) this.topicPool = this.topicPool.filter((t) => t !== topicId);
    else if (this.bank.topics.has(topicId) && this.topicPool.length < MAX_TOPICS) this.topicPool = [...this.topicPool, topicId];
    else return;
    this.players.forEach((p) => (p.ready = false));
    this.changed();
  }

  leave(i) {
    const p = this.players[i];
    if (this.phase === 'lobby') {
      this.players.splice(i, 1);
      this.players.forEach((x) => (x.ready = false));
    } else {
      p.left = true; // önce işaretle ki ayrılana artık durum gönderilmesin
      p.connected = false;
      if (this.active) this.finish(this.other(i), 'quit');
    }
    this.changed();
  }

  // ---- akış ----
  start() {
    this.starter = this.solo ? 0 : this.starter === null ? Math.round(Math.random()) : 1 - this.starter;
    this.turn = this.starter;
    this.result = null;
    this.question = null;
    this.topicId = this.pickFromPool() ?? this.bank.randomTopic([...this.pastTopics, ...this.recentTopics()]);
    this.pastTopics = [...this.pastTopics, this.topicId].slice(-6);
    this.upcoming = [];
    this.fillUpcoming();
    this.players.forEach((p) => Object.assign(p, this.freshScore(), { ready: false, rematch: false }));
    this.enter('countdown', this.solo ? this.game.resumeMs : this.game.introMs, () => this.beginTurn(true));
  }

  /** Seçilen konulardan rastgele biri; hepsi oynanmadan aynı konu yinelenmez. */
  pickFromPool() {
    if (!this.topicPool.length) return null;
    let left = this.topicPool.filter((t) => !this.playedPool.includes(t));
    if (!left.length) {
      const last = this.playedPool.at(-1);
      this.playedPool = [];
      left = this.topicPool.length > 1 ? this.topicPool.filter((t) => t !== last) : this.topicPool;
    }
    const pick = left[Math.floor(Math.random() * left.length)];
    this.playedPool.push(pick);
    return pick;
  }

  /** Oyuncuların son oynadığı konular; rastgele seçimde atlanır. */
  recentTopics() {
    const seenAt = this.history.lookup(this.players.map((p) => p.token));
    return [...this.bank.byTopic].map(([id, list]) => [id, Math.min(...list.map((p) => seenAt(p.id)))])
      .filter(([, ago]) => ago < Infinity).sort((a, b) => a[1] - b[1]).slice(0, 8).map(([id]) => id);
  }

  requestRematch(i) {
    if (this.phase !== 'over' || this.players.some((p) => p.left)) return;
    this.players[i].rematch = true;
    if (this.players.every((p) => p.rematch && p.connected)) {
      this.start();
    } else this.changed();
  }

  /** Arkadaş odasında oyun bitince konuları değiştirmek için lobiye dönülür. */
  backToLobby() {
    if (this.mode !== 'friend' || this.phase !== 'over' || this.players.some((p) => p.left || !p.connected)) return;
    this.players.forEach((p) => Object.assign(p, this.freshScore(), { ready: false, rematch: false }));
    this.question = null;
    this.enter('lobby');
  }

  enter(phase, ms, then) {
    clearTimeout(this.timer);
    this.phase = phase;
    this.phaseEndsAt = ms ? Date.now() + ms : null;
    this.timer = ms ? setTimeout(then, ms) : null;
    this.changed();
  }

  fillUpcoming() {
    if (this.upcoming.length >= 3) return;
    const seenAt = this.history.lookup(this.players.map((p) => p.token));
    while (this.upcoming.length < 3) {
      const round = this.players.reduce((n, p) => n + p.correct, 0) + this.upcoming.length;
      const photo = this.bank.next(this.topicId, this.used, round, [...this.upcoming, this.question], seenAt);
      this.used.add(photo.id);
      this.upcoming.push(photo);
    }
  }

  drawQuestion() {
    this.fillUpcoming();
    this.question = this.upcoming.shift();
    this.players.forEach((p) => this.history.add(p.token, this.question.id));
    this.fillUpcoming();
  }

  beginTurn(newQuestion) {
    if (newQuestion || !this.question) this.drawQuestion();
    clearTimeout(this.timer);
    this.phase = 'playing';
    this.phaseEndsAt = null;
    this.turnStartedAt = Date.now();
    this.timer = setTimeout(() => this.timeUp(), this.players[this.turn].timeMs);
    this.changed();
  }

  remaining(i) {
    const p = this.players[i];
    if (this.phase !== 'playing' || i !== this.turn) return p.timeMs;
    return Math.max(0, p.timeMs - (Date.now() - this.turnStartedAt));
  }

  freezeClock() {
    if (this.phase !== 'playing') return;
    this.players[this.turn].timeMs = this.remaining(this.turn);
    this.turnStartedAt = null;
  }

  timeUp() {
    if (this.phase !== 'playing') return;
    this.players[this.turn].timeMs = 0;
    this.finish(this.other(this.turn), 'time');
  }

  canAct(i, questionId) {
    if (this.phase !== 'playing' || i !== this.turn || this.question.id !== questionId) return false;
    if (this.remaining(i) <= 0) {
      this.timeUp();
      return false;
    }
    return true;
  }

  answer(i, questionId, text) {
    if (!this.canAct(i, questionId)) return { ok: false };
    if (!isCorrect(text, this.question, this.bank.known.get(this.question.topicId))) {
      this.onFx(this, { type: 'wrong', by: i, text });
      return { ok: true, correct: false };
    }
    this.freezeClock();
    this.players[i].correct += 1;
    this.onFx(this, { type: 'correct', by: i, answer: this.question.answer });
    this.enter('reveal', this.game.revealMs, () => {
      this.turn = this.other(this.turn);
      this.beginTurn(true);
    });
    return { ok: true, correct: true };
  }

  pass(i, questionId) {
    if (!this.canAct(i, questionId)) return { ok: false };
    const p = this.players[i];
    p.passes += 1;
    this.onFx(this, { type: 'pass', by: i, answer: this.question.answer });
    this.freezeClock();
    p.timeMs = Math.max(0, p.timeMs - this.game.passCostMs);
    if (p.timeMs === 0) this.finish(this.other(i), 'time');
    else this.beginTurn(true);
    return { ok: true };
  }

  /** Beyaz bayrak: sıra kimde olursa olsun oyuncu çekilir, rakibi kazanır. Odada kalınır. */
  resign(i) {
    if (this.solo || !this.active) return { ok: false };
    this.finish(this.other(i), 'resign');
    return { ok: true };
  }

  finish(winner, reason) {
    this.freezeClock();
    const q = this.question;
    this.result = { winner: this.solo ? null : winner, reason, photoId: q?.id ?? null, answer: q?.answer ?? null };
    this.enter('over');
    this.onOver(this);
  }

  // ---- bağlantı ----
  disconnect(i) {
    const p = this.players[i];
    if (!p || !p.connected) return;
    p.connected = false;
    p.awaySince = Date.now();
    if (this.phase === 'lobby') p.ready = false;
    if (this.phase === 'over') p.rematch = false;
    if (['countdown', 'playing', 'reveal'].includes(this.phase)) {
      // Kopma hakkı dolan oyuncu için oyun artık durmaz, süresi işlemeye devam eder.
      if (p.pauses >= this.game.maxPauses || p.awayMs <= 0) return this.changed();
      p.pauses += 1;
      this.pause(i);
    } else if (this.phase === 'paused') this.armPauseTimer();
    this.changed();
  }

  pause(i) {
    const wasReveal = this.phase === 'reveal';
    this.freezeClock();
    if (wasReveal) this.turn = this.other(this.turn);
    // Aynı fotoğrafla devam edilir; yoksa sayfayı yenilemek bedava pas olurdu.
    if (wasReveal) this.refreshQuestion = true;
    this.phase = 'paused';
    this.armPauseTimer();
  }

  armPauseTimer() {
    clearTimeout(this.timer);
    const away = this.players.map((p) => (p.connected ? Infinity : p.awaySince + p.awayMs));
    this.phaseEndsAt = Math.min(...away);
    const loser = away.indexOf(this.phaseEndsAt);
    this.timer = setTimeout(() => {
      this.players[loser].awayMs = 0;
      this.finish(this.other(loser), 'left');
    }, Math.max(0, this.phaseEndsAt - Date.now()));
  }

  reconnect(i) {
    const p = this.players[i];
    if (p.connected) return this.changed();
    p.connected = true;
    if (this.phase === 'paused') {
      p.awayMs = Math.max(0, p.awayMs - (Date.now() - p.awaySince));
      if (this.players.every((x) => x.connected)) {
        const fresh = this.refreshQuestion || !this.question;
        this.refreshQuestion = false;
        this.enter('countdown', this.game.resumeMs, () => this.beginTurn(fresh));
      } else this.armPauseTimer();
    }
    p.awaySince = null;
    this.changed();
  }

  // ---- görünüm ve kayıt ----
  changed() {
    this.touchedAt = Date.now();
    this.dirty = true;
    this.onChange(this);
  }

  view(you) {
    const topic = this.bank.topics.get(this.phase === 'lobby' ? null : this.topicId);
    const showQuestion = this.question && ['playing', 'reveal'].includes(this.phase);
    return {
      code: this.code,
      mode: this.mode,
      phase: this.phase,
      you,
      turn: this.turn,
      totalMs: this.game.timeMs,
      topic: topic ? { id: topic.id, name: topic.name, prompt: topic.prompt, cover: topic.coverId, numeric: Boolean(topic.numeric) } : null,
      topics: this.solo ? [] : this.topicPool.map((id) => ({ id, name: this.bank.topics.get(id).name })),
      maxTopics: MAX_TOPICS,
      preload: this.active ? this.upcoming.map((p) => p.id) : [],
      phaseLeftMs: this.phaseEndsAt ? Math.max(0, this.phaseEndsAt - Date.now()) : null,
      players: this.players.map((p, i) => ({
        name: p.name,
        timeMs: this.remaining(i),
        passes: p.passes,
        correct: p.correct,
        connected: p.connected,
        ready: p.ready,
        rematch: p.rematch,
        left: p.left,
      })),
      question: showQuestion ? {
        id: this.question.id,
        // Fotoğrafçı/ressam adı cevabı ele verebilir; yalnızca cevap açıklanınca gönderilir.
        credit: this.phase === 'reveal' && this.question.author ? `${this.question.author}, ${this.question.license}` : null,
      } : null,
      answer: this.phase === 'reveal' ? this.question.answer : null,
      result: this.phase === 'over' ? this.result : null,
    };
  }

  serialize() {
    return {
      code: this.code,
      mode: this.mode,
      phase: this.phase,
      topicPool: this.topicPool,
      playedPool: this.playedPool,
      topicId: this.topicId,
      pastTopics: this.pastTopics,
      turn: this.turn,
      starter: this.starter,
      questionId: this.question?.id ?? null,
      refreshQuestion: this.refreshQuestion,
      used: [...this.used],
      result: this.result,
      players: this.players.map((p, i) => ({ ...p, timeMs: this.remaining(i) })),
    };
  }

  /** Sunucu yeniden başladığında maçı kaldığı yerden, duraklatılmış olarak kurar. */
  static restore(data, deps) {
    const room = new Room({ ...deps, code: data.code, mode: data.mode });
    const now = Date.now();
    Object.assign(room, { topicPool: (data.topicPool ?? [data.topicChoice]).filter((t) => deps.bank.topics.has(t)), playedPool: data.playedPool ?? [], topicId: data.topicId, pastTopics: data.pastTopics, turn: data.turn, starter: data.starter, result: data.result, used: new Set(data.used), phase: data.phase });
    room.question = room.bank.byId.get(data.questionId) ?? null;
    room.players = data.players.map((p) => ({ ...p, connected: false, awaySince: now }));
    if (room.active) {
      if (data.phase === 'reveal') room.turn = room.other(room.turn);
      room.refreshQuestion = data.phase === 'reveal' || data.refreshQuestion;
      room.phase = 'paused';
      room.players.forEach((p) => (p.awayMs = Math.max(p.awayMs, room.game.restartAwayMs)));
      room.armPauseTimer();
    }
    return room;
  }

  destroy() {
    clearTimeout(this.timer);
  }
}
