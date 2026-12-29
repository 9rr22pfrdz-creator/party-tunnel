// Prototype — the page: real charts, real rules, real touch; only the pictures are new. Nothing here is used by the game.
import { THREE, U, col } from './kit.js';
import { createNotes, STYLES, HANDS, COLOURS, START, FILLS, RIGHT } from './note.js';
import { Session } from '../../../js/game/session.js';
import { createAutoplay } from '../../../js/game/autoplay.js';
import { createClock } from './orologio.js';
import { createCuts } from './taglio.js';
import { BladeTracker } from '../../../js/game/blades.js';
import { cover } from '../../../js/ui/covers.js';
import { computeLayout, makeProjector, applyCamera, drawZ, CAM_DIST } from '../../../js/render/layout.js';
import * as tramonto from './mondi/tramonto.js';
import * as arcade from './mondi/arcade.js';
import * as notte from './mondi/notte.js';
import * as palco from './mondi/palco.js';
import { terra, anelli, buco, galassia } from './mondi/spazio.js';
import * as grandi from './mondi/viaggio.js';
import { luna, alieno, stella, nebulosa } from './mondi/altri.js';
import { scatole, vortice, torri, scie, incrocio, circuito, frecce, labirinto, onde, DROPS, BACKS } from './mondi/flash.js';
import { createLight } from './luce.js';
import { createRhythm } from './ritmo.js';
import { WORLD } from '../../../js/config.js';

