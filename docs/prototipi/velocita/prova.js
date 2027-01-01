// Trial of the speed of the blocks — the page. Everything is the game's own code (js/): only the time a block stays in sight changes (leadTime), even while
// playing. The song, the notes and the times of a cut are always the same. Nothing here is used by the game.
import { createRenderer } from '../../../js/render/index.js';
import { AudioEngine } from '../../../js/audio.js';
import { createInput } from '../../../js/input.js';
import { createAutoplay } from '../../../js/game/autoplay.js';
import { DIFFICULTY } from '../../../js/config.js';
import { Session } from '../../../js/game/session.js';

const $ = (s) => document.querySelector(s), body = document.body;
const SONGS = [['moombahton', 'Tropic Voltage'], ['electrohouse', 'Stampede'], ['phonk2', 'Ghost Drift'], ['happyhardcore', 'Sugar Rocket']];
const LEVELS = [['hard', 'Difficile'], ['expert', 'Esperto'], ['expertplus', 'Esperto+']], SPEEDS = [-40, -30, -20, -10, 0, 10, 20];
// the speed suggested for each song, per level: the slowest at which the densest eight bars show on average no more than 8 blocks at once (6.8 below Esperto+), at most a fifth less than now
const BEST = { moombahton: [-10, -10, -20], electrohouse: [-10, -10, -20], phonk2: [-10, 0, -10], happyhardcore: [-10, 0, 0] };
let S = { song: 0, level: 'expertplus', speed: 0, tries: {} }; try { S = { ...S, ...JSON.parse(localStorage.getItem('pt.velocita') || '{}') }; } catch (e) { /* no memory here */ }
if (!SONGS[S.song]) S.song = 0; if (!LEVELS.some((l) => l[0] === S.level)) S.level = 'expertplus'; if (!SPEEDS.includes(S.speed)) S.speed = 0; if (!S.tries || typeof S.tries !== 'object') S.tries = {};
const keep = () => { try { localStorage.setItem('pt.velocita', JSON.stringify(S)); } catch (e) { /* no memory here */ } };
const lead = () => DIFFICULTY[S.level].leadTime / (1 + S.speed / 100), best = () => BEST[SONGS[S.song][0]][LEVELS.findIndex((l) => l[0] === S.level)];
const name = (v) => (v ? `${v > 0 ? '+' : '\u2212'}${Math.abs(v)}%` : 'Ora');

const R = createRenderer({ glCanvas: $('#gl'), fxCanvas: $('#fx'), settings: { quality: 'high', block: 'full' } }), A = new AudioEngine();
let playing = false, demo = false, heard = false, run = null, clock = 0, sounding = false, token = 0, cuts = [];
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
  try { map = await mapOf(id, S.level); if (heard) snd = await soundOf(id); } catch (e) { if (mine === token) { say('Non riesco a caricare la canzone. Riprova.'); if (playing) leave(); } return; }
  if (mine !== token) return;
  A.stop(); sounding = false; input.clear(); cuts = [];
  const session = new Session({ ...map, leadTime: lead() }, { difficulty: S.level, noFail: true });
  run = { id, map, session, sound: snd, bot: playing && !demo ? null : createAutoplay({ session, inject: input.inject, getProjector: () => R.getProjector() }) };
  R.setSong(id); R.loadMap(map); R.setScene('game'); clock = map.a - LEAD; if (snd) sound(clock); input.setEnabled(playing && !demo); hud(); marks();
}
const say = (t) => { $('#msg').textContent = t; size(); };

// ---- one picture
const at = (list, x) => { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m] <= x) a = m + 1; else b = m; } return a - 1; };
let last = 0, late = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; if (!run) return;
  if (!still) step(dt, now);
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
  const notes = s.visibleNotes(t);
  let levels; if (sounding) levels = A.levels(); else { const i = at(run.map.beats, t), q = run.map.sections.find((x) => t >= x.t0 && t < x.t1) || { energy: 0.4 }, h = i < 0 ? 0 : Math.exp(-7 * (t - run.map.beats[i])) * q.energy; levels = { bass: 0.25 + 0.7 * h, mid: 0.4 + 0.3 * h, high: 0.3, rms: 0.4 }; }
  R.frame({ now, dt, songTime: t, leadTime: s.leadTime, colorShift: s.colorShift, early: s.windowEarly, notes, blades, levels, combo: s.combo, multiplier: s.multiplier, energy: s.energy, rate: 1, paused: false });
  if (playing) hud(); if (end) finish();
}
function finish() {
  if (!playing || demo) { begin(); return; }
  const r = run.session.results(), n = cuts.length, a = n ? cuts.reduce((x, c) => x + c.dt, 0) / n : 0, cent = Math.round(Math.abs(a) * 100), one = run.changed;
  if (!one) S.tries[key()] = { ...S.tries[key()], [S.speed]: [Math.round(100 * r.hits / r.total), Math.round(r.accuracy)] };
  leave(); marks(); say(`${one ? 'Velocit\u00e0 cambiata mentre giocavi' : name(S.speed)}: ${r.hits} cubi su ${r.total}, precisione ${Math.round(r.accuracy)}%.${n < 15 ? '' : ` In media ${cent ? `${cent} centesim${cent === 1 ? 'o' : 'i'} ${a < 0 ? 'prima' : 'dopo'}` : 'esattamente sulla battuta'}.`}`);
}
function hud() { const s = run.session, a = String(s.score), b = s.combo > 1 ? `${s.combo} di fila` : ''; if ($('#score').textContent !== a) $('#score').textContent = a; if ($('#combo').textContent !== b) $('#combo').textContent = b; }

