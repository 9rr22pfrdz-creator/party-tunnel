// Four ways to lay out the menus of the game, to compare on the phone. Everything is chosen by touching and scrolling; the cut is kept
// for two moments only: the first screen and the start of a song. The tunnel, the cube and the notes are the game's own (js/render).
import { createRenderer } from './render/index.js';
import { createCube } from './cube.js';
import { cover } from './covers.js';
import { ALBUMS } from './data.js';
import { CLIPS } from './clips.js';

const $ = (id) => document.getElementById(id), $$ = (q, el = ui) => [...el.querySelectorAll(q)];
const phone = $('phone'), ui = $('ui'), trailCv = $('trail'), g2 = trailCv.getContext('2d');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LEVELS = [['Facile', '#2fe3e8'], ['Medio', '#9dff1f'], ['Difficile', '#ffb02e'], ['Esperto', '#ff5d77'], ['Esperto+', '#c98aff']];
const IDEAS = [['one', 'Tutto insieme'], ['two', 'Copertine'], ['three', 'Una alla volta'], ['four', 'Giradischi']];
const time = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, num = (n) => n.toLocaleString('it-IT');

// ---- what is chosen, and sample results ------------------------------------------------------------------------------
const S = { a: 0, s: 0, l: 1, idea: 0, page: 'start' };
const song = (s = S.s) => ALBUMS[S.a][4][s];
const level = (a, s, l) => [1 + (a + s) % 3, 3 + (a * 3 + s) % 3, 6 + (a + s * 2) % 3, 8 + (a * 2 + s) % 3, 11 + (a + s) % 3][l];
function result(a, s, l) {
  const h = (a * 73 + s * 151 + l * 37 + 11) % 100;
  if ((s && (a * 5 + s * 3) % 7 < Math.min(4, a)) || h < l * 17) return null;      // the first albums have been played more
  const acc = 99.4 - ((h * 7) % 60) / 10 - l * 1.7, rank = acc > 97 ? 'SS' : acc > 94 ? 'S' : acc > 90 ? 'A' : 'B';
  return { rank, acc, score: Math.round((150 + l * 95 + (h % 17) * 6) * acc / 100 * 1000 + h * 10), combo: 60 + l * 70 + h };
}
const played = (a) => ALBUMS[a][4].filter((_, s) => LEVELS.some((_, l) => result(a, s, l))).length;

// ---- pieces shared by the four ----------------------------------------------------------------------------------------
const art = (a, s) => s === undefined ? cover(a, ALBUMS[a][2], ALBUMS[a][3]) : cover(a, ALBUMS[a][4][s][3], ALBUMS[a][4][s][4], s + 1);
const EQ = '<span class="eq"><i></i><i></i><i></i></span>';
const icon = (d, what, label) => `<button class="icon" data-do="${what}" aria-label="${label}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></button>`;
const BACK = 'M15 5l-7 7 7 7', NEXT = 'M9 5l7 7-7 7', GRID = 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z';
const levels = () => `<div class="lv" role="group" aria-label="Difficoltà">${LEVELS.map(([n, c], l) => `<button data-l="${l}" style="--c:${c}"><span>${n}</span><b></b><i></i></button>`).join('')}</div>`;
const facts = (s) => `${song(s)[1]} bpm, ${time(song(s)[2])}`;
const go = (cls = '') => `<div class="slot ${cls}" role="button" aria-label="Taglia verso il basso per giocare"></div>`;
const page = (id, inner) => `<div class="page" id="${id}">${inner}</div>`;

