// Party Tunnel — audio engine and master clock (Web Audio API).
//
//   const audio = new AudioEngine({ volume, offsetMs });
//   audio.unlock()                      // call INSIDE the first user gesture (tap)
//   const ab = await audio.fetchSong(url, p => ...);  const buf = await audio.decode(ab);
//   audio.play(buf, { leadIn: PLAY.LEAD_IN });         // music starts leadIn s later (songTime < 0 before)
//   audio.songTime()                    // smooth, monotonic song position of what the player HEARS now
//   audio.perfToSongTime(event.timeStamp)
//   audio.pause() / audio.resume({ delay }) / audio.stop() / audio.failEffect()
//   audio.levels() -> { bass, mid, high, rms } 0..1
//   audio.playPreview(buf, start, dur) / audio.stopPreview()
//
// iOS Safari specifics handled here: unlock with a 1-sample silent buffer inside
// a gesture, navigator.audioSession.type = 'playback' (the silent switch does not
// mute the game), the non-standard 'interrupted' context state (phone call, Siri,
// app switch), webkitAudioContext + callback-form decodeAudioData fallbacks, and a
// resume-on-next-gesture safety net.
//
// Clock: AudioContext.currentTime advances in chunks (render quanta, larger on
// iOS), so it is extrapolated with performance.now() between changes using the
// best (max) clock offset seen over a short window, re-synced gently, never going
// backwards. songTime = position of the music being heard = graph position minus
// (outputLatency || baseLatency) minus the user offset (settings.audioOffsetMs).

import { PLAY } from './config.js';

const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;

const CLOCK_WINDOW_S = 1.5;      // history used to find the best currentTime/performance offset
const CLOCK_DROP_RESET = 0.06;   // a sample this far below the best → discontinuity, restart the history
const CLOCK_SNAP = 0.05;         // re-sync instantly when the estimate is off by more than this
const CLOCK_SLEW = 0.08;         // otherwise converge by this fraction per poll
const CLOCK_MAX_AHEAD = 0.12;    // never extrapolate more than this past the last raw currentTime
const MAX_LATENCY = 0.5;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function setSessionPlayback() {
  try {
    const s = typeof navigator !== 'undefined' && navigator.audioSession;
    if (s && s.type !== 'playback') s.type = 'playback';
  } catch (e) { /* not supported */ }
}

export class AudioEngine {
  /** @param {{ volume?: number, offsetMs?: number }} [opts] */
  constructor(opts = {}) {
    this.ctx = null;
    this.supported = !!AC;
    this.unlocked = false;
    /** Called when the system suspends/interrupts the context while a song is playing. */
    this.onInterrupt = null;

    this._volume = clamp(Number.isFinite(opts.volume) ? opts.volume : 1, 0, 1);
    this._offset = (Number.isFinite(opts.offsetMs) ? opts.offsetMs : 0) / 1000;

    // song playback
    this.state = 'idle';          // 'idle' | 'playing' | 'paused' | 'failing' | 'stopped'
    this._buffer = null;
    this._src = null;
    this._failSrc = null;         // song still fading out after failEffect()
    this._T0 = 0;                 // context time at which music position 0 is played into the graph
    this._frozen = 0;             // songTime while not playing
    this._floor = -Infinity;      // monotonic guard
    this._resumeToken = 0;

    // clock smoothing
    this._lastRaw = -1;
    this._win = [];               // flat [perfSec, offset, perfSec, offset, ...]
    this._winMax = 0;
    this._base = null;
    this._lat = null;             // smoothed output latency

    // levels
    this._lv = { bass: 0, mid: 0, high: 0, rms: 0 };
    this._lvStamp = 0;
    this._fbuf = null;
    this._tbuf = null;
    this._bands = null;

    // preview
    this._pv = null;

    this._bgSuspended = false;
    this._gestureHooked = false;
    setSessionPlayback();
    this._hookGestures();
  }

