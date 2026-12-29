// The settings of the songs (js/render/worlds.js): every song has its own, made of figures that exist, and its changes of colour stay slow enough.
import { WORLDS, PALETTES, HOME, FAST, makePlan } from '../js/render/worlds.js';
import { FIGURES } from '../js/render/figures.js';
import { register } from 'node:module';
import { loadJSON } from './helpers.mjs';

const PLACES = ['far', 'walls', 'slant', 'behind', 'plain'];

export function worldTests({ ok, eq }) {
  const catalog = loadJSON('songs.json');
  return [
    ['settings: in the menus the song that is touched is behind the page in the very next picture', async () => {
      const three = new URL('../vendor/three/three.module.min.js', import.meta.url).href;
      register(`data:text/javascript,export const resolve=(s,c,n)=>s==='three'?{url:${JSON.stringify(three)},shortCircuit:true}:n(s,c)`);
      const THREE = await import('three'), { createScenery } = await import('../js/render/scenery.js'), { computeLayout, makeScreen } = await import('../js/render/layout.js');
      const env = createScenery(new THREE.Scene()), made = []; let release = null;
      env.setCompiler((mat) => { made.push(mat); return new Promise((r) => { release = r; }); });
      env.setLayout(computeLayout(390, 844, { top: 0, right: 0, bottom: 0, left: 0 })); env.setScreen(makeScreen(390, 844)); env.setScene('menu');
      const picture = (dt = 1 / 60) => { env.update({ levels: { bass: 0, mid: 0 } }, dt); return env.debug; }, colour = (id) => PALETTES[WORLDS[id].pal[0]][2];
      env.show(null); eq(picture().visible, false, 'nothing is drawn, and nothing waits, while the shader is being made'); release(); await new Promise((r) => setTimeout(r, 0));
      for (let i = 0; i < 90; i++) picture(); eq(env.debug.visible, true); eq(made.length, 1);
      const mat = env.material, amp = env.debug.U.uAmp.value; ok(amp > 0.3);
      for (const id of Object.keys(WORLDS)) {
        env.show(id); const d = picture();
        eq(env.material, mat, `${id}: the same shader, nothing to wait for`); eq(d.figs.names[d.U.uFig.value.x], WORLDS[id].fig[0], id); ok(d.U.uAmp.value >= amp - 1e-6, `${id}: no fade`);
        const c = new THREE.Color().setStyle(colour(id), THREE.LinearSRGBColorSpace), u = d.U.uP0.value[2]; ok(Math.abs(u.x - c.r) + Math.abs(u.y - c.g) + Math.abs(u.z - c.b) < 0.02, `${id}: its colours`);
      }
      eq(made.length, 1, 'running through the songs makes nothing else'); for (let i = 0; i < 40; i++) picture(); eq(made.length, 2, 'staying on one gets its game ready');
      env.setScene('game'); env.loadMap(loadJSON('maps/dubstep.hard.json')); ok(env.material !== mat, 'the game has the shader with all the figures of its song'); eq(env.debug.visible, true);
      env.setScene('menu'); env.show('dubstep'); picture(); eq(env.material, mat);
    }],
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