const ico = (x) => `<svg viewBox="0 0 80 46" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="80" height="46" fill="#05070f"/>${[[9, 8], [22, 30], [36, 6], [51, 38], [66, 10], [73, 27], [44, 19]].map(([a, b], i) => `<circle cx="${a}" cy="${b}" r="${0.5 + (i % 3) * 0.25}" fill="#fff"/>`).join('')}${x}</svg>`;
const tile = (c, x) => `<svg viewBox="0 0 80 46" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="80" height="46" fill="${c}"/>${x}</svg>`;
const WORLDS = [
  { id: 'terra', space: 1, brano: 'tramonto', name: 'La Terra', svg: ico('<circle cx="22" cy="58" r="42" fill="#0b2a5c"/><circle cx="22" cy="58" r="42" fill="none" stroke="#7db4ff" stroke-width="2"/><circle cx="52" cy="28" r="5" fill="#ffe2b0"/><circle cx="52" cy="28" r="10" fill="#ff9d4a" opacity=".35"/>'), song: 'Tropic Voltage', mod: terra },
  { id: 'anelli', space: 1, brano: 'arcade', name: 'Gli anelli', svg: ico('<circle cx="42" cy="22" r="11" fill="#d98b6a"/><path d="M32 18h20M31 24h22" stroke="#f3d3b0" stroke-width="2.5"/><ellipse cx="42" cy="22" rx="25" ry="6" fill="none" stroke="#f1e2cd" stroke-width="2.4" transform="rotate(-16 42 22)" stroke-dasharray="72 26" stroke-dashoffset="-1"/>'), song: 'Pixel Rush', mod: anelli },
  { id: 'buco', space: 1, brano: 'notte', name: 'Il buco nero', svg: ico('<circle cx="40" cy="22" r="13" fill="none" stroke="#ff9a3d" stroke-width="4"/><circle cx="40" cy="22" r="10.5" fill="#000"/><ellipse cx="40" cy="24" rx="30" ry="2.6" fill="#ffd9a0"/>'), song: 'Midnight Cowbell', mod: buco },
  { id: 'galassia', space: 1, brano: 'palco', name: 'La galassia', svg: ico('<g transform="rotate(-24 36 22)"><ellipse cx="36" cy="22" rx="28" ry="9" fill="#5a4bd0" opacity=".55"/><ellipse cx="36" cy="22" rx="17" ry="5.5" fill="#a58bff" opacity=".7"/><ellipse cx="36" cy="22" rx="7" ry="3.6" fill="#ffe6bd"/></g><circle cx="69" cy="35" r="7" fill="#4fb3c4"/>'), song: 'Stampede', mod: galassia },
  { id: 'luna', space: 1, name: 'Terra e Luna', svg: ico('<circle cx="44" cy="20" r="12" fill="#2f7fe0"/><path d="M36 14q6-5 11 0t9 4q-3 7-10 5t-10-1z" fill="#dff0ff" opacity=".85"/><path d="M0 40q18-9 40-7t40 2v11H0z" fill="#8f8b86"/><circle cx="18" cy="41" r="3.5" fill="#6d6965"/><circle cx="60" cy="40" r="2.6" fill="#6d6965"/>'), song: 'Marimba Moon', mod: luna },
  { id: 'alieno', space: 1, name: 'Mondo alieno', svg: ico('<circle cx="28" cy="17" r="11" fill="#a45ad0"/><ellipse cx="28" cy="17" rx="21" ry="4" fill="none" stroke="#ffc2e6" stroke-width="2" transform="rotate(18 28 17)"/><path d="M0 36l12-10 9 8 13-14 12 13 10-7 24 12v8H0z" fill="#2b1540"/><path d="M8 46q14-9 26-4t30-6" fill="none" stroke="#ff5fbf" stroke-width="2"/>'), song: 'Acid Euphoria', mod: alieno },
  { id: 'gemelli', space: 1, name: 'Anelli alieni', svg: ico('<circle cx="34" cy="21" r="12" fill="#3fc9a4"/><path d="M24 16h20M23 23h22" stroke="#b9ffe2" stroke-width="2.5"/><ellipse cx="34" cy="21" rx="28" ry="7" fill="none" stroke="#e58be0" stroke-width="2.6" transform="rotate(28 34 21)" stroke-dasharray="80 30" stroke-dashoffset="-2"/><circle cx="68" cy="14" r="3" fill="#b9a3ff"/>'), song: 'Neon Horizon', mod: grandi.gemelli },
  { id: 'stella', space: 1, name: 'La stella', svg: ico('<circle cx="24" cy="4" r="26" fill="#2f8bff"/><circle cx="24" cy="4" r="22" fill="#a8ddff"/><path d="M44 21q12 0 8-13" fill="none" stroke="#ff5f97" stroke-width="2.5"/><circle cx="58" cy="32" r="5" fill="#0b1226" stroke="#a8ddff"/>'), song: 'Iron Sunrise', mod: stella },
  { id: 'nebulosa', space: 1, name: 'La nebulosa', svg: ico('<rect width="80" height="46" fill="#123a66"/><path d="M20 46V20q4-14 11-4l4 12 3 18zM42 46V28q5-9 10 0v18z" fill="#4a2230"/><path d="M31 16l4 12 3 18M52 28v18" fill="none" stroke="#ffb36b" stroke-width="2"/><circle cx="54" cy="9" r="2.4" fill="#fff"/><circle cx="64" cy="15" r="1.5" fill="#fff"/>'), song: 'Gravity Bloom', mod: nebulosa },
  { id: 'torri', space: 2, brano: 'notte', name: 'Torri', svg: tile('#2d0208', '<path d="M0 0h80v46H0z" fill="#8f0b1e"/><path d="M27 0h26v46H27z" fill="#2d0208"/><g fill="#000" stroke="#fff" stroke-width="2"><path d="M-3 20h14v30H-3zM11 28h12v22H11zM57 24h12v26H57zM69 15h14v35H69zM8-4h13v14H8zM61-4h13v10H61z"/></g>'), song: 'Midnight Cowbell', mod: torri },
  { id: 'scie', space: 2, name: 'Scie', svg: tile('#100306', '<g fill="none" stroke-width="5"><path d="M-4 12q22-14 44 0t44 0" stroke="#ff1f3a" stroke-dasharray="34 12"/><path d="M-4 23q22-14 44 0t44 0" stroke="#8a1226" stroke-dasharray="20 9"/><path d="M-4 34q22-14 44 0t44 0" stroke="#fff" stroke-dasharray="12 40"/><path d="M-4 45q22-14 44 0t44 0" stroke="#ff1f3a" stroke-dasharray="44 14"/></g>'), song: 'Ghost Drift', mod: scie },
  { id: 'incrocio', space: 2, name: 'Incrocio', svg: tile('#0fae58', '<path d="M0 16h80v14H0zM33 0h14v46H33z" fill="#01100a"/><g fill="#d4ffe6"><path d="M6 20h16v6H6zM58 20h16v6H58zM37 3h6v10h-6zM37 34h6v10h-6z"/></g>'), song: 'Heavy Traffic', mod: incrocio },
  { id: 'circuito', space: 2, name: 'Circuito', svg: tile('#020617', '<g fill="none" stroke="#1f5cff" stroke-width="4"><path d="M4 2h72v42H4z"/><path d="M16 9h48v28H16z"/><path d="M26 15h28v16H26z"/></g><path d="M0 40h22V28h20V14h38" fill="none" stroke="#fff" stroke-width="3"/>'), song: 'Night Circuit', mod: circuito },
  { id: 'labirinto', space: 2, brano: 'stella', name: 'Labirinto', svg: tile('#38000f', '<g fill="none" stroke="#e0123a" stroke-width="6">' + [0, 1, 2, 3, 4].map((x) => [0, 1, 2].map((y) => `<path d="${(x * 3 + y * 5) % 2 ? 'M8 0A8 8 0 0 1 0 8M16 8A8 8 0 0 0 8 16' : 'M8 0A8 8 0 0 0 16 8M0 8A8 8 0 0 1 8 16'}" transform="translate(${x * 16} ${y * 16})"/>`).join('')).join('') + '</g>'), song: 'Iron Sunrise', mod: labirinto },
  { id: 'onde', space: 2, brano: 'tramonto', name: 'Onde', svg: tile('#410237', '<g fill="#b50c90">' + [14, 24, 32, 20, 9, 18, 30, 26].map((h, i) => `<path d="M${i * 10 + 1} 46v-${h}h8v${h}z"/>`).join('') + '</g><g fill="#fff">' + [14, 24, 32, 20, 9, 18, 30, 26].map((h, i) => `<path d="M${i * 10 + 1} ${43 - h}h8v2h-8z"/>`).join('') + '</g>'), song: 'Tropic Voltage', mod: onde },
  { id: 'scatole', space: 2, brano: 'palco', name: 'Scatole', svg: tile('#3a0d8c', '<path d="M0 0h80v46H0z" fill="#15013a"/><rect x="17" y="1" width="46" height="46" rx="8" transform="rotate(12 40 23)" fill="#3a0d8c"/><rect x="26" y="9" width="28" height="28" rx="6" transform="rotate(20 40 23)" fill="#15013a"/><rect x="4" y="25" width="15" height="15" rx="2" transform="rotate(-14 11 32)" fill="#000" stroke="#fff" stroke-width="2"/><rect x="62" y="6" width="13" height="13" rx="2" transform="rotate(18 68 12)" fill="#ff3fc8" stroke="#fff" stroke-width="2"/>'), song: 'Stampede', mod: scatole },
  { id: 'vortice', space: 2, brano: 'alieno', name: 'Vortice', svg: tile('#01231a', '<g fill="#056b48">' + [0, 60, 120, 180, 240, 300].map((a) => `<path d="M40 23q26 4 34 40h-22q2-24-12-40z" transform="rotate(${a} 40 23)"/>`).join('') + '</g><rect x="34" y="17" width="12" height="12" rx="3" fill="#000" stroke="#c8ffe2" stroke-width="2"/>'), song: 'Acid Euphoria', mod: vortice },
  { id: 'frecce', space: 2, brano: 'arcade', name: 'Frecce', svg: tile('#020f45', '<g fill="none" stroke="#0b32b4" stroke-width="8"><path d="M-4 38 40-2l44 40M-4 60 40 20l44 40M-4 16 40-24l44 40"/></g><rect x="7" y="27" width="13" height="13" rx="2" fill="#000" stroke="#fff" stroke-width="2"/><rect x="60" y="5" width="13" height="13" rx="2" fill="#ff4f9a" stroke="#fff" stroke-width="2"/>'), song: 'Pixel Rush', mod: frecce },
  { id: 'tramonto', name: 'Festa al tramonto', art: ['sunset', 28, 325], song: 'Tropic Voltage', mod: tramonto },
  { id: 'arcade', name: 'Sala giochi', art: ['arcade', 150, 300], song: 'Pixel Rush', mod: arcade },
  { id: 'notte', name: 'Città di notte', art: ['night', 255, 190], song: 'Midnight Cowbell', mod: notte },
  { id: 'palco', name: 'Palco principale', art: ['stage', 340, 45], song: 'Stampede', mod: palco },
].filter((w) => w.mod.build);
for (const w of WORLDS) if (w.space === 1) w.grand = grandi[w.id];
const row = () => !!look && (!!look.flash || (take >= 3 && !!look.hdr));      // here the notes in a row count
const TAKES = [['calmo', 'Calmo'], ['viaggio', 'Viaggio'], ['iperspazio', 'Iperspazio'], ['combo', 'Combo'], ['ritmo', 'Ritmo']], ROW = [4, 3, 2, 1, 0];      // ROW: how they stand in the panel, the newest first
const LEVELS = [['normal', 'Medio'], ['hard', 'Difficile'], ['expert', 'Esperto']];
const $ = (s) => document.querySelector(s), body = document.body;
let drop = 'auto', back = 'regia'; try { const k = localStorage.getItem('pt.drop2'); if (DROPS[k]) drop = k; const q = localStorage.getItem('pt.back2'); if (BACKS[q]) back = q; } catch (e) { /* private window */ }      // what happens at the drop, in the Flash family
const Q = new URLSearchParams(location.search); if (DROPS[Q.get('u')]) drop = Q.get('u'); if (BACKS[Q.get('z')]) back = Q.get('z');
// the blocks that fill up when it is time to cut; the two aids to see it: the place where a cut counts, drawn over the lane, and everything five times slower
let fill = 'tutto', rule = 'pieno', zone = Q.has('zona'), snail = Q.has('lento'); try { const k = localStorage.getItem('pt.fill2'); if (FILLS[k]) fill = k; if (localStorage.getItem('pt.rule2') === 'mentre') rule = 'mentre'; } catch (e) { /* private window */ }
if (FILLS[Q.get('f')]) fill = Q.get('f'); if (Q.get('r')) rule = Q.get('r') === 'pieno' ? 'pieno' : 'mentre';
const gl = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, powerPreference: 'high-performance' });
gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.toneMapping = THREE.NoToneMapping;
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 220), fx = $('#fx'), c2 = fx.getContext('2d');
const noteScene = new THREE.Scene(), notes = createNotes(noteScene);
const light = createLight(gl); let take = Math.max(0, TAKES.findIndex((q) => q[0] === (Q.get('v') || 'ritmo'))), rh = createRhythm();
let picked = false, group = 1, turn = 0, world = null, scene = null, look = null, L = null, proj = null, W = 1, H = 1;
let slips = [], session = null, bot = null, playing = false, level = 'hard', data = {}, map = null, offset = 0, startAt = 0, node = null, buf = {}, clock = 0, loading = 0;
const tracker = new BladeTracker(), pops = [], cuts = createCuts(), hit = { L: 0, R: 0 };