  // ---- context ----------------------------------------------------------------
  /** Create the context and graph if needed (may start suspended until unlock()). */
  ensureContext() {
    if (this.ctx) return this.ctx;
    if (!AC) throw new Error('Web Audio non supportato');
    setSessionPlayback();
    let ctx;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
    this.ctx = ctx;

    // music / preview → mix → analyser (pass-through, before the volume so levels do not
    // depend on it) → master volume → speakers
    this._mix = ctx.createGain();
    this._analyser = ctx.createAnalyser();
    this._analyser.fftSize = 1024;
    this._analyser.smoothingTimeConstant = 0.5;
    this._analyser.minDecibels = -90;
    this._analyser.maxDecibels = -20;
    this._master = ctx.createGain();
    this._master.gain.value = this._volume;
    this._mix.connect(this._analyser);
    this._analyser.connect(this._master);
    this._master.connect(ctx.destination);

    this._musicBus = ctx.createGain();
    this._musicBus.connect(this._mix);
    this._previewBus = ctx.createGain();
    this._previewBus.connect(this._mix);

    this._fbuf = new Uint8Array(this._analyser.frequencyBinCount);
    this._tbuf = new Uint8Array(512);
    const hz = ctx.sampleRate / this._analyser.fftSize;
    const bin = (f) => clamp(Math.round(f / hz), 1, this._analyser.frequencyBinCount - 1);
    this._bands = {
      bass: [bin(35), Math.max(bin(35) + 1, bin(140))],
      mid: [bin(300), bin(2200)],
      high: [bin(3500), bin(12000)],
    };

    ctx.onstatechange = () => {
      this._resetClock();
      const st = ctx.state;
      if (st !== 'running' && this.state === 'playing' && !this._bgSuspended) {
        if (typeof this.onInterrupt === 'function') {
          try { this.onInterrupt(st); } catch (e) { console.error(e); }
        }
      }
    };
    return ctx;
  }

  /** 'running' | 'suspended' | 'interrupted' | 'closed' | 'none' */
  get contextState() { return this.ctx ? this.ctx.state : 'none'; }
  isRunning() { return !!this.ctx && this.ctx.state === 'running'; }

  /**
   * Unlock audio. MUST be called synchronously inside a user gesture handler (iOS).
   * @returns {Promise<boolean>} resolves true when the context is running.
   */
  unlock() {
    if (!AC) return Promise.resolve(false);
    setSessionPlayback();
    this._bgSuspended = false;          // a user gesture means the page is visible again
    const ctx = this.ensureContext();
    try {
      // A 1-sample silent buffer played inside the gesture unlocks output on iOS.
      const b = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.start(0);
    } catch (e) { /* ignore */ }
    let p;
    try { p = ctx.state !== 'running' && ctx.resume ? ctx.resume() : null; } catch (e) { p = null; }
    this.unlocked = true;
    this._hookGestures();
    return Promise.resolve(p).catch(() => {}).then(() => ctx.state === 'running');
  }

  /** Safety net: any later tap resumes a context the system suspended/interrupted. */
  _hookGestures() {
    if (this._gestureHooked || typeof document === 'undefined') return;
    this._gestureHooked = true;
    const kick = () => {
      const ctx = this.ctx;
      if (ctx && (ctx.state === 'running' || ctx.state === 'closed')) return;
      try { this.unlock(); } catch (e) { /* ignore */ }
    };
    for (const ev of ['touchend', 'pointerup', 'mousedown', 'keydown']) {
      document.addEventListener(ev, kick, { capture: true, passive: true });
    }
  }

  /** Try to get the context running (no-op when already running). */
  resumeContext() {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return Promise.resolve(this.isRunning());
    setSessionPlayback();
    let p;
    try { p = ctx.resume(); } catch (e) { p = null; }
    return Promise.resolve(p).catch(() => {}).then(() => this.isRunning());
  }