const BUILD = {
  one: () => page('one', `<div class="albs scr">${ALBUMS.map((a, i) => `<button data-a="${i}" aria-label="${a[0]}">${art(i)}</button>`).join('')}</div>
    <header><div><h2 data-t="album"></h2><p class="dim" data-t="genre"></p></div>${icon(GRID, 'grid', 'Tutti gli album')}</header>
    <div class="list scr" data-list="row"></div>
    <div class="dock">${levels()}<div class="go"><div class="rec"></div><div>${go()}</div></div></div>`),
  two: () => page('two', `<div class="car scr">${ALBUMS.map((a, i) => `<button data-open="${i}" aria-label="${a[0]}">${art(i)}</button>`).join('')}</div>
      <div class="txt"><h2 data-t="album"></h2><p class="dim" data-t="genre"></p><div class="bar"><i></i></div></div>
      <nav><button class="btn" data-do="grid">Tutti gli album</button><button class="btn hot" data-do="open">Apri</button></nav>`)
    + page('album2', `<div class="head">${icon(BACK, 'two', 'Indietro')}<div><h2 data-t="album"></h2><p class="dim" data-t="genre"></p></div></div><div class="tiles scr" data-list="tile"></div>`)
    + page('song2', `<div class="head">${icon(BACK, 'album2', 'Indietro')}<div class="dim" data-t="album"></div></div><div class="top"><div data-t="art"></div><h2 data-t="song"></h2><p class="dim" data-t="facts"></p></div>${levels()}<div class="rec"></div><div>${go()}<p class="cut">Taglia per giocare</p></div>`),
  three: () => page('three', `<div class="chips scr">${ALBUMS.map((a, i) => `<button data-a="${i}">${art(i)}${a[0]}</button>`).join('')}</div><div class="feed scr" data-list="feed"></div><div class="side">${'<i></i>'.repeat(6)}</div>`),
  four: () => page('four', `<div class="pick">${icon(BACK, 'prev', 'Album precedente')}<button data-do="grid"><b data-t="album"></b><span class="dim" data-t="genre"></span></button>${icon(NEXT, 'next', 'Album successivo')}</div>
    <div class="t"><h2 data-t="song"></h2><p class="dim" data-t="facts"></p></div>${levels()}<div class="rec"></div>
    <div class="disc"><div class="vinyl"></div><div class="ring" data-list="ring"></div><div class="shine"></div>${go()}</div>`),
};
const LIST = {
  row: (s, i) => `<button class="row" data-s="${i}" style="--h:hsl(${s[3]} 90% 50%)">${art(S.a, i)}<div><b>${s[0]}</b><span class="dim">${facts(i)}</span></div>${EQ}<span class="rank"></span></button>`,
  tile: (s, i) => `<button data-pick="${i}">${art(S.a, i)}<b>${s[0]}</b><span class="dim">${facts(i)}</span><span class="dots">${LEVELS.map(([, c], l) => `<i style="--c:${c}" class="${result(S.a, i, l) ? 'y' : ''}"></i>`).join('')}</span></button>`,
  feed: (s, i) => `<section data-of="${i}">${art(S.a, i)}<div class="t"><h2>${s[0]}</h2><p>${ALBUMS[S.a][1]}, ${facts(i)}</p></div>${levels()}<div class="go"><div class="rec"></div>${go()}</div></section>`,
  ring: (s, i) => `<button data-turn="${i}" aria-label="${s[0]}" style="--h:hsl(${s[3]} 90% 50%)">${art(S.a, i)}</button>`,
};
const SHARED = page('start', `<h1>PARTY<br>TUNNEL</h1><div>${go()}<p class="cut">Taglia per iniziare</p></div>`)
  + page('grid', `<div class="head">${icon(BACK, 'ungrid', 'Indietro')}<div><h2>Tutti gli album</h2></div></div><div class="in scr">${ALBUMS.map((a, i) => `<button data-g="${i}">${art(i)}<b>${a[0]}</b><span class="dim">${played(i)} di 6 giocati</span></button>`).join('')}</div>`)
  + page('end', `<div><h1>S</h1><p class="big" style="font-size:34px">487.920</p><p class="dim">Precisione 95,2%, combo 212</p><p data-t="which"></p></div><div>${go()}<p class="cut">Taglia per rigiocarla</p></div><nav><button class="btn" data-do="songs">Brani</button><button class="btn" data-do="albums">Album</button><button class="btn hot" data-do="after">Prossima</button></nav>`);