// ---- sound: one piece of each song, round and round
let ac = null, an = null, gain = null, fb = null; const lv = { kick: 0, mid: 0, high: 0 };
function sound() {
  if (ac) { if (ac.state !== 'running') ac.resume(); return; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older phones */ }
  ac = new (window.AudioContext || window.webkitAudioContext)(); gain = ac.createGain(); an = ac.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0.55; fb = new Uint8Array(an.frequencyBinCount);
  gain.connect(an); an.connect(ac.destination); ac.resume();
}
async function song(id) {
  if (!buf[id]) { const r = await fetch(`./brani/${id}.mp3`); if (!r.ok) throw new Error(r.status); buf[id] = await ac.decodeAudioData(await r.arrayBuffer()); }
  return buf[id];
}
const tick = createClock(); let floor = -9;
function time(at) { if (!node) return clock; const p = performance.now() / 1000, t = tick.now(ac.currentTime, p, at) - tick.latency(ac) - startAt; return at ? floor = Math.max(floor, t) : t; }      // at: the instant of this picture; pictures never go backwards
/** When a touch happened, not when we got to know of it. */
const when = (e) => { const late = performance.now() - e.timeStamp; return time() - (late > 0 && late < 1000 ? late / 1000 : 0); };
function stopSound() { if (node) { try { node.stop(); } catch (e) { /* already over */ } node = null; } }
async function begin(lead = 0.05) {
  const my = ++loading; stopSound(); newRound();
  clock = -lead; notes.clear(); tracker.clear(); cuts.clear(); pops.length = 0;
  if (snail && !playing) { clock = map.notes[0].t - 1.1; return; }
  if (!ac) return;
  body.classList.add('wait');
  try {
    const b = await song(world.brano || world.id); if (my !== loading) return;
    node = ac.createBufferSource(); node.buffer = b; node.connect(gain); startAt = ac.currentTime + lead; floor = -9; node.start(startAt);
  } catch (e) { $('#msg').textContent = 'La musica non si è caricata: ricarica la pagina.'; }
  body.classList.remove('wait');
}
function newRound() {
  map = data[world.id][playing ? level : 'hard'];
  thrust(); slips = row() && !playing ? [[0.46, 0.30], [0.80, 1.5]].map(([p, l]) => { const n = map.notes.find((q) => q.t > map.duration * p); return [n.t - 0.2, n.t - 0.2 + l]; }) : [];   // here it slips on purpose, to show what happens
  session = new Session({ ...map, notes: map.notes.map((n) => ({ ...n })) }, { difficulty: map.difficulty, noFail: true });
  bot = playing ? null : createAutoplay({ session, getProjector: () => proj, inject: { start: (i, s, x, y, t) => { if (!slips.some(([p, q]) => t > p && t < q)) tracker.start(i, s, x, y, t); }, move: (i, x, y, t) => tracker.move(i, x, y, t), end: (i, t) => tracker.end(i, t) } });
}