  /**
   * Page hidden / shown. Hidden: suspend the whole context (no music in the
   * background, saves battery). Shown: try to resume (may need the next tap on iOS).
   */
  setBackground(hidden) {
    const ctx = this.ctx;
    this._bgSuspended = !!hidden;
    if (!ctx) return;
    if (hidden) {
      if (ctx.state === 'running') { try { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } }
    } else {
      this.resumeContext();
    }
  }

  // ---- loading ----------------------------------------------------------------
  /**
   * Download a file with progress. Aborts when no data arrives for idleTimeoutMs or when the
   * optional AbortSignal fires.
   * @returns {Promise<ArrayBuffer>}
   */
  async fetchSong(url, onProgress, { idleTimeoutMs = 20000, signal } = {}) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const onAbort = () => { if (ctrl) ctrl.abort(); };
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
    let timer = 0;
    const arm = () => {
      clearTimeout(timer);
      if (ctrl) timer = setTimeout(() => ctrl.abort(), idleTimeoutMs);
    };
    arm();
    try {
      const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      const total = +(res.headers.get('content-length') || 0);
      const report = (f) => { if (onProgress) { try { onProgress(clamp(f, 0, 1)); } catch (e) { /* ignore */ } } };
      if (!res.body || typeof res.body.getReader !== 'function' || !(total > 0)) {
        const ab = await res.arrayBuffer();
        report(1);
        return ab;
      }
      const reader = res.body.getReader();
      let buf = new Uint8Array(total);
      let loaded = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        arm();
        if (loaded + value.length > buf.length) {       // content-length lied (compression…)
          const nb = new Uint8Array(Math.max(buf.length * 2, loaded + value.length));
          nb.set(buf.subarray(0, loaded));
          buf = nb;
        }
        buf.set(value, loaded);
        loaded += value.length;
        report(loaded / total);
      }
      report(1);
      return loaded === buf.length ? buf.buffer : buf.slice(0, loaded).buffer;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  /**
   * Decode compressed audio. The ArrayBuffer is detached by the browser: pass a
   * copy (ab.slice(0)) if you need to keep it.
   * @returns {Promise<AudioBuffer>}
   */
  decode(arrayBuffer) {
    const ctx = this.ensureContext();
    return new Promise((resolve, reject) => {
      let settled = false;
      const ok = (b) => { if (!settled) { settled = true; resolve(b); } };
      const ko = (e) => { if (!settled) { settled = true; reject(e || new Error('decodeAudioData failed')); } };
      try {
        const p = ctx.decodeAudioData(arrayBuffer, ok, ko);   // callback form works everywhere (old Safari)
        if (p && typeof p.then === 'function') p.then(ok, ko);
      } catch (e) { ko(e); }
    });
  }

  // ---- master clock -----------------------------------------------------------
  _resetClock() {
    this._win.length = 0;
    this._lastRaw = -1;
    this._base = null;
  }

  /** Smoothed context time "now" (seconds, context clock). */
  _ctxNow() {
    const ctx = this.ctx;
    const raw = ctx.currentTime;
    const p = performance.now() / 1000;
    if (raw !== this._lastRaw) {
      this._lastRaw = raw;
      const inst = raw - p;
      const w = this._win;
      if (w.length && inst < this._winMax - CLOCK_DROP_RESET) w.length = 0;   // discontinuity
      w.push(p, inst);
      let cut = 0;
      while (cut < w.length - 2 && w[cut] < p - CLOCK_WINDOW_S) cut += 2;
      if (cut) w.splice(0, cut);
      let m = -Infinity;
      for (let i = 1; i < w.length; i += 2) if (w[i] > m) m = w[i];
      this._winMax = m;
    }
    if (!this._win.length) return raw;
    const target = this._winMax;
    if (this._base === null || Math.abs(target - this._base) > CLOCK_SNAP) this._base = target;
    else this._base += (target - this._base) * CLOCK_SLEW;
    const t = p + this._base;
    return Math.min(t, raw + CLOCK_MAX_AHEAD);
  }

