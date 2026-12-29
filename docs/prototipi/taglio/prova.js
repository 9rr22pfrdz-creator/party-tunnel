// Trial of the cuts — the page. The picture, the rules, the touch and the sound are the ones of the game; only the cut (tagli.js) and how far it
// reaches (regole.js) are new. Nothing here is used by the game.
import { createRenderer } from '../../../js/render/index.js';
import { AudioEngine } from '../../../js/audio.js';
import { createInput } from '../../../js/input.js';
import { createAutoplay } from '../../../js/game/autoplay.js';
import { noteZ } from '../../../js/config.js';
import { TrialSession, FAR } from './regole.js';
import { createTrial, LOOKS } from './tagli.js';

const $ = (s) => document.querySelector(s), body = document.body;
const SONGS = [['phonk1', 'Midnight Cowbell'], ['electrohouse', 'Stampede'], ['chiptune', 'Pixel Rush'], ['moombahton', 'Tropic Voltage']];
const LEVELS = [['easy', 'Facile'], ['normal', 'Normale'], ['hard', 'Difficile'], ['expert', 'Esperto'], ['expertplus', 'Esperto+']];
const FARS = {
  vicino: ['Vicino', 'Come adesso: il cubo si taglia quando è arrivato da te.'],
  medio: ['Un po’ più in là', 'Il cubo si taglia prima che arrivi: il pollice sta giù, il colpo va più avanti.'],
  lontano: ['Lontano', 'Il cubo si taglia ben dentro il corridoio. Il colpo va anche un po’ più giù o più su, dove punti.'],
};
let S = { look: 'lancio', far: 'lontano', song: 0, level: 'hard' }; try { S = { ...S, ...JSON.parse(localStorage.getItem('pt.taglio2') || '{}') }; } catch (e) { /* no memory here */ }
if (!LOOKS[S.look]) S.look = 'lancio'; if (!FAR[S.far]) S.far = 'lontano'; if (!SONGS[S.song]) S.song = 0; if (!LEVELS.some((l) => l[0] === S.level)) S.level = 'hard';
const keep = () => { try { localStorage.setItem('pt.taglio2', JSON.stringify(S)); } catch (e) { /* no memory here */ } };

const R = createRenderer({ glCanvas: $('#gl'), fxCanvas: $('#fx'), settings: { quality: 'high', block: 'full' } }), T = createTrial($('#cut'), R._debug), A = new AudioEngine();
let playing = false, heard = false, slow = false, zone = false, run = null, clock = 0, sounding = false, token = 0, waiting = [], lost = 0;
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
  A.stop(); sounding = false; input.clear(); T.clear(); waiting = [];
  const session = new TrialSession(map, { difficulty: S.level, noFail: true, far: S.far });
  run = { id, map, session, sound: snd, bot: playing ? null : createAutoplay({ session, inject: input.inject, getProjector: () => R.getProjector() }) };
  R.setSong(id); R.loadMap(map); R.setScene('game'); clock = map.a - LEAD; if (snd) sound(clock); input.setEnabled(playing); hud();
}
/** The block splits: the score and the light behind it go where the block is now, not where the thumb passed. */
function split({ note, info }, t) { const p = R.getProjector().project(note.lane, note.row, Math.min(0, noteZ(note.t - t, run.session.leadTime))); R.noteCut(note, FAR[S.far].ahead ? { ...info, x: p.x, y: p.y } : info); }
const say = (t) => { $('#msg').textContent = t; size(); };

// ---- one picture
const at = (list, x) => { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m] <= x) a = m + 1; else b = m; } return a - 1; };
let last = 0, late = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; if (!run) return;
  if (!still) step(dt * (slow && !playing ? 0.2 : 1), now);
  late += ((dt > 0.0225 ? 1 : 0) - late) * 0.01; if (late > 0.6 && now > 8000) { R.setQuality('low'); late = -9; }
}
function step(dt, now) {
  if (!sounding) clock += dt; const t = time(), s = run.session, P = R.getProjector(), far = FAR[S.far], L = R._debug.layout;
  if (run.bot) run.bot.update(t);
  const events = s.update(t, input.drain(), P), blades = input.blades(t); let end = false; T.fly(blades, t, 1, L);
  for (const e of events) {
    if (e.type === 'cut') { const wait = T.cut(e.note, e.info, blades.find((b) => b.id === e.info.bladeId), t, s, 1); if (wait > 0) waiting.push({ ...e, at: t + wait, ghost: Object.create(e.note, { state: { value: 'incoming' } }) }); else split(e, t); }
    else if (e.type === 'bad') R.noteBadCut(e.note, e.info); else if (e.type === 'miss') { R.noteMissed(e.note); lost++; } else if (e.type === 'finish') end = true;
  }
  if (waiting.length) waiting = waiting.filter((w) => { if (t < w.at) return true; split(w, t); return false; });      // the block splits when the blade gets there
  let notes = s.visibleNotes(t); if (waiting.length) notes = notes.map((n) => { const w = waiting.find((q) => q.note === n); return w ? w.ghost : n; });
  T.zones = zone ? notes.filter((n) => n.state === 'incoming' && n.t - t <= s.windowEarly && t - n.t <= s.windowLate).map((n) => ({ hand: n.hand, circles: s.zone(n, t, P) })) : null;
  let levels; if (sounding) levels = A.levels(); else { const i = at(run.map.beats, t), q = run.map.sections.find((x) => t >= x.t0 && t < x.t1) || { energy: 0.4 }, h = i < 0 ? 0 : Math.exp(-7 * (t - run.map.beats[i])) * q.energy; levels = { bass: 0.25 + 0.7 * h, mid: 0.4 + 0.3 * h, high: 0.3, rms: 0.4 }; }
  if (events.length) T.fly(blades, t, 1, L);
  R.frame({ now, dt, songTime: t, leadTime: s.leadTime, colorShift: s.colorShift, early: s.windowEarly, notes, blades: [], levels, combo: s.combo, multiplier: s.multiplier, energy: s.energy, rate: 1, paused: false });
  T.draw(blades, t, 1, far, L); if (playing) hud(); if (end) finish();
}
function finish() {
  if (!playing) { begin(); return; }
  const r = run.session.results(); leave(); say(`${r.hits} cubi tagliati su ${r.total}${r.badCuts ? `, ${r.badCuts} dal lato sbagliato` : ''}`);
}
function hud() { const s = run.session, a = String(s.score), b = s.combo > 1 ? `${s.combo} di fila` : ''; if ($('#score').textContent !== a) $('#score').textContent = a; if ($('#combo').textContent !== b) $('#combo').textContent = b; }