// ---- worlds
const scenes = {};
async function show(id, noteStyle) {
  world = WORLDS.find((w) => w.id === id) || WORLDS[0];
  const my = ++turn, w = world, src = w.brano || w.id; stopSound(); session = null; thrust(); body.classList.add('wait');
  if (!data[w.id]) data[w.id] = await (await fetch(`./brani/${src}.json`)).json();
  const mod = take && w.grand ? w.grand : w.mod, key = w.id + (mod === w.mod ? '' : '+');
  if (!scenes[key]) { const s = new THREE.Scene(); try { await mod.build(s, gl); } catch (e) { console.error(e); $('#msg').textContent = 'Uno sfondo non si è caricato: ricarica la pagina.'; } scenes[key] = s; }
  if (my !== turn) return; group = w.space || 0;
  tidy(key); scene = scenes[key]; look = mod.look; for (const s of Object.values(scenes)) s.remove(noteScene); if (!look.hdr) scene.add(noteScene);
  const beats = !!look.flash || (take === 4 && !!look.hdr); rh.u.uFlat.value = look.flash ? 1 : 0; rh.gates(!look.flash); for (const s of Object.values(scenes)) s.remove(rh.group); if (beats) scene.add(rh.group); if (look.hdr) scene.traverse((o) => { if (o.name === 'old') o.visible = !beats; });      // gates and slivers in place of dust and lamps
  U.uMode.value = take === 2 ? 1 : 0; if (look.a) { U.uA.value.copy(col(look.a)); U.uB.value.copy(col(look.b)); }
  U.uFog.value.copy(col(look.fog)); U.uFogR.value.set(...look.fogR); U.uShade.value.copy(col(look.shade)); U.uSun.value.set(...look.sun).normalize(); U.uBend.value.y = look.bend ?? 0.0005;
  document.documentElement.style.setProperty('--ink', look.ui); document.querySelector('meta[name=theme-color]').content = look.ui;
  const st = noteStyle || (STYLES[notes.style].any || (picked && (STYLES[notes.style].space || 0) === (w.space || 0)) ? notes.style : look.notes); notes.setSpace(w.space); notes.setStyle(st); layout(); marks(); $('#song').textContent = world.song; begin();
}
/** Phones have little room for pictures: only the last two skies stay. */
const seen = [];
function tidy(key) {
  const i = seen.indexOf(key); if (i >= 0) seen.splice(i, 1); seen.push(key);
  while (seen.length > 2) { const k = seen.shift(), s = scenes[k]; delete scenes[k]; s.remove(noteScene); s.traverse((o) => { if (!o.material) return; o.geometry.dispose(); for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture) { u.value.userData.rt?.dispose(); u.value.dispose(); } o.material.dispose(); }); }
}
/** The ship: how fast we go, when the light bursts. Quiet between, stronger as the song climbs, everything at the drop. */
const J = { go: 0.6, warp: 0, flash: 0, quiet: 9, last: 0, w: 0 };
/** A blow of the bass: the sky shakes and the shake runs outwards. k: how strong. */
function boom(k) { const l = light.waves[J.w]; J.quiet = 0; if (l.x < 0.14) { l.y = Math.max(l.y, k); return; } J.w = (J.w + 1) % 4; light.waves[J.w].set(0, Math.min(1.5, k)); }
function shake(dt, t, gain) { for (const [q, k] of map.bass || []) if (q > J.last && q <= t) boom(k * gain); let s = 0; for (const l of light.waves) { l.x += dt; s += l.y * Math.exp(-9 * l.x) * Math.min(1, l.x * 40); } light.thump.value = s; J.quiet += dt; }
function drive(dt, t, b) {
  if (take === 4) { rhythm(dt, t, b); return; } if (take === 3) { ride(dt, t, b); return; }
  const hard = U.uMode.value, E = map.events || []; if (t < J.last) J.last = t - 1e-3; shake(dt, t, take === 0 ? 0.4 : hard ? 0.95 : 0.65);
  for (const e of E) if (e.t > J.last && e.t <= t) {
    if (e.type === 'drop') { J.flash = hard ? 1 : 0.6; boom(hard ? 1.4 : 1); J.go = hard ? 5 : 3; J.warp = hard ? 1 : 0.35; }
    else if (e.type !== 'build') { J.flash = hard ? 0.6 : 0.3; boom(hard ? 1 : 0.7); J.go = hard ? 3 : 2; J.warp = Math.max(J.warp, hard ? 0.5 : 0.12); }
  }
  J.last = t;
  const nx = E.find((e) => e.t > t && e.type === 'drop'), up = E.filter((e) => e.t <= t && e.type === 'build').pop(), k = nx && up && t < nx.t ? (t - up.t) / (nx.t - up.t) : 0;
  if (hard && !k && Math.floor(b / 8) !== Math.floor((b - dt * map.bpm / 60) / 8) && J.quiet > 0.4) { J.flash = Math.max(J.flash, 0.3); J.warp = Math.max(J.warp, 0.3); J.go = Math.max(J.go, 2); }
  const want = 0.45 + 0.55 * lv.kick + (hard ? 0.4 : 0) + k * k * (hard ? 2.6 : 1.3); J.go += (want - J.go) * (1 - Math.exp(-1.2 * dt)); J.warp += (k * k * (hard ? 0.6 : 0.15) - J.warp) * (1 - Math.exp(-(hard ? 0.75 : 1.3) * dt)); J.flash *= Math.exp(-2.8 * dt);
  U.uGo.value = J.go; U.uFly.value += dt * J.go * 26; U.uRock.value += dt * J.go * 26; U.uWarp.value = J.warp; U.uFlash.value = J.flash;
  U.uCam.value.set(1 + 0.010 * U.uBeat.value * (1 + hard) + 0.28 * J.warp * J.warp, 0.035 * Math.sin(U.uTime.value * 0.17) + hard * 0.03 * Math.sin(b * Math.PI / 16));
}
/** Combo: the notes in a row are the engine. n: thrust, one more for each note; lv: how much of it we feel, 0..1; brake: the jolt of a mistake.
 *  The blocks always come at the same speed: only what is around them runs. */
const K = { n: 0, lv: 0, brake: 0, gear: 0, last: -9, lost: 0 }; let gentle = true;
function thrust() { K.n = K.lv = K.brake = K.gear = K.lost = 0; K.last = -9; light.pop.value = light.brake.value = 0; light.cutL.w = light.cutR.w = 9; U.uBoost.value = 0; J.go = 0.4; J.warp = J.flash = 0; J.last = 0; for (const l of light.waves) l.set(9, 0);
  S.age = 9; S.k = S.pull = S.step = S.hot = 0; S.on = 0.6; light.wall.set(1, 0, 0, 0); light.shk.set(0, 0); light.thump.value = 0; light.ring.value = take === 4 || look?.flash ? 0 : 1; U.uPace.value = 1; rh.u.uWhite.value = rh.u.uStep.value = 0; }
