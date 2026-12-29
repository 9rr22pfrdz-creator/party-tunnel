// Trial of the timing — the page. The picture, the touch, the sound and the points are the ones of the game; only the perfect point, from when a cut counts,
// and the words EARLY and LATE (tempo.js) are new. Nothing here is used by the game.
import { createRenderer } from '../../../js/render/index.js';
import { AudioEngine } from '../../../js/audio.js';
import { createInput } from '../../../js/input.js';
import { createAutoplay } from '../../../js/game/autoplay.js';
import { drawZ } from '../../../js/render/layout.js';
import { noteZ, SCORING } from '../../../js/config.js';
import { TimedSession } from './tempo.js';

const $ = (s) => document.querySelector(s), body = document.body;
const SONGS = [['papercomet', 'Paper Comet'], ['phonk1', 'Midnight Cowbell'], ['electrohouse', 'Stampede'], ['moombahton', 'Tropic Voltage']];
const LEVELS = [['easy', 'Facile'], ['normal', 'Normale'], ['hard', 'Difficile'], ['expert', 'Esperto'], ['expertplus', 'Esperto+']];
const POINTS = {
  ora: { name: 'Com’è ora', say: 'La battuta cade quando il cubo è arrivato da te, come nel gioco.' },
  avanti: { name: 'Più avanti', say: 'La battuta cade quando il cubo è un po’ più in fondo.' },
  molto: { name: 'Ancora di più', say: 'La battuta cade quando il cubo è ancora più in fondo.' },
};
const STARTS = {
  ora: { name: 'Com’è ora', say: 'Il cubo si accende e si può tagliare quando fa nel gioco.' },
  prima: { name: 'Un po’ prima', say: 'Il cubo si accende prima e si può già tagliare. Se esageri scrive EARLY.' },
};
let S = { look: 'avanti', far: 'prima', song: 0, level: 'expert' }; try { S = { ...S, ...JSON.parse(localStorage.getItem('pt.tempo') || '{}') }; } catch (e) { /* no memory here */ }
if (!POINTS[S.look]) S.look = 'avanti'; if (!STARTS[S.far]) S.far = 'prima'; if (!SONGS[S.song]) S.song = 0; if (!LEVELS.some((l) => l[0] === S.level)) S.level = 'expert';
const keep = () => { try { localStorage.setItem('pt.tempo', JSON.stringify(S)); } catch (e) { /* no memory here */ } };

const R = createRenderer({ glCanvas: $('#gl'), fxCanvas: $('#fx'), settings: { quality: 'high', block: 'full' } }), A = new AudioEngine();
let playing = false, demo = false, heard = false, slow = false, zone = true, run = null, clock = 0, sounding = false, token = 0, cuts = [];
const maps = new Map(), sounds = new Map();
const mapOf = (s, d) => { const k = `${s}.${d}`; if (!maps.has(k)) maps.set(k, fetch(`./brani/${k}.json`).then((r) => { if (!r.ok) throw new Error(k); return r.json(); })); return maps.get(k); };
const soundOf = (s) => { if (!sounds.has(s)) { const p = A.fetchSong(`./brani/${s}.mp3`).then((b) => A.decode(b)); p.catch(() => sounds.delete(s)); sounds.set(s, p); } return sounds.get(s); };

// ---- the clock: the song when it sounds, our own when it is silent (before the first tap, in slow motion)
const time = () => (sounding ? A.songTime() + run.map.a : clock);
const input = createInput($('#glass'), { toSongTime: (ms) => (sounding ? A.perfToSongTime(ms) + run.map.a : clock - (performance.now() - ms) / 1000) });
function sound(from) { const o = from - run.map.a; A.play(run.sound, o < 0 ? { leadIn: -o } : { leadIn: 0, offset: o }); sounding = true; }

const LEAD = 2.2;
/** A new round, from the beginning of the piece. */
async function begin() {
  const mine = ++token, id = SONGS[S.song][0]; let map, snd = null;
  try { map = await mapOf(id, S.level); if (heard && !slow) snd = await soundOf(id); } catch (e) { if (mine === token) { say('Non riesco a caricare la canzone. Riprova.'); if (playing) leave(); } return; }
  if (mine !== token) return;
  A.stop(); sounding = false; input.clear(); cuts = [];
  const session = new TimedSession(map, { difficulty: S.level, noFail: true, perfect: S.look, start: S.far });
  run = { id, map, session, sound: snd, bot: playing && !demo ? null : createAutoplay({ session: teacher(session), inject: input.inject, getProjector: () => R.getProjector() }) };
  R.setSong(id); R.loadMap(map); R.setScene('game'); clock = map.a - LEAD; floor(); if (snd) sound(clock); input.setEnabled(playing && !demo); hud();
}
/** What the automatic player sees: it cuts at the perfect point, and now and then too soon or too late, so that the words can be seen. */
function teacher(s) {
  let k = 0; const free = (n, i) => s.notes.slice(Math.max(0, i - 8), i + 9).every((o) => o === n || o.hand !== n.hand || Math.abs(o.t - n.t) > 0.34);
  const notes = s.notes.map((n, i) => { let by = 0.03 - s.perfect; if (!n.chain && i % 6 === 5 && free(n, i)) by = k++ % 2 ? s.windowLate * 0.88 : -n.early * 0.86; return Object.create(n, { t: { value: n.t + by }, state: { get: () => n.state } }); });
  return Object.create(s, { notes: { value: notes.sort((a, b) => a.t - b.t) } });
}
const say = (t) => { $('#msg').textContent = t; size(); };

