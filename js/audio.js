// Party Tunnel — audio engine and master clock (Web Audio API).
//
//   const audio = new AudioEngine({ volume, offsetMs });
//   audio.unlock()                      // call INSIDE the first user gesture (tap)
//   const ab = await audio.fetchSong(url, p => ...);  const buf = await audio.decode(ab);
//   audio.play(buf, { leadIn: PLAY.LEAD_IN });         // music starts leadIn s later (songTime < 0 before)
//   audio.play(buf, { leadIn: 1.4, offset: 32.5, rate: 0.7 });   // practice: a stretch, slower (both in song seconds)
//   audio.songTime()                    // smooth, monotonic song position of what the player HEARS now
//   audio.perfToSongTime(event.timeStamp)
//   audio.pause() / audio.resume({ delay }) / audio.stop() / audio.failEffect()
//   audio.levels() -> { bass, mid, high, rms } 0..1
//   audio.playPreview(buf, start, dur, { rate }) / audio.setPreviewRate(r) / audio.stopPreview()
//   audio.sfx('cut' | 'tick')           // the sounds of the menus
//   audio.setHitSound('off' | 'light' | 'strong') / audio.hit()   // the faint blow of a block that is cut
//   audio.setBackground(hidden)         // on visibilitychange, pagehide, pageshow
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
// (outputLatency || baseLatency) minus the user offset (settings.audioOffsetMs). In practice
// the music runs `rate` song seconds per real second (source.playbackRate, the pitch follows):
// latency and offset are real seconds, so they shift the song by seconds x rate.
//
// Coming back from the background (reported on iOS 27: no sound until the app was killed). WebKit can leave
// a context 'interrupted' for ever, with a resume() that never settles, or 'running' while its clock stands
// still, or running and simply silent (bugs 263627, 281566, 240646, 291892); nothing tells the last case
// from a healthy one. A new context alone may be as dead: audioSession.type = 'playback' also tells WebKit
// never to let go of the audio session (maybeDeactivateAudioSession() in its MediaSessionManagerInterface.cpp),
// so after iOS took it away WebKit may go on believing that it has it, and never ask for it again. So:
//   - hidden: the context is suspended and the type goes back to 'auto': WebKit can give the session back;
//   - hidden for more than a few seconds: a new context, whatever the old one says of itself;
//   - whenever sound is expected the clock is watched: one that stands still is replaced, a few times at most.
// What is playing lives here, not in the context (state, frozen time, preview, decoded songs), so a new
// context goes on from the same instant.

import { PLAY } from './config.js';

const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;

const CLOCK_WINDOW_S = 1.5;      // history used to find the best currentTime/performance offset
const CLOCK_DROP_RESET = 0.06;   // a sample this far below the best → discontinuity, restart the history
const CLOCK_SNAP = 0.05;         // re-sync instantly when the estimate is off by more than this
const CLOCK_SLEW = 0.08;         // otherwise converge by this fraction per poll
const CLOCK_MAX_AHEAD = 0.12;    // never extrapolate more than this past the last raw currentTime
const MAX_LATENCY = 0.5;

const FADE_IN_S = 0.25;          // a song that starts in the middle comes up in this time
const FADE_OUT_S = 0.06;         // a song that is replaced goes away in this time
const AHEAD_S = 0.03;            // a song that must sound at once begins this much ahead, and this much further on: "now" may be over already
const BEND_S = 0.01;             // a ramp that is being heard changes its course this much ahead
const AWAY_S = 3;                // hidden longer than this: the context is not trusted any more
const STUCK_S = 0.4;             // a running context whose clock stood still this long is dead
const LOOK_S = 0.25;             // between two looks at the clock no more than this counts: the page may have been the slow one
const STALL_S = 0.7;             // the same during a song, where a slow phone must not be taken for it
const WAKE_MS = [500, 350];      // time for the context to run, and for the new one that takes its place
const CLOSE_MS = 150;            // time for the old context to go before the new one is made
const WATCH_MS = 700;            // sound was asked for: look again after this long
const MAX_REBUILDS = 2;          // in a row without a tap: then only a tap tries again
const PROVEN_S = 5;              // a new context that still runs after this long was a good one: the count starts again
const ASKED_S = 0.4;             // a tap asked for sound: the taps that follow (one touch makes several) wait this long
const TAP_REBUILD_S = 1;         // and taps no more often than this
const DECODE_MAX_MS = 15000;     // an old context waits this long for the songs it is still decoding

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const PV_IN = 0.9, PV_OUT = 1.4, PV_GAP = 0.35;      // preview: fades and the pause between two turns, seconds
const SFX = {                    // bands of noise: [from Hz, to Hz, seconds, volume]
  cut: [[5200, 1800, 0.12, 0.5], [300, 1500, 0.8, 0.35]],
  tick: [[4200, 2200, 0.06, 0.16]],
};

// The blow of a cut, the same for every block, at the very moment of the cut: the block makes it, not the song. In time or not is up
// to the player (the client, 1 January 2027: «come se fosse il cubo che viene tagliato che fa il suono… una cosa più grave… l'impatto
// contro il cubo»; and very faint). A low body that falls, a harder one above it, and a little dust of noise; nothing that rings.
// Its level follows the music: BLOW.follow x what the song has between 250 and 1500 Hz in that moment. Measured on the 19 songs, at
// the cuts the body stands some 3 dB over the music around 300 Hz, and the sum keeps within full scale.
const BLOW = { S: 0.15, low: 0.07, high: 0.3, follow: 1.7, band: [250, 1500], look: 0.03 };
const BLOW_GAIN = { off: 0, light: 1, strong: 1.5 };
const BLOW_LATE_S = 0.14;        // sound that reaches the ear later than this (wireless headphones): better none than a late one