const full = () => map.notes.length / map.duration * 15;                      // fifteen seconds without mistakes, whatever the level
function good(e) {
  K.n = Math.min(full() * 1.15, K.n + 1); light.pop.value = 0.30 + 0.85 * K.lv;
  (e.note.hand === 'L' ? light.cutL : light.cutR).set((e.info.x ?? e.info.cx) / W, 1 - (e.info.y ?? e.info.cy) / H, Math.atan2(-e.info.dirY, e.info.dirX), 0);
}
function wrong(t) {
  if (t - K.last < 0.35) return; const again = t - K.last < 6; K.last = t;    // two notes lost together are one mistake
  K.brake = Math.min(1, 0.25 + K.lv * 1.1); K.lost = K.n > 5 ? 1 : 0; K.n = take === 4 || look.flash ? (gentle ? Math.max(0, K.gear - 1) / 4 * full() : 0) : gentle && !again ? K.n * 0.35 : 0; K.gear = Math.floor(K.n / full() * 4);
}
function ride(dt, t, b) {
  const E = map.events || [], to = Math.min(1, K.n / full()); if (t < J.last) J.last = t - 1e-3; shake(dt, t, (0.42 + 0.68 * K.lv) * (1 - 0.8 * K.brake));
  K.lv += (to - K.lv) * (1 - Math.exp(-(to > K.lv ? 2.4 : 5.5) * dt)); K.brake *= Math.exp(-1.7 * dt); K.lost = Math.max(0, K.lost - dt); const x = K.lv, beat = U.uBeat.value;
  const g = Math.min(4, Math.floor(K.n / full() * 4)); if (g > K.gear) { K.gear = g; boom(0.45 + 0.2 * g); J.flash = Math.max(J.flash, 0.12 + 0.14 * g); J.warp = Math.min(1, J.warp + 0.10 + 0.06 * g); J.go += 0.4 * g; }   // a gear up
  for (const e of E) if (e.t > J.last && e.t <= t && e.type !== 'build') { const d = e.type === 'drop' ? 1 : 0.55; J.flash = Math.max(J.flash, d * (0.2 + 0.7 * x)); boom(d * (0.7 + 0.7 * x)); J.go += d * 3 * x; J.warp = Math.max(J.warp, d * x); }
  J.last = t;
  const want = (0.30 + 0.25 * lv.kick * (1 + 2 * x) + 4.2 * Math.pow(x, 1.5)) * (1 - 0.85 * K.brake), w = Math.max(0, Math.min(1, (x - 0.22) / 0.78)), warp = w * (0.60 + 0.28 * w) * (1 - K.brake);
  J.go += (want - J.go) * (1 - Math.exp(-(want > J.go ? 1.8 : 4.5) * dt)); J.warp += (warp - J.warp) * (1 - Math.exp(-(warp > J.warp ? 1.6 : 1.1 + 5 * K.brake) * dt)); J.flash *= Math.exp(-(2.8 + 4 * K.brake) * dt);
  U.uMode.value = U.uBoost.value = x; U.uGo.value = J.go; U.uFly.value += dt * J.go * 26; U.uRock.value += dt * 26 * (0.42 + 1.75 * Math.pow(x, 1.3)) * (1 - 0.7 * K.brake);   // the stones run too, less than the stars
  U.uWarp.value = J.warp * (1 + 0.10 * beat); U.uFlash.value = J.flash; light.brake.value = K.brake; light.cutL.w += dt; light.cutR.w += dt;
  U.uCam.value.set(1 + 0.012 * beat * (1 + 1.5 * x) + 0.24 * J.warp * J.warp - 0.05 * K.brake, 0.035 * Math.sin(U.uTime.value * 0.17) + 0.04 * x * Math.sin(b * Math.PI / 16) + 0.018 * K.brake * Math.sin(U.uTime.value * 41));
}
/** Ritmo: everything around the lane comes at the speed of the blocks, and stays at that speed. Notes in a row only add light, one step at a time.
 *  The sky is left in peace until the drop: it holds its breath for a beat, a white wall arrives with the drop, and the whole picture takes the blow. */
const S = { age: 9, k: 0, pull: 0, step: 0, hot: 0, on: 0.6 };
function slam(k) { S.age = 0; S.k = k; S.pull = 0; J.flash = Math.max(J.flash, 0.2 + 0.75 * k); S.hot = Math.max(S.hot, k); }
function rhythm(dt, t, b) {
  const E = map.events || [], beat = 60 / map.bpm, speed = WORLD.SPAWN_DIST / session.leadTime, pulse = U.uBeat.value; if (t < J.last) J.last = t - 1e-3;
  const g = Math.min(4, Math.floor(K.n / full() * 4 + 1e-6)); if (g > K.gear) { S.step = 1; J.flash = Math.max(J.flash, 0.10 + 0.04 * g); } K.gear = g; K.lv += (g / 4 - K.lv) * (1 - Math.exp(-4 * dt)); K.brake *= Math.exp(-2.2 * dt); K.lost = Math.max(0, K.lost - dt);
  let on = 0.6; for (const e of E) { if (e.t <= t) on = { drop: 1, build: 0.75, break: 0.45, fill: 0.7 }[e.type] ?? on; if (e.t > J.last && e.t <= t) { if (e.type === 'drop') slam(1); else if (e.type === 'impact') slam(0.42); } } J.last = t;
  const nx = E.find((e) => e.t > t && e.type === 'drop'), left = nx ? nx.t - t : 99, up = E.filter((e) => e.t <= t && e.type === 'build').pop(), rise = nx && up ? Math.max(0, (t - up.t) / (nx.t - up.t)) : 0, hold = Math.min(beat, 0.62);
  S.age += dt; const a = S.age, k = S.k; S.on += (on - S.on) * (1 - Math.exp(-2 * dt)); S.step *= Math.exp(-3 * dt); S.hot *= Math.exp(-0.5 * dt); if (left < hold) { const x = 1 - left / hold; S.pull = x * x * (3 - 2 * x); } else S.pull *= Math.exp(-25 * dt);
  const T = 0.55, w = left < T ? 1 - left / T : a < 0.05 && k > 0.9 ? 1 + a / T : -1; light.wall.set(w < 0 ? 1 : 0.055 / Math.max(0.012, 1 - 0.945 * w), w < 0 ? 0 : Math.min(1, 0.25 + 0.9 * w), k * Math.exp(-5 * a), S.pull);
  light.shk.set(Math.sin(a * 67), Math.cos(a * 53)).multiplyScalar(k * 0.026 * Math.exp(-5.5 * a)); J.flash *= Math.exp(-(2.9 + 3 * K.brake) * dt);
  const punch = k * 0.34 * Math.exp(-4 * a) * Math.cos(a * 10) * Math.min(1, a * 22), roll = k * 0.10 * Math.exp(-3.6 * a) * Math.sin(a * 11);
  U.uCam.value.set(1 + punch - 0.10 * S.pull + 0.014 * pulse, 0.035 * Math.sin(U.uTime.value * 0.17) + roll);
  U.uMode.value = Math.min(1, 0.32 + 0.30 * K.lv + 0.5 * S.hot); U.uBoost.value = K.lv; U.uWarp.value = 0; U.uGo.value = 0.8; U.uFlash.value = J.flash; light.brake.value = K.brake * 0.55; light.cutL.w += dt; light.cutR.w += dt;
  U.uFly.value += dt * 26 * (1.1 + 3.5 * k * Math.exp(-2.2 * a)); U.uRock.value += dt * speed; U.uPace.value = 6 / (speed * beat); rh.run(b, speed, map.bpm, dt);
  const q = rh.u; q.uGlow.value = (0.60 + 0.26 * S.on + 0.20 * K.lv + 0.12 * S.hot + 0.2 * rise) * (1 - 0.88 * S.pull) * (1 - 0.5 * K.brake); q.uHalf.value = (0.26 + 0.16 * S.on + 0.30 * rise) * (1 - 0.9 * k * Math.exp(-0.9 * a));      // after the blow only one gate a beat: the flash must stay one
   q.uDense.value = Math.min(1, 0.36 + 0.50 * K.lv + 0.30 * S.hot); q.uWhite.value = k * Math.exp(-2.4 * a); q.uStep.value = S.step;
}
function marks() {
  body.classList.toggle('combo', row()); $('#slip').innerHTML = `Se sbagli: <b>${take === 4 || look.flash ? (gentle ? 'scendi di un gradino' : 'riparti da zero') : gentle ? 'rallenti' : 'ti fermi'}</b>`;
  for (const x of document.querySelectorAll('[data-v]')) x.setAttribute('aria-pressed', +x.dataset.v === take);
  for (const g of [0, 1, 2]) body.classList.toggle('G' + g, g === group); for (const b of document.querySelectorAll('[data-g]')) b.setAttribute('aria-pressed', +b.dataset.g === group);
  for (const b of document.querySelectorAll('[data-w]')) b.setAttribute('aria-pressed', b.dataset.w === world.id);
  for (const b of document.querySelectorAll('[data-n]')) b.setAttribute('aria-pressed', b.dataset.n === notes.style);
  for (const i of document.querySelectorAll('#colors input')) { i.value = COLOURS[notes.style][i.dataset.c]; i.parentNode.style.setProperty('--c', i.value); }
  for (const b of document.querySelectorAll('[data-z]')) b.setAttribute('aria-pressed', b.dataset.z === back);
  for (const b of document.querySelectorAll('[data-u]')) b.setAttribute('aria-pressed', b.dataset.u === drop);
  for (const b of document.querySelectorAll('[data-f]')) b.setAttribute('aria-pressed', b.dataset.f === fill);
  $('#slow').setAttribute('aria-pressed', snail); $('#zone').setAttribute('aria-pressed', zone); $('#rule').innerHTML = `Puoi tagliare: <b>${rule === 'pieno' ? 'quando è acceso' : 'mentre si accende'}</b>`; $('#paint').textContent = body.classList.contains('colors') ? 'Mappe' : 'Cubi';
  $('#level').textContent = LEVELS.find((l) => l[0] === level)[1];
}
function layout() {
  W = innerWidth; H = innerHeight; const dpr = Math.min(devicePixelRatio || 1, 2);
  gl.setPixelRatio(dpr); gl.setSize(W, H); if (look.hdr) light.size(W * Math.max(1, dpr * 0.75), H * Math.max(1, dpr * 0.75), Q.has('fermo') ? 0 : 4, sharp); fx.width = W * dpr; fx.height = H * dpr; c2.setTransform(dpr, 0, 0, dpr, 0, 0);
  const panel = playing || body.classList.contains('clean') ? 0 : $('#panel').offsetHeight;
  L = computeLayout(W, H, { top: 54, bottom: Math.min(panel, H * 0.4) }); proj = makeProjector(L); applyCamera(camera, L); notes.setLayout(L); rh.layout(L);
  U.uLane.value = L.laneSpacing / 0.625; U.uRes.value.set(W, H);
  let best = 1e9; for (let d = 4; d < 110; d += 1) best = Math.min(best, (L.eyeY + 0.5 + U.uBend.value.y * d * d) / (d + CAM_DIST));   // where the ground ends on the screen
  U.uHor.value.set(L.cx / W, 1 - (L.cy + (look.flat ? 0 : L.f * best)) / H);
  for (const s of Object.values(scenes)) s.traverse((o) => { if (o.name === 'path') o.scale.x = U.uLane.value; });
}

