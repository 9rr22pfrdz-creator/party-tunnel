// AudioEngine clock tests with a fake AudioContext whose currentTime advances in
// coarse chunks (like iOS) and a controllable performance.now().
const CHUNK = 1024 / 48000;            // ≈ 21 ms render chunks
const LAT = 0.025;

let realT = 0;                         // "wall clock" seconds driving both clocks
let current = null;
let made = [];                         // every context since loadEngine()
let nextMode = null;                   // how the contexts made from now on behave: see FakeAC.mode
let session = null;                    // navigator.audioSession, with the types it was given

class Param {
  constructor(v) { this.v = v; }
  get value() { return this.v; }
  set value(v) { this.v = v; this.first ??= v; }         // what it was before any event
  setValueAtTime(v, t) { this.v = v; (this.log ||= []).push([t, v]); }
  linearRampToValueAtTime(v, t) { this.v = v; (this.log ||= []).push([t, v]); }
  exponentialRampToValueAtTime(v) { this.value = v; }
  cancelScheduledValues(t) { this.log = (this.log || []).filter((e) => e[0] < t); } setTargetAtTime(v) { this.value = v; }
}
class Node { connect(n) { this.to = n; } disconnect() { this.cut = true; } }
class Source extends Node {
  constructor(ctx) { super(); this.ctx = ctx; this.playbackRate = new Param(1); this.buffer = null; this.startArgs = null; this.stopped = false; }
  start(when = 0, offset = 0, dur) { this.startArgs = { when, offset, dur }; this.ctx.sources.push(this); }
  stop(when = 0) { this.stopped = true; this.stopAt = when; }
}
class FakeAC {
  constructor() {
    current = this;
    this.state = 'suspended';
    this.sampleRate = 48000;
    this.destination = new Node();
    this.outputLatency = LAT;
    this.baseLatency = 0.005;
    this.sources = [];
    this._audio = 0;               // audio clock seconds
    this._lastReal = realT;
    this.onstatechange = null;
    this.mode = nextMode || {};    // { stuck: running with a clock that stands still, hang: resume() never settles, deaf: and never works,
                                   //   dies: the clock stops after so many seconds, lag: resume() and suspend() take so many ms, as in a browser }
    this.closes = 0;
    made.push(this);
  }
  _tick() {
    if (this.state === 'running' && !this.mode.stuck) this._audio += Math.min(realT - this._lastReal, Math.max(0, (this.mode.dies ?? Infinity) - this._audio));
    this._lastReal = realT;
  }
  get currentTime() { this._tick(); return Math.floor(this._audio / CHUNK) * CHUNK; }
  _set(st) { this._tick(); if (this.state !== st) { this.state = st; if (this.onstatechange) this.onstatechange(); } }
  resume() {
    if (this.state === 'closed') return Promise.reject(new Error('closed'));
    if (this.mode.hang || this.mode.deaf) return new Promise(() => {});
    return this._soon(() => this._set('running'));
  }
  suspend() { return this._soon(() => { if (this.state !== 'interrupted' && this.state !== 'closed') this._set('suspended'); }); }
  _soon(fn) { if (!this.mode.lag) { fn(); return Promise.resolve(); } return new Promise((r) => setTimeout(() => { fn(); r(); }, this.mode.lag)); }
  close() { this.closes++; this._set('closed'); return this.mode.hang ? new Promise(() => {}) : Promise.resolve(); }
  createGain() { const n = new Node(); n.gain = new Param(1); return n; }
  createAnalyser() {
    const n = new Node();
    Object.assign(n, { fftSize: 1024, frequencyBinCount: 512, smoothingTimeConstant: 0, minDecibels: -100, maxDecibels: -30,
      getByteFrequencyData(a) { a.fill(200); }, getByteTimeDomainData(a) { a.fill(160); } });
    return n;
  }
  createDelay() { const n = new Node(); n.delayTime = new Param(0); return n; }
  createOscillator() { const n = new Source(this); n.frequency = new Param(440); return n; }
  createBiquadFilter() { const n = new Node(); n.frequency = new Param(1); n.Q = new Param(1); return n; }
  createBuffer(ch, len) { return { duration: 0, getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { return new Source(this); }
  decodeAudioData(ab, ok) {
    if (this.mode.slowDecode) return new Promise((r) => { this.decoded = () => r({ duration: 180 }); });
    const b = { duration: 180 }; setTimeout(() => ok(b), 0); return Promise.resolve(b); }
}

async function loadEngine() {
  globalThis.window = globalThis.window || {};
  globalThis.window.AudioContext = FakeAC;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => realT * 1000 }, configurable: true, writable: true });
  made = []; nextMode = null;
  session = { types: [], _t: 'auto', get type() { return this._t; }, set type(v) { this._t = v; this.types.push(v); } };
  if (!globalThis.navigator) Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true, writable: true });     // Node < 21
  Object.defineProperty(navigator, 'audioSession', { value: session, configurable: true });
  const { AudioEngine } = await import('../js/audio.js');
  return AudioEngine;
}

