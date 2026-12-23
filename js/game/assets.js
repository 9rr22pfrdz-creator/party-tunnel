// Party Tunnel — charts and song audio: on-demand loading, polite background preload, memory
// limits. No DOM: every fetch / decode is injected, so the policy is Node-testable.
//
//   const assets = createAssets({ fetchBytes, decode, fetchMap, canWarm });
//   assets.setCatalog(songs, oldSongs);  // two separate lists, one memory budget (oldSongs: LEGACY-SHELF)
//   assets.focus(songId, diffId)      // the player is looking at this song: load it first, then neighbours
//   assets.loadMap(songId, diffId)    // Promise<map>          (cached; a failure can be retried)
//   assets.getBuffer(songId)          // Promise<AudioBuffer>  (cached; downloads if needed)
//
// Policy (the catalog may hold ~25 songs = ~100 charts + ~60 MB of audio):
//   - the focused song always comes first: its charts and audio start at once, and a background
//     download of another song that is not nearly done is aborted so it does not compete;
//   - then, one song at a time, the neighbours (preloadOrder): charts first, then audio;
//   - audio is decoded only for the focused song and, when canWarm() allows it (song select, idle),
//     for the songs right next to it. Decoded audio is ~23 MB per minute, hence the budget.
//     Decodes run one at a time and cannot be stopped: one nobody waits for any more when its turn
//     comes is skipped (getBuffer rejects with 'superseded'), so the song finally chosen goes next.

import { preloadOrder } from './catalog.js';

const DECODED_BUDGET = 128 * 1024 * 1024;  // bytes of decoded audio kept (focused + playing always stay)
const MAX_COMPRESSED = 8;                  // downloaded files kept in memory (~2.2 MB each)
const KEEP_PROGRESS = 0.7;                 // a download past this point is left to finish
const WARM_DELAY_MS = 1500;                // calm time on a song before its neighbours are decoded
const DECODE_TIMEOUT_MS = 20000;           // a decoder that never answers must not block the queue

