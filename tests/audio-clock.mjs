// AudioEngine clock tests with a fake AudioContext whose currentTime advances in
// coarse chunks (like iOS) and a controllable performance.now().
const CHUNK = 1024 / 48000;            // ≈ 21 ms render chunks
const LAT = 0.025;

let realT = 0;                         // "wall clock" seconds driving both clocks
let current = null;

class Param {
  constructor(v) { this.value = v; }
  setValueAtTime(v) { this.value = v; } linearRampToValueAtTime(v) { this.value = v; }
  cancelScheduledValues() {} setTargetAtTime(v) { this.value = v; } cancelAndHoldAtTime() {}
}
class Node { connect() {} disconnect() {} }
class Source extends Node {
  constructor(ctx) { super(); this.ctx = ctx; this.playbackRate = new Param(1); this.buffer = null; this.startArgs = null; this.stopped = false; }
  start(when = 0, offset = 0, dur) { this.startArgs = { when, offset, dur }; this.ctx.sources.push(this); }
  stop() { this.stopped = true; }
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
  }
  _tick() {
    if (this.state === 'running') this._audio += realT - this._lastReal;
    this._lastReal = realT;
  }
  get currentTime() { this._tick(); return Math.floor(this._audio / CHUNK) * CHUNK; }
  _set(st) { this._tick(); if (this.state !== st) { this.state = st; if (this.onstatechange) this.onstatechange(); } }
  resume() { this._set('running'); return Promise.resolve(); }
  suspend() { this._set('suspended'); return Promise.resolve(); }
  createGain() { const n = new Node(); n.gain = new Param(1); return n; }
  createAnalyser() {
    const n = new Node();
    Object.assign(n, { fftSize: 1024, frequencyBinCount: 512, smoothingTimeConstant: 0, minDecibels: -100, maxDecibels: -30,
      getByteFrequencyData(a) { a.fill(200); }, getByteTimeDomainData(a) { a.fill(160); } });
    return n;
  }
  createBuffer() { return { duration: 0 }; }
  createBufferSource() { return new Source(this); }
  decodeAudioData(ab, ok) { const b = { duration: 180 }; setTimeout(() => ok(b), 0); return Promise.resolve(b); }
}

async function loadEngine() {
  globalThis.window = globalThis.window || {};
  globalThis.window.AudioContext = FakeAC;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => realT * 1000 }, configurable: true, writable: true });
  const { AudioEngine } = await import('../js/audio.js');
  return AudioEngine;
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
  ];
}