// ---- the times of a cut, drawn on the floor: the light band is where a cut counts, the bright one where the points are full, the line the perfect point:
// every block passes over it on its beat, and the bright band beats with the music, to see that they go together
const D = R._debug, bands = [0.09, 0.16, 0.8].map((opacity) => { const g = new D.THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m = new D.THREE.Mesh(g, new D.THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity, depthWrite: false })); m.renderOrder = 0.6; m.frustumCulled = false; m.visible = false; D.scene.add(m); return m; });
function floor() {
  const s = run && run.session, L = R._debug.layout; if (!s || !L) return; const at = (left) => drawZ(noteZ(left, s.leadTime)), w = SCORING.TIMING_FULL_WITHIN;
  [[s.windowEarly, -s.windowLate], [Math.min(s.windowEarly, s.perfect + w), s.perfect - w], [s.perfect + 0.002, s.perfect - 0.002]].forEach(([a, b], i) => { const m = bands[i], z0 = at(a), z1 = at(b); m.visible = zone; m.scale.set(L.laneSpacing * 4, 1, z1 - z0); m.position.set(0, -0.12 + i * 0.001, (z0 + z1) / 2); });
}

// ---- one picture
const at = (list, x) => { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m] <= x) a = m + 1; else b = m; } return a - 1; };
let last = 0, late = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; if (!run) return;
  if (!still) step(dt * (slow && (!playing || demo) ? 0.2 : 1), now);
  late += ((dt > 0.0225 ? 1 : 0) - late) * 0.01; if (late > 0.6 && now > 8000) { R.setQuality('low'); late = -9; }
}
function step(dt, now) {
  if (!sounding) clock += dt; const t = time(), s = run.session, P = R.getProjector();
  if (run.bot) run.bot.update(t);
  const events = s.update(t, input.drain(), P), blades = input.blades(t); let end = false;
  for (const e of events) {
    if (e.type === 'cut') { R.noteCut(e.note, e.info); if (!(e.note.chain && e.note.chain.index > 0)) cuts.push(e.info); }
    else if (e.type === 'bad') R.noteBadCut(e.note, e.info); else if (e.type === 'miss') R.noteMissed(e.note); else if (e.type === 'finish') end = true;
  }
  const notes = s.visibleNotes(t), beat = at(run.map.beats, t); bands[1].material.opacity = 0.16 + (beat < 0 ? 0 : 0.42 * Math.exp(-9 * (t - run.map.beats[beat])));
  let levels; if (sounding) levels = A.levels(); else { const i = at(run.map.beats, t), q = run.map.sections.find((x) => t >= x.t0 && t < x.t1) || { energy: 0.4 }, h = i < 0 ? 0 : Math.exp(-7 * (t - run.map.beats[i])) * q.energy; levels = { bass: 0.25 + 0.7 * h, mid: 0.4 + 0.3 * h, high: 0.3, rms: 0.4 }; }
  R.frame({ now, dt, songTime: t, leadTime: s.leadTime, colorShift: s.colorShift, early: s.windowEarly, notes, blades, levels, shift: s.perfect, combo: s.combo, multiplier: s.multiplier, energy: s.energy, rate: 1, paused: false });
  if (playing) hud(); if (end) finish();
}
function finish() {
  if (!playing || demo) { begin(); return; }
  const r = run.session.results(), n = cuts.length, a = n ? cuts.reduce((x, c) => x + c.real, 0) / n : 0, cent = Math.round(Math.abs(a) * 100), early = cuts.filter((c) => c.label === 'EARLY').length, late = cuts.filter((c) => c.label === 'LATE').length;
  const own = n < 15 ? '' : ` In media tagli ${cent ? `${cent} centesim${cent === 1 ? 'o' : 'i'} di secondo ${a < 0 ? 'prima' : 'dopo'} della battuta` : 'esattamente sulla battuta'}.`;
  leave(); say(`${r.hits} cubi su ${r.total}, precisione ${Math.round(r.accuracy)}%. EARLY ${early}, LATE ${late}.${own}`);
}
function hud() { const s = run.session, a = String(s.score), b = s.combo > 1 ? `${s.combo} di fila` : ''; if ($('#score').textContent !== a) $('#score').textContent = a; if ($('#combo').textContent !== b) $('#combo').textContent = b; }