// ---- the page
function size() {
  const W = innerWidth, H = innerHeight, p = $('#panel').getBoundingClientRect(), side = !playing && p.height > H * 0.9 && p.width < W * 0.7, w = side ? W - p.width : W, h = playing || side ? H : Math.max(200, H - p.height), safe = parseFloat(getComputedStyle($('#top')).paddingTop) || 8;
  R.setInsets({ top: playing ? safe + 72 : 10 + safe, bottom: 0 }); R.resize(w, h, devicePixelRatio || 1); input.refresh();
  const e = $('#hear').style; e.left = w / 2 + 'px'; e.top = h * 0.30 + 'px';
}
const press = (el, on) => el.setAttribute('aria-pressed', on), key = () => `${SONGS[S.song][0]}.${S.level}`, it = (x, d = 2) => x.toFixed(d).replace('.', ',');
function marks() {
  for (const b of $('#speeds').children) { const v = +b.dataset.k; press(b, v === S.speed); b.classList.toggle('best', v === best()); }
  for (const b of $('#songs').children) press(b, +b.dataset.k === S.song); for (const b of $('#levels').children) press(b, b.dataset.k === S.level);
  const t = S.tries[key()] || {}, done = SPEEDS.filter((v) => t[v]).map((v) => `${name(v)} ${t[v][1]}%`), l = lead();
  $('#now').textContent = `${S.speed ? name(S.speed) : 'Come ora'}: cubi in vista ${it(l)} s${run && run.map.song === SONGS[S.song][0] && run.map.difficulty === S.level ? `, fino a ${most(run.map.notes, l)} insieme` : ''}.`;
  $('#tries').textContent = done.length ? `La tua precisione qui: ${done.join(', ')}.` : 'Il puntino \u00e8 la velocit\u00e0 che consiglio io.';
  $('#pace').textContent = name(S.speed); $('#slower').disabled = S.speed === SPEEDS[0]; $('#faster').disabled = S.speed === SPEEDS.at(-1); keep();
}
/** The most blocks in sight together. */
function most(notes, w) { let m = 0, j = 0; for (let i = 0; i < notes.length; i++) { while (notes[i].t - notes[j].t > w) j++; m = Math.max(m, i - j + 1); } return m; }
/** Another speed, at once: the song and the notes go on, only the corridor runs slower or faster. */
function setSpeed(v) { S.speed = v; if (run) { run.session.leadTime = lead(); if (playing && !demo && cuts.length) run.changed = true; } marks(); }
const near = (d) => setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(S.speed) + d))]);
const wake = () => { heard = true; body.classList.add('heard'); A.unlock(); };
function chips(box, list, fn) { for (const [k, name] of list) { const b = document.createElement('button'); b.textContent = name; b.dataset.k = k; b.onclick = () => { fn(k); }; box.append(b); } }
chips($('#speeds'), SPEEDS.map((v) => [v, name(v)]), setSpeed);
chips($('#songs'), SONGS.map((s, i) => [i, s[1]]), (i) => { S.song = i; say(''); marks(); begin(); }); chips($('#levels'), LEVELS, (l) => { S.level = l; say(''); marks(); begin(); });
$('#slower').onclick = () => near(-1); $('#faster').onclick = () => near(1);
$('#hear').onclick = () => { wake(); begin(); };
$('#watch').onclick = () => { wake(); say(''); playing = demo = true; body.classList.add('play'); marks(); size(); begin(); };
$('#go').onclick = () => { wake(); demo = false; say(''); playing = true; body.classList.add('play'); marks(); size(); begin(); };
function leave() { playing = demo = false; body.classList.remove('play'); input.setEnabled(false); size(); begin(); }
$('#stop').onclick = leave;
addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 400)); for (const k of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(k, (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) { A.setBackground(true); if (playing) leave(); } else { A.setBackground(false); last = performance.now(); if (run) begin(); } });
A.onInterrupt = () => { if (playing) leave(); else if (run) { clock = time(); sounding = false; } };

let still = false; marks(); size();
document.fonts.ready.then(size); await begin(); requestAnimationFrame(frame);
/** For the pictures of the trials: the clock stands, and to(t) goes there one frame after the other. */
window.__p = { R, S, cuts: () => cuts, A, input, setSpeed, get run() { return run; }, get t() { return time(); }, hold() { still = true; }, to(x, d = 1 / 60) { while (time() < x - 1e-6) step(Math.min(d, x - time()), performance.now()); } };
body.classList.add('ready');