// ---- the page
function size() {
  const W = innerWidth, H = innerHeight, p = $('#panel').getBoundingClientRect(), side = !playing && p.height > H * 0.9 && p.width < W * 0.7, w = side ? W - p.width : W, h = playing || side ? H : Math.max(200, H - p.height), safe = parseFloat(getComputedStyle($('#top')).paddingTop) || 8;
  R.setInsets({ top: playing ? safe + 72 : 10 + safe, bottom: 0 }); R.resize(w, h, devicePixelRatio || 1); T.size(w, h, devicePixelRatio || 1); T.setLayout(R._debug.layout); input.refresh();
  const e = $('#hear').style; e.left = w / 2 + 'px'; e.top = h * 0.30 + 'px';
}
const press = (el, on) => el.setAttribute('aria-pressed', on);
function marks() {
  for (const b of $('#look').children) press(b, b.dataset.k === S.look); for (const b of $('#far').children) press(b, b.dataset.k === S.far);
  $('#looksay').textContent = LOOKS[S.look].say; $('#farsay').textContent = FARS[S.far][1]; $('#nextlook').textContent = LOOKS[S.look].name; $('#nextfar').textContent = FARS[S.far][0];
  $('#level').textContent = LEVELS.find((l) => l[0] === S.level)[1]; $('#song').textContent = SONGS[S.song][1]; press($('#slow'), slow); press($('#zone'), zone); keep();
}
const setLook = (k) => { S.look = k; for (const w of waiting) split(w, time()); waiting = []; T.look = k; marks(); };
const setFar = (k) => { S.far = k; if (run) run.session.setFar(k); marks(); };
const after = (list, k) => list[(list.indexOf(k) + 1) % list.length];
const wake = () => { heard = true; body.classList.add('heard'); A.unlock(); };
function chips(box, list, fn) { for (const [k, name] of list) { const b = document.createElement('button'); b.textContent = name; b.dataset.k = k; b.onclick = () => { fn(k); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }; box.append(b); } }
chips($('#look'), Object.entries(LOOKS).map(([k, v]) => [k, v.name]), setLook); chips($('#far'), Object.entries(FARS).map(([k, v]) => [k, v[0]]), setFar);
$('#nextlook').onclick = () => setLook(after(Object.keys(LOOKS), S.look)); $('#nextfar').onclick = () => setFar(after(Object.keys(FARS), S.far));
$('#level').onclick = () => { S.level = after(LEVELS.map((l) => l[0]), S.level); marks(); begin(); };
$('#song').onclick = () => { S.song = (S.song + 1) % SONGS.length; marks(); begin(); };
$('#zone').onclick = () => { zone = !zone; marks(); };
$('#slow').onclick = async () => { slow = !slow; marks(); if (slow) { clock = time(); sounding = false; A.stop(); } else if (heard && run) { if (!run.sound) { begin(); return; } sound(time()); } };
$('#hear').onclick = () => { wake(); begin(); };
$('#go').onclick = () => { wake(); slow = false; say(''); playing = true; body.classList.add('play'); marks(); size(); begin(); };
function leave() { playing = false; body.classList.remove('play'); input.setEnabled(false); size(); begin(); }
$('#stop').onclick = leave;
addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 400)); for (const k of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(k, (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) { A.setBackground(true); if (playing) leave(); } else { A.setBackground(false); last = performance.now(); if (run) begin(); } });
A.onInterrupt = () => { if (playing) leave(); else if (run) { clock = time(); sounding = false; } };

let still = false; T.look = S.look; marks(); size();
document.fonts.ready.then(size); await begin(); requestAnimationFrame(frame);
/** For the pictures of the trials: the clock stands, and to(t) goes there one frame after the other. */
window.__p = { R, T, S, A, input, setLook, setFar, get run() { return run; }, get t() { return time(); }, hold() { still = true; }, set zone(v) { zone = v; }, to(x, d = 1 / 60) { while (time() < x - 1e-6) step(Math.min(d, x - time()), performance.now()); } };
body.classList.add('ready');