  /** Output latency (s), smoothed so estimate updates do not jerk the clock. */
  _latency() {
    const ctx = this.ctx;
    let l = 0;
    if (ctx) {
      const o = ctx.outputLatency, b = ctx.baseLatency;
      l = Number.isFinite(o) && o > 0 ? o : Number.isFinite(b) && b > 0 ? b : 0;
    }
    l = clamp(l, 0, MAX_LATENCY);
    if (this._lat === null || Math.abs(l - this._lat) > 0.1) this._lat = l;
    else this._lat += (l - this._lat) * 0.02;
    return this._lat;
  }

  /** { output, base, used } latency values in seconds (debug overlay). */
  latencyInfo() {
    const ctx = this.ctx;
    return {
      output: ctx && Number.isFinite(ctx.outputLatency) ? ctx.outputLatency : null,
      base: ctx && Number.isFinite(ctx.baseLatency) ? ctx.baseLatency : null,
      used: this._lat || 0,
      offset: this._offset,
    };
  }

  /**
   * Current song time in seconds (negative during the lead-in). Smooth and
   * monotonic while playing; frozen while paused / failing / stopped.
   */
  songTime() {
    if (this.state !== 'playing' || !this.ctx) return this._frozen;
    const t = this._ctxNow() - this._T0 - this._latency() - this._offset;
    const out = t < this._floor ? this._floor : t;
    this._floor = out;
    return out;
  }

  /** Convert a performance.now()-based timestamp (e.g. event.timeStamp) to song time. */
  perfToSongTime(perfMs) {
    if (this.state !== 'playing' || !this.ctx) return this._frozen;
    const now = performance.now();
    const st = this.songTime();
    let d = (now - perfMs) / 1000;
    if (!(d > -0.05 && d < 1)) d = 0;          // implausible timestamp: treat as "now"
    return st - d;
  }

  /** User audio offset in ms (+ = notes later). Applies live. */
  setOffsetMs(ms) {
    const v = (Number.isFinite(ms) ? ms : 0) / 1000;
    if (v === this._offset) return;
    if (this.state === 'playing') this._floor = -Infinity;
    else this._frozen -= v - this._offset;
    this._offset = v;
  }

  setVolume(v) {
    this._volume = clamp(Number.isFinite(v) ? v : 1, 0, 1);
    if (this._master) {
      const now = this.ctx.currentTime;
      try {
        this._master.gain.cancelScheduledValues(now);
        this._master.gain.setTargetAtTime(this._volume, now, 0.03);
      } catch (e) { this._master.gain.value = this._volume; }
    }
  }

