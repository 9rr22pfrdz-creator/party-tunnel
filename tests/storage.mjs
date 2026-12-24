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
      eq(JSON.stringify(s.getSettings()), JSON.stringify({ audioOffsetMs: 40, quality: 'low', noFail: true, volume: 0.5, haptics: 'strong' }), 'settings kept');
      ok(s.isTutorialSeen(), 'tutorial flag kept'); eq(s.getLast().diffId, 'hard', 'favourite difficulty kept');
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