// ---- drawing the state ------------------------------------------------------------------------------------------------
let listed = -1;                             // the album whose songs are in the page
function paint() {
  const A = ALBUMS[S.a], T = { album: A[0], genre: `${A[1]}, ${played(S.a)} di 6 giocati`, song: song()[0], facts: `${A[1]}, ${facts()}`, which: `${song()[0]}, ${LEVELS[S.l][0]}` };
  if (listed !== S.a) { listed = S.a; for (const el of $$('[data-list]')) el.innerHTML = A[4].map(LIST[el.dataset.list]).join(''); layRing(); }
  for (const el of $$('[data-t]')) if (el.dataset.t === 'art') el.innerHTML = art(S.a, S.s); else el.textContent = T[el.dataset.t];
  for (const el of $$('[data-a]')) el.classList.toggle('on', +el.dataset.a === S.a);
  for (const el of $$('[data-s]')) { const i = +el.dataset.s, r = result(S.a, i, S.l); el.classList.toggle('on', i === S.s); el.querySelector('.rank').textContent = r ? r.rank : ''; el.querySelector('.rank').style.color = LEVELS[S.l][1]; }
  for (const el of $$('[data-turn]')) el.classList.toggle('on', +el.dataset.turn === S.s);
  $$('.side i').forEach((el, i) => el.classList.toggle('on', i === S.s));
  for (const el of $$('.lv')) {
    const s = +(el.closest('[data-of]')?.dataset.of ?? S.s);
    [...el.children].forEach((b, l) => { const r = result(S.a, s, l); b.classList.toggle('on', l === S.l); b.setAttribute('aria-pressed', l === S.l); b.children[1].textContent = level(S.a, s, l); b.children[2].textContent = r ? r.rank : '·'; });
  }
  for (const el of $$('.rec')) {
    const r = result(S.a, +(el.closest('[data-of]')?.dataset.of ?? S.s), S.l);
    el.innerHTML = r ? `<span class="dim">Il tuo record</span><b>${num(r.score)}</b><span class="dim">Precisione ${r.acc.toFixed(1).replace('.', ',')}%, combo ${r.combo}</span>` : `<span class="dim">Il tuo record</span><b>Ancora nessuno</b><span class="dim">${LEVELS[S.l][0]}, livello ${level(S.a, +(el.closest('[data-of]')?.dataset.of ?? S.s), S.l)}</span>`;
  }
  for (const el of $$('.bar i')) el.style.width = `${played(S.a) / 6 * 100}%`;
}
const DEPTH = { start: 0, one: 1, two: 1, three: 1, four: 1, album2: 2, song2: 3, grid: 4, end: 4 };
function show(id) {
  const d = DEPTH[id]; S.page = id; hintOff();
  for (const el of $$('.page')) { el.classList.toggle('now', el.id === id); el.classList.toggle('past', DEPTH[el.id] < d); el.classList.toggle('ahead', DEPTH[el.id] > d); }
  $$('#ideas button', phone).forEach((b, i) => { b.classList.toggle('on', i === S.idea); b.setAttribute('aria-pressed', i === S.idea); });
  place(); music();
}
const home = () => IDEAS[S.idea][0];
/** Bring the scrolling parts to what is chosen. */
function place(gentle) {
  const how = { behavior: gentle ? 'smooth' : 'instant' }, on = $$('.albs .on, .chips .on');
  for (const el of on) { const box = el.parentElement; box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, ...how }); }
  if (S.page === 'two') { const c = ui.querySelector('.car'); holding = performance.now() + 250; c.scrollTo({ left: S.a * c.firstElementChild.offsetWidth, ...how }); turnCovers(); }
  if (S.page === 'three') { const f = ui.querySelector('.feed'); holding = performance.now() + 250; f.scrollTo({ top: S.s * f.clientHeight, ...how }); }
  if (S.page === 'four' && !turning) { angle = goal = -S.s * 60; layRing(); }
}
function pickAlbum(i, s = 0) { S.a = (i + 20) % 20; S.s = s; paint(); place(true); music(); }
function pickSong(i) { S.s = i; paint(); music(); }
function idea(i) {
  S.idea = i; ui.innerHTML = BUILD[IDEAS[i][0]]() + SHARED; listed = -1; paint();
  $$('.car').forEach((el) => el.addEventListener('scroll', () => { turnCovers(); if (performance.now() < holding) return; const k = clamp(Math.round(el.scrollLeft / el.firstElementChild.offsetWidth), 0, 19); if (k !== S.a) { S.a = k; S.s = 0; paint(); music(); } }, { passive: true }));
  $$('.feed').forEach((el) => el.addEventListener('scroll', () => { if (performance.now() < holding) return; const k = clamp(Math.round(el.scrollTop / el.clientHeight), 0, 5); if (k !== S.s) pickSong(k); }, { passive: true }));
  if (window.ResizeObserver) $$('.feed').forEach((el) => new ResizeObserver(() => S.page === 'three' && place()).observe(el));
}
let holding = 0;                             // while the page itself scrolls, scrolling chooses nothing
function turnCovers() {
  const c = ui.querySelector('.car'); if (!c) return;
  const w = c.firstElementChild.offsetWidth;
  [...c.children].forEach((el, i) => { const d = clamp(i - c.scrollLeft / w, -2, 2); el.style.transform = `translateX(${-d * 15}%) rotateY(${-d * 38}deg) scale(${1 - Math.abs(d) * 0.16})`; el.style.opacity = 1 - Math.abs(d) * 0.35; });
}