// ---- frame
const hex = (h, a) => h + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
let sharp = 1, slow = 0, since = 0; // if the pictures come late, the sky gets a little softer; the blocks never do
let inked = true;                   // is there anything on the upper sheet to wipe away?
let lastT = 0, lastBeat = -1, sway = 0;
/** How smooth it was: pictures that came late, how many of them just after a thumb came down, how long our own work takes. Shown at the end of a play. */
const lates = { n: 0, late: 0, tn: 0, tl: 0, work: 0, top: 0, down: -1e9, was: 0, each: 16.7 };
function measure(now, work) { const d = now - lates.was; lates.was = now; if (!playing || !(d < 250)) return; const touch = now - lates.down < 110; lates.n++; lates.work += work; lates.top = Math.max(lates.top, work); if (touch) lates.tn++; if (d > lates.each * 1.4) { lates.late++; if (touch) lates.tl++; } lates.each += (Math.min(d, 20) - lates.each) * 0.02; }
function frame(now) {
  requestAnimationFrame(frame);
  if (!session || !L) return;
  const dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now; const slowly = snail && !playing ? 0.2 : 1; if (!node) clock += dt * slowly;
  if (look.hdr) { slow += ((dt > 0.0215 ? 1 : 0) - slow) * 0.02; since += dt; if (since > 4 && slow > 0.35 && sharp > 0.5) { sharp -= 0.2; since = slow = 0; layout(); } }
  const a = performance.now(); step(dt * slowly, time(now / 1000)); measure(now, performance.now() - a);
}
function step(dt, t) {
  if (t > map.duration) { if (playing) { finish(); } else begin(); return; }
  if (bot) bot.update(t);
  const ev = session.update(t, tracker.drain(), proj); tracker.prune(t);
  for (const e of ev) {
    if (e.type === 'cut') { if (row()) good(e); notes.cut(e.note, e.info, row() ? K.lv : 0); hit[e.note.hand] = 1; pops.push({ x: e.info.x ?? e.info.cx, y: e.info.y ?? e.info.cy, s: Math.round(e.info.score), t: 0, h: e.note.hand, w: zone ? (Math.abs(e.info.dt) <= RIGHT ? 'perfetto' : e.info.dt < 0 ? 'presto' : 'tardi') : '' }); cuts.hit(tracker.list().find((q) => q.id === e.info.bladeId), e.info, row() ? K.lv : 0.15, t); try { if (playing && navigator.vibrate) navigator.vibrate(8); } catch (x) { /* no motor */ } }
    if (e.type === 'miss') notes.miss(e.note);
    if (row() && (e.type === 'miss' || e.type === 'bad')) wrong(t);
  }
  // music → pictures
  const bpm = map.bpm, b = (t - map.first) * bpm / 60, f = ((b % 1) + 1) % 1, bar = (((b % 4) + 4) % 4) / 4;
  if (an && node) { an.getByteFrequencyData(fb); const av = (p, q) => { let s = 0; for (let i = p; i < q; i++) s += fb[i]; return s / (q - p) / 255; }; lv.kick += (Math.max(0, av(1, 4) - 0.45) * 1.8 - lv.kick) * 0.5; lv.mid += (av(6, 40) - lv.mid) * 0.35; lv.high += (av(60, 160) - lv.high) * 0.35; }
  else { lv.kick = Math.exp(-3.5 * f) * 0.8; lv.mid = 0.45 + 0.2 * Math.sin(b * 1.7); lv.high = 0.3 + 0.2 * Math.exp(-6 * ((b * 2 % 1 + 1) % 1)); }
  U.uProg.value = Math.max(0, Math.min(1, t / map.duration)); U.uTime.value += dt; U.uTravel.value = b * look.step; U.uBeat.value = Math.exp(-4.2 * f); U.uBar.value = Math.exp(-5 * bar); U.uCount.value = Math.floor(b); U.uKick.value = lv.kick; U.uMid.value = lv.mid; U.uHigh.value = lv.high;
  hit.L *= Math.exp(-7 * dt); hit.R *= Math.exp(-7 * dt); U.uHit.value.set(hit.L, hit.R);
  sway += dt; U.uBend.value.x = (look.flat ? 0.16 : 0.5) * (0.00065 * Math.sin(sway * 0.23) + 0.00015 * Math.sin(sway * 0.61));   // almost straight: he does not like it to bend
  notes.update({ notes: session.visibleNotes(t), songTime: t, leadTime: session.leadTime, colorShift: session.colorShift, early: session.windowEarly }, dt);
  if (look.hdr) { drive(dt, t, b); light.draw(scene, camera, noteScene); } else { if (look.flash) { rhythm(dt, t, b); world.mod.tick({ map, t, b, S, K, L, light, rh, drop, back }); } gl.render(scene, camera); }
  over(dt, t);
}
const NUM = new Intl.NumberFormat('it-IT'), shown = { score: -1, said: null, big: null };
function over(dt, t) {
  if (inked) c2.clearRect(0, 0, W, H); c2.lineJoin = c2.lineCap = 'round';
  const drawn = cuts.draw(c2, tracker.list(), t, L.boxPx, HANDS, !!look.hdr); inked = drawn || pops.length > 0;
  c2.textAlign = 'center'; c2.textBaseline = 'middle';
  for (const p of pops) { p.t += dt; const u = p.t / 0.55; if (u >= 1) continue; const o = p.x < W / 2 ? -1 : 1, edge = p.w ? 36 : 24, x = Math.max(edge, Math.min(W - edge, p.x + o * (44 + 26 * u))), y = p.y - 30 - 34 * u; c2.globalAlpha = 1 - u * u * u; c2.font = `800 ${Math.round(17 - 2 * u)}px Unbounded, sans-serif`; c2.lineWidth = 5; c2.strokeStyle = look.ui; c2.strokeText(p.s, x, y); c2.fillStyle = p.s >= 90 ? '#fff' : HANDS[p.h].hot; c2.fillText(p.s, x, y); if (p.w) { c2.font = '600 13px Outfit, sans-serif'; c2.strokeText(p.w, x, y + 17); c2.fillText(p.w, x, y + 17); } }
  c2.globalAlpha = 1; while (pops.length && pops[0].t > 0.55) pops.shift();
  if (zone) { gates(); inked = true; }
  const h = session.hud(t); const z = row(), q = $('#combo'), said = z && K.lost ? 'Serie persa' : h.combo > 1 ? `${h.combo} di fila` : '', big = z ? `scale(${(1 + 0.75 * K.lv + 0.06 * K.lv * U.uBeat.value).toFixed(2)})` : '';
  // the page is touched only when something changes: writing the same words sixty times a second makes the phone lay them out again
  if (h.score !== shown.score) $('#score').textContent = NUM.format(shown.score = h.score); if (said !== shown.said) { q.textContent = shown.said = said; q.classList.toggle('lost', !!(z && K.lost)); } if (big !== shown.big) q.style.transform = shown.big = big;
}

