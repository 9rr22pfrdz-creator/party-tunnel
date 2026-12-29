// Party Tunnel — the setting of every song, and how it changes with the music. Nothing here draws: scenery.js does.
// The rules (docs/TEMI.md): one family of colours and movements for each album, a different figure for each song, never the same
// figure twice inside an album.
//
//   pal    colours of the quiet parts, one after the other;  hot  the same after a drop (default: pal)
//   fig    figures (figures.js), one after the other
//   calm / drop / after   where the picture stands in the quiet parts, at a drop, in what follows:
//          far    hung at the far end           walls  two sides born from the edges of the lane
//          plain  the same, almost flat         behind walls, with the far picture seen between them
//          slant  lines that leave the edges and close in a V above
//   blow   the light touch at the drop (blow.js), calibrated on the map: the busier the picture, the lighter the touch
//   deco   what stands beside the lane when the picture is far: [steps, towers, small squares], 0..1; below zero only from the ground up
//   go     how fast what runs runs;  half: the figures move at every other beat (fast songs with busy figures)

/** dark, tone, light border, accent, how far the colour slides inside a shot (degrees). The accent is never yellow nor sea green: those are the hands. */
export const PALETTES = {
  viola: ['#1d0254', '#5a18cc', '#d9c6ff', '#ff3fc8', 26], fucsia: ['#410237', '#b50c90', '#ffc4f0', '#7a5bff', 24], blu: ['#03146a', '#1746e6', '#c2d6ff', '#ff4f9a', 28],
  indaco: ['#0a0638', '#3a2bd6', '#cfd2ff', '#ff6a3d', 24], magenta: ['#3a0125', '#d3127a', '#ffd0ea', '#4f7bff', -30], ottanio: ['#021f3c', '#0a5fb4', '#c6e4ff', '#ff4fa3', 20],
  prugna: ['#24013f', '#8a1fd0', '#f0d0ff', '#ff7a3d', -26], cremisi: ['#38000f', '#e0123a', '#ffd6d6', '#7a4bff', 14], rosso: ['#46040f', '#c8142f', '#ffd0c4', '#ff7a4a', -24],
  verde: ['#02361a', '#0a9636', '#d2ffd6', '#ff5078', -14], arancio: ['#471000', '#dc3f0a', '#ffd9c4', '#ff3d7e', -14],
  // sunset: warm, from coral to the first dark of the evening
  corallo: ['#3c0710', '#f0483c', '#ffe2d6', '#8a4bff', -14], brace: ['#2e0a02', '#cc3806', '#ffdac6', '#ff3f8f', -12], rosa_antico: ['#33061f', '#e2427c', '#ffdbe6', '#5f6bff', 20], crepuscolo: ['#160531', '#7b2bc4', '#ffd3ea', '#ff6a4a', -28],
  // arcade: acid, but never the green and the yellow of the hands
  acido: ['#062b0a', '#2fae1c', '#e2ffd2', '#ff3fa0', 16], elettrico: ['#020e3f', '#1150ff', '#d2e0ff', '#ff4f6d', 14], gomma: ['#3d0230', '#ff2fa8', '#ffe0f2', '#5a6bff', -22], uva: ['#1a0547', '#7a35ff', '#e6dbff', '#ff5a4a', 22], ciliegia: ['#3a0212', '#f01846', '#ffdade', '#5f7bff', -12],
  // night: almost black, one neon at a time
  insegna: ['#09030f', '#c21fe0', '#f6d6ff', '#ff3a5e', 26], freno: ['#100306', '#ff1f3a', '#ffdcd6', '#6a5bff', 10], metro: ['#020617', '#1f55ff', '#d3e2ff', '#ff3a7a', 24], asfalto: ['#07080d', '#4d567a', '#ffffff', '#ff3048', 14],
  lampione: ['#0c0402', '#ee450e', '#ffe0d2', '#8a5bff', -10], via: ['#011006', '#0fae40', '#d8ffde', '#ff4d6d', -12], rosa: ['#10020b', '#ff2a8c', '#ffdcee', '#4f7bff', -20], gelo: ['#04080f', '#6f8cea', '#ffffff', '#ff3a7a', 12],
  // main stage: black and one hard colour, steel
  acciaio: ['#06090f', '#5b7390', '#f4faff', '#ff2f4e', 10], lama: ['#0d0208', '#e01050', '#ffd8e2', '#6f8bff', 12], cobalto: ['#020a24', '#0f4be0', '#d6e6ff', '#ff5a3a', 18], ruggine: ['#140503', '#c23a12', '#ffe0cc', '#7a8bff', -10], orchidea: ['#17021f', '#c030e8', '#f8dcff', '#ff5a5a', -24],
};

