// Party Tunnel — persistent storage (localStorage, one versioned JSON blob).
// Every access is wrapped in try/catch: Safari private mode, disabled storage,
// quota errors or corrupted JSON must never break the game. When localStorage
// is unusable the data lives in memory for the session.
//
//   const store = createStorage();             // in the phone app also a second copy: createStorage(key, backup)
//   store.getSettings() / store.saveSettings(settings)
//   store.getBest() -> { 'synthwave:easy': { score, accuracy, rank, fullCombo, maxCombo, date } }
//   store.pruneBest(songIds, diffIds)   // forget results of songs that are no longer in the catalog
//   store.recordResult(songId, diffId, results) -> { newRecord, best }
//   store.addErrors(songId, diffId, errorsPerBar) / store.getErrors(songId, diffId) -> [per bar] | null     // weak spots
//   store.getPractice() -> { speed, only: 'A'|'L'|'R', loop, auto } ; store.setPractice(patch)
//   store.isTutorialSeen() / store.setTutorialSeen() · store.isWarned() / store.setWarned()   the warning about the flashes was read
//   store.getLast() -> { songId, diffId } | null ; store.setLast(songId, diffId)

import { STORAGE_KEY, DEFAULT_SETTINGS } from './config.js';
import { speedOf } from './game/practice.js';

const SCHEMA = 1;
const RANK_ORDER = ['D', 'C', 'B', 'A', 'S', 'SS'];
const CHART_KEY = /^[\w-]+:[\w-]+$/;
const LANG = /^[a-z]{2}(-[A-Za-z]{2,4})?$/;
const MAX_BARS = 1000;

function emptyData() {
  return { schema: SCHEMA, settings: { ...DEFAULT_SETTINGS }, best: {}, errors: {}, practice: sanitizePractice(null), tutorialSeen: false, warned: false, last: null };
}

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Coerce settings to valid values (unknown keys dropped, bad values → defaults). */
export function sanitizeSettings(s) {
  const src = s && typeof s === 'object' ? s : {};
  const out = { ...DEFAULT_SETTINGS };
  out.audioOffsetMs = Math.max(-300, Math.min(300, Math.round(num(src.audioOffsetMs, DEFAULT_SETTINGS.audioOffsetMs))));
  out.quality = ['auto', 'high', 'low'].includes(src.quality) ? src.quality : DEFAULT_SETTINGS.quality;
  out.noFail = typeof src.noFail === 'boolean' ? src.noFail : DEFAULT_SETTINGS.noFail;
  out.volume = Math.max(0, Math.min(1, num(src.volume, DEFAULT_SETTINGS.volume)));
  out.block = ['full', 'outline'].includes(src.block) ? src.block : DEFAULT_SETTINGS.block;
  out.haptics = ['off', 'light', 'strong'].includes(src.haptics) ? src.haptics : DEFAULT_SETTINGS.haptics;
  out.lang = typeof src.lang === 'string' && LANG.test(src.lang) ? src.lang : DEFAULT_SETTINGS.lang;
  return out;
}

function sanitizePractice(p) {
  const src = p && typeof p === 'object' ? p : {};
  return {
    speed: speedOf(num(src.speed, 100)),
    only: ['A', 'L', 'R'].includes(src.only) ? src.only : 'A',
    loop: typeof src.loop === 'boolean' ? src.loop : true,
    auto: typeof src.auto === 'boolean' ? src.auto : false,
  };
}

/** Errors per bar as they are kept: two decimals, what has nearly faded is gone, no zeros at the end (null when nothing is left). */
function tidyErrors(list) {
  if (!Array.isArray(list)) return null;
  const out = list.slice(0, MAX_BARS).map((v) => { const x = Math.round(Math.min(99, num(v, 0)) * 100) / 100; return x >= 0.05 ? x : 0; });
  while (out.length && !out[out.length - 1]) out.pop();
  return out.length ? out : null;
}

function sanitizeErrors(e) {
  const out = {};
  if (!e || typeof e !== 'object') return out;
  for (const k of Object.keys(e)) { const v = CHART_KEY.test(k) && tidyErrors(e[k]); if (v) out[k] = v; }
  return out;
}

function sanitizeBest(b) {
  const out = {};
  if (!b || typeof b !== 'object') return out;
  for (const k of Object.keys(b)) {
    const e = b[k];
    if (!e || typeof e !== 'object' || !CHART_KEY.test(k)) continue;
    out[k] = {
      score: Math.max(0, Math.round(num(e.score, 0))),
      accuracy: Math.max(0, Math.min(100, num(e.accuracy, 0))),
      rank: RANK_ORDER.includes(e.rank) ? e.rank : 'D',
      fullCombo: !!e.fullCombo,
      maxCombo: Math.max(0, Math.round(num(e.maxCombo, 0))),
      date: num(e.date, 0),
    };
  }
  return out;
}

/** The save that `raw` holds, null when there is none or it is damaged. */
function parseSave(raw) {
  try { const p = raw ? JSON.parse(raw) : null; return p && typeof p === 'object' ? p : null; } catch (e) { return null; }
}

/**
 * @param {{ load: () => string|null, save: (raw: string) => void }} [backup]
 *   second copy, kept by the phone app. The copy that was written last wins (`rev` counts the writes), a damaged one never.
 */
