// Practice: bars and parts of the songs, weak spots, stretches played at any speed, the rounds of a drill.
import { DIFFICULTY, HIT } from '../js/config.js';
import { Session } from '../js/game/session.js';
import { BladeTracker } from '../js/game/blades.js';
import { PRACTICE, barsOf, createDrill, quickParts, speedOf, waveOf, weakPart } from '../js/game/practice.js';
import { createAutoplay } from '../js/game/autoplay.js';
import { listCharts, loadJSON, makeProjector, oneNote, rig, through } from './helpers.mjs';

/** The bot plays one round, at 60 pictures per real second. skip(note) = left alone. */
function playRound(drill, { skip = null, projector = makeProjector(390, 844) } = {}) {
  const s = drill.nextSession(), tracker = new BladeTracker();
  tracker.rate = drill.rate;
  const seen = skip ? { notes: s.notes.filter((n) => !skip(n)), windowEarly: s.windowEarly, windowLate: s.windowLate, leadTime: s.leadTime } : s;
  const bot = createAutoplay({ session: seen, inject: { start: (...a) => tracker.start(...a), move: (...a) => tracker.move(...a), end: (...a) => tracker.end(...a) }, getProjector: () => projector });
  let t = drill.from - drill.leadIn, end = null;
  while (end === null && t < 400) {
    bot.update(t);
    for (const e of s.update(t, tracker.drain(), projector)) if (e.type === 'finish') end = t;
    tracker.prune(t);
    t += drill.rate / 60;
  }
  return { s, end };
}