/** Let real time pass (timers run, the fake clocks advance `speed` times as fast), one frame of the game after the other. */
async function run(a, seconds, { speed = 1, frame = () => a.levels() } = {}) {
  const t0 = Date.now(), r0 = realT;
  while (Date.now() - t0 < (seconds * 1000) / speed) {
    await new Promise((r) => setTimeout(r, 5));
    realT = r0 + ((Date.now() - t0) / 1000) * speed;
    frame();
  }
}
/** The same while waiting for a promise: [its value, how many seconds it took]. */
async function until(a, p) {
  let done = false, v;
  const t0 = Date.now();
  p.then((x) => { done = true; v = x; });
  while (!done && Date.now() - t0 < 3000) await run(a, 0.01);
  return [done ? v : 'never', (Date.now() - t0) / 1000];
}
const openContexts = () => made.filter((c) => c.state !== 'closed').length;
/** Hidden for so many seconds of the calendar: the page is frozen, no timer runs. */
function away(a, seconds) {
  a.setBackground(true);
  const real = Date.now;
  const back = real() + seconds * 1000;
  realT += Math.min(seconds, 2);                   // performance.now() may stand still while the phone sleeps
  Date.now = () => back;
  try { a.setBackground(false); } finally { Date.now = real; }
}

export function audioClockTests({ ok, eq, near }) {
  const buffer = { duration: 180 };
  const settle = () => new Promise((r) => setTimeout(r, 0));
  return [
    ['audio: lead-in, smooth monotonic clock with chunky currentTime', async () => {
      const AudioEngine = await loadEngine();
      realT = 100;
      const a = new AudioEngine({ offsetMs: 0 });
      await a.unlock();
      eq(a.contextState, 'running');
      realT += 0.5;
      const ctx = current;
      a.play(buffer, { leadIn: 2.2 });
      const src = ctx.sources[ctx.sources.length - 1];
      near(src.startArgs.when - ctx.currentTime, 2.2, 1e-9, 'music scheduled leadIn later');
      eq(src.startArgs.offset, 0);
      const playReal = realT;
      const st0 = a.songTime();
      near(st0, -2.2 - LAT, CHUNK + 0.002, 'starts at -leadIn - latency');
      let prev = st0, seed = 7;
      const errs = [];
      let maxStepErr = 0;
      for (let i = 0; i < 1200; i++) {             // 20 s of frames with jitter
        seed = (seed * 16807) % 2147483647;
        const dt = 1 / 60 + ((seed / 2147483647) - 0.5) * 0.006;
        realT += dt;
        const st = a.songTime();
        ok(st >= prev, 'monotonic');
        if (i > 60) maxStepErr = Math.max(maxStepErr, Math.abs((st - prev) - dt));
        if (i > 60) errs.push(st - (realT - playReal - 2.2 - LAT));
        prev = st;
      }
      const mean = errs.reduce((x, y) => x + y, 0) / errs.length;
      const dev = Math.max(...errs.map((e) => Math.abs(e - mean)));
      ok(maxStepErr < 0.0025, `frame-to-frame error ${maxStepErr * 1000} ms`);
      ok(dev < 0.003, `jitter ${dev * 1000} ms`);
      ok(Math.abs(mean) < CHUNK + 0.002, `bias ${mean * 1000} ms`);
      // perfToSongTime
      const now = a.songTime();
      near(a.perfToSongTime(realT * 1000 - 10), now - 0.01, 0.0005, 'perfToSongTime');
    }],
    ['audio: pause/resume keeps exact sync (delay, latency, offset)', async () => {
      const AudioEngine = await loadEngine();
      realT = 500;
      const a = new AudioEngine({ offsetMs: 40 });
      await a.unlock();
      const ctx = current;
      a.play(buffer, { leadIn: 2.2 });
      for (let i = 0; i < 600; i++) { realT += 1 / 60; a.songTime(); }   // 10 s
      const p = a.pause();
      eq(a.state, 'paused');
      ok(ctx.sources[ctx.sources.length - 1].stopped, 'source stopped');
      realT += 5;
      eq(a.songTime(), p, 'frozen while paused');
      const resumed = a.resume({ delay: 1.5 });
      await resumed;
      const src = ctx.sources[ctx.sources.length - 1];
      near(src.startArgs.offset, p + LAT + 0.04, 1e-6, 'restart offset = frozen + latency + user offset');
      near(src.startArgs.when - ctx.currentTime, 1.5, 1e-9, 'scheduled after the delay');
      const startReal = realT;
      let prev = a.songTime();
      near(prev, p, 1e-9, 'still frozen right after resume');
      while (realT < startReal + 1.45) { realT += 1 / 60; const s = a.songTime(); ok(s >= prev); prev = s; near(s, p, 1e-9, 'frozen during countdown'); }
      for (let i = 0; i < 120; i++) { realT += 1 / 60; a.songTime(); }
      const expected = p + (realT - startReal - 1.5);
      near(a.songTime(), expected, CHUNK + 0.003, 'continues from the frozen time');
    }],
    ['audio: pause during lead-in resumes the countdown to the music', async () => {
      const AudioEngine = await loadEngine();
      realT = 900;
      const a = new AudioEngine();
      await a.unlock();
      const ctx = current;
      a.play(buffer, { leadIn: 2.2 });
      for (let i = 0; i < 30; i++) { realT += 1 / 60; a.songTime(); }  // 0.5 s into the lead-in
      const p = a.pause();
      ok(p < -1.5 && p > -1.8, `paused at ${p}`);
      realT += 2;
      await a.resume({ delay: 0 });
      const src = ctx.sources[ctx.sources.length - 1];
      eq(src.startArgs.offset, 0);
      near(src.startArgs.when - ctx.currentTime, -(p + LAT), 1e-6, 'music still |songTime| away');
    }],
    ['audio: interruption callback, fail effect freezes the clock, offset applies', async () => {
      const AudioEngine = await loadEngine();
      realT = 1300;
      const a = new AudioEngine();
      await a.unlock();
      const ctx = current;
      let interrupted = null;
      a.onInterrupt = (st) => { interrupted = st; };
      a.play(buffer, { leadIn: 0.5 });
      for (let i = 0; i < 120; i++) { realT += 1 / 60; a.songTime(); }
      ctx._set('interrupted');
      eq(interrupted, 'interrupted');
      ctx._set('running');
      a.failEffect();
      eq(a.state, 'failing');
      const f = a.songTime();
      realT += 1;
      eq(a.songTime(), f, 'frozen after fail');
      a.stop();
      eq(a.state, 'stopped');
      await settle();
      const lv = a.levels();
      ok(lv.bass >= 0 && lv.bass <= 1 && lv.rms >= 0 && lv.rms <= 1, 'levels in range');
    }],
    ['audio: a retry during the fail effect silences the old song; stop() lets go of its audio', async () => {
      const AudioEngine = await loadEngine();
      for (const retry of [(a) => a.play(buffer), (a) => { a.stop(); a.play(buffer); }]) {
        realT += 100;
        const a = new AudioEngine();
        await a.unlock();
        const ctx = current;
        a.play(buffer, { leadIn: 0.5 });
        const old = ctx.sources[ctx.sources.length - 1];
        old.stop = (when = 0) => { old.stopAt = when; };
        old.disconnect = () => { old.cut = true; };
        realT += 3; a.songTime();
        a.failEffect(1.6);
        ok(old.stopAt > ctx.currentTime + 1 && !old.cut, 'the effect is heard');
        ctx._set('suspended'); realT += 60; ctx._set('running');      // phone locked: context time stood still
        retry(a);
        ok(old.cut && old.stopAt === 0, 'old song cut at once');
        ok(ctx.sources[ctx.sources.length - 1] !== old && a.state === 'playing', 'new song scheduled');
        a.stop();
        eq(a._buffer, null, 'no decoded song kept'); eq(a._failSrc, null);
      }
    }],
    // ---- practice: speed and stretches -------------------------------------------------------------
    ['audio: at any speed the clock says what is heard (lead-in, offset, touches)', async () => {
      const AudioEngine = await loadEngine();
      for (const rate of [0.5, 0.75, 1, 1.5]) {
        realT += 100;
        const a = new AudioEngine({ offsetMs: 40 });
        a.unlock(); realT += 0.1;
        const ctx = current;
        a.play(buffer, { leadIn: 1.2, offset: 30, rate });
        const src = ctx.sources[ctx.sources.length - 1];
        eq(a.rate, rate); eq(src.playbackRate.value, rate, 'playbackRate');
        const ahead = src.startArgs.when - ctx.currentTime;
        ok(ahead > 0.02 && ahead < 0.05, 'at once, but not in a moment that may be over already');
        near(src.startArgs.offset, 28.8 + ahead * rate, 1e-9, 'the run-in is music, and that moment is counted');
        near(a.songTime(), 28.8 - (LAT + 0.04) * rate, CHUNK * rate + 0.002, 'latency and offset are real seconds');
        const t0 = realT, s0 = a.songTime();
        let prev = s0;
        for (let i = 0; i < 600; i++) { realT += 1 / 60; const st = a.songTime(); ok(st >= prev, 'monotonic'); prev = st; }
        near(prev - s0, (realT - t0) * rate, 0.004 + CHUNK * rate, 'song seconds per real second');
        near(a.perfToSongTime(realT * 1000 - 20), a.songTime() - 0.02 * rate, 0.0005 * rate + 1e-6, 'a touch of 20 ms ago');
        // heard = position of the source, minus latency and offset
        const heard = src.startArgs.offset + (ctx.currentTime - src.startArgs.when - LAT - 0.04) * rate;
        near(a.songTime(), heard, CHUNK * rate + 0.004, 'in step with the source');
        a.setOffsetMs(-60); near(a.songTime(), heard + 0.1 * rate, CHUNK * rate + 0.004, 'offset changed live');
        const p = a.pause();
        a.setOffsetMs(40); near(a.songTime(), p - 0.1 * rate, 1e-9, 'offset changed in pause');
        const q = a.songTime();
        await a.resume({ delay: 1 });
        const s2 = ctx.sources[ctx.sources.length - 1];
        eq(s2.playbackRate.value, rate, 'resume keeps the speed');
        near(s2.startArgs.offset, q + (LAT + 0.04) * rate, 1e-6); near(s2.startArgs.when - ctx.currentTime, 1, 1e-9);
        for (let i = 0; i < 180; i++) { realT += 1 / 60; a.songTime(); }
        near(a.songTime(), q + 2 * rate, CHUNK * rate + 0.004, 'goes on from the frozen time');
        a.failEffect(); near(s2.playbackRate.log[1][1], 0.32 * rate, 1e-9, 'the fail slows down from the speed of now');
        a.play(buffer); eq(a.rate, 1, 'a normal song after a slow one'); a.stop();
      }
      // lead-in before the first bar: counted in song seconds
      realT += 100;
      const a = new AudioEngine();
      a.unlock(); realT += 0.1;
      a.play(buffer, { leadIn: 1, rate: 0.5 });
      const src = current.sources[current.sources.length - 1];
      eq(src.startArgs.offset, 0); near(src.startArgs.when - current.currentTime, 2, 1e-9, '1 song second at half speed');
      a.stop();
    }],
    ['audio: the next round of a loop fades in over the old one, which fades out', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine();
      a.unlock(); realT += 0.1;
      const ctx = current;
      a.play(buffer, { leadIn: 1.5, offset: 20, rate: 0.8 });
      const old = a._src, oldGain = a._gain;
      eq(oldGain.gain.log[0][1], 0, 'starts silent'); near(oldGain.gain.log[1][0] - ctx.currentTime, 0.28, 1e-9);
      realT += 5; a.songTime();
      a.play(buffer, { leadIn: 1.5, offset: 20, rate: 0.85 });
      const now = ctx.currentTime;
      const [hold, end] = oldGain.gain.log.slice(-2); eq(hold[1], 1, 'from where it is'); eq(end[1], 0);
      near(end[0] - now, 0.07, 1e-9); ok(old.stopAt > now + 0.05 && old.stopAt < now + 0.15, 'then it stops');
      ok(a._src !== old && a._src.startArgs.when < now + 0.05, 'the new one is already there'); near(a.songTime(), 18.5 - LAT * 0.85, 0.02);
      a.play(buffer, { leadIn: 2 });
      eq((a._gain.gain.log || []).length, 0, 'a whole song from its start has no fade');
      a.stop();
    }],
    ['audio: a fade out that begins inside the fade in bends it a moment ahead and leaves its past alone (or it clicks)', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine();
      a.unlock(); realT += 0.1;
      const ctx = current;
      a.play(buffer, { leadIn: 1, offset: 20 });
      const g = a._gain.gain, t0 = g.log[0][0]; realT += 0.1;
      a.play(buffer, { leadIn: 1, offset: 20 });
      eq(g.log.length, 3); eq(g.log[0].join(), `${t0},0`, 'the start of the ramp is still there');
      const at = ctx.currentTime + 0.01; near(g.log[1][0], at, 1e-9); near(g.log[1][1], (at - t0) / 0.25, 1e-9, 'on the same line as before');
      near(g.log[2][0], at + 0.06, 1e-9); eq(g.log[2][1], 0);
      a.stop(); a.playPreview(buffer, 10, 12);
      const c = a._pv.cycles[0], v = c.g.gain; realT += 0.4;
      eq(g.first, 0, 'silent also before the ramp: a source may come a sample early'); eq(v.first, 0);
      a.setPreviewRate(1.2); eq(v.log[0].join(), `${c.t0},0`); near(v.log[1][1], (v.log[1][0] - c.t0) / 0.9, 1e-9); realT += 0.1;
      a.stopPreview(0.3); eq(v.log.length, 4, 'start, two bends, end'); near(v.log[3][0], ctx.currentTime + 0.31, 1e-9); ok(c.s.stopAt > v.log[3][0]);
      a.playPreview(buffer, 10, 12);                     // stopped before it began
      const w = a._pv.cycles[0].g.gain; a.stopPreview(); ok(w.log.every((e) => e[1] === 0), 'nothing to hear');
    }],
    ['audio: marathon: the next song takes over on the beat; the clock is already its own and never goes back', async () => {
      const AudioEngine = await loadEngine(), a = new AudioEngine(); await a.unlock();
      const A = { duration: 100 }, B = { duration: 90 };
      a.play(A, { offset: 95, leadIn: 0.1 }); await run(a, 0.3);
      const song = (b) => current.sources.filter((s) => s.buffer === b).pop(), before = a.songTime();
      eq(a.mix(B, { out: 95.9, into: 4, bpm: 120 }), true);
      ok(Math.abs(a.songTime() - (before - 91.9)) < 0.03, 'the same instant, said in the time of the next song'); eq(a.songDuration ?? 90, 90);
      const b = song(B).startArgs, end = song(A).stopAt;
      ok(Math.abs(b.when - (a._T0 + 4)) < 1e-6 && Math.abs(b.offset - 4) < 1e-6, 'the next one sounds from its bar, on the beat of the change'); ok(Math.abs(end - b.when - 0.05) < 1e-6, 'and there the old one is cut');
      let last = -1e9; await run(a, 0.9, { frame: () => { const t = a.songTime(); ok(t >= last - 1e-9, 'never back'); last = t; } });
      ok(last > 4, 'over the change'); ok(a._tail, 'the echo is still in the air');
      a.pause(); eq(a._tail, null, 'a pause takes the echo too'); const at = a.songTime(); await a.resume({ delay: 0 }); await run(a, 0.2);
      ok(a.songTime() >= at && a.songTime() < at + 0.4); ok(song(B).startArgs.offset > 4, 'and goes on in the next song'); a.stop();
      // before its music begins; a fail before the change: the song of now bends, the next one never comes
      a.play(A, { offset: 95, leadIn: 0.1 }); await run(a, 0.2); a.mix(B, { out: 95.8, into: -0.5, bpm: 120 });
      const c = song(B).startArgs; ok(c.offset === 0 && Math.abs(c.when - a._T0) < 1e-6, 'its first sample half a second after the change');
      const old = song(A), nextOne = song(B); a.failEffect(0.2); ok(nextOne.stopped); eq(a._failSrc, old); ok((old.playbackRate.log || []).length > 1, 'bends'); a.stop();
      eq(a.mix(B, { out: 1, into: 0 }), false, 'nothing is playing');
    }],
    ['audio: the speed of a preview changes while it sounds, and the loop stays in order', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine();
      a.playPreview(buffer, 40, 12); ok(!a.previewing, 'nothing before the first unlock');
      a.unlock(); realT += 0.1;
      const ctx = current;
      a.playPreview(buffer, 40, 12, { rate: 0.5 });
      const c = a._pv.cycles[0];
      eq(c.s.startArgs.offset, 40); eq(c.s.startArgs.dur, 12, 'song seconds'); near(c.end - c.t0, 24, 1e-9, 'real seconds');
      realT += 6.06; a.setPreviewRate(1);                      // 3 of 12 song seconds are gone
      eq(c.s.playbackRate.value, 1); near(c.end - ctx.currentTime, 9, 0.03, 'the rest at full speed');
      const log = c.g.gain.log; near(log[log.length - 1][0], c.end, 1e-9, 'silent exactly at the end'); eq(log[log.length - 1][1], 0); eq(log.at(-3)[1], 1);
      realT += 8.8; a.setPreviewRate(1.5);                     // inside the fade out
      const v = c.g.gain.log.at(-2)[1]; ok(v > 0.1 && v < 0.25, `from the level of now (${v})`); near(c.end - ctx.currentTime, 0.2 / 1.5, 0.03);
      await run(a, 1, { speed: 4 });
      c.s.onended();
      eq(a._pv.cycles.length, 1, 'the next turn'); const d = a._pv.cycles[0];
      eq(d.s.playbackRate.value, 1.5); near(d.t0 - c.end, 0.35, 0.03, 'after the pause');
      a._endCycle(a._pv, d); a._previewCycle(a._pv, ctx.currentTime + 0.3); a.setPreviewRate(0.5);
      eq(a._pv.cycles.length, 0, 'a turn that was only scheduled is made again');
      await run(a, 0.4);
      eq(a._pv.cycles.length, 1); eq(a._pv.cycles[0].rate, 0.5);
      a.stopPreview(); ok(!a.previewing);
    }],
    ['audio: menu sounds go to the volume, not to the lights, and never fail', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine();
      a.sfx('cut'); a.ensureContext(); a.sfx('cut'); eq(current.sources.length, 0, 'asleep: nothing');
      a.unlock(); const n = current.sources.length;
      a.sfx('cut'); a.sfx('tick'); a.sfx('no such sound');
      eq(current.sources.length - n, 3);
      const last = current.sources[current.sources.length - 1];
      eq(last.to.to.to, a._master, 'past the analyser'); near(last.stopAt - last.startArgs.when, 0.06, 1e-9);
    }],
    // ---- a context that dies (the client's iPhone, back from the background) -------------------------
    ['audio: back after a while: a new context, the old one closed, the session of iOS let go in between', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine({ offsetMs: 30, volume: 0.6 });
      const [first] = await until(a, a.unlock()); eq(first, true);
      a.play(buffer, { leadIn: 1, offset: 50, rate: 0.75 });
      await run(a, 0.2, { frame: () => { a.levels(); a.songTime(); } });
      const old = current, p = a.pause();
      let interrupts = 0; a.onInterrupt = () => interrupts++;
      a.setBackground(true);
      eq(old.state, 'suspended'); eq(session.type, 'auto', 'hidden: the session may go');
      a.setBackground(false); eq(session.type, 'playback');
      await run(a, 0.1); eq(current, old, 'a short look elsewhere changes nothing'); eq(old.state, 'running');
      session.types.length = 0;
      away(a, 40);
      ok(old.closes === 1 && a.ctx !== old, 'the old one goes at once'); eq(a.songTime(), p, 'the song waits where it was');
      const [good, took] = await until(a, a.resume({ delay: 1.5 }));
      eq(good, true, 'running again'); ok(took < 1, `in ${took} s`);
      eq(session.types.join(), 'auto,playback'); eq(made.length, 2); eq(openContexts(), 1); eq(interrupts, 0, 'our own doing is no interruption');
      const src = a._src;
      eq(src.ctx, current); eq(src.buffer, buffer, 'the same decoded song'); eq(src.playbackRate.value, 0.75);
      near(src.startArgs.offset, p + (LAT + 0.03) * 0.75, 1e-6, 'same instant'); near(src.startArgs.when - current.currentTime, 1.5 - took, 0.06, 'the wait counts as countdown');
      eq(a._master.gain.value, 0.6, 'volume');
      a.stop();
    }],
    ['audio: a page that stays awake while hidden closes the context by itself; a decode is waited for', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine();
      a.unlock(); a.playPreview(buffer, 10, 12); realT += 0.1;
      const old = current;
      old.mode = { slowDecode: true };
      const song = a.decode(new ArrayBuffer(8));
      away(a, 60);
      await run(a, 0.3);
      ok(a.ctx !== old && a.isRunning(), 'a new one'); eq(old.closes, 0, 'the old one still decodes');
      old.decoded(); ok((await song).duration === 180, 'the song is not lost');
      await run(a, 0.2); eq(old.closes, 1, 'then it goes'); eq(openContexts(), 1);
      eq(a._pv.cycles.length, 1, 'the preview sounds again'); eq(a._pv.cycles[0].s.ctx, a.ctx);
      const second = a.ctx;
      a.setBackground(true);
      await run(a, 3.2, { frame: () => {} });
      eq(second.state, 'closed', 'hidden for long'); eq(openContexts(), 0); eq(a.contextState, 'none'); eq(a.levels().bass >= 0, true);
      await a.decode(new ArrayBuffer(8)); ok(current.state !== 'running' && session.type === 'auto', 'a decode wakes nothing');
      a.setBackground(false); await run(a, 0.4);
      ok(a.isRunning() && a._pv.cycles.length === 1); eq(openContexts(), 1);
      a.stopPreview(0);
    }],
    ['audio: running with a clock that stands still, or a resume() that never settles: replaced within a second', async () => {
      const AudioEngine = await loadEngine();
      for (const mode of [{ stuck: true }, { hang: true }]) {
        realT += 100; made = [];
        const a = new AudioEngine();
        await until(a, a.unlock());
        a.play(buffer, { leadIn: 0.05 });
        await run(a, 0.3, { frame: () => { a.levels(); a.songTime(); } });
        const p = a.pause(), old = current;
        old.mode = mode; if (mode.hang) old._set('suspended');
        await run(a, 0.05);
        const [good, took] = await until(a, a.resume({ delay: 0 }));
        if (mode.hang) { eq(good, true); ok(took < 1.2, `${took} s`); }          // stuck for 0.05 s only: the watch finds it below
        await run(a, 1.6, { frame: () => { a.levels(); a.songTime(); } });
        eq(old.closes, 1, `replaced (${JSON.stringify(mode)})`); eq(made.length, 2); eq(openContexts(), 1);
        ok(a.isRunning() && a.state === 'playing' && !a.dead); ok(a.songTime() > p + 0.2, 'the song goes on'); ok(a.songTime() < p + 2);
        near(a._src.startArgs.offset, p + LAT, 0.16, 'from where it was');       // the clock may have been 0.12 ahead
        a.stop();
      }
    }],
    ['audio: an iPhone that gives no sound at all: a few tries, then only taps, never a leak or an endless wait', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine();
      await until(a, a.unlock());
      nextMode = { stuck: true };
      let told = [];
      a.onInterrupt = (st) => told.push(st);
      a.play(buffer, { leadIn: 0.5 });
      await run(a, 0.2);
      current.mode = { deaf: true };
      current._set('interrupted'); current._set('suspended'); current._set('interrupted');
      eq(told.join(), 'interrupted', 'told once'); a.pause();
      const [good, took] = await until(a, a.resume());
      eq(good, false, 'the truth'); ok(took < 1.3, `${took} s`); eq(a.state, 'paused');
      a.playPreview(buffer, 10, 12);
      await run(a, 4);
      ok(made.length <= 4, `${made.length} contexts in all`); eq(openContexts(), 1); ok(a.dead, 'dead, and it knows');
      const n = made.length;
      await run(a, 1.5); eq(made.length, n, 'no more tries by itself');
      const last = current;
      nextMode = null;
      const tap = a.unlock();
      ok(current !== last && last.closes === 1 && current.state === 'running', 'a tap makes a new one, inside the tap');
      eq((await until(a, tap))[0], true); ok(!a.dead); eq(openContexts(), 1); eq(told.length, 1);
      await run(a, 0.2);
      const m = made.length, s0 = current.sources.length;
      for (let i = 0; i < 20; i++) a.unlock();
      eq(made.length, m); eq(current.sources.length, s0, 'taps cost nothing while all is well');
      a.stopPreview(0);
    }],
    ['audio: a context closed by the system, and a clock that stops during a song', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine();
      await until(a, a.unlock());
      const told = []; let p = 0;
      a.onInterrupt = (st) => { told.push(st); p = a.pause(); };
      a.play(buffer, { leadIn: 0.5 });
      await run(a, 0.3);
      current._set('closed');
      eq(told.join(), 'closed'); await run(a, 1.1);
      const tap = a.unlock(), again = a.resume({ delay: 0.2 });           // as main.js does
      eq((await until(a, tap))[0], true); eq((await until(a, again))[0], true); eq(openContexts(), 1); near(a._src.startArgs.offset < 0 ? 0 : a.songTime(), p, 0.05);
      await run(a, 0.6);
      current.mode = { stuck: true };
      await run(a, 1.2);
      eq(told.join(), 'closed,stalled', 'told once, though nobody announced it'); eq(a.state, 'paused');
      const b = a.unlock(); eq(current.state, 'running'); eq((await until(a, b))[0], true); eq((await until(a, a.resume()))[0], true);
      eq(openContexts(), 1); a.stop();
    }],
    ['audio: replaced during the countdown of a resume, the rest of the countdown is kept', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine();
      await until(a, a.unlock());
      a.play(buffer, { leadIn: 0.1 });
      await run(a, 0.5, { frame: () => a.songTime() });
      const p = a.pause();
      await until(a, a.resume({ delay: 2 }));
      await run(a, 0.5, { frame: () => a.songTime() });
      a._drop(); a.ensureContext();
      eq(a.songTime(), p); near(a._src.startArgs.when - current.currentTime, 1.5, 0.12); near(a._src.startArgs.offset, p + LAT, 1e-6);
      a.stop();
    }],
    ['audio: one touch makes several events, and a context takes a moment to wake: it is not thrown away meanwhile', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      nextMode = { lag: 60 };
      const a = new AudioEngine();
      a.ensureContext(); await run(a, 1.2);              // made at the start, first tap later
      for (let i = 0; i < 3; i++) { a.unlock(); await run(a, 0.02); }
      await run(a, 0.2); eq(made.length, 1, 'first tap'); eq(a.contextState, 'running');
      await run(a, 0.9);
      a.setBackground(true); await run(a, 0.2); a.setBackground(false); await run(a, 0.02); a.unlock();
      await run(a, 0.3); eq(made.length, 1, 'a tap just after a short look elsewhere'); eq(a.contextState, 'running');
      a.setBackground(true); a.setBackground(false);     // back before suspend() has taken effect
      await run(a, 0.3); eq(a.contextState, 'running', 'it does not stay asleep'); eq(made.length, 1);
    }],
    ['audio: contexts that run for a moment and die are not made for ever', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine();
      a.unlock(); await run(a, 0.2);
      a.playPreview(buffer, 10, 12);
      nextMode = { dies: 0.1 }; current.mode = { stuck: true };
      await run(a, 5);
      eq(made.length, 3, 'two tries'); ok(a.dead); eq(openContexts(), 1);
      nextMode = null; eq((await until(a, a.unlock()))[0], true); ok(!a.dead);
      a._rebuilds = 2; await run(a, 0.3); eq(a._rebuilds, 2); realT += 5; await run(a, 0.1); eq(a._rebuilds, 0, 'proven good: the count starts again');
      a.stopPreview(0);
    }],
    ['audio: a page that stood still is not a dead clock; a song without sound says so', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine(), told = [];
      a.onInterrupt = (why) => { told.push(why); };
      a.unlock(); await run(a, 0.2);
      a.play(buffer, { leadIn: 0.5 }); await run(a, 0.2);
      const t = current.currentTime;                     // some browsers tell the page the new time only after its next picture
      Object.defineProperty(current, 'currentTime', { get: () => t, configurable: true });
      realT += 1.5; a.levels(); delete current.currentTime;
      await run(a, 0.2); eq(told.length, 0); eq(made.length, 1);
      a._rebuilds = 2; a._builtAt = realT; current.mode = { stuck: true };
      await run(a, 1); eq(told.join(), 'stalled', 'also when no try is left'); eq(made.length, 1);
      a.stop(); told.length = 0; a._rebuilds = 0;
      nextMode = { deaf: true }; current.mode = nextMode; current._set('interrupted');
      a.play(buffer, { leadIn: 0.5 }); await run(a, 2.4);
      eq(told.join(), 'dead', 'a song that never gets going'); eq(openContexts(), 1);
      a.stop();
    }],
    ['audio: in a browser a new context may sleep until the next tap: it is not replaced again and again', async () => {
      const AudioEngine = await loadEngine();
      realT += 100;
      const a = new AudioEngine();
      await until(a, a.unlock());
      a.playPreview(buffer, 10, 12);
      nextMode = { deaf: true };
      away(a, 100);
      await run(a, 3);
      eq(made.length, 2); eq(openContexts(), 1); eq(a.contextState, 'suspended'); eq(a._pv.cycles.length, 1, 'one turn waits, not a pile of them');
      current.mode = {};
      eq((await until(a, a.unlock()))[0], true); eq(made.length, 2, 'the tap wakes it');
      a.stopPreview(0);
    }],
    ['audio: the faint tick of a cut: on the beat when a little early, at once otherwise, never late, as loud as the music lets it', async () => {
      const AudioEngine = await loadEngine();
      realT = 50;
      const data = new Float32Array(48000 * 20);
      for (let i = 48000 * 10; i < data.length; i++) data[i] = (i % 2 ? 1 : -1) * 0.05;           // 10 s of silence, then treble
      const song = { duration: 20, sampleRate: 48000, getChannelData: () => data }, a = new AudioEngine({ hitSound: 'light' });
      await a.unlock();
      const ctx = current, last = () => ctx.sources[ctx.sources.length - 1], to = (s) => { realT += s - a.songTime(); a.songTime(); };
      eq(a.hit({ t: 1, hand: 'L' }), 0, 'no song, no tick');
      a.play(song, { leadIn: 1 });
      to(4);
      const quiet = a.hit({ t: 4.04 + LAT, hand: 'L' }), beat = ctx.sources.find((x) => x.buffer === song).startArgs.when + 4.04 + LAT, s = last();
      ok(quiet > 0 && quiet < 0.05, `soft in the silence (${quiet})`);
      near(s.startArgs.when, beat, 1e-6, 'on the beat of the note'); ok(s.playbackRate.value < 1, 'the left thumb is a little lower');
      a.hit({ t: 4.3, hand: 'R' }); near(last().startArgs.when, ctx.currentTime, 1e-9, 'very early: at once'); ok(last().playbackRate.value > 1);
      a.hit({ t: 3.95, hand: 'R' }); near(last().startArgs.when, ctx.currentTime, 1e-9, 'late: at once');
      to(12);
      const loud = a.hit({ t: 12, hand: 'L' }), twin = a.hit({ t: 12, hand: 'R' });
      ok(loud > 2 * quiet && loud <= 0.15, `it follows the music (${loud})`); ok(twin < loud, 'the two of a double do not add up');
      a.setHitSound('strong'); ok(a.hit({ t: 12.1, hand: 'L' }) > 2 * loud - 1e-9);
      const n = ctx.sources.length;
      a.setHitSound('off'); eq(a.hit({ t: 12.1, hand: 'L' }), 0); a.hitSample(); eq(ctx.sources.length, n, 'off is silent');
      a.setHitSound('light'); a.hitSample(); eq(ctx.sources.length, n + 1);
      a.setOffsetMs(150); eq(a.hit({ t: 12.2, hand: 'L' }), 0, 'wireless headphones: no tick rather than a late one');
      a.setOffsetMs(0); a.pause(); eq(a.hit({ t: 12.3, hand: 'L' }), 0, 'paused');
    }],
  ];
}