// ---- the record that turns ----------------------------------------------------------------------------------------------
let angle = 0, goal = 0, turning = null;
function layRing() {
  $$('.ring button').forEach((el, i) => { const q = (i * 60 + angle - 90) * Math.PI / 180, near = Math.max(0, 1 - Math.abs(((i * 60 + angle + 540) % 360 + 360) % 360 - 180) / 60), r = 161; el.style.transform = `translate(${r * Math.cos(q)}%, ${r * Math.sin(q)}%) scale(${1 + near * 0.14})`; });
  const v = ui.querySelector('.vinyl'); if (v) v.style.transform = `rotate(${angle}deg)`;
}
function atRing(e) { const b = ui.querySelector('.disc').getBoundingClientRect(); return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 180 / Math.PI; }
function turnTo(i) { goal = -i * 60; goal += Math.round((angle - goal) / 360) * 360; if (i !== S.s) pickSong(i); }
const nearest = (q) => ((Math.round(-q / 60) % 6) + 6) % 6;

// ---- touch ---------------------------------------------------------------------------------------------------------------
const DO = {
  grid: () => show('grid'), ungrid: () => show(home()), open: () => show('album2'), two: () => show('two'), album2: () => show('album2'),
  prev: () => pickAlbum(S.a - 1), next: () => pickAlbum(S.a + 1),
  songs: () => show(home() === 'two' ? 'album2' : home()), albums: () => show(home() === 'two' ? 'two' : 'grid'),
  after: () => { S.s = (S.s + 1) % 6; paint(); show(home() === 'two' ? 'song2' : home()); },
};
ui.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || flying) return;
  const d = b.dataset;
  if (d.do) DO[d.do]();
  else if (d.a) pickAlbum(+d.a); else if (d.s) pickSong(+d.s); else if (d.turn) { if (!swung) turnTo(+d.turn); }
  else if (d.l) { S.l = +d.l; paint(); tick(); }
  else if (d.g) { S.a = +d.g; S.s = 0; paint(); show(home() === 'two' ? 'album2' : home()); }
  else if (d.open) { if (+d.open === S.a) show('album2'); else pickAlbum(+d.open); }
  else if (d.pick) { S.s = +d.pick; paint(); show('song2'); }
});
$('ideas').innerHTML = IDEAS.map(([, n]) => `<button>${n}</button>`).join('');
$$('#ideas button', phone).forEach((b, i) => { b.onclick = () => { if (flying) land(true); idea(i); show(S.page === 'start' && !begun ? 'start' : home()); }; });

