import { isCorrect } from './answers.js';

/**
 * Bir maçın tüm kuralları. Süre yalnızca burada, sunucu saatine göre hesaplanır;
 * istemciden gelen hiçbir süre bilgisi kullanılmaz.
 *
 * Aşamalar: lobby → countdown → playing ⇄ reveal → over   (kopmada: paused → countdown)
 */
export class Room {
  constructor({ code, mode, bank, game, onChange, onFx, onOver }) {
    Object.assign(this, { code, mode, bank, game, onChange, onFx, onOver });
    this.players = [];
    this.phase = 'lobby';
    this.turn = 0;
    this.starter = null;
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
    const other = this.players[0];
    this.players.push({
      token,
      name,
      connected: true,
      ready: false,
      rematch: false,
      left: false,
      areaId: this.bank.randomArea([], other?.areaId).id,
      pastAreas: [],
      rerolled: false,
      ...this.freshScore(),
    });
    this.changed();
  }

  freshScore() {
    return { timeMs: this.game.timeMs, passes: this.game.passes, correct: 0, awayMs: this.game.awayMs, pauses: 0, awaySince: null };
  }

  indexOf(token) {
    return this.players.findIndex((p) => p.token === token && !p.left);
  }

  get full() {
    return this.players.length === 2;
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

  reroll(i) {
    const p = this.players[i];
    if (this.phase !== 'lobby' || p.rerolled || p.ready) return;
    p.rerolled = true;
    p.areaId = this.bank.randomArea([p.areaId, ...p.pastAreas], this.players[1 - i]?.areaId).id;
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
      if (this.active) this.finish(1 - i, 'quit');
    }
    this.changed();
  }

  // ---- akış ----
  start() {
    this.starter = this.starter === null ? Math.round(Math.random()) : 1 - this.starter;
    this.turn = this.starter;
    this.result = null;
    this.question = null;
    this.players.forEach((p) => Object.assign(p, this.freshScore(), { ready: false, rematch: false }));
    this.enter('countdown', this.game.introMs, () => this.beginTurn(true));
  }

  requestRematch(i) {
    if (this.phase !== 'over' || this.players.some((p) => p.left)) return;
    this.players[i].rematch = true;
    if (this.players.every((p) => p.rematch && p.connected)) {
      for (const [n, p] of this.players.entries()) {
        p.pastAreas = [...p.pastAreas, p.areaId].slice(-15);
        p.areaId = this.bank.randomArea(p.pastAreas, n === 1 ? this.players[0].areaId : null).id;
      }
      this.start();
    } else this.changed();
  }

  enter(phase, ms, then) {
    clearTimeout(this.timer);
    this.phase = phase;
    this.phaseEndsAt = ms ? Date.now() + ms : null;
    this.timer = ms ? setTimeout(then, ms) : null;
    this.changed();
  }

  drawQuestion() {
    const p = this.players[this.turn];
    this.question = this.bank.next(p.areaId, this.used, p.correct);
    this.used.add(this.question.id);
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
    this.finish(1 - this.turn, 'time');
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
    if (!isCorrect(text, this.question, this.bank.known)) {
      this.onFx(this, { type: 'wrong', by: i, text });
      return { ok: true, correct: false };
    }
    this.freezeClock();
    this.players[i].correct += 1;
    this.onFx(this, { type: 'correct', by: i, answer: this.question.answer });
    this.enter('reveal', this.game.revealMs, () => {
      this.turn = 1 - this.turn;
      this.beginTurn(true);
    });
    return { ok: true, correct: true };
  }

  pass(i, questionId) {
    if (!this.canAct(i, questionId) || this.players[i].passes < 1) return { ok: false };
    this.players[i].passes -= 1;
    this.onFx(this, { type: 'pass', by: i, answer: this.question.answer });
    this.freezeClock();
    this.beginTurn(true);
    return { ok: true };
  }

  finish(winner, reason) {
    this.freezeClock();
    const q = this.question;
    this.result = { winner, reason, question: q?.text ?? null, answer: q?.answer ?? null };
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
    if (wasReveal) this.turn = 1 - this.turn;
    // Kopan oyuncu sırası kendisindeyken soruyu dışarıda araştıramasın: dönüşte yeni soru gelir.
    if (wasReveal || i === this.turn) this.refreshQuestion = true;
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
      this.finish(1 - loser, 'left');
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
    const showQuestion = this.question && ['playing', 'reveal'].includes(this.phase);
    return {
      code: this.code,
      mode: this.mode,
      phase: this.phase,
      you,
      turn: this.turn,
      totalMs: this.game.timeMs,
      phaseLeftMs: this.phaseEndsAt ? Math.max(0, this.phaseEndsAt - Date.now()) : null,
      players: this.players.map((p, i) => ({
        name: p.name,
        area: this.bank.areas.get(p.areaId)?.name ?? '',
        timeMs: this.remaining(i),
        passes: p.passes,
        correct: p.correct,
        connected: p.connected,
        ready: p.ready,
        rerolled: p.rerolled,
        rematch: p.rematch,
        left: p.left,
      })),
      question: showQuestion ? { id: this.question.id, text: this.question.text, difficulty: this.question.difficulty } : null,
      answer: this.phase === 'reveal' ? this.question.answer : null,
      result: this.phase === 'over' ? this.result : null,
    };
  }

  serialize() {
    return {
      code: this.code,
      mode: this.mode,
      phase: this.phase,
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
    Object.assign(room, { turn: data.turn, starter: data.starter, result: data.result, used: new Set(data.used), phase: data.phase });
    room.question = room.bank.byId.get(data.questionId) ?? null;
    room.players = data.players.map((p) => ({ ...p, connected: false, awaySince: now }));
    if (room.active) {
      if (data.phase === 'reveal') room.turn = 1 - room.turn;
      room.refreshQuestion = true;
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