/** Value of the ramps [[time, value], ...] at time t. */
function levelAt(env, t) {
  for (let i = 1; i < env.length; i++) {
    const [a, x] = env[i - 1], [b, y] = env[i];
    if (t < b) return t <= a || b <= a ? x : x + ((y - x) * (t - a)) / (b - a);
  }
  return env[env.length - 1][1];
}

/**
 * The ramps `env` of a sound end here: from a moment ahead they go on another way. Ahead, and with what is before left alone:
 * to take away the ramp that is being heard leaves one silent sample in Chromium, a click. (cancelAndHoldAtTime() writes no
 * event on a flat stretch: the next ramp would start from a point in the past, with a click too.)
 * @returns {[number, number]} the moment, and the value there
 */
function bend(param, env, now) {
  const at = now + BEND_S, v = levelAt(env, at);
  if (env.length > 1 && env[0][0] <= at) {
    param.cancelScheduledValues(at);
    param.linearRampToValueAtTime(v, at);
    return [at, v];
  }
  param.cancelScheduledValues(0);                    // no ramp, or none that has begun
  param.setValueAtTime(v, now);
  return [now, v];
}

/** Fade out, whatever the ramps `env` are doing now. @returns {number} when it is over */
function fadeOut(param, env, now, dur) {
  const [at] = bend(param, env, now);
  param.linearRampToValueAtTime(0, at + dur);
  return at + dur;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = (p) => { if (p && p.catch) p.catch(() => {}); return p; };

/** 'playback': the silent switch does not mute the game. 'auto': WebKit may give the audio session back to iOS. */
function setSession(type) {
  try {
    const s = typeof navigator !== 'undefined' && navigator.audioSession;
    if (s && s.type !== type) s.type = type;
  } catch (e) { /* not supported */ }
}

export class AudioEngine {
  /** @param {{ volume?: number, offsetMs?: number }} [opts] */
  constructor(opts = {}) {
    this.ctx = null;
    this.supported = !!AC;
    this.unlocked = false;
    /** Called once when a song that plays loses its sound: with the state of the context, or 'stalled' (its clock stopped), or
     *  'dead' (there has been no sound since the start, after the tries). */
    this.onInterrupt = null;
    /** Contexts made so far (debug overlay): more than 1 means that one had to be replaced. */
    this.contexts = 0;

    this._volume = clamp(Number.isFinite(opts.volume) ? opts.volume : 1, 0, 1);
    this._offset = (Number.isFinite(opts.offsetMs) ? opts.offsetMs : 0) / 1000;

    // song playback
    this.state = 'idle';          // 'idle' | 'playing' | 'paused' | 'failing' | 'stopped'
    this._buffer = null;
    this._src = null;
    this._failSrc = null;         // song still fading out after failEffect()
    this._gain = null;            // the fades of _src, and their ramps
    this._env = null;
    this._rate = 1;               // song seconds per real second
    this._blowGain = BLOW_GAIN[opts.hitSound] ?? BLOW_GAIN.light;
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

    // is the context alive?
    this._bgSuspended = false;    // the page is hidden
    this._awayAt = 0;             // Date.now() when it was last seen in front (performance.now() may stand still while the phone sleeps)
    this._seenAt = 0;             // Date.now() of the last frame
    this._awayTimer = 0;
    this._beatRaw = -1;           // last currentTime seen, when (performance seconds), and for how long it has stood still
    this._lookAt = 0;
    this._stood = 0;
    this._alive = false;          // this context has been seen running
    this._askedAt = 0;            // when resume() was first asked of it inside a tap, since it last ran (0 = never)
    this._builtAt = -Infinity;
    this._rebuilds = 0;           // in a row, see MAX_REBUILDS
    this._waking = null;          // the attempt under way: promise of "is it running"
    this._watchTimer = 0;
    this._wait = 0;               // real seconds that the song must still wait, while there is no context
    this._told = false;           // onInterrupt was called for this interruption
    this._decodes = new Map();    // context -> songs it is decoding
    this._noise = null;

    this._gestureHooked = false;
    setSession('playback');
    this._hookGestures();
  }

  // ---- context ----------------------------------------------------------------
  /** Create the context and graph if needed (may start suspended until unlock()). */
  ensureContext() {
    if (this.ctx) return this.ctx;
    if (!AC) throw new Error('Web Audio non supportato');
    if (!this._bgSuspended) setSession('playback');
    let ctx;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
    this.ctx = ctx;
    this.contexts++;
    this._alive = false;
    this._askedAt = 0;
    this._builtAt = performance.now() / 1000;
    this._beat();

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
    this._resetClock();
    this._lat = null;

    let was = ctx.state;
    ctx.onstatechange = () => {
      if (ctx !== this.ctx) return;
      this._resetClock();
      this._beat();
      const st = ctx.state, before = was;
      was = st;
      if (st === 'running') { this._told = false; this._askedAt = 0; return; }
      if (this._bgSuspended) return;
      if (this.state === 'playing') this._interrupted(st);
      // The call is over, but nobody starts the context again for us. Or our own suspend() took effect only now that the
      // page is back in front.
      if (st === 'suspended' && before !== 'suspended') this._wake(false);
    };
    if (this._bgSuspended) this._suspend();          // made for a decode while nobody is looking: no sound yet
    this._revive();
    return ctx;
  }

  _interrupted(why) {
    if (this._told) return;
    this._told = true;
    if (typeof this.onInterrupt !== 'function') return;
    try { this.onInterrupt(why); } catch (e) { console.error(e); }
  }

  /** 'running' | 'suspended' | 'interrupted' | 'closed' | 'none' */
  get contextState() { return this.ctx ? this.ctx.state : 'none'; }
  isRunning() { return !!this.ctx && this.ctx.state === 'running'; }
  /** The context should sound and cannot: only a tap can try again. */
  get dead() { return this._rebuilds >= MAX_REBUILDS && !this._healthy(); }

  /**
   * Unlock audio. MUST be called synchronously inside a user gesture handler (iOS).
   * @returns {Promise<boolean>} resolves within about a second, true when the context is running.
   */
  unlock() {
    if (!AC) return Promise.resolve(false);
    this._hookGestures();
    if (this.unlocked && !this._bgSuspended && this._healthy()) return Promise.resolve(true);
    this._front();                      // a user gesture means the page is visible again
    const p = this._wake(true);
    this.unlocked = true;
    return p;
  }

  /** Safety net: any later tap resumes a context the system suspended/interrupted, and replaces a dead one. */
  _hookGestures() {
    if (this._gestureHooked || typeof document === 'undefined') return;
    this._gestureHooked = true;
    const kick = () => {
      if (this.ctx && this._healthy()) return;
      try { this.unlock(); } catch (e) { /* ignore */ }
    };
    for (const ev of ['touchend', 'pointerup', 'mousedown', 'keydown']) {
      document.addEventListener(ev, kick, { capture: true, passive: true });
    }
  }

  /** Try to get the context running (no-op when already running). Settles within about a second. */
  resumeContext() {
    if (!this.ctx && !this.contexts) return Promise.resolve(false);
    return this._wake(false);
  }

  /**
   * Page hidden / shown. Hidden: suspend the whole context (no music in the background, saves battery) and let iOS
   * have its audio session back. Shown again: resume, or start anew after a while (may need the next tap in a browser).
   */
  setBackground(hidden) {
    if (!hidden) { this._front(); if (this.contexts) this._wake(false); return; }
    if (this._bgSuspended) return;
    this._bgSuspended = true;
    this._awayAt = this._seenAt || Date.now();       // the last frame: iOS may freeze the page before it hears that it is hidden
    clearTimeout(this._watchTimer);
    if (this.ctx) this._suspend();
    setSession('auto');
    // Still awake after a while: let go of everything properly, before iOS takes it.
    clearTimeout(this._awayTimer);
    this._awayTimer = setTimeout(() => { if (this._bgSuspended && !this._decodes.size) this._drop(); }, AWAY_S * 1000);
  }

  /** In front again. After a long absence the old context goes, whatever it says of itself. */
  _front() {
    if (!this._bgSuspended) return;
    this._bgSuspended = false;
    clearTimeout(this._awayTimer);
    this._rebuilds = 0;
    const away = (Date.now() - this._awayAt) / 1000;
    this._seenAt = Date.now();
    if (this.ctx && !(away >= 0 && away < AWAY_S)) this._drop();
    else setSession('playback');
  }

  _suspend() { try { quiet(this.ctx.suspend()); } catch (e) { /* ignore */ } }

  // ---- is it alive? -----------------------------------------------------------
  /** The clock moves, or starts again. */
  _beat() {
    this._beatRaw = this.ctx.currentTime;
    this._lookAt = performance.now() / 1000;
    this._stood = 0;
  }
  /** Note whether the context's clock moves. @returns {number} for how many seconds it has stood still */
  _still() {
    const p = performance.now() / 1000;
    if (this.ctx.currentTime !== this._beatRaw) {
      this._beat();
      if (this.ctx.state === 'running') {
        this._alive = true;
        if (p - this._builtAt > PROVEN_S) this._rebuilds = 0;      // one that runs for a moment and dies again must not count as a cure
      }
    } else {
      this._stood += Math.min(p - this._lookAt, LOOK_S);
      this._lookAt = p;
    }
    return this._stood;
  }
  /** Running, and not known to stand still. */
  _healthy() { return this.isRunning() && this._still() < STUCK_S; }

  /** Every frame: a clock that stops in the middle of a song is an interruption that nobody announced. */
  _frame() {
    if (this._bgSuspended) return;
    this._seenAt = Date.now();
    if (!this.isRunning() || this._still() < STALL_S) return;
    if (this.state === 'playing' && this._alive) this._interrupted('stalled');
    if (!this.dead && (this.state === 'playing' || this._pv)) this._wake(false);
  }

  /** Sound is wanted: is it coming? A song that gets none says so ('dead'), or its notes would stand still without a word. */
  _expect() {
    if (this._bgSuspended || !this.ctx) return;
    this._still();
    clearTimeout(this._watchTimer);
    this._watchTimer = setTimeout(() => {
      if (this._bgSuspended || !this.ctx || this._healthy()) return;
      if (this.state === 'playing' || this._pv) {
        this._wake(false).then((ok) => { if (!ok && !this._bgSuspended && this.state === 'playing') this._interrupted('dead'); });
      }
    }, WATCH_MS);
  }

  /**
   * Get the context running, replacing it if it does not. All the callers share one attempt; what must happen inside a
   * tap happens at once, before this returns.
   * @param {boolean} tap  inside a user gesture
   * @returns {Promise<boolean>} is it really running? Within about a second, whatever the browser does.
   */
  _wake(tap) {
    if (this._bgSuspended) return Promise.resolve(false);
    if (!tap && !this._waking && this.ctx && this._healthy()) { this._expect(); return Promise.resolve(true); }
    if (!AC) return Promise.resolve(false);
    if (this.ctx) setSession('playback');            // without a context: after the old one is gone, in _attempt()
    try {
      if (tap) {
        if (this.ctx && this._replaceable() && performance.now() / 1000 - this._builtAt >= TAP_REBUILD_S) this._drop();
        this._resume(true);
      } else if (this.ctx && this.ctx.state !== 'closed') this._resume(false);
    } catch (e) { return Promise.resolve(false); }
    if (!this._waking) {
      this._waking = this._attempt().catch(() => false).then((ok) => { this._waking = null; return ok; });
    }
    return this._waking;
  }

  /** The context had its chance. (One that has never run may only be waiting for its first tap, in a browser.) */
  _replaceable() {
    const st = this.ctx.state;
    if (st === 'running') return this._still() >= STUCK_S;
    return st !== 'suspended' || (this._askedAt > 0 && performance.now() / 1000 - this._askedAt >= ASKED_S);
  }

  _resume(tap) {
    const ctx = this.ensureContext();
    if (tap) {
      try {
        // A 1-sample silent buffer played inside the gesture unlocks output on iOS.
        const b = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
      } catch (e) { /* ignore */ }
      if (!this._askedAt) this._askedAt = performance.now() / 1000;
    }
    if (ctx.state !== 'running') { try { quiet(ctx.resume()); } catch (e) { /* ignore */ } }
  }

  async _attempt() {
    for (let i = 0; ; i++) {
      if (!this.ctx) {
        // The old one first gets a moment to go: with no context left WebKit gives the audio session back, and the new one
        // really asks for it again. (A tap in the meantime makes the new one at once.)
        if (this._closing) await Promise.race([this._closing, sleep(CLOSE_MS)]);
        if (this._bgSuspended) return false;
        setSession('playback');
        this._resume(false);
      }
      if (await this._runs(WAKE_MS[i])) { this._expect(); return true; }
      if (this._bgSuspended) return false;
      if (!this.ctx) { if (i) return false; continue; }
      if (i || this._rebuilds >= MAX_REBUILDS || !(this._alive || this._replaceable())) return false;
      this._drop();
      this._rebuilds++;
    }
  }

  /** Wait until the context runs and its clock moves. */
  async _runs(ms) {
    let ctx = this.ctx, raw = ctx.currentTime;
    let t0 = performance.now();
    const steps = Math.ceil(ms / 25);
    for (let k = 0; k < steps; k++) {
      if (this.ctx !== ctx) {                        // replaced meanwhile, by a tap
        if (!this.ctx) return false;
        ctx = this.ctx; raw = ctx.currentTime;
        k = 0; t0 = performance.now();
      }
      if (ctx.state === 'running' && ctx.currentTime !== raw) { this._still(); return true; }
      if (ctx.state === 'closed' || this._bgSuspended) return false;
      this._still();
      await sleep(25);
      if (performance.now() - t0 > ms) break;
    }
    if (this.ctx !== ctx || ctx.state !== 'running') return false;
    if (ctx.currentTime !== raw) { this._still(); return true; }
    return performance.now() - t0 < ms / 2;          // no time went by here either: nothing to say against it
  }

  /** Let go of the context. What was playing is kept in this object and goes on in the next one: _revive(). */
  _drop() {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.state === 'playing') {
      const at = this.songTime();
      this._wait = Math.max(0, (at - this._rawSongTime()) / this._rate);    // a countdown was still running
      this._frozen = at;
    }
    if (this._pv) { clearTimeout(this._pv.timer); this._pv.cycles = []; }
    this._src = this._gain = this._failSrc = null;
    if (this._tail) { clearTimeout(this._tail.timer); this._tail = null; }
    this._master = this._mix = this._analyser = this._musicBus = this._previewBus = this._noise = this._blowBuf = null;
    this.ctx = null;
    ctx.onstatechange = null;                        // our own doing: not an interruption
    setSession('auto');                              // or WebKit keeps the session: see the top of the file
    this._closing = this._close(ctx);
  }

  async _close(ctx) {
    if (ctx.state === 'closed') return;
    if (this._decodes.has(ctx)) {                    // the songs it is decoding would be lost
      try { quiet(ctx.suspend()); } catch (e) { /* ignore */ }
      for (let ms = 0; ms < DECODE_MAX_MS && this._decodes.has(ctx); ms += 100) await sleep(100);
    }
    try { await quiet(ctx.close()); } catch (e) { /* ignore */ }
  }

  /** In a new context: whatever was playing goes on from the same instant. */
  _revive() {
    const now = this.ctx.currentTime;
    if (this.state === 'playing' && this._buffer) {
      const at = this._frozen;
      this._startSource(this._buffer, at + (this._latency() + this._offset) * this._rate, now + this._wait);
      this._floor = at;
    }
    this._wait = 0;
    if (this._pv) this._previewCycle(this._pv, now + 0.06);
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
    this._decodes.set(ctx, (this._decodes.get(ctx) || 0) + 1);       // it is not closed before the end
    return new Promise((resolve, reject) => {
      let settled = false;
      const end = (fn, v) => {
        if (settled) return;
        settled = true;
        const left = this._decodes.get(ctx) - 1;
        if (left > 0) this._decodes.set(ctx, left); else this._decodes.delete(ctx);
        fn(v);
      };
      const ok = (b) => end(resolve, b);
      const ko = (e) => end(reject, e || new Error('decodeAudioData failed'));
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

  _rawSongTime() { return (this._ctxNow() - this._T0 - this._latency() - this._offset) * this._rate; }

  /** Speed of the song: song seconds per real second. */
  get rate() { return this._rate; }

  /**
   * Current song time in seconds (negative during the lead-in). Smooth and
   * monotonic while playing; frozen while paused / failing / stopped.
   */
  songTime() {
    if (this.state !== 'playing' || !this.ctx) return this._frozen;
    const t = this._rawSongTime();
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
    return st - d * this._rate;
  }

  /** User audio offset in ms (+ = notes later). Applies live. */
  setOffsetMs(ms) {
    const v = (Number.isFinite(ms) ? ms : 0) / 1000;
    if (v === this._offset) return;
    if (this.state === 'playing') this._floor = -Infinity;
    else this._frozen -= (v - this._offset) * this._rate;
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
  /** Song position songPos (s) goes into the graph at the context time whenCtx. fade: it comes up in that many seconds. */
  _startSource(buffer, songPos, whenCtx, fade = 0) {
    const ctx = this.ctx;
    this._killSource();
    this._T0 = whenCtx - songPos / this._rate;
    // The sound card asks for its samples in batches: a start in the middle of one comes late, and the whole round with it.
    const wait = ctx.currentTime + AHEAD_S - whenCtx;
    if (wait > 0 && songPos > 0) { whenCtx += wait; songPos += wait * this._rate; }
    if (songPos >= buffer.duration) return;          // past the end: the clock alone keeps running
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffer;
    if (this._rate !== 1) src.playbackRate.value = this._rate;
    src.connect(g);
    g.connect(this._musicBus);
    this._env = [[whenCtx, 1]];
    if (fade > 0 && songPos > 0) {
      this._env = [[whenCtx, 0], [whenCtx + fade, 1]];
      g.gain.value = 0;                              // also before whenCtx: the first sample may come a hair earlier, and at full volume it clicks
      g.gain.setValueAtTime(0, whenCtx);
      g.gain.linearRampToValueAtTime(1, whenCtx + fade);
    }
    if (songPos >= 0) src.start(whenCtx, songPos);
    else src.start(this._T0, 0);
    this._src = src;
    this._gain = g;
  }

  /** The song that sounds makes room for the next one: gone in a moment, without the click of a cut wave. */
  _fadeSource() {
    const s = this._src, g = this._gain;
    this._src = this._gain = null;
    if (!s) return;
    const now = this.ctx.currentTime;
    try {
      const end = fadeOut(g.gain, this._env, now, FADE_OUT_S);
      s.onended = () => { try { g.disconnect(); } catch (e) { /* ignore */ } };
      s.stop(end + 0.02);
    } catch (e) { try { s.disconnect(); } catch (e2) { /* ignore */ } }
  }

  _killSource(when) {
    const s = this._src;
    this._src = this._gain = null;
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
   * Start a song. songTime() = offset - leadIn (minus latency/offset) right now and advances `rate` song seconds per real
   * second. Music before `offset` is heard as a run-in, if there is any. A song that is sounding fades out under it.
   * @param {{ leadIn?: number, offset?: number, rate?: number }} [o]  leadIn and offset in song seconds
   */
  play(buffer, { leadIn = PLAY.LEAD_IN, offset = 0, rate = 1 } = {}) {
    if (this.state === 'playing') this.state = 'stopped';      // a context made here must not take the old song up again
    this.stopPreview(0.2);
    const ctx = this.ensureContext();
    this._killFailing();
    this._killTail();
    this._resumeToken++;
    this._buffer = buffer;
    this._rate = rate > 0 ? rate : 1;
    this._told = false;
    const now = ctx.currentTime;
    const g = this._musicBus.gain;
    try { g.cancelScheduledValues(now); } catch (e) { /* ignore */ }
    g.value = 1;
    g.setValueAtTime(1, now);
    this._fadeSource();
    this._startSource(buffer, offset - leadIn, now, FADE_IN_S);  // position (offset - leadIn) at "now"
    this._floor = -Infinity;
    this.state = 'playing';
    this._frozen = offset - leadIn;
    if (!this._healthy()) this._wake(false);
    this._expect();
  }

  /**
   * Marathon: the next song takes over on the beat, while this one plays. `out`, in the time of this song, and `into`, in the time
   * of the next one (< 0: before its music begins), are the same instant: from now on songTime() counts in the next song, and so
   * is below `into` until then. Two different speeds are never heard together: the old song is cut dry on the beat and only
   * its last beat goes on as an echo, thinner and thinner, over a rush of air and a blow. Call it about a second ahead.
   * @returns {boolean} false: nothing is playing
   */
  mix(buffer, { out, into, bpm = 120 }) {
    if (this.state !== 'playing' || !this.ctx) return false;
    const ctx = this.ctx, now = ctx.currentTime, at = this._T0 + out / this._rate, src = this._src, g = this._gain;
    const shift = into - out, floor = this._floor;
    this._killTail();
    this._src = this._gain = null;
    this._buffer = buffer;
    this._startSource(buffer, into, at);
    this._floor = floor + shift;
    try { this._tail = this._echoOut(src, g, now, at, 60 / bpm); } catch (e) { console.warn('[audio] mix', e); if (src) try { src.stop(at); } catch (e2) { /* ignore */ } }
    return true;
  }

  /** The end of a song in a mix: see mix(). */
  _echoOut(src, g, now, at, beat) {
    const ctx = this.ctx, bus = this._musicBus, t0 = Math.max(now, at), all = [];
    const keep = (n) => { all.push(n); return n; };
    if (src) {
      const send = keep(ctx.createGain()), delay = keep(ctx.createDelay(2)), back = keep(ctx.createGain()), thin = keep(ctx.createBiquadFilter()), wet = keep(ctx.createGain());
      g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(1, now);
      g.gain.setValueAtTime(1, Math.max(now, t0 - 0.004)); g.gain.linearRampToValueAtTime(0, t0 + 0.012);
      send.gain.setValueAtTime(0, now); send.gain.setValueAtTime(0, Math.max(now, t0 - beat)); send.gain.linearRampToValueAtTime(1, Math.max(now, t0 - beat) + 0.01);
      send.gain.setValueAtTime(1, t0); send.gain.linearRampToValueAtTime(0, t0 + 0.012);
      delay.delayTime.value = beat; back.gain.value = 0.5; thin.type = 'highpass'; thin.frequency.setValueAtTime(260, t0); thin.frequency.exponentialRampToValueAtTime(3200, t0 + 5 * beat);
      wet.gain.setValueAtTime(0, now); wet.gain.setValueAtTime(0.5, t0); wet.gain.linearRampToValueAtTime(0, t0 + 6 * beat);
      src.connect(send); send.connect(delay); delay.connect(back); back.connect(delay); delay.connect(thin); thin.connect(wet); wet.connect(bus);
      src.stop(t0 + 0.05); all.push(src, g);
    }
    // the rush that carries over, and the blow on the first beat
    const rise = Math.max(0.05, Math.min(4 * beat, at - now)), noise = keep(ctx.createBufferSource()), band = keep(ctx.createBiquadFilter()), air = keep(ctx.createGain());
    noise.buffer = this._hiss(); noise.loop = true; band.type = 'bandpass'; band.Q.value = 0.9;
    band.frequency.setValueAtTime(500, t0 - rise); band.frequency.exponentialRampToValueAtTime(7500, t0); band.frequency.exponentialRampToValueAtTime(900, t0 + 1.1);
    air.gain.setValueAtTime(0.0001, t0 - rise); air.gain.exponentialRampToValueAtTime(0.14, t0); air.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
    noise.connect(band); band.connect(air); air.connect(bus); noise.start(t0 - rise); noise.stop(t0 + 1.2);
    const low = keep(ctx.createOscillator()), blow = keep(ctx.createGain());
    low.frequency.setValueAtTime(130, t0); low.frequency.exponentialRampToValueAtTime(36, t0 + 0.35);
    blow.gain.setValueAtTime(0, now); blow.gain.setValueAtTime(0, t0); blow.gain.linearRampToValueAtTime(0.3, t0 + 0.006); blow.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    low.connect(blow); blow.connect(bus); low.start(t0); low.stop(t0 + 0.75);
    return { at: t0, src, all, timer: setTimeout(() => this._killTail(), (t0 - now + 6 * beat + 0.6) * 1000) };
  }
  /** What is left of the song before. */
  _killTail() {
    const x = this._tail;
    this._tail = null;
    if (!x) return;
    clearTimeout(x.timer);
    for (const n of x.all) { try { n.disconnect(); } catch (e) { /* ignore */ } try { if (n.stop) n.stop(); } catch (e) { /* ignore */ } }
  }

  /** Pause: freezes songTime and stops the music. @returns {number} the frozen song time */
  pause() {
    this._resumeToken++;                // cancels a resume() still waiting for the context
    if (this.state !== 'playing') return this._frozen;
    this._frozen = this.songTime();
    this.state = 'paused';
    this._killSource();
    this._killTail();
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
    const asked = performance.now();
    return this.resumeContext().then((running) => {
      if (token !== this._resumeToken || this.state !== 'paused') return false;
      if (!running || !this.ctx) return false;
      const ctx = this.ctx;
      this._lat = null;
      const lat = this._latency();
      // counted from the call: the context may have taken a moment, and the player is watching a countdown
      const when = ctx.currentTime + Math.max(0, delay - (performance.now() - asked) / 1000);
      const pos = this._frozen + (lat + this._offset) * this._rate;  // music position heard at songTime = frozen
      this._resetClock();
      this._startSource(this._buffer, pos, when);
      this._floor = this._frozen;
      this.state = 'playing';
      this._told = false;
      this._expect();
      return true;
    });
  }

  /** Stop the song and let go of its audio (keeps the context alive). */
  stop() {
    if (this.state === 'playing') this._frozen = this.songTime();
    this._resumeToken++;
    this._killSource();
    this._killTail();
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
    const tail = this._tail;
    if (tail && tail.src && tail.at > now) {         // the next song of a marathon has not come in yet: it must not, and this one bends
      this._killSource();
      this._src = tail.src;
      clearTimeout(tail.timer);
      this._tail = null;
    }
    const s = this._src;
    try {
      if (s) {
        s.playbackRate.cancelScheduledValues(now);
        s.playbackRate.setValueAtTime(this._rate, now);
        s.playbackRate.linearRampToValueAtTime(0.32 * this._rate, now + duration);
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
    this._frame();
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
  /**
   * Loop a fragment of a song with fade in/out (song select screen).
   * @param {{ rate?: number }} [o]  its speed; start and dur are song seconds
   */
  playPreview(buffer, start = 0, dur = 12, { rate = 1 } = {}) {
    this.stopPreview(0.25);
    if (!buffer || !this.contexts) return;
    const st = clamp(Number.isFinite(start) ? start : 0, 0, Math.max(0, buffer.duration - 2));
    const len = clamp(Number.isFinite(dur) ? dur : 12, 2, buffer.duration - st);
    const pv = { buffer, st, len, rate: rate > 0 ? rate : 1, cycles: [], timer: 0 };
    this._pv = pv;
    if (!this.ctx) { if (!this._bgSuspended) this._wake(false); return; }      // between two contexts: the next one starts it
    this._previewCycle(pv, this.ctx.currentTime + 0.06);
    this._expect();
  }

  /** Speed of the preview that is sounding: at once, and the loop stays in order. */
  setPreviewRate(r) {
    const pv = this._pv;
    if (!pv || !(r > 0) || r === pv.rate) return;
    pv.rate = r;
    if (!this.ctx) return;
    clearTimeout(pv.timer);
    const now = this.ctx.currentTime;
    let next = null;
    for (const c of [...pv.cycles]) {
      if (c.end <= now) continue;                                  // over: only its onended is missing
      if (c.t0 > now) {                                            // waiting in the pause between two turns: made again
        this._endCycle(pv, c);
        next = next === null ? c.t0 : Math.min(next, c.t0);
        continue;
      }
      const done = c.pos + (now - c.at) * c.rate;
      c.pos = done; c.at = now; c.rate = r;
      c.end = now + Math.max(0.05, (pv.len - done) / r);
      try {
        c.s.playbackRate.cancelScheduledValues(now);
        c.s.playbackRate.setValueAtTime(r, now);
        this._fades(c, ...bend(c.g.gain, c.env, now));
      } catch (e) { /* ignore */ }
      if (next === null) next = c.end + PV_GAP;
    }
    if (next === null) next = now + 0.06;
    this._previewNext(pv, next);
  }

  /** One turn of the preview, from the context time `when`. */
  _previewCycle(pv, when) {
    const ctx = this.ctx;
    if (this._pv !== pv || !ctx) return;
    const g = ctx.createGain(), s = ctx.createBufferSource();
    g.connect(this._previewBus);
    s.buffer = pv.buffer;
    if (pv.rate !== 1) s.playbackRate.value = pv.rate;
    s.connect(g);
    const c = { s, g, t0: when, at: when, pos: 0, rate: pv.rate, end: when + pv.len / pv.rate, up: 0, env: null };
    c.up = when + Math.min(PV_IN, (c.end - when) * 0.3);
    g.gain.value = 0;                                // as in _startSource()
    g.gain.setValueAtTime(0, when);
    this._fades(c, when, 0);
    s.start(when, pv.st, pv.len);
    pv.cycles.push(c);
    s.onended = () => {
      const i = pv.cycles.indexOf(c);
      if (i >= 0) pv.cycles.splice(i, 1);
      try { g.disconnect(); } catch (e) { /* ignore */ }
    };
    this._previewNext(pv, c.end + PV_GAP);
  }

  /** The gain of a turn from the moment `at`, where it is `level`: up to full by c.up, down to nothing at c.end. */
  _fades(c, at, level) {
    const down = Math.max(at, c.end - Math.min(PV_OUT, (c.end - c.t0) * 0.4));
    const up = Math.min(c.up, down);
    c.env = [[at, level]];
    if (up > at) c.env.push([up, 1]);
    if (down > Math.max(up, at)) c.env.push([down, up > at ? 1 : level]);
    c.env.push([c.end, 0]);
    for (const [t, v] of c.env.slice(1)) c.g.gain.linearRampToValueAtTime(v, t);
  }

  /** Schedule the next turn shortly before it is due (timers are imprecise; ctx time is not). */
  _previewNext(pv, when) {
    clearTimeout(pv.timer);
    const ctx = this.ctx;
    pv.timer = setTimeout(() => {
      if (this._pv !== pv || this.ctx !== ctx) return;
      if (when - ctx.currentTime > 1) this._previewNext(pv, when);         // the context slept meanwhile
      else this._previewCycle(pv, Math.max(when, ctx.currentTime + 0.05));
    }, Math.max(50, (when - ctx.currentTime - 0.5) * 1000));
  }

  _endCycle(pv, c) {
    pv.cycles.splice(pv.cycles.indexOf(c), 1);
    c.s.onended = null;
    try { c.s.stop(0); } catch (e) { /* ignore */ }
    try { c.g.disconnect(); } catch (e) { /* ignore */ }
  }

  stopPreview(fade = 0.3) {
    const pv = this._pv;
    this._pv = null;
    if (!pv) return;
    clearTimeout(pv.timer);
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const { s, g, env } of pv.cycles) {
      try {
        s.stop(fadeOut(g.gain, env, now, Math.max(0.01, fade)) + 0.02);
      } catch (e) { /* ignore */ }
    }
  }

  get previewing() { return !!this._pv; }

  /** One second of white noise, made once. */
  _hiss() {
    if (!this._noise) {
      const ctx = this.ctx;
      this._noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this._noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return this._noise;
  }

  // ---- the blow of a cut ------------------------------------------------------------
  setHitSound(id) { this._blowGain = BLOW_GAIN[id] ?? BLOW_GAIN.light; }

  /** The sound, made once: always the same. */
  _blow() {
    if (!this._blowBuf) {
      const ctx = this.ctx, sr = ctx.sampleRate, n = Math.ceil(BLOW.S * sr), W = (2 * Math.PI) / sr;
      this._blowBuf = ctx.createBuffer(1, n, sr);
      const d = this._blowBuf.getChannelData(0), pole = (hz) => 1 - Math.exp(-W * hz), hi = pole(2600), lo = pole(700);
      let x = 7, a = 0, b = 0, c = 0, p = 0, q = 0, top = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        x = (x * 16807) % 2147483647;                                          // noise, the same each time
        a += hi * (x / 1073741823.5 - 1 - a); b += hi * (a - b); c += lo * (b - c);      // 700-2600 Hz
        p += W * (240 + 230 * Math.exp(-t / 0.016)); q += W * (700 + 360 * Math.exp(-t / 0.012));
        d[i] = Math.min(1, t / 0.0006, (n - i) / (0.02 * sr))
          * (0.9 * Math.sin(p) * Math.exp(-t / 0.05) + 0.9 * Math.sin(q) * Math.exp(-t / 0.026) + 3.2 * (b - c) * Math.exp(-t / 0.015));
        top = Math.max(top, Math.abs(d[i]));
      }
      for (let i = 0; i < n; i++) d[i] /= top || 1;
    }
    return this._blowBuf;
  }

  /** How loud the song is in BLOW.band from position t (s) on. */
  _body(t) {
    const buf = this._buffer;
    if (!buf) return 0;
    const d = buf.getChannelData(0), sr = buf.sampleRate, from = Math.max(0, Math.floor(t * sr)), to = Math.min(d.length, from + Math.floor(BLOW.look * sr));
    const lo = 1 - Math.exp((-2 * Math.PI * BLOW.band[0]) / sr), hi = 1 - Math.exp((-2 * Math.PI * BLOW.band[1]) / sr);
    let p = 0, q = 0, sum = 0;
    for (let i = from; i < to; i++) { p += hi * (d[i] - p); q += lo * (p - q); sum += (p - q) * (p - q); }
    return to > from ? Math.sqrt(sum / (to - from)) : 0;
  }

  /** A block was cut, now. @returns {number} the level of its sound, 0 = none */
  hit() {
    const ctx = this.ctx;
    if (!this._blowGain || !ctx || ctx.state !== 'running' || this.state !== 'playing' || this._latency() + this._offset > BLOW_LATE_S) return 0;
    const level = this._blowGain * clamp(BLOW.follow * this._body((ctx.currentTime - this._T0) * this._rate), BLOW.low, BLOW.high);
    this._strike(level);
    return level;
  }

  /** The sound alone: to hear what was chosen in the settings. */
  hitSample() { if (this._blowGain && this.ctx && this.ctx.state === 'running') this._strike(this._blowGain * 0.22); }

  _strike(level) {
    try {
      const ctx = this.ctx, s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = this._blow();
      g.gain.value = level;
      s.connect(g);
      g.connect(this._master);                       // past the analyser: the picture does not dance to it
      s.onended = () => { try { g.disconnect(); } catch (e) { /* ignore */ } };
      s.start();
    } catch (e) { /* never worth an error in a song */ }
  }

  // ---- menu sounds ----------------------------------------------------------------
  /** 'cut': the swipe on the menu cube. 'tick': a small choice. Straight to the volume: the picture does not dance to them. */
  sfx(kind) {
    const ctx = this.ctx, list = SFX[kind];
    if (!list || !ctx || ctx.state !== 'running') return;
    try {
      const t = ctx.currentTime;
      for (const [f0, f1, len, vol] of list) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = this._hiss();
        f.type = 'bandpass';
        f.Q.value = 1.4;
        f.frequency.setValueAtTime(f0, t);
        f.frequency.exponentialRampToValueAtTime(f1, t + len);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + len * 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        s.connect(f);
        f.connect(g);
        g.connect(this._master);
        s.onended = () => { try { g.disconnect(); } catch (e) { /* ignore */ } };
        s.start(t);
        s.stop(t + len);
      }
    } catch (e) { /* a sound of the menus is never worth an error */ }
  }
}