const paths = new Map(); let sparks = [], swung = false, begun = false;
const slot = () => { const p = ui.querySelector('.page.now'); return p && (p.querySelector(`[data-of="${S.s}"] .slot`) || p.querySelector('.slot')); };
const box = (el) => { const b = el.getBoundingClientRect(), o = phone.getBoundingClientRect(); return { x: b.left - o.left + b.width / 2, y: b.top - o.top + b.height / 2, r: Math.min(b.width, b.height) / 2, w: b.width }; };
const at = (e) => { const o = phone.getBoundingClientRect(); return [e.clientX - o.left, e.clientY - o.top]; };
phone.addEventListener('pointerdown', (e) => {
  if (flying) { if (!e.target.closest('#ideas')) land(); return; }
  const on = e.target.closest('.slot'), disc = e.target.closest('.disc'); swung = false; idle = 0;
  if (on) { paths.set(e.pointerId, { p: [[...at(e), e.timeStamp]], from: at(e) }); try { on.setPointerCapture(e.pointerId); } catch (_) { /* simulated */ } }
  else if (disc) { turning = { id: e.pointerId, last: atRing(e), x: e.clientX, y: e.clientY, v: 0, t: e.timeStamp }; }
});
addEventListener('pointermove', (e) => {
  if (turning && turning.id === e.pointerId) {
    let d = atRing(e) - turning.last; d = ((d + 540) % 360) - 180; turning.last += d;
    if (!swung && Math.hypot(e.clientX - turning.x, e.clientY - turning.y) > 7) swung = true;
    if (swung) { const dt = Math.max(1, e.timeStamp - turning.t); turning.v = turning.v * 0.6 + d / dt * 0.4; turning.t = e.timeStamp; angle += d; goal = angle; layRing(); const k = nearest(angle); if (k !== S.s) { S.s = k; paint(); tick(); } }
    return;
  }
  const f = paths.get(e.pointerId), el = slot(); if (!f || !el || flying) return;
  const [x, y] = at(e), c = box(el); f.p.push([x, y, e.timeStamp]); f.t = performance.now();
  if (!f.from || y < f.from[1]) f.from = [x, y];                 // the highest point reached: the cut is measured from there
  const dx = x - f.from[0], dy = y - f.from[1], len = Math.hypot(dx, dy);
  if (len > c.r * 0.85 && dy / len > 0.62 && Math.abs(x - c.x) < c.r * 1.3) { hintOff(); slice(x, y, dx / len, dy / len, c); }
});
function up(e) {
  if (turning && turning.id === e.pointerId) { const k = nearest(angle + (swung && e.timeStamp - turning.t < 80 ? turning.v * 140 : 0)); turning = null; if (swung) { turnTo(k); music(); } return; }
  const f = paths.get(e.pointerId); if (!f) return;
  f.over = true;
  if (!flying && e.type === 'pointerup') hintOn();
}
addEventListener('pointerup', up); addEventListener('pointercancel', up);
let hint = -1, idle = 0;
const hintOn = () => { hint = 0; }, hintOff = () => { hint = -1; $('finger').style.opacity = 0; };

// ---- the cut, and a few seconds of song ------------------------------------------------------------------------------------
let flying = null;
function slice(x, y, dx, dy, c) {
  for (let i = 0; i < 36; i++) { const a = (Math.random() - 0.5) * 1.3, v = 250 + Math.random() * 650; sparks.push({ x, y, vx: (dx * Math.cos(a) - dy * Math.sin(a)) * v, vy: (dx * Math.sin(a) + dy * Math.cos(a)) * v, t: 0, life: 0.25 + Math.random() * 0.35, c: Math.random() < 0.4 ? '#fff' : colour() }); }
  navigator.vibrate?.(18); cube.split(dx, -dy); whoosh();
  if (S.page === 'start') { begun = true; show(home()); gone = 0; return; }
  const P = [[1, 1, 'D', 'L'], [2, 1, 'D', 'R'], [0, 0, 'L', 'L'], [3, 0, 'R', 'R'], [1, 1, 'U', 'L'], [2, 1, 'U', 'R'], [0, 1, 'D', 'L'], [3, 1, 'D', 'R'], [1, 0, 'R', 'L'], [2, 0, 'L', 'R'], [0, 1, 'UL', 'L'], [3, 1, 'UR', 'R'], [1, 1, 'D', 'L'], [2, 1, 'D', 'R']];
  flying = { end: clock + 7.4, notes: P.map(([lane, row, dir, hand], i) => ({ id: i, t: clock + 2.3 + i * 0.3 + (i > 11 ? 0.3 - (i - 12) * 0.3 : 0), lane, row, dir, hand, state: 'incoming' })) };
  ui.classList.add('fly'); hush(0.5);
}
function land(quiet) { flying = null; ui.classList.remove('fly'); if (!quiet) show('end'); }

