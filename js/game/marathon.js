// Party Tunnel — the marathon: the songs one after the other without a stop, one mixed into the next on the beat, with the
// points, the streak and the energy that go on. It ends when the energy does, or after the last song. No DOM (Node-testable).
//
// The order is the same for everybody and is written in songs.json ("marathon": { edition, songs }): from the easier ones to the
// harder ones. With other songs, or in another order, the points are no longer comparable: then `edition` goes up by one.

import { DIFFICULTY, HIT, MARATHON, SCORING } from '../config.js';
import { Session } from './session.js';

const { RULES } = MARATHON;

/** The songs of the marathon that can be played on this difficulty: [song]. */
export function marathonSongs(json, songs, diffId) {
  const ids = Array.isArray(json?.marathon?.songs) ? json.marathon.songs : songs.map((s) => s.id);
  const list = ids.map((id) => songs.find((s) => s.id === id)).filter((s, i, all) => s && all.indexOf(s) === i);
  return list.every((s) => s.difficulties.some((d) => d.id === diffId)) ? list : [];       // a level that only some songs have has no marathon
}

/** The points of who never misses and always cuts perfectly. notes: how many there are in all. */
export function perfectScore(notes) {
  let sum = 0, left = Math.max(0, notes | 0);
  RULES.levels.forEach((m, i) => { const n = i < RULES.steps.length ? Math.min(left, RULES.steps[i]) : left; sum += n * m; left -= n; });
  return sum * SCORING.MAX_CUT;
}
export const notesOf = (songs, diffId) => songs.reduce((n, s) => n + (s.difficulties.find((d) => d.id === diffId)?.noteCount || 0), 0);

/** The first beats of the bars, going on at the same pace before the first and after the last one. */
function bars(map) {
  const d = Array.isArray(map.downbeats) && map.downbeats.length > 1 ? map.downbeats : [0, 240 / (map.bpm || 120)], n = d.length;
  const a = d[1] - d[0], b = d[n - 1] - d[n - 2];
  return (i) => (i < 0 ? d[0] + i * a : i >= n ? d[n - 1] + (i - n + 1) * b : d[i]);
}
/**
 * Where a song comes in and where it leaves, both on the first beat of a bar: the last one that leaves time to breathe before the
 * first note (it may be before the music begins: < 0), and the first one after the last note. Where the music has already ended by then,
 * half a bar or a beat after the last note will do: no silence in between. In song seconds.
 */
export function mixPoints(map, diffId) {
  const at = bars(map), first = map.notes[0].t, last = map.notes[map.notes.length - 1].t, D = DIFFICULTY[diffId];
  const rest = Math.max(MARATHON.REST_S, 0.9 * (map.leadTime || D.leadTime)), clear = Math.max(MARATHON.OUT_S, D.windowLate + HIT.TOUCH_DELAY_S + 0.02);
  let i = 0; while (at(i + 1) <= first - rest) i++; while (at(i) > first - rest) i--;
  let o = Math.max(0, i); while (at(o + 1) < last + clear) o++;
  const beat = (n) => at(o) + (at(o + 1) - at(o)) * n / 4, from = Math.ceil((last + clear - at(o)) / (at(o + 1) - at(o)) * 4 - 1e-6);
  const end = Number.isFinite(map.musicEnd) ? map.musicEnd : map.duration, on = [4, 2, 1].map((step) => beat(Math.ceil(from / step) * step));
  return { into: at(i), out: on.find((t) => t <= end + 0.1) ?? on[2] };
}
/** The first downbeat from t on: when the next song was not ready in time. */
export function nextBar(map, t) { const at = bars(map); let i = 0; while (at(i) < t) i++; return at(i); }

/** Only the last seconds of a chart: to try the whole marathon in a few minutes (?short=12). */
export function shorten(map, seconds) {
  const end = map.notes[map.notes.length - 1].t;
  return seconds > 0 ? { ...map, notes: map.notes.filter((n) => n.t > end - seconds) } : map;
}

/** One marathon. songs: from marathonSongs(). from: the song to begin with (tests only). */
export function createRun({ songs, diffId, from = 0 }) {
  const perfect = perfectScore(notesOf(songs, diffId));
  let index = from, session = null;
  return {
    songs, diffId, perfect, n: songs.length,
    get index() { return index; },
    get song() { return songs[index]; },
    /** The song after this one, or the one `k` places ahead. */
    ahead(k = 1) { return songs[index + k] || null; },
    get last() { return index >= songs.length - 1; },
    get session() { return session; },
    /** The session of the song of now, over its chart: it takes up where the one before left. */
    begin(map) { session = new Session(map, { difficulty: diffId, rules: RULES, after: session }); return session; },
    /** The song is over: the next one. */
    step() { index++; },
    /** How it ended. songTime: where the player is in the song of now. */
    results(songTime) {
      const s = session, done = index >= songs.length - 1 && s.finished;
      return {
        score: s.score, song: index + 1, of: songs.length, songId: songs[index].id, at: done ? 1 : s.progressAt(songTime), done,
        accuracy: Math.round(s.accuracy * 100) / 100, maxCombo: s.maxCombo, hits: s.hits, errors: s.misses + s.badCuts, share: perfect ? s.score / perfect : 0,
      };
    },
  };
}
