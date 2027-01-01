// Storage tests with a fake localStorage (and a throwing one, like Safari private mode).
function fakeLS() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

export function storageTests({ ok, eq }) {
  return [
    ['storage: settings, best, tutorial persist across instances', async () => {
      globalThis.window = globalThis.window || {};
      const ls = fakeLS();
      window.localStorage = ls;
      const { createStorage } = await import('../js/storage.js');
      let s = createStorage('test.key');
      ok(s.persistent);
      eq(s.getSettings().volume, 1);
      s.saveSettings({ volume: 0.4, audioOffsetMs: 999, quality: 'nope' });
      eq(s.getSettings().audioOffsetMs, 300, 'clamped'); eq(s.getSettings().quality, 'auto', 'sanitized');
      let r = s.recordResult('synthwave', 'easy', { score: 1000, accuracy: 91.2, rank: 'S', fullCombo: true, maxCombo: 80 });
      ok(r.newRecord, 'first play is a record');
      r = s.recordResult('synthwave', 'easy', { score: 900, accuracy: 95, rank: 'SS', fullCombo: false, maxCombo: 90 });
      ok(!r.newRecord, 'lower score is not a record'); eq(r.best.score, 1000);
      r = s.recordResult('synthwave', 'easy', { score: 1200, accuracy: 80, rank: 'A', fullCombo: false, maxCombo: 50 });
      ok(r.newRecord); eq(r.best.fullCombo, true, 'full combo badge kept');
      s.setTutorialSeen(); s.setLast('nudisco', 'hard');
      s = createStorage('test.key');
      eq(s.getSettings().volume, 0.4); eq(s.getBest()['synthwave:easy'].score, 1200);
      ok(s.isTutorialSeen()); eq(s.getLast().diffId, 'hard');
      ls.setItem('test.key', '{corrupt');
      s = createStorage('test.key');
      eq(s.getBest()['synthwave:easy'], undefined, 'corrupted data → fresh');
    }],
    ['storage: a save of the old release (track1…track4) loses only the results that can no longer be shown', async () => {
      globalThis.window = globalThis.window || {};
      const ls = fakeLS();
      Object.defineProperty(window, 'localStorage', { value: ls, configurable: true, writable: true });
      ls.setItem('old.key', JSON.stringify({
        schema: 1, tutorialSeen: true, last: { songId: 'track3', diffId: 'hard' },
        settings: { audioOffsetMs: 40, quality: 'low', noFail: true, volume: 0.5 },
        best: { 'track1:easy': { score: 10, accuracy: 90, rank: 'S' }, 'track4:hard': { score: 20 }, 'synthwave:hard': { score: 30, rank: 'A' },
          'synthwave:insane': { score: 40 }, 'bad key': { score: 1 }, 'track2:easy': null },
      }));
      const { createStorage } = await import('../js/storage.js');
      let s = createStorage('old.key');
      eq(s.pruneBest([], ['easy']), 0, 'an empty catalog wipes nothing'); ok(s.getBest()['track1:easy'], 'still there');
      eq(s.pruneBest(['synthwave', 'nudisco'], ['easy', 'normal', 'hard', 'expert']), 3, 'removed');
      s = createStorage('old.key');                                   // persisted
      eq(Object.keys(s.getBest()).join(), 'synthwave:hard'); eq(s.getBest()['synthwave:hard'].score, 30);
      eq(JSON.stringify(s.getSettings()), JSON.stringify({ audioOffsetMs: 40, quality: 'low', noFail: true, block: 'full', volume: 0.5, hitSound: 'light', haptics: 'strong', lang: null }), 'settings kept, the new ones as they start');
      s.saveSettings({ hitSound: 'strong' }); eq(s.getSettings().hitSound, 'strong'); s.saveSettings({ hitSound: 'x' }); eq(s.getSettings().hitSound, 'light');
      ok(!s.isWarned(), 'who played the old release has not read the warning about the flashes'); s.setWarned(); s = createStorage('old.key'); ok(s.isWarned(), 'read once, for ever');
      for (const [b, want] of [['outline', 'outline'], ['full', 'full'], ['x', 'full'], [3, 'full']]) { s.saveSettings({ block: b }); eq(createStorage('old.key').getSettings().block, want, `block ${b}`); }
      ok(s.isTutorialSeen(), 'tutorial flag kept'); eq(s.getLast().diffId, 'hard', 'favourite difficulty kept');
    }],
    ['storage: language, weak spots and practice choices are kept, checked and forgotten with the songs', async () => {
      globalThis.window = globalThis.window || {};
      const ls = fakeLS();
      Object.defineProperty(window, 'localStorage', { value: ls, configurable: true, writable: true });
      const { createStorage } = await import('../js/storage.js');
      let s = createStorage('p.key');
      const again = () => (s = createStorage('p.key'));
      const same = (a, b, msg) => eq(JSON.stringify(a), JSON.stringify(b), msg);
      eq(s.getSettings().lang, null, 'the language of the phone');
      for (const [l, want] of [['it', 'it'], ['pt-BR', 'pt-BR'], ['zh-Hans', 'zh-Hans'], ['IT', null], ['<b>', null], [7, null], [null, null]]) {
        s.saveSettings({ lang: l }); eq(again().getSettings().lang, want, `lang ${l}`);
      }
      same(s.getPractice(), { speed: 100, only: 'A', loop: true, auto: false });
      s.setPractice({ speed: 72, only: 'L' }); s.setPractice({ auto: true });
      same(again().getPractice(), { speed: 70, only: 'L', loop: true, auto: true });
      s.setPractice({ speed: 900, only: 'X', loop: 'yes' }); same(s.getPractice(), { speed: 150, only: 'A', loop: true, auto: true });

      eq(s.getErrors('phonk1', 'hard'), null);
      s.addErrors('phonk1', 'hard', [0, 2, 0, 1, 0, 0]); same(s.getErrors('phonk1', 'hard'), [0, 2, 0, 1], 'no zeros at the end');
      s.addErrors('phonk1', 'hard', [1, 1, null, null, null, 3]); same(again().getErrors('phonk1', 'hard'), [1, 2, 0, 1, 0, 3], 'half of the old; not played: as it was');
      s.addErrors('phonk1', 'hard', [0, 0, 0]); same(s.getErrors('phonk1', 'hard'), [0.5, 1, 0, 1, 0, 3], 'a shorter list');
      for (let i = 0; i < 9; i++) s.addErrors('phonk1', 'hard', [0, 0, 0, 0, 0, 0]);
      eq(s.getErrors('phonk1', 'hard'), null, 'learnt: forgotten'); ok(!ls.getItem('p.key').includes('phonk1:hard'));
      s.addErrors('gone', 'hard', [1]); s.addErrors('phonk1', 'easy', [1]); s.addErrors('bad key', 'x', [1]);
      s.recordResult('gone', 'hard', { score: 5 });
      eq(s.pruneBest(['phonk1'], ['easy', 'hard']), 1, 'results removed'); eq(again().getErrors('gone', 'hard'), null); same(s.getErrors('phonk1', 'easy'), [1]);
      ls.setItem('p.key', JSON.stringify({ errors: { 'a:b': ['x', -3, 1e9, 1.234567, null], 'c d': [1], 'e:f': 'no', 'g:h': [0, 0] }, practice: 5, settings: { lang: 'x' } }));
      again(); same(s.getErrors('a', 'b'), [0, 0, 99, 1.23]); eq(s.getErrors('g', 'h'), null); eq(s.getPractice().speed, 100);
      s.reset(); eq(again().getErrors('a', 'b'), null, 'reset'); eq(s.getSettings().volume, 1);
    }],
    ['storage: throwing localStorage (private mode) falls back to memory', async () => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('SecurityError'); }, configurable: true });
      const { createStorage } = await import('../js/storage.js');
      const s = createStorage('test.key2');
      ok(!s.persistent);
      s.saveSettings({ noFail: true });
      eq(s.getSettings().noFail, true);
      s.recordResult('a', 'b', { score: 5 });
      eq(s.getBest()['a:b'].score, 5);
      delete window.localStorage;
    }],
  ];
}
