// Party Tunnel — song catalog helpers. PURE logic (no DOM, Node-testable).
// songs.json grows and changes between releases, while saves, links and query flags may still
// name songs or difficulties that are gone: everything that turns a stored / requested id into
// something playable goes through here.

import { DIFFICULTY, DIFFICULTY_ORDER } from '../config.js';

/**
 * Usable songs of a songs.json object: unique ids, an audio file, known difficulties only (in
 * DIFFICULTY_ORDER). Songs without any playable difficulty are dropped unless keepUnplayable
 * (?map= supplies the chart).
 */
export function cleanCatalog(json, { keepUnplayable = false } = {}) {
  const src = json && Array.isArray(json.songs) ? json.songs : [];
  const seen = new Set();
  const out = [];
  for (const s of src) {
    if (!s || typeof s !== 'object' || !s.id || !s.audio || seen.has(s.id)) continue;
    const list = Array.isArray(s.difficulties) ? s.difficulties : [];
    const difficulties = [];
    for (const id of DIFFICULTY_ORDER) {
      const d = list.find((x) => x && x.id === id && x.map);
      if (d) difficulties.push({ label: DIFFICULTY[id].label, ...d });
    }
    if (!difficulties.length && !keepUnplayable) continue;
    seen.add(s.id);
    out.push({ ...s, difficulties });
  }
  return out;
}

/** The albums with the songs that can be played, in order; what no album names goes at the end of the last one. */
export function cleanAlbums(json, songs) {
  const free = new Set(songs.map((s) => s.id));
  const out = [];
  for (const a of Array.isArray(json?.albums) ? json.albums : []) {
    if (!a || !a.id || !Array.isArray(a.songs) || out.some((x) => x.id === a.id)) continue;
    const own = a.songs.filter((id) => free.delete(id));
    if (own.length) out.push({ ...a, songs: own });
  }
  if (free.size && !out.length) out.push({ id: 'stage', art: 'stage', theme: { hueA: 300, hueB: 190 }, songs: [] });
  if (free.size) out[out.length - 1].songs.push(...free);
  return out;
}

/** The wanted difficulty if the song has it, else the closest one (the easier on a tie). */
export function pickDifficulty(song, wanted) {
  const ids = ((song && song.difficulties) || []).map((d) => d.id);
  if (!ids.length) return DIFFICULTY_ORDER.includes(wanted) ? wanted : DIFFICULTY_ORDER[0];
  if (ids.includes(wanted)) return wanted;
  const w = DIFFICULTY_ORDER.indexOf(wanted);
  if (w < 0) return ids[0];
  let best = ids[0], bd = Infinity;
  for (const id of ids) {                      // ids are in DIFFICULTY_ORDER: a tie keeps the easier one
    const d = Math.abs(DIFFICULTY_ORDER.indexOf(id) - w);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}

/** First of the wanted ids that exists in the catalog, else the first song. */
export function pickSong(songs, ...wanted) {
  for (const id of wanted) if (id && songs.some((s) => s.id === id)) return id;
  return songs.length ? songs[0].id : null;
}

/**
 * Background loading order: the selected song, then its neighbours by distance (next before
 * previous). Small catalogs are loaded completely; larger ones only `radius` songs each way.
 */
export function preloadOrder(songs, selectedId, { allUpTo = 6, radius = 2 } = {}) {
  const at = Math.max(0, songs.findIndex((s) => s.id === selectedId));
  const reach = songs.length <= allUpTo ? songs.length : radius;
  const out = songs.length ? [songs[at].id] : [];
  for (let d = 1; d <= reach; d++) {
    if (at + d < songs.length) out.push(songs[at + d].id);
    if (at - d >= 0) out.push(songs[at - d].id);
  }
  return out;
}

/** Validate / complete a chart file in place. Throws when it has no notes array. */
export function checkMap(m, diffId) {
  if (!m || typeof m !== 'object' || !Array.isArray(m.notes)) throw new Error('mappa non valida');
  const d = DIFFICULTY[diffId] || DIFFICULTY[DIFFICULTY_ORDER[0]];
  // a chart written for another difficulty (?map= while testing) flies at the played one's speed
  if (!(Number.isFinite(m.leadTime) && m.leadTime > 0.3) || (m.difficulty && m.difficulty !== d.id)) m.leadTime = d.leadTime;
  for (const k of ['beats', 'downbeats', 'sections', 'events']) if (!Array.isArray(m[k])) m[k] = [];
  return m;
}
