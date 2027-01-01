// Party Tunnel UI — everything the screens need to know about difficulties, in one place.
// Ids and order come from the shared config, names from js/lang ('diff.easy'…); each id has its own accent in
// css/base.css (.diff-easy … .diff-insane), so no screen ever tests for a specific id.
import { DIFFICULTY, DIFFICULTY_ORDER } from '../config.js';
import { t } from '../i18n.js';

// the cube to cut takes the colour of the difficulty: the same as --dc in css/base.css
export const DIFF_COLOR = { easy: '#2fe3e8', normal: '#9dff1f', hard: '#ffb02e', expert: '#ff5d77', expertplus: '#c98aff', insane: '#ffffff' };

/** Chart level 1–15, or 0 when unknown. */
export function songLevel(song, diffId) {
  const n = Math.round(Number(song?.difficulties?.find((d) => d.id === diffId)?.level));
  return n >= 1 ? Math.min(15, n) : 0;
}
export const hasDiff = (song, diffId) => !!song?.difficulties?.some((d) => d.id === diffId);
export const diffLabel = (diffId) => (DIFFICULTY[diffId] ? t(`diff.${diffId}`) : String(diffId || ''));
export const diffClass = (diffId) => 'diff-' + (DIFFICULTY[diffId] ? diffId : 'other');
export { DIFFICULTY_ORDER };