export const WORLDS = {
  // ---- festa al tramonto
  moombahton: { pal: ['fucsia', 'arancio', 'crepuscolo', 'rosso'], hot: ['fucsia', 'ottanio', 'arancio', 'indaco', 'rosso'], fig: ['bars', 'sway', 'arches'], calm: ['plain', 'walls'], drop: ['far', 'behind'], after: ['walls', 'far'], blow: 'mono', deco: [0, 0, 0.7] },
  synthwave: { pal: ['brace', 'corallo', 'crepuscolo'], hot: ['magenta', 'indaco', 'fucsia', 'blu', 'viola'], fig: ['horizon', 'slats', 'ridges'], calm: ['far', 'plain'], drop: ['walls', 'far'], after: ['slant', 'behind', 'far'], blow: 'mono', deco: [0, 0, 0.35], go: 0.5 },
  nudisco: { pal: ['rosa_antico', 'crepuscolo', 'corallo'], hot: ['fucsia', 'arancio', 'viola', 'magenta', 'blu'], fig: ['dance', 'mirror', 'swing'], calm: ['walls', 'far'], drop: ['far', 'slant'], after: ['behind', 'plain'], blow: 'one', deco: [0, 0, 0.6] },
  afrohouse: { pal: ['brace', 'prugna', 'corallo', 'ottanio'], hot: ['corallo', 'viola', 'arancio', 'ottanio', 'rosa_antico'], fig: ['marimba', 'meander', 'keys'], calm: ['far', 'walls'], drop: ['walls', 'slant'], after: ['far', 'behind'], blow: 'halves', deco: [-0.8, 0, 0], go: 0.5 },
  ambercoast: { pal: ['corallo', 'ottanio', 'brace', 'crepuscolo'], hot: ['arancio', 'ottanio', 'rosa_antico', 'indaco', 'corallo'], fig: ['rollers', 'barrel', 'ribbons'], calm: ['plain', 'far'], drop: ['far', 'walls'], after: ['slant', 'far', 'behind'], blow: 'none', deco: [0, 0, 0.4], go: 0.6 },
  // ---- sala giochi
  chiptune: { pal: ['elettrico', 'gomma', 'uva', 'acido', 'ciliegia'], fig: ['chevrons', 'pixels', 'chess'], calm: ['walls', 'plain'], drop: ['slant', 'far'], after: ['walls', 'behind'], blow: 'none', deco: [1, 0, 0.9] },
  lostcartridge: { pal: ['uva', 'acido', 'elettrico'], hot: ['gomma', 'elettrico', 'acido', 'uva', 'ciliegia'], fig: ['glitch', 'mosaic', 'barcode'], calm: ['far', 'walls'], drop: ['walls', 'behind'], after: ['far', 'slant'], blow: 'mono', deco: [0, 0, 0.8], go: 0.55 },
  jerseyclub: { pal: ['gomma', 'elettrico', 'uva'], hot: ['ciliegia', 'uva', 'acido', 'gomma', 'elettrico'], fig: ['rubber', 'elastic', 'accordion'], calm: ['plain', 'far'], drop: ['far', 'walls'], after: ['behind', 'slant'], blow: 'one', deco: [0, 0, 0.5] },
  papercomet: { pal: ['elettrico', 'prugna', 'acido'], hot: ['uva', 'gomma', 'elettrico', 'ciliegia', 'acido'], fig: ['paper', 'folds', 'cuts'], calm: ['far', 'plain'], drop: ['slant', 'far'], after: ['walls', 'far'], blow: 'halves', deco: [0, 0, 0.35], half: true },
  happyhardcore: { pal: ['gomma', 'uva', 'elettrico'], hot: ['ciliegia', 'elettrico', 'gomma', 'acido', 'uva'], fig: ['rain', 'dash', 'jump'], calm: ['walls', 'far'], drop: ['far', 'slant'], after: ['far', 'behind'], blow: 'none', deco: [0, 0, 0], go: 0.55 },
  // ---- città di notte
  phonk1: { pal: ['insegna', 'metro', 'freno', 'asfalto', 'rosa'], fig: ['windows', 'hallway', 'shutters'], calm: ['far', 'plain'], drop: ['walls', 'behind'], after: ['far', 'slant'], blow: 'mono', deco: [-1, 0, 0], go: 0.5 },
  phonk2: { pal: ['freno', 'insegna', 'gelo', 'rosa', 'metro'], fig: ['drift', 'turn', 'skid', 'turn'], calm: ['plain', 'far'], drop: ['slant', 'walls'], after: ['far', 'behind'], blow: 'none', deco: [0, 0, 0.45], go: 0.7 },
  bigbeat: { pal: ['freno', 'asfalto', 'via', 'lampione', 'asfalto'], fig: ['streets', 'lattice', 'crosses'], calm: ['walls', 'plain'], drop: ['far', 'slant'], after: ['walls', 'far'], blow: 'halves', deco: [0, 0, 0.35], go: 0.5 },
  drumandbass: { pal: ['metro', 'rosa', 'asfalto', 'insegna', 'gelo'], fig: ['tunnel', 'tracks', 'corner', 'tunnel'], calm: ['plain', 'walls'], drop: ['behind', 'slant'], after: ['walls', 'far'], blow: 'one', deco: [0, 0, 0.3], go: 0.42 },
  // ---- palco principale
  electrohouse: { pal: ['viola', 'fucsia', 'blu', 'rosso', 'viola', 'verde'], fig: ['corridor', 'boxes', 'target'], calm: ['walls', 'far'], drop: ['far', 'walls'], after: ['behind', 'far'], blow: 'pile', deco: [0, 0, 1] },
  psytrance: { pal: ['verde', 'viola', 'arancio', 'blu', 'fucsia'], fig: ['whirl', 'rays', 'acid'], calm: ['plain', 'far'], drop: ['walls', 'far'], after: ['slant', 'walls'], blow: 'one', deco: [0, 0, 0.8] },
  hardstyle: { pal: ['ruggine', 'lama', 'acciaio'], hot: ['cremisi', 'viola', 'verde', 'arancio', 'indaco'], fig: ['maze', 'slabs', 'twins'], calm: ['far', 'plain'], drop: ['walls', 'far'], after: ['slant', 'behind'], blow: 'none', deco: [0, 0, 1] },
  dubstep: { pal: ['cobalto', 'orchidea', 'indaco'], hot: ['orchidea', 'cobalto', 'cremisi', 'fucsia', 'blu'], fig: ['bloom', 'well', 'kaleido'], calm: ['far', 'walls'], drop: ['far', 'behind'], after: ['slant', 'far'], blow: 'mono', deco: [0, 0, 0.5] },
  cybermetal: { pal: ['acciaio', 'lama', 'ruggine'], hot: ['lama', 'acciaio', 'cobalto', 'ruggine', 'orchidea'], fig: ['shards', 'saw', 'iris'], calm: ['walls', 'far'], drop: ['far', 'slant'], after: ['far', 'walls'], blow: 'halves', deco: [0, 0, 0.6], half: true },
};
/** The first screen, and a song that has no setting of its own yet. */
export const HOME = { pal: ['viola', 'indaco', 'fucsia', 'blu', 'magenta'], fig: ['boxes', 'chess', 'twins'], calm: ['far', 'walls'], drop: ['walls', 'far'], after: ['behind', 'far'], blow: 'one', deco: [0, 0, 0.5] };
export const worldOf = (id) => WORLDS[id] || HOME;

