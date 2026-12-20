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
      let r = s.recordResult('track1', 'easy', { score: 1000, accuracy: 91.2, rank: 'S', fullCombo: true, maxCombo: 80 });
      ok(r.newRecord, 'first play is a record');
      r = s.recordResult('track1', 'easy', { score: 900, accuracy: 95, rank: 'SS', fullCombo: false, maxCombo: 90 });
      ok(!r.newRecord, 'lower score is not a record'); eq(r.best.score, 1000);
      r = s.recordResult('track1', 'easy', { score: 1200, accuracy: 80, rank: 'A', fullCombo: false, maxCombo: 50 });
      ok(r.newRecord); eq(r.best.fullCombo, true, 'full combo badge kept');
      s.setTutorialSeen(); s.setLast('track2', 'hard');
      s = createStorage('test.key');
      eq(s.getSettings().volume, 0.4); eq(s.getBest()['track1:easy'].score, 1200);
      ok(s.isTutorialSeen()); eq(s.getLast().diffId, 'hard');
      ls.setItem('test.key', '{corrupt');
      s = createStorage('test.key');
      eq(s.getBest()['track1:easy'], undefined, 'corrupted data → fresh');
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
