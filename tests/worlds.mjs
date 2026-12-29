// The settings of the songs (js/render/worlds.js): every song has its own, made of figures that exist, and its changes of colour stay slow enough.
import { WORLDS, PALETTES, HOME, FAST, makePlan } from '../js/render/worlds.js';
import { FIGURES } from '../js/render/figures.js';
import { loadJSON } from './helpers.mjs';

const PLACES = ['far', 'walls', 'slant', 'behind', 'plain'];

export function worldTests({ ok, eq }) {
  const catalog = loadJSON('songs.json');
  return [
    ['settings: every song has one, with figures, colours and places that exist', () => {
      for (const s of catalog.songs) ok(WORLDS[s.id], `${s.id}: no setting in js/render/worlds.js`);
      for (const [id, w] of [...Object.entries(WORLDS), ['first screen', HOME]]) {
        for (const f of w.fig) ok(FIGURES[f], `${id}: figure ${f}`);
        for (const p of [...w.pal, ...(w.hot || [])]) ok(PALETTES[p], `${id}: colours ${p}`);
        for (const p of [...w.calm, ...w.drop, ...w.after]) ok(PLACES.includes(p), `${id}: place ${p}`);
        ok(['none', 'mono', 'one', 'halves', 'pile'].includes(w.blow), `${id}: touch at the drop ${w.blow}`);
      }
    }],
    ['settings: two songs of an album never share a figure', () => {
      for (const a of catalog.albums) {
        const owner = {};
        for (const id of a.songs) for (const f of new Set(WORLDS[id].fig)) { ok(!owner[f], `${a.id}: ${f} in ${owner[f]} and ${id}`); owner[f] = id; }
      }
    }],
    ['settings: the picture changes in order, on every drop, and never lights up more than three times a second', () => {
      for (const s of catalog.songs) {
        const map = loadJSON(`maps/${s.id}.hard.json`), shots = makePlan(WORLDS[s.id], map);
        ok(shots.length > 12, `${s.id}: ${shots.length} changes`);
        for (let i = 1; i < shots.length; i++) ok(shots[i].t >= shots[i - 1].t, `${s.id}: order at ${shots[i].t}`);
        for (const e of map.events.filter((x) => x.type === 'drop')) ok(shots.some((x) => x.drop && Math.abs(x.t - e.t) < 0.01), `${s.id}: drop at ${e.t}`);
        const lit = shots.filter((x) => x.pop > 0).map((x) => x.t);
        for (let i = 3; i < lit.length; i++) ok(lit[i] - lit[i - 3] > 0.99, `${s.id}: ${lit[i - 3].toFixed(2)}–${lit[i].toFixed(2)}`);
        eq(shots[0].t, 0, `${s.id}: from the start`);
      }
      ok(FAST <= 180, 'a colour on every beat only up to three beats a second');
    }],
  ];
}