/** Where a cut counts: three frames standing on the lane. The first: from here it counts. The second: the right moment. The last bit, past it, is drawn almost on the spot, as the blocks are. */
function gates() {
  const v = WORLD.SPAWN_DIST / session.leadTime, x = L.gridW / 2 + 0.12, y1 = L.rowY[L.rowY.length - 1] + 0.42, at = (X, Y, z) => { const d = CAM_DIST - drawZ(z); return [L.cx + L.f * X / d, L.cy - L.f * (Y - L.eyeY) / d]; };
  const ring = (z) => [at(-x, 0, z), at(-x, y1, z), at(x, y1, z), at(x, 0, z)], A = ring(-session.windowEarly * v), B = ring(0), path = (q) => { c2.beginPath(); q.forEach((p, i) => c2[i ? 'lineTo' : 'moveTo'](...p)); c2.closePath(); };
  c2.save(); c2.lineJoin = 'round'; path([A[0], B[0], B[3], A[3]]); c2.fillStyle = 'rgba(255,255,255,.13)'; c2.fill();
  for (const [q, w, c] of [[A, 2.5, '#ffffff'], [B, 4, '#7dff5a']]) { path(q); c2.lineWidth = w + 3; c2.strokeStyle = 'rgba(0,0,0,.55)'; c2.stroke(); c2.lineWidth = w; c2.strokeStyle = c; c2.stroke(); }
  c2.font = '700 14px Outfit, sans-serif'; c2.textAlign = 'center'; c2.lineWidth = 5; c2.strokeStyle = look.ui; const say = (s, y, c) => { c2.strokeText(s, L.cx, y); c2.fillStyle = c; c2.fillText(s, L.cx, y); };
  say('da qui puoi tagliare', A[1][1] < 90 ? A[0][1] - 13 : A[1][1] - 13, '#fff'); say('momento perfetto', Math.min(B[0][1] + 15, H - 14), '#7dff5a'); c2.restore();
}