// ---- sound -----------------------------------------------------------------------------------------------------------------
let ac = null, noise = null, deck = null, wanted = null;
function sound() {
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume();
    if (!noise) { noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    music();
  } catch (_) { ac = null; }
}
for (const t of ['pointerup', 'touchend', 'click']) addEventListener(t, sound, { passive: true });
function swish(f0, f1, len, vol) {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + len * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + len);
}
const whoosh = () => { swish(5200, 1800, 0.12, 0.5); swish(300, 1500, 0.8, 0.35); }, tick = () => swish(4200, 2200, 0.06, 0.16);
const packs = new Map(), bad = new Map(); let later = 0;
function hush(sec = 0.3) { wanted = null; clearTimeout(later); if (!deck) return; const { src, gain } = deck, t = ac.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + sec); src.stop(t + sec + 0.05); deck = null; }
/** The preview of the chosen song, wherever one is; a short wait, so that scrolling fast does not start them all. */
function music() {
  if (S.page === 'start' || S.page === 'end' || flying || document.hidden) { hush(); return; }
  const title = song()[0]; if (!ac || wanted === title) return;
  clearTimeout(later); later = setTimeout(() => listen(title), 160);
}
async function listen(title) {
  if (wanted === title || flying) return;
  hush(); wanted = title; const c = CLIPS[title]; if (!c || bad.get(title) > performance.now()) return;
  try {
    if (!packs.has(c[0])) { if (packs.size > 6) packs.delete(packs.keys().next().value); packs.set(c[0], fetch('audio/' + c[0]).then((q) => { if (!q.ok) throw 0; return q.arrayBuffer(); })); }
    const raw = await packs.get(c[0]), buffer = await new Promise((y, n) => ac.decodeAudioData(raw.slice(c[1], c[1] + c[2]), y, n));
    if (wanted !== title) return;
    const src = ac.createBufferSource(), gain = ac.createGain(), t = ac.currentTime; src.buffer = buffer; src.loop = true; src.connect(gain).connect(ac.destination);
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(0.75, t + 0.15); src.start(t); deck = { src, gain, t0: t, bpm: c[3], title };
  } catch (_) { packs.delete(c[0]); bad.set(title, performance.now() + 8000); if (wanted === title) wanted = null; }
}
document.addEventListener('visibilitychange', () => music());
const beat = () => { if (!deck) return 0; const b = (ac.currentTime - deck.t0) * deck.bpm / 60; return Math.exp(-(b - Math.floor(b)) * 4); };