/** From here on a song is too fast to light up at every beat: it does it at every other one (three times a second at most). */
export const FAST = 160;
const HIT = new Set(['fill', 'impact']);

/**
 * The shots of a song: where the picture changes and what it becomes. A change falls on every event of the chart and every four bars
 * in between (two after a drop, when the song is not too fast); around it some quick colours, one on each beat.
 * Returns [{ t, pal, fig, pop, from, end, drop, p }], sorted: pop how hard the picture lights up, p the part it belongs to:
 * { t, type, k, a, z, where, was } k: how many changes since the event, a..z: from the event to the next.
 */
export function makePlan(world, map) {
  const beat = 60 / map.bpm, four = beat * 16, slow = map.bpm <= FAST, step = slow ? beat : beat * 2, parts = [], end = map.duration || 180;
  const events = (map.events || []).filter((e) => e.t > 1 && !HIT.has(e.type));
  // a second chorus with no event of its own: the setting opens again, without the blow
  for (const s of map.sections || []) if (s.kind === 'drop' && s.t0 > 8 && !events.some((e) => Math.abs(e.t - s.t0) < 6)) events.push({ t: s.t0, type: 'again' });
  events.sort((a, b) => a.t - b.t);
  const marks = [{ t: 0, type: 'start' }, ...events];
  let fig = -1;
  marks.forEach((m, i) => {
    const z = marks[i + 1] ? marks[i + 1].t : end, hot = m.type === 'drop' || m.type === 'again', each = hot && slow ? four / 2 : four;
    for (let t = m.t, k = 0; t < z - each * 0.45 || !k; t += each, k++) {
      if (!hot || k % 2 === 0) fig++;
      parts.push({ t, k, a: m.t, z, type: m.type, hot, drop: !k && m.type === 'drop', fig: world.fig[fig % world.fig.length] });
    }
  });
  const pick = (list, n) => list[((n % list.length) + list.length) % list.length];
  let calm = 0, hots = 0;
  parts.forEach((p, i) => {
    if (p.hot && !p.k) hots++;
    p.where = p.hot ? (p.k < 4 ? pick(world.drop, hots - 1 + (p.k >> 1)) : pick(world.after, (p.k >> 1) - 2)) : p.type === 'build' ? 'rise' : pick(world.calm, calm++);
    p.was = i ? parts[i - 1].where : '';
  });
  const shots = [];
  parts.forEach((p, i) => {
    const colours = p.hot && world.hot ? world.hot : world.pal, pal = (n) => pick(colours, n), next = parts[i + 1] ? parts[i + 1].t : end;
    const put = (t, name, pop, o = {}) => shots.push({ t, pal: name, fig: p.fig, pop, from: p.t, end: next, p, drop: false, ...o });
    if (p.drop) {
      put(p.t, pal(i + 1), 1, { drop: true }); put(p.t + step, pal(i + 3), 0.8); put(p.t + step * 2, pal(i + 1), 0.8); put(p.t + step * 3, pal(i), 1);
      return;
    }
    const b = parts[i - 1];
    if (b && slow && p.t - b.t > beat * 7) {          // two colours run through the picture just before it changes
      const o = { fig: b.fig, from: b.t, end: p.t, p: b };
      put(p.t - beat * 2, pal(i + 2), 0.45, o); put(p.t - beat, pal(i - 1), 0.45, o);
    }
    put(p.t, pal(i), i ? 1 : 0);
  });
  return shots.sort((a, b) => a.t - b.t);
}