// ---- touch and buttons
const xy = (e) => [e.clientX, e.clientY];
// A sheet of nothing takes the touches, as in the game: in the film of 28 December 32 % of the pictures were late while a
// thumb was coming down, about 5 % just after the cut. Supposed cause, still to be confirmed on the phone: it also asks itself what the thing under the finger is, and it was the canvas.
const glass = $('#glass');
$('#glass').addEventListener('pointerdown', (e) => { if (!playing) { sound(); if (!node) begin(); else { body.classList.toggle('clean'); layout(); } return; } e.preventDefault(); if (e.pointerType === 'mouse') glass.setPointerCapture(e.pointerId); lates.down = performance.now(); tracker.start(e.pointerId, e.clientX < W / 2 ? 'L' : 'R', ...xy(e), when(e)); });
glass.addEventListener('pointermove', (e) => { if (!playing) return; for (const q of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) tracker.move(e.pointerId, ...xy(q), when(q)); if (!e.getCoalescedEvents || !e.getCoalescedEvents().length) tracker.move(e.pointerId, ...xy(e), when(e)); });
for (const k of ['pointerup', 'pointercancel']) glass.addEventListener(k, (e) => { if (playing) tracker.end(e.pointerId, when(e)); });
for (const k of ['touchstart', 'touchmove', 'touchend']) glass.addEventListener(k, (e) => { if (playing && e.cancelable) e.preventDefault(); }, { passive: false });
function play(on) { sound(); playing = on; if (on) Object.assign(lates, { n: 0, late: 0, tn: 0, tl: 0, work: 0, top: 0, each: 16.7 }); body.classList.toggle('play', on); body.classList.remove('clean', 'end'); layout(); marks(); begin(on ? 1.8 : 0.05); }
function finish() { const r = session.results(); $('#res').innerHTML = ''; const b = document.createElement('b'); b.textContent = `${Math.round(r.accuracy)}%`; const m = document.createElement('small'), pc = (a, n) => `${(100 * (1 - a / Math.max(1, n))).toFixed(1).replace('.', ',')}%`; m.textContent = `Immagini in tempo ${pc(lates.late, lates.n)}, sotto il dito ${pc(lates.tl, lates.tn)}, lavoro ${(lates.work / Math.max(1, lates.n)).toFixed(1).replace('.', ',')} ms`;
  $('#res').append(b, ` ${r.hits} note su ${r.total}`, m); stopSound(); playing = false; body.classList.remove('play'); body.classList.add('end'); layout(); begin(); }
$('#worlds').innerHTML = WORLDS.map((w) => `<button data-w="${w.id}" class="g g${w.space || 0}">${w.svg || cover(...w.art)}<span>${w.name}</span></button>`).join('');
$('#styles').innerHTML = Object.entries(STYLES).map(([k, s]) => `<button data-n="${k}" class="${s.any ? '' : `g g${s.space || 0}`}">${s.name}</button>`).join('');
$('#worlds').onclick = (e) => { const b = e.target.closest('[data-w]'); if (b) { sound(); body.classList.remove('end'); show(b.dataset.w); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } };
$('#styles').onclick = (e) => { const b = e.target.closest('[data-n]'); if (b) { picked = true; notes.setStyle(b.dataset.n); marks(); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } };
// colours: any you like, for the block you are looking at; kept on this phone
const keep = () => { try { localStorage.setItem('pt.colori', JSON.stringify(COLOURS)); } catch (e) { /* private window */ } };
try { const c = JSON.parse(localStorage.getItem('pt.colori') || '{}'); for (const k in c) if (STYLES[k] && ['L', 'R', 'A'].every((q) => /^#[0-9a-f]{6}$/i.test(c[k][q]))) { const old = { L: '#ffe42e', R: '#3dffcf', A: '#ffffff' }, S = START(k); COLOURS[k] = {}; for (const q of ['L', 'R', 'A']) COLOURS[k][q] = c[k][q] === old[q] ? S[q] : c[k][q]; } } catch (e) { /* start colours */ }
$('#colors').oninput = (e) => { const k = e.target.dataset.c; if (!k) return; COLOURS[notes.style][k] = e.target.value.toLowerCase(); notes.paint(); marks(); keep(); };
$('#reset').onclick = () => { COLOURS[notes.style] = START(notes.style); notes.paint(); marks(); keep(); };
$('#paint').onclick = () => { body.classList.toggle('colors'); marks(); layout(); };
$('#tabs').onclick = (e) => { const b = e.target.closest('[data-g]'); if (b) { sound(); show(WORLDS.find((w) => (w.space || 0) === +b.dataset.g).id); } };
$('#takes').innerHTML = ROW.map((i) => `<button data-v="${i}">${TAKES[i][1]}</button>`).join('');
$('#takes').onclick = (e) => { const x = e.target.closest('[data-v]'); if (x) { sound(); take = +x.dataset.v; thrust(); show(world.id, notes.style); } };
$('#back').innerHTML = '<span>Sfondo</span>' + Object.entries(BACKS).map(([k, x]) => `<button data-z="${k}">${x.name}</button>`).join('');
$('#back').onclick = (e) => { const x = e.target.closest('[data-z]'); if (!x) return; sound(); back = x.dataset.z; marks(); try { localStorage.setItem('pt.back2', back); } catch (err) { /* private window */ } };
$('#drop').innerHTML = '<span>Al drop</span>' + Object.entries(DROPS).map(([k, x]) => `<button data-u="${k}">${x.name}</button>`).join('');
$('#drop').onclick = (e) => { const x = e.target.closest('[data-u]'); if (!x) return; sound(); drop = x.dataset.u; marks(); x.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); try { localStorage.setItem('pt.drop2', drop); } catch (err) { /* private window */ } begin(); };      // from the top: in every piece the drop comes after a few seconds
$('#fill').innerHTML = '<span>Si accende</span>' + Object.entries(FILLS).map(([k, x]) => `<button data-f="${k}">${x}</button>`).join('');
$('#fill').onclick = (e) => { const x = e.target.closest('[data-f]'); if (!x) return; fill = x.dataset.f; if (STYLES[notes.style].space !== 2) notes.setStyle('contorno'); filled(); x.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); };
function filled() { notes.setFill(fill, rule); marks(); try { localStorage.setItem('pt.fill2', fill); localStorage.setItem('pt.rule2', rule); } catch (err) { /* private window */ } }
$('#rule').onclick = () => { rule = rule === 'pieno' ? 'mentre' : 'pieno'; filled(); };
$('#zone').onclick = () => { zone = !zone; inked = true; marks(); };
$('#slow').onclick = () => { snail = !snail; sound(); marks(); begin(); };
$('#slip').onclick = () => { gentle = !gentle; marks(); };
$('#go').onclick = () => play(true); $('#stop').onclick = () => play(false);
$('#level').onclick = () => { level = LEVELS[(LEVELS.findIndex((l) => l[0] === level) + 1) % 3][0]; marks(); };
$('#hear').onclick = () => { sound(); begin(); body.classList.add('heard'); };
addEventListener('resize', layout); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (playing) play(false); stopSound(); clock = 0; } else if (world) begin(); });
window.__p = { get map() { return map; }, get now() { return time(); }, lates, frame: (dt, t) => step(dt, t), K, J, S, light, rh, boom, get score() { return session.hud(0).combo; },  step: (a, b) => { for (let t = a; t < b; t += 1 / 60) step(1 / 60, t); }, show, U, notes, get L() { return L; }, freeze() { session0(); } };
function session0() { stopSound(); clock = 0; newRound(); tracker.clear(); }
notes.paint(); notes.setFill(fill, rule); if (!Q.has('m')) body.classList.add('colors');
(async () => { await show(Q.get('m') || 'torri', Q.get('n')); if (!Q.has('fermo')) requestAnimationFrame(frame); body.classList.add('ready'); })();