export function createStorage(key = STORAGE_KEY, backup = null) {
  let ls = null;
  try {
    ls = window.localStorage;
    const probe = `${key}.probe`;
    ls.setItem(probe, '1');
    ls.removeItem(probe);
  } catch (e) {
    ls = null;                      // private mode / disabled: memory only
  }

  let main = null;
  try { main = parseSave(ls && ls.getItem(key)); } catch (e) { /* unreadable: like none */ }
  const copy = parseSave(backup && backup.load());
  const parsed = !main || (copy && num(copy.rev, 0) > num(main.rev, 0)) ? copy : main;
  let data = emptyData();           // nothing saved or damaged: start fresh (overwritten on next save)
  if (parsed) {
    data.settings = sanitizeSettings(parsed.settings);
    data.best = sanitizeBest(parsed.best);
    data.errors = sanitizeErrors(parsed.errors);
    data.practice = sanitizePractice(parsed.practice);
    data.tutorialSeen = !!parsed.tutorialSeen;
    data.warned = !!parsed.warned;
    if (parsed.last && typeof parsed.last === 'object' && typeof parsed.last.songId === 'string') {
      data.last = { songId: parsed.last.songId, diffId: typeof parsed.last.diffId === 'string' ? parsed.last.diffId : 'easy' };
    }
  }
  let rev = Math.max(num(main && main.rev, 0), num(copy && copy.rev, 0));

  function persist() {
    const raw = JSON.stringify(backup ? { ...data, rev: ++rev } : data);
    if (backup) backup.save(raw);
    if (!ls) return !!backup;
    try { ls.setItem(key, raw); return true; } catch (e) { return !!backup; }
  }

  return {
    /** true when data survives a reload. */
    get persistent() { return !!(ls || backup); },

    getSettings() { return { ...data.settings }; },
    saveSettings(s) { data.settings = sanitizeSettings({ ...data.settings, ...s }); persist(); return { ...data.settings }; },

    /** Copy of all best results keyed 'song:diff'. */
    getBest() {
      const out = {};
      for (const k of Object.keys(data.best)) out[k] = { ...data.best[k] };
      return out;
    },

    /**
     * Store a finished play if it beats the previous best score.
     * @returns {{ newRecord: boolean, best: object }}  the first play of a chart is a new record
     *          when it scored more than 0. Failed plays should not be recorded.
     */
    recordResult(songId, diffId, r) {
      const k = `${songId}:${diffId}`;
      const prev = data.best[k];
      const score = Math.max(0, Math.round(num(r && r.score, 0)));
      const entry = {
        score,
        accuracy: Math.max(0, Math.min(100, num(r && r.accuracy, 0))),
        rank: RANK_ORDER.includes(r && r.rank) ? r.rank : 'D',
        fullCombo: !!(r && r.fullCombo),
        maxCombo: Math.max(0, Math.round(num(r && r.maxCombo, 0))),
        date: Date.now(),
      };
      const newRecord = !prev ? score > 0 : score > prev.score;
      if (!prev || newRecord) {
        // the full-combo badge, once earned on this chart, is kept
        if (prev && prev.fullCombo) entry.fullCombo = true;
        data.best[k] = entry;
      } else if (entry.fullCombo && !prev.fullCombo) {
        prev.fullCombo = true;      // a lower score that is a full combo still earns the badge
      }
      persist();
      return { newRecord, best: { ...data.best[k] } };
    },

    /**
     * Drop results and weak spots that can never be shown again: songs (or difficulty ids) that no longer exist.
     * Settings, tutorial flag and last selection are untouched. Call it once the catalog is known;
     * an empty list is ignored (a failed download must not wipe the records).
     * @returns {number} how many results were removed
     */
    pruneBest(songIds, diffIds) {
      if (!Array.isArray(songIds) || !songIds.length || !Array.isArray(diffIds) || !diffIds.length) return 0;
      let removed = 0;
      for (const k of Object.keys(data.best)) {
        const [songId, diffId] = k.split(':');
        if (songIds.includes(songId) && diffIds.includes(diffId)) continue;
        delete data.best[k];
        removed++;
      }
      let changed = removed > 0;
      for (const k of Object.keys(data.errors)) {
        const [songId, diffId] = k.split(':');
        if (!songIds.includes(songId) || !diffIds.includes(diffId)) { delete data.errors[k]; changed = true; }
      }
      if (changed) persist();
      return removed;
    },

    /**
     * Remember where a play went wrong. Each play counts half as much as the one after it.
     * @param {(number|null)[]} errors  per bar, as Session.errorsByBar() gives them; null = not played, what was known stays
     */
    addErrors(songId, diffId, errors) {
      const k = `${songId}:${diffId}`;
      if (!CHART_KEY.test(k) || !Array.isArray(errors)) return;
      const old = data.errors[k] || [];
      const sum = tidyErrors(Array.from({ length: Math.max(old.length, errors.length) }, (_, i) => {
        const was = old[i] || 0;
        return Number.isFinite(errors[i]) ? was * 0.5 + errors[i] : was;
      }));
      if (sum) data.errors[k] = sum; else delete data.errors[k];
      persist();
    },
    /** Errors per bar, the latest plays first in weight; may be shorter than the song. null = no weak spot known. */
    getErrors(songId, diffId) { const e = data.errors[`${songId}:${diffId}`]; return e ? [...e] : null; },

    /** The choices of the practice page. */
    getPractice() { return { ...data.practice }; },
    setPractice(p) { data.practice = sanitizePractice({ ...data.practice, ...p }); persist(); return { ...data.practice }; },

    isTutorialSeen() { return !!data.tutorialSeen; },
    setTutorialSeen(v = true) { data.tutorialSeen = !!v; persist(); },

    isWarned() { return !!data.warned; },
    setWarned() { data.warned = true; persist(); },

    getLast() { return data.last ? { ...data.last } : null; },
    setLast(songId, diffId) {
      data.last = { songId, diffId };
      persist();
    },

    /** Wipe everything (debug). */
    reset() { data = emptyData(); persist(); },
  };
}