// ---- stage ------------------------------------------------------------------------------------------------------------------
let R, cube, W = 0, H = 0, clock = 100, last = 0, gone = 1, dark = 0.12;
const colour = () => S.page === 'start' ? '#ff2ec4' : LEVELS[S.l][1];
function fit() {
  const w = innerWidth, h = innerHeight, frame = w > 560 && h > 520;
  H = h - (frame ? 24 : 0); W = frame ? Math.min(w - 24, Math.round(H * 0.5)) : w;
  phone.classList.toggle('framed', frame); phone.style.width = `${W}px`; phone.style.height = `${H}px`;
  const d = Math.min(3, devicePixelRatio || 1), td = Math.min(2, d); R.resize(W, H, d); trailCv.width = W * td; trailCv.height = H * td; place();
}
function frame(ms) {
  requestAnimationFrame(frame);
  const now = ms / 1000, dt = window.proto?.dt ?? Math.min(0.05, now - last || 0.016); last = now;
  clock += dt * (flying ? 1 : 0.16);
  if (flying) { for (const n of flying.notes) if (n.state === 'incoming' && clock >= n.t) { n.state = 'cut'; const q = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1], UL: [-0.7, -0.7], UR: [0.7, -0.7] }[n.dir]; R.noteCut(n, { dirX: q[0], dirY: q[1] }); tick(); } if (clock > flying.end) land(); }
  if (!turning && Math.abs(goal - angle) > 0.05) { angle += (goal - angle) * (1 - Math.exp(-dt * 12)); layRing(); }
  dark += ((flying ? 0 : S.page === 'start' ? 0.12 : 0.5) - dark) * Math.min(1, dt * 7); cube.shade(dark);
  const el = !flying && slot(), c = el && box(el); gone = c ? Math.min(1, gone + dt * 4) : 0;
  const v = c ? c : { x: 0, y: -500, r: 40 };
  cube.draw({ x: v.x, y: v.y, size: v.r * 1.5, color: colour(), a: c ? smooth(0, 1, gone) : 0, beat: beat(), now, dt });
  R.frame({ now: ms, dt, songTime: clock, leadTime: 2, colorShift: 0.65, notes: flying ? flying.notes : [], blades: [], levels: { bass: 0, mid: 0, high: 0, rms: 0 }, combo: 0, multiplier: 1, energy: 0.6, paused: false });
  // the sketch of the cut: after a touch, or when nothing happens for a while
  if (c && hint < 0 && (idle += dt) > (S.page === 'start' ? 3 : 9)) { hint = 0; idle = 0; }
  if (hint >= 0 && c) { hint += dt / 1.2; const t = hint % 1, d = (smooth(0.12, 0.62, t) - 0.5) * c.r * 2.2; $('finger').style.transform = `translate(${c.x}px, ${c.y + d}px) rotate(90deg)`; $('finger').style.opacity = smooth(0, 0.12, t) * (1 - smooth(0.7, 0.9, t)); if (hint > 2) hintOff(); }
  trail(dt);
}
let inked = false;
function trail(dt) {
  if (!paths.size && !sparks.length && !inked) return;
  inked = paths.size > 0 || sparks.length > 0; const D = trailCv.width / W, now = performance.now();
  g2.setTransform(D, 0, 0, D, 0, 0); g2.clearRect(0, 0, W, H); g2.lineCap = 'round';
  for (const [id, f] of paths) {
    f.p = f.p.filter((q) => now - q[2] < 170 || f.p.length < 2); if (f.over && f.p.every((q) => now - q[2] > 170)) { paths.delete(id); continue; }
    for (let i = 1; i < f.p.length; i++) for (const [w, c] of [[16, `rgba(255,46,196,${0.35 * i / f.p.length})`], [6, `rgba(255,255,255,${0.95 * i / f.p.length})`]]) { g2.strokeStyle = c; g2.lineWidth = w * i / f.p.length; g2.beginPath(); g2.moveTo(f.p[i - 1][0], f.p[i - 1][1]); g2.lineTo(f.p[i][0], f.p[i][1]); g2.stroke(); }
  }
  sparks = sparks.filter((s) => (s.t += dt) < s.life);
  for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 900 * dt; g2.globalAlpha = 1 - s.t / s.life; g2.strokeStyle = s.c; g2.lineWidth = 2.5; g2.beginPath(); g2.moveTo(s.x, s.y); g2.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); g2.stroke(); }
  g2.globalAlpha = 1;
}

try { R = createRenderer({ glCanvas: $('gl'), settings: { quality: 'high' } }); } catch (_) { /* no 3D */ }
if (!R || !R._debug.gl) { $('fail').hidden = false; throw new Error('WebGL'); }
R.setScene('menu'); cube = createCube(R);
document.addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('contextmenu', (e) => e.preventDefault());
idea(0); show('start'); fit(); addEventListener('resize', fit);
window.proto = { S, show, idea, get playing() { return deck && deck.title; }, get flying() { return !!flying; }, get slot() { return box(slot()); } };
requestAnimationFrame(frame);
