// Party Tunnel UI — everything the screens need to know about difficulties, in one place.
// Ids, order and fallback labels come from the shared config; each id has its own accent in
// css/base.css (.diff-easy … .diff-expertplus), so no screen ever tests for a specific id.
import { DIFFICULTY, DIFFICULTY_ORDER } from '../config.js';

const orderOf = (id) => {
  const i = DIFFICULTY_ORDER.indexOf(id);
  return i < 0 ? DIFFICULTY_ORDER.length : i;
};

/** Difficulties of a song as [{ id, label, level }], calm → fierce (all of them if the song lists none). */
export function diffsOf(song) {
  const list = song?.difficulties?.length ? song.difficulties : DIFFICULTY_ORDER.map((id) => ({ id }));
  return list
    .map((d) => ({ id: d.id, label: String(d.label || DIFFICULTY[d.id]?.label || d.id), level: levelOf(d) }))
    .sort((a, b) => orderOf(a.id) - orderOf(b.id));
}

/** LEGACY-SHELF: all the difficulties, those the song does not have marked `off` (shown, not selectable); Esperto+ came later. */
export const withMissing = (list) => diffsOf(null).filter((d) => d.id !== 'expertplus' || list.some((x) => x.id === d.id)).map((d) => list.find((x) => x.id === d.id) || { ...d, off: true });

/** Chart level 1–10 (above 10 on Esperto+: all the bars lit, the number says the rest), or 0 when unknown. */
function levelOf(d) {
  const n = Math.round(Number(d?.level));
  return n >= 1 ? Math.min(15, n) : 0;
}

export function songLevel(song, diffId) {
  return levelOf(song?.difficulties?.find((d) => d.id === diffId));
}

export function diffLabel(song, diffId) {
  const d = song?.difficulties?.find((x) => x.id === diffId);
  return String(d?.label || DIFFICULTY[diffId]?.label || diffId || '');
}

/** The asked difficulty if the song has it, otherwise the closest one. */
export function closestDiff(song, diffId) {
  const list = diffsOf(song);
  if (list.some((d) => d.id === diffId)) return diffId;
  const want = orderOf(diffId);
  let bestD = list[0];
  for (const d of list) if (Math.abs(orderOf(d.id) - want) < Math.abs(orderOf(bestD.id) - want)) bestD = d;
  return bestD.id;
}

export const diffClass = (diffId) => 'diff-' + (DIFFICULTY[diffId] ? diffId : 'other');