// ---- the page
function size() {
  const W = innerWidth, H = innerHeight, p = $('#panel').getBoundingClientRect(), side = !playing && p.height > H * 0.9 && p.width < W * 0.7, w = side ? W - p.width : W, h = playing || side ? H : Math.max(200, H - p.height), safe = parseFloat(getComputedStyle($('#top')).paddingTop) || 8;
  R.setInsets({ top: playing ? safe + 72 : 10 + safe, bottom: 0 }); R.resize(w, h, devicePixelRatio || 1); floor(); input.refresh();
  const e = $('#hear').style; e.left = w / 2 + 'px'; e.top = h * 0.30 + 'px';
}
const press = (el, on) => el.setAttribute('aria-pressed', on);
function marks() {
  for (const b of $('#look').children) press(b, b.dataset.k === S.look); for (const b of $('#far').children) press(b, b.dataset.k === S.far);
  $('#looksay').textContent = POINTS[S.look].say; $('#farsay').textContent = STARTS[S.far].say; $('#nextlook').textContent = POINTS[S.look].name; $('#nextfar').textContent = STARTS[S.far].name;
  $('#level').textContent = LEVELS.find((l) => l[0] === S.level)[1]; $('#song').textContent = SONGS[S.song][1]; press($('#slow'), slow); press($('#zone'), zone); keep();
}
/** The new times count at once: the piece starts again only for the automatic player. */
const tune = () => { marks(); if (!run) return; if (playing && !demo) { run.session.tune(S.look, S.far); floor(); } else begin(); };
const setLook = (k) => { S.look = k; tune(); }, setFar = (k) => { S.far = k; tune(); };
const after = (list, k) => list[(list.indexOf(k) + 1) % list.length];
const wake = () => { heard = true; body.classList.add('heard'); A.unlock(); };
function chips(box, list, fn) { for (const [k, name] of list) { const b = document.createElement('button'); b.textContent = name; b.dataset.k = k; b.onclick = () => { fn(k); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }; box.append(b); } }
chips($('#look'), Object.entries(POINTS).map(([k, v]) => [k, v.name]), setLook); chips($('#far'), Object.entries(STARTS).map(([k, v]) => [k, v.name]), setFar);
$('#nextlook').onclick = () => setLook(after(Object.keys(POINTS), S.look)); $('#nextfar').onclick = () => setFar(after(Object.keys(STARTS), S.far));
$('#level').onclick = () => { S.level = after(LEVELS.map((l) => l[0]), S.level); marks(); begin(); };
$('#song').onclick = () => { S.song = (S.song + 1) % SONGS.length; marks(); begin(); };
$('#zone').onclick = () => { zone = !zone; floor(); marks(); };
$('#slow').onclick = async () => { slow = !slow; marks(); if (slow) { clock = time(); sounding = false; A.stop(); } else if (heard && run) { if (!run.sound) { begin(); return; } sound(time()); } };
$('#hear').onclick = () => { wake(); begin(); };
$('#watch').onclick = () => { wake(); say(''); playing = demo = true; body.classList.add('play'); marks(); size(); begin(); };
$('#go').onclick = () => { wake(); slow = demo = false; say(''); playing = true; body.classList.add('play'); marks(); size(); begin(); };
function leave() { playing = demo = false; body.classList.remove('play'); input.setEnabled(false); size(); begin(); }
$('#stop').onclick = leave;
addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 400)); for (const k of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(k, (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) { A.setBackground(true); if (playing) leave(); } else { A.setBackground(false); last = performance.now(); if (run) begin(); } });
A.onInterrupt = () => { if (playing) leave(); else if (run) { clock = time(); sounding = false; } };

let still = false; marks(); size();
document.fonts.ready.then(size); await begin(); requestAnimationFrame(frame);
/** For the pictures of the trials: the clock stands, and to(t) goes there one frame after the other. */
window.__p = { R, S, cuts: () => cuts, A, input, setLook, setFar, get run() { return run; }, get t() { return time(); }, hold() { still = true; }, set zone(v) { zone = v; floor(); }, to(x, d = 1 / 60) { while (time() < x - 1e-6) step(Math.min(d, x - time()), performance.now()); } };
body.classList.add('ready');