const noop = () => {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const bufferBytes = (b) => (b ? (b.length || 0) * (b.numberOfChannels || 2) * 4 : 0);

export function createAssets({
  fetchBytes,                  // (url, { signal, onProgress }) => Promise<ArrayBuffer>
  decode,                      // (ArrayBuffer) => Promise<AudioBuffer>  (may detach its argument)
  fetchMap,                    // (song, diffId) => Promise<map>
  canWarm = () => false,       // may neighbours be decoded right now?
  isPinned = () => false,      // songs whose decoded audio must stay (being played)
  onBackgroundError = noop,    // (songId, what, error)
  preload = {},                // preloadOrder options
  warmDelayMs = WARM_DELAY_MS,
  decodedBudget = DECODED_BUDGET,
} = {}) {
  let songs = [];
  let oldSongs = [];           // LEGACY-SHELF: never in the same background run as `songs`
  let focusId = null;
  let calmSince = 0;           // when the player last moved to a song
  let generation = 0;          // background run in charge (older ones stop at their next step)
  let running = false;
  let clock = 0;
  let decodeChain = Promise.resolve();
  const audio = new Map();     // songId -> { bytes, done, job, progress, buffer, decoding, used }
  const maps = new Map();      // 'song:diff' -> { promise, done }

  const song = (id) => songs.find((s) => s.id === id) || oldSongs.find((s) => s.id === id) || null;   // LEGACY-SHELF: oldSongs
  function entry(id) {
    let a = audio.get(id);
    if (!a) { a = { bytes: null, done: false, job: null, progress: 0, buffer: null, decoding: null, used: 0 }; audio.set(id, a); }
    return a;
  }

  // ---- charts ---------------------------------------------------------------------
  function loadMap(id, diffId) {
    const key = `${id}:${diffId}`;
    let m = maps.get(key);
    if (!m) {
      const s = song(id);
      if (!s) return Promise.reject(new Error(`unknown song ${id}`));
      m = { promise: null, done: false };
      maps.set(key, m);
      m.promise = Promise.resolve().then(() => fetchMap(s, diffId)).then(
        (map) => { m.done = true; return map; },
        (e) => { if (maps.get(key) === m) maps.delete(key); throw e; });   // allow a retry later
      m.promise.catch(noop);
    }
    return m.promise;
  }

  // ---- compressed audio -------------------------------------------------------------
  function download(s) {
    const a = entry(s.id);
    a.used = ++clock;
    if (a.bytes) return a.bytes;
    const job = { ctrl: typeof AbortController !== 'undefined' ? new AbortController() : null };
    a.job = job; a.progress = 0; a.done = false;
    const current = () => a.job === job;       // an aborted download must not touch the entry any more
    const p = Promise.resolve()
      .then(() => fetchBytes(s.audio, { signal: job.ctrl ? job.ctrl.signal : undefined, onProgress: (f) => { if (current()) a.progress = f; } }))
      .then((ab) => { if (current()) { a.done = true; trimCompressed(); } return ab; },
        (e) => { if (current()) { a.bytes = null; a.job = null; } throw e; });
    p.catch(noop);
    a.bytes = p;
    return p;
  }

  /** Stop an unfinished download (it starts again from scratch when needed). */
  function cancelDownload(id) {
    const a = audio.get(id);
    if (!a || !a.bytes || a.done || a.progress >= KEEP_PROGRESS) return;
    const job = a.job;
    a.bytes = null; a.job = null; a.decoding = null;      // detached first: a new request starts clean
    if (job && job.ctrl) job.ctrl.abort();
  }

  function trimCompressed() {
    const held = [...audio.entries()].filter(([, a]) => a.done && a.bytes).sort((x, y) => x[1].used - y[1].used);
    let n = held.length;
    for (const [id, a] of held) {
      if (n <= MAX_COMPRESSED) break;
      if (id === focusId) continue;
      a.bytes = null; a.done = false; a.job = null; a.progress = 0;
      n--;
    }
  }

  // ---- decoded audio ------------------------------------------------------------------
  function decodeQueued(bytes, stillWanted, onBroken) {
    const job = decodeChain.then(() => {
      if (!stillWanted()) throw new Error('superseded');
      let t = 0;
      return Promise.race([
        decode(bytes.slice(0)).catch((e) => { onBroken(); throw e; }),        // the compressed copy is kept
        new Promise((_, rej) => { t = setTimeout(() => rej(new Error('timeout: decode')), DECODE_TIMEOUT_MS); }),
      ]).finally(() => clearTimeout(t));
    });
    decodeChain = job.catch(noop);
    return job;
  }

  /** warm: a neighbour, decoded ahead of time (given up as soon as canWarm() says no). */
  function getBuffer(id, { warm = false } = {}) {
    const s = song(id);
    if (!s) return Promise.reject(new Error(`unknown song ${id}`));
    const a = entry(id);
    a.used = ++clock;
    if (a.buffer) return Promise.resolve(a.buffer);
    if (a.decoding) return a.decoding;
    const asked = focusId;
    const stillWanted = () => keepDecoded(id) || (focusId === asked && (!warm || canWarm()));
    let broken = false;
    const p = download(s).then((bytes) => decodeQueued(bytes, stillWanted, () => { broken = true; })).then((buf) => {
      if (a.decoding === p) a.decoding = null;
      a.buffer = buf;
      a.used = ++clock;
      trimDecoded();
      return buf;
    }, (e) => {
      if (a.decoding === p) {
        a.decoding = null;
        if (broken) { a.bytes = null; a.done = false; a.job = null; a.progress = 0; }   // not audio: download it again next time
      }
      throw e;
    });
    p.catch(noop);
    a.decoding = p;
    return p;
  }

  const keepDecoded = (id) => id === focusId || isPinned(id);
  function decodedBytes(onlyKept = false) {
    let n = 0;
    for (const [id, a] of audio) if (a.buffer && (!onlyKept || keepDecoded(id))) n += bufferBytes(a.buffer);
    return n;
  }
  function trimDecoded() {
    let total = decodedBytes();
    if (total <= decodedBudget) return;
    const held = [...audio.entries()].filter(([, a]) => a.buffer).sort((x, y) => x[1].used - y[1].used);
    for (const [id, a] of held) {
      if (total <= decodedBudget) break;
      if (keepDecoded(id)) continue;
      total -= bufferBytes(a.buffer);
      a.buffer = null;
    }
  }

  // ---- background ---------------------------------------------------------------------
  async function background(gen) {
    const stale = () => gen !== generation;
    const list = oldSongs.some((s) => s.id === focusId) ? oldSongs : songs;   // LEGACY-SHELF: just `songs`
    const order = preloadOrder(list, focusId, preload);
    for (const id of order) {
      const s = song(id);
      await Promise.all(s.difficulties.map((d) => loadMap(id, d.id).catch((e) => { onBackgroundError(id, `map ${d.id}`, e); })));
      if (stale()) return;
      await download(s).catch((e) => { if (!stale()) onBackgroundError(id, 'audio', e); });
      if (stale()) return;
    }
    // Decode the songs next to the focused one, so switching to them plays at once.
    await wait(Math.max(0, warmDelayMs - (Date.now() - calmSince)));
    for (const id of order.slice(1, 3)) {
      if (stale() || !canWarm()) return;
      const estimate = (Number(song(id).duration) || 180) * 48000 * 2 * 4;
      if (decodedBytes(true) + estimate > decodedBudget) continue;   // it would be thrown away at once
      await getBuffer(id, { warm: true }).catch(noop);
    }
  }

  /** Load this song first, then (in the background) the others around it. */
  function focus(id, diffId) {
    const s = song(id);
    if (!s) return;
    const same = id === focusId;
    focusId = id;
    calmSince = Date.now();
    if (!same) for (const other of audio.keys()) if (other !== id) cancelDownload(other);
    if (diffId) loadMap(id, diffId).catch(noop);
    download(s).catch(noop);
    if (same && running) return;               // its background run is still at work
    const gen = ++generation;
    running = true;
    background(gen).catch(noop).then(() => { if (gen === generation) running = false; });
  }

  return {
    setCatalog(list, old = []) { songs = Array.isArray(list) ? list : []; oldSongs = old; },   // LEGACY-SHELF: old
    focus, loadMap, getBuffer,
    hasBuffer(id) { const a = audio.get(id); return !!(a && a.buffer); },
    /** Snapshot for tests / debugging. */
    stats() {
      const ids = (f) => [...audio.entries()].filter(([, a]) => f(a)).map(([id]) => id);
      return {
        focus: focusId, maps: [...maps.values()].filter((m) => m.done).length,
        downloaded: ids((a) => a.done), downloading: ids((a) => a.bytes && !a.done),
        decoded: ids((a) => a.buffer), decodedMB: Math.round(decodedBytes() / 1048576),
      };
    },
  };
}