export function practiceTests({ ok, eq, near }) {
  const same = (a, b, msg) => eq(JSON.stringify(a), JSON.stringify(b), msg);
  const charts = listCharts().charts.filter((c) => c.exists);
  return [
    ['practice: speeds and bars', () => {
      same([0, 49, 52, 53, 100, 147.4, 148, 999, 'x', undefined].map(speedOf), [50, 50, 50, 55, 100, 145, 150, 150, 100, 100]);
      same(barsOf({ duration: 10, downbeats: [-0.02, 2, 4, 6, 8, 9.8] }).edges, [0, 2, 4, 6, 8, 10], 'bits of a bar at the ends');
      same(barsOf({ duration: 10, downbeats: [1, 3, 5, 7, 9] }).edges, [0, 1, 3, 5, 7, 9, 10], 'half a bar counts');
      same(barsOf({ musicEnd: 4, bpm: 120, downbeats: [] }), { edges: [0, 2, 4], n: 2 }, 'only a tempo');
      same(barsOf({ duration: 7 }), { edges: [0, 7], n: 1 }, 'nothing at all');
      for (const c of charts) {
        const m = loadJSON(c.file), b = barsOf(m), bar = (m.downbeats[9] - m.downbeats[1]) / 8;
        eq(b.edges.length, b.n + 1); eq(b.edges[0], 0); eq(b.edges[b.n], m.duration);
        for (let i = 0; i < b.n; i++) ok(b.edges[i + 1] - b.edges[i] > bar * 0.4 && b.edges[i + 1] - b.edges[i] < bar * 1.6, `${c.file} bar ${i}`);
      }
    }],
    ['practice: the parts of every song make sensible buttons', () => {
      for (const c of charts) {
        const m = loadJSON(c.file), { n } = barsOf(m), parts = quickParts(m), at = `${c.file}: ${parts.map((p) => `${p.kind}${p.n || ''} ${p.from}-${p.to}`).join(', ')}`;
        same(parts[0], { kind: 'whole', n: 0, from: 0, to: n }, at);
        ok(parts.length >= 3 && parts.length <= 9, `${parts.length} buttons, ${at}`);
        ok(parts.some((p) => p.kind === 'drop'), at);
        const rest = parts.slice(1), drops = rest.filter((p) => p.kind === 'drop');
        same(rest.slice(0, drops.length), drops, `drops first, ${at}`);
        for (const list of [drops, rest.slice(drops.length)]) for (let i = 1; i < list.length; i++) ok(list[i].from >= list[i - 1].to, `song order, ${at}`);
        for (const p of rest) {
          ok(p.to - p.from >= PRACTICE.MIN_BARS && p.to <= n && p.from >= 0, at);
          const alike = rest.filter((q) => q.kind === p.kind);
          eq(p.n, alike.length > 1 ? alike.indexOf(p) + 1 : 0, `numbers, ${at}`);
        }
      }
      const downbeats = Array.from({ length: 40 }, (_, i) => i * 2);
      const cut = (...s) => quickParts({ duration: 80, downbeats, notes: [{ t: 9 }], sections: s.map(([kind, a, b]) => ({ kind, t0: a * 2, t1: b * 2 })) }).slice(1);
      same(cut(['intro', 0, 4], ['build', 4, 8], ['drop', 8, 24], ['verse', 24, 40]), [{ kind: 'drop', n: 0, from: 4, to: 24 }, { kind: 'verse', n: 0, from: 24, to: 40 }], 'silent intro, build with its drop');
      same(cut(['verse', 0, 8], ['verse', 8, 16], ['drop', 16, 20], ['drop', 20, 24], ['outro', 24, 40]).map((p) => [p.kind, p.n, p.from, p.to]), [['drop', 0, 16, 24], ['verse', 1, 0, 8], ['verse', 2, 8, 16]], 'long neighbours stay two');
      same(cut(['drop', 0, 12], ['verse', 12, 15], ['drop', 15, 40]).map((p) => [p.from, p.to]), [[0, 12], [12, 40]], 'a breath between two drops leads into the second');
      same(quickParts({ duration: 6, downbeats: [0, 2, 4], notes: [], sections: [] }), [{ kind: 'whole', n: 0, from: 0, to: 3 }]);
    }],
    ['practice: the weakest eight bars', () => {
      eq(weakPart(null, 40), null); eq(weakPart([0, 0], 40), null); eq(weakPart([], 0), null);
      const e = new Array(40).fill(0); e[21] = 3; e[23] = 2; e[2] = 4;
      const w = weakPart(e, 40); eq(w.to - w.from, 8); eq(w.from % PRACTICE.SNAP, 0); same(w, { from: 18, to: 26 }, 'errors in the middle');
      same(weakPart([0, 0, 0, 0, 0, 9], 6), { from: 0, to: 6 }, 'a short song'); same(weakPart([5], 5), { from: 0, to: 5 });
      const last = weakPart(Array.from({ length: 47 }, (_, i) => (i === 46 ? 1 : 0)), 47); same(last, { from: 40, to: 47 }, 'odd number of bars');
      same(weakPart([null, 1, undefined, NaN], { n: 30 }), { from: 0, to: 8 }, 'holes, bars as an object');
    }],
    ['practice: the wave of a song is quick and between 0 and 1', () => {
      const len = 48000 * 140, d = new Float32Array(len);
      for (let i = 0; i < len; i++) d[i] = Math.sin(i * 0.05) * (i < len / 2 ? 0.1 : 0.8);
      const buf = { numberOfChannels: 2, getChannelData: () => d };
      waveOf(buf, 72);
      const t = process.hrtime.bigint(), w = waveOf(buf, 72), ms = Number(process.hrtime.bigint() - t) / 1e6;
      eq(w.length, 72); ok(ms < 15, `${ms} ms`); near(w[60], 1, 0.02); near(w[5], 0.125, 0.01);
      same([...waveOf({ numberOfChannels: 1, getChannelData: () => new Float32Array(1000) }, 4)].map((v) => +v.toFixed(2)), [0.08, 0.08, 0.08, 0.08], 'silence');
      eq(waveOf({ numberOfChannels: 1, getChannelData: () => new Float32Array(3) }, 8).length, 8);
    }],
    ['practice: a stretch and a hand: only those notes, and the end is the end of the stretch', () => {
      const map = loadJSON('maps/phonk1.hard.json'), { edges } = barsOf(map), from = edges[12], to = edges[20];
      const all = new Session(map, { difficulty: 'hard' });
      const s = new Session(map, { difficulty: 'hard', from, to, hand: 'L' });
      ok(s.total > 0 && s.total < all.total); ok(s.notes.every((n) => n.hand === 'L' && n.t >= from - 0.02 && n.t < to - 0.02));
      const r = new Session(map, { difficulty: 'hard', from, to, hand: 'R' }), both = new Session(map, { difficulty: 'hard', from, to });
      eq(s.total + r.total, both.total); eq(s.leadTime, all.leadTime);
      const parts = edges.slice(1).map((b, i) => new Session(map, { difficulty: 'hard', from: edges[i], to: b }).total);
      eq(parts.reduce((a, b) => a + b, 0), all.total, 'every note is in one bar and one only');
      near(s.progressAt(from), 0, 1e-9); near(s.progressAt((from + to) / 2), 0.5, 1e-9); eq(s.progressAt(to), 1); eq(s.progressAt(from - 1), 0);
      const empty = new Session(map, { difficulty: 'hard', from: 0, to: 0.5 });
      eq(empty.total, 0); eq(empty.update(0.49, [], null).length, 0); same(empty.update(0.5, [], null).map((e) => e.type), ['finish'], 'nothing in it: it still ends');
      eq(all.endTime > all.musicEnd + 1, true, 'a whole song ends as before'); near(all.progressAt(all.songLength / 2), 0.5, 1e-9);
      const hand = new Session(map, { difficulty: 'hard', hand: 'L' }); eq(hand.endTime, all.endTime, 'one hand, whole song');
    }],
    ['practice: at any speed the bot cuts everything and the round ends with the stretch', () => {
      const map = loadJSON('maps/phonk1.hard.json'), { edges } = barsOf(map);
      for (const speed of [50, 70, 100, 150]) {
        const drill = createDrill({ map, difficulty: 'hard', from: edges[12], to: edges[20], speed });
        const { s, end } = playRound(drill);
        eq(s.hits, s.total, `all cut at ${speed} %`); eq(s.rate, speed / 100); near(end, edges[20], 0.2, 'no wait at the end');
        near(drill.leadIn, Math.max(0.75 * map.leadTime, 1.8 * speed / 100), 1e-9);      // the song's own speed (MAPPING 4.4)
      }
    }],
    ['practice: thumbs are judged in real time, windows in song time', () => {
      for (const rate of [0.5, 1, 1.5]) {
        const swipe = (speed) => {                                  // real px per second
          const g = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }), { rate });
          g.tracker.rate = rate;
          const { a, b } = through(g.projector.slot(1, 1), { x: 0, y: 1 }), dur = (140 / speed) * rate;
          for (let t = 0; t < 2.6; t += 0.1) g.step(t);
          g.swipe('a', 'L', a, b, 3 - dur / 2, 3 + dur / 2, Math.ceil((140 / speed) * 60));
          return g.count('cut');
        };
        eq(swipe(HIT.MIN_SWIPE_SPEED * 1.1), 1, `just fast enough at ${rate}`); eq(swipe(HIT.MIN_SWIPE_SPEED * 0.9), 0, `too slow at ${rate}`);
        const g = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }), { rate });
        const lost = 3 + g.session.windowLate + HIT.TOUCH_DELAY_S * rate;
        for (let t = 0; t < 3; t += 0.1) g.step(t);
        g.step(lost - 0.002); eq(g.count('miss'), 0, 'a touch may still be on its way'); g.step(lost + 0.002); eq(g.count('miss'), 1);
        // a flick from rest: the thumb left just now, in real time
        const tr = new BladeTracker(); tr.rate = rate;
        tr.start('p', 'L', 0, 0, 0); const seg = tr.move('p', 30, 0, 2);
        near(seg.speed * rate, 30 / 0.025, 1e-6); near(seg.t0, 2 - 0.025 * rate, 1e-9);
      }
    }],
    ['practice: errors land in their bars; a bar that was not played says so', () => {
      const map = oneNote([{ t: 1, lane: 1, row: 1, dir: 'D' }, { t: 1.99, lane: 2, row: 1, dir: 'D' }, { t: 3, lane: 1, row: 1, dir: 'D' }, { t: 7, lane: 2, row: 1, dir: 'D' }]);
      const bars = { edges: [0, 2, 4, 6, 10], n: 4 };
      const s = new Session(map, { difficulty: 'easy', noFail: true });
      same(s.errorsByBar(bars), [null, null, null, null], 'before it starts');
      s.update(5, [], null); same(s.errorsByBar(bars), [1, 2, 0, null], 'so far: a note just before the line belongs to the next bar');
      for (let t = 5; t < 14; t += 0.1) s.update(t, [], null);
      same(s.errorsByBar(bars), [1, 2, 0, 1]); ok(s.finished);
      const p = new Session(map, { difficulty: 'easy', noFail: true, from: 2, to: 6, hand: 'L' });
      for (let t = 0; t < 8; t += 0.1) p.update(t, [], null);
      same(p.errorsByBar(bars), [null, 1, 0, null], 'a stretch'); same(weakPart(p.errorsByBar(bars), bars.n), { from: 0, to: 4 });
    }],
    ['practice: a drill goes round, and faster after a clean round', () => {
      const map = loadJSON('maps/phonk1.easy.json'), { edges } = barsOf(map);
      const o = { map, difficulty: 'easy', from: edges[12], to: edges[16], hand: 'A', speed: 90, loop: true, auto: true };
      const d = createDrill(o);
      eq(d.hand, null); eq(d.round, 0);
      let r = d.done(playRound(d).s); same(r, { clean: true, again: true, speed: 95, faster: true }); eq(d.round, 1); near(d.rate, 0.95, 1e-9);
      let k = 0; r = d.done(playRound(d, { skip: () => k++ === 0 }).s); same(r, { clean: false, again: true, speed: 95, faster: false }, 'one lost note');
      d.done(playRound(d).s); r = d.done(playRound(d).s); same(r, { clean: true, again: true, speed: 100, faster: false }, 'never beyond the real speed'); eq(d.round, 4);
      const plain = createDrill({ ...o, auto: false, loop: false }); same(plain.done(playRound(plain).s), { clean: true, again: false, speed: 90, faster: false });
      const fast = createDrill({ ...o, speed: 120 }); eq(fast.done(playRound(fast).s).speed, 120);
      const none = createDrill({ ...o, from: 0, to: 0.4 }), e = none.nextSession(); e.update(1, [], null); ok(e.finished); eq(none.done(e).clean, false, 'no notes: nothing learnt');
      const hard = createDrill({ ...o, difficulty: 'hard' }), s = hard.nextSession(); for (let t = edges[12]; t < edges[16] + 1; t += 0.05) s.update(t, [], null); ok(!s.failed, 'practice never fails');
    }],
  ];
}