  // ---- song playback ----------------------------------------------------------
  _startSource(buffer, songPos, whenCtx) {
    // songPos: music position (s) that must be heard at the graph time whenCtx.
    const ctx = this.ctx;
    this._killSource();
    this._T0 = whenCtx - songPos;
    if (songPos >= buffer.duration) return;          // past the end: the clock alone keeps running
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this._musicBus);
    if (songPos >= 0) src.start(whenCtx, songPos);
    else src.start(this._T0, 0);
    this._src = src;
  }

  _killSource(when) {
    const s = this._src;
    this._src = null;
    if (!s) return;
    try { s.stop(when || 0); } catch (e) { /* not started / already stopped */ }
    try { if (!when) s.disconnect(); } catch (e) { /* ignore */ }
  }

  /** Cut a fail effect short: with the page hidden meanwhile, its tail would play over the next song. */
  _killFailing() {
    const s = this._failSrc;
    this._failSrc = null;
    if (!s) return;
    try { s.stop(); } catch (e) { /* already stopped */ }
    try { s.disconnect(); } catch (e) { /* ignore */ }
  }

  /**
   * Start a song. songTime() = -leadIn (minus latency/offset) right now; the music
   * itself starts leadIn seconds later.
   */
  play(buffer, { leadIn = PLAY.LEAD_IN, offset = 0 } = {}) {
    const ctx = this.ensureContext();
    this.stopPreview(0.2);
    this._killFailing();
    this._resumeToken++;
    this._buffer = buffer;
    const g = this._musicBus.gain;
    try { g.cancelScheduledValues(ctx.currentTime); } catch (e) { /* ignore */ }
    g.value = 1;
    g.setValueAtTime(1, ctx.currentTime);
    const now = ctx.currentTime;
    this._startSource(buffer, offset - leadIn, now);  // position (offset - leadIn) at "now"
    this._floor = -Infinity;
    this.state = 'playing';
    this._frozen = offset - leadIn;
    if (ctx.state !== 'running') this.resumeContext();
  }

  /** Pause: freezes songTime and stops the music. @returns {number} the frozen song time */
  pause() {
    this._resumeToken++;                // cancels a resume() still waiting for the context
    if (this.state !== 'playing') return this._frozen;
    this._frozen = this.songTime();
    this.state = 'paused';
    this._killSource();
    return this._frozen;
  }

  /**
   * Resume after pause(). The music restarts exactly where songTime froze, `delay`
   * seconds from now (songTime stays frozen until then → perfect sync).
   * Call it inside the "resume" tap so iOS lets the context run again.
   * @returns {Promise<boolean>} true once playback is scheduled
   */
  resume({ delay = 0 } = {}) {
    if (this.state !== 'paused' || !this._buffer) return Promise.resolve(false);
    const token = ++this._resumeToken;
    return this.resumeContext().then((running) => {
      if (token !== this._resumeToken || this.state !== 'paused') return false;
      if (!running) return false;
      const ctx = this.ctx;
      this._lat = null;
      const lat = this._latency();
      const when = ctx.currentTime + Math.max(0, delay);
      const pos = this._frozen + lat + this._offset;  // music position heard at songTime = frozen
      this._resetClock();
      this._startSource(this._buffer, pos, when);
      this._floor = this._frozen;
      this.state = 'playing';
      return true;
    });
  }

  /** Stop the song and let go of its audio (keeps the context alive). */
  stop() {
    if (this.state === 'playing') this._frozen = this.songTime();
    this._resumeToken++;
    this._killSource();
    this._killFailing();
    this._buffer = null;
    if (this.state !== 'idle') this.state = 'stopped';
  }

  /** Fail: pitch/rate ramp down + fade out, then stop. songTime freezes. */
  failEffect(duration = 1.6) {
    if (this.state !== 'playing' || !this.ctx) { this.stop(); return; }
    this._frozen = this.songTime();
    this.state = 'failing';
    this._resumeToken++;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const s = this._src;
    try {
      if (s) {
        s.playbackRate.cancelScheduledValues(now);
        s.playbackRate.setValueAtTime(1, now);
        s.playbackRate.linearRampToValueAtTime(0.32, now + duration);
      }
      const g = this._musicBus.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(1, now);
      g.linearRampToValueAtTime(0.0001, now + duration);
    } catch (e) { /* ignore */ }
    this._killSource(now + duration + 0.05);
    this._failSrc = s;
  }

  // ---- levels -------------------------------------------------------------------
  /** Live loudness per band, 0..1 (cheap: one analyser read per ~frame). Reused object. */
  levels() {
    const lv = this._lv;
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    const dtMs = now - this._lvStamp;
    if (dtMs < 6) return lv;
    this._lvStamp = now;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this._analyser) {
      lv.bass *= 0.85; lv.mid *= 0.85; lv.high *= 0.85; lv.rms *= 0.85;
      return lv;
    }
    const f = this._fbuf;
    this._analyser.getByteFrequencyData(f);
    const avg = (r) => {
      let s = 0;
      for (let i = r[0]; i <= r[1]; i++) s += f[i];
      return s / ((r[1] - r[0] + 1) * 255);
    };
    const B = this._bands;
    // byte data is linear in dB over [-90, -20]; map each band's useful range to 0..1
    // (ranges tuned on both tracks: median ≈ 0.45–0.5, 95th percentile ≈ 0.85–1)
    const bass = clamp((avg(B.bass) - 0.52) / 0.44, 0, 1);
    const mid = clamp((avg(B.mid) - 0.5) / 0.18, 0, 1);
    const high = clamp((avg(B.high) - 0.3) / 0.26, 0, 1);
    const t = this._tbuf;
    this._analyser.getByteTimeDomainData(t);
    let ss = 0;
    for (let i = 0; i < t.length; i++) { const v = (t[i] - 128) / 128; ss += v * v; }
    const rms = clamp((Math.sqrt(ss / t.length) - 0.1) / 0.3, 0, 1);
    // frame-rate independent attack/release
    const k = clamp(dtMs / 16.7, 0.25, 4);
    const att = 1 - Math.pow(1 - 0.6, k), rel = 1 - Math.pow(1 - 0.14, k);
    const sm = (a, b) => a + (b - a) * (b > a ? att : rel);
    lv.bass = sm(lv.bass, bass);
    lv.mid = sm(lv.mid, mid);
    lv.high = sm(lv.high, high);
    lv.rms = sm(lv.rms, rms);
    return lv;
  }

  // ---- preview ------------------------------------------------------------------
  /** Loop a fragment of a song with fade in/out (song select screen). */
  playPreview(buffer, start = 0, dur = 12) {
    this.stopPreview(0.25);
    if (!buffer || !this.ctx) return;
    const ctx = this.ctx;
    const st = clamp(Number.isFinite(start) ? start : 0, 0, Math.max(0, buffer.duration - 2));
    const len = clamp(Number.isFinite(dur) ? dur : 12, 2, buffer.duration - st);
    const FADE_IN = 0.9, FADE_OUT = 1.4, GAP = 0.35;
    const pv = { nodes: [], timer: 0 };
    this._pv = pv;
    const cycle = (when) => {
      if (this._pv !== pv) return;
      const g = ctx.createGain();
      g.connect(this._previewBus);
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.connect(g);
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(1, when + FADE_IN);
      g.gain.setValueAtTime(1, when + len - FADE_OUT);
      g.gain.linearRampToValueAtTime(0, when + len);
      s.start(when, st, len);
      const node = { s, g };
      pv.nodes.push(node);
      s.onended = () => {
        const i = pv.nodes.indexOf(node);
        if (i >= 0) pv.nodes.splice(i, 1);
        try { g.disconnect(); } catch (e) { /* ignore */ }
      };
      const next = when + len + GAP;
      // schedule the next cycle shortly before it is due (timers are imprecise; ctx time is not)
      pv.timer = setTimeout(() => cycle(Math.max(next, ctx.currentTime + 0.05)),
        Math.max(50, (next - ctx.currentTime - 0.5) * 1000));
    };
    cycle(ctx.currentTime + 0.06);
  }

  stopPreview(fade = 0.3) {
    const pv = this._pv;
    this._pv = null;
    if (!pv || !this.ctx) return;
    clearTimeout(pv.timer);
    const now = this.ctx.currentTime;
    for (const { s, g } of pv.nodes) {
      try {
        if (typeof g.gain.cancelAndHoldAtTime === 'function') g.gain.cancelAndHoldAtTime(now);
        else { const v = g.gain.value; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(v, now); }
        g.gain.linearRampToValueAtTime(0, now + Math.max(0.01, fade));
        s.stop(now + Math.max(0.01, fade) + 0.02);
      } catch (e) { /* ignore */ }
    }
  }

  get previewing() { return !!this._pv; }
}
