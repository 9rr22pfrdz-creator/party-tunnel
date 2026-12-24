// The turn between portrait and landscape: js/view.js and the layout of the scene on its way (js/render/layout.js).
import * as THREE from '../vendor/three/three.module.min.js';
import { createView, turnEase, halfEase, TURN_S, HALF_S } from '../js/view.js';
import { fitGrid, mixGrid, unmixGrid, buildLayout, computeLayout, makeProjector, applyCamera, makeScreen } from '../js/render/layout.js';

const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;

export function viewTests({ ok, eq }) {
  const at = (v, x, y) => { const p = v.toBox(x, y); return [p.x, p.y].map((n) => Math.round(n * 100) / 100).join(); };
  const run = (v, s) => { for (let t = 0; t < s; t += 1 / 60) v.step(1 / 60); };
  return [
    ['view: the browser turns by itself: new glass, no roll, one movement', () => {
      const v = createView();
      eq(v.set({ w: 400, h: 800 }), 'size', 'the first shape is put in place');
      eq(v.set({ w: 400, h: 800 }), 'same');
      eq(v.set({ w: 400, h: 760 }), 'size', 'the address bar is not a turn');
      eq(v.set({ w: 800, h: 400 }), 'turn');
      eq([v.w, v.h, v.roll, v.k, v.moving].join(), '800,400,0,0,true');
      v.step(1 / 60); eq(v.k, 0, 'the first frame is the old picture');
      run(v, TURN_S + 0.1);
      eq([v.roll, v.k, v.moving].join(), '0,1,false');
      eq(at(v, 10, 20), '10,20');
    }],
    ['view: the app holds the page still: the box rolls on the same glass', () => {
      const v = createView();
      v.set({ w: 400, h: 800, angle: 0 });
      eq(v.set({ w: 400, h: 800, angle: 90 }), 'turn');
      eq([v.sw, v.sh, v.w, v.h].join(), '400,800,800,400');
      run(v, TURN_S + 0.1);
      eq(v.roll, 90);
      eq(at(v, 400, 0), '0,0', 'the top right corner of the glass is the top left of the player');
      eq(at(v, 400, 800), '800,0');
      eq(at(v, 0, 0), '0,400');
      eq(v.set({ w: 400, h: 800, angle: 270 }), 'turn', 'from one landscape to the other');
      run(v, TURN_S + 0.1);
      eq(v.roll, 270);
      eq(at(v, 0, 800), '0,0');
      v.set({ w: 400, h: 800, angle: 0 });
      let last = v.roll;
      for (let i = 0; i < 40; i++) { v.step(1 / 60); ok(v.roll >= last - 1e-9 || v.roll === 0, 'the short way: 270, 360'); last = v.roll || last; }
      eq(v.roll, 0);
    }],
    ['view: the app gets another window (iPad): the picture stays upright and only slides', () => {
      const v = createView();
      v.set({ w: 834, h: 1194, angle: 90 });
      eq(v.set({ w: 1000, h: 700, angle: 0 }), 'turn');
      eq([v.roll, v.w, v.h].join(), '0,1000,700');
      run(v, 0.2); eq(v.roll, 0);
    }],
    ['view: turned back half way it goes on from there, without a jump', () => {
      const v = createView();
      v.set({ w: 400, h: 800, angle: 0 });
      v.set({ w: 400, h: 800, angle: 90 });
      run(v, 0.15);
      const half = v.roll;
      ok(half > 10 && half < 85, `half way: ${half}`);
      eq(v.set({ w: 400, h: 800, angle: 0 }), 'turn');
      v.step(1 / 60);
      ok(near(v.roll, half), 'same roll');
      let last = half;
      while (v.moving) { v.step(1 / 60); ok(v.roll <= last + 1e-9, 'straight back'); last = v.roll; }
      eq([v.roll, v.w, v.h].join(), '0,400,800');
    }],
    ['view: from one landscape to the other it goes round clockwise both ways, with the edges of the iOS window', () => {
      for (const [a, b] of [[90, 270], [270, 90], [0, 180]]) {
        const v = createView();
        v.set({ w: 400, h: 800, angle: a }, false);
        eq(v.set({ w: 400, h: 800, angle: b }), 'turn');
        v.step(1 / 60);
        eq(v.roll, a);
        let last = a, n = 0;
        while (v.moving && n < 100) {
          v.step(1 / 60); n++;
          if (v.moving) { ok(v.roll >= last - 1e-9, `clockwise: ${last} then ${v.roll}`); last = v.roll; }
          if (n === 18) ok(near(v.roll, a + 90, 0.01), 'a quarter of a turn after 0.3 s');
        }
        eq(v.roll, b); ok(last > a + 175, 'nearly all the way before the end'); eq(n, Math.round(HALF_S * 60));
      }
      for (const [t, y] of [[0.1, 0.0561], [0.2, 0.2318], [0.3, 0.5], [0.5, 0.9439]]) ok(near(halfEase(t), y, 0.0005), `ease ${t}`);
    }],
    ['view: late corrections join the turn, stillness is respected', () => {
      const v = createView();
      v.set({ w: 400, h: 800 });
      v.set({ w: 800, h: 380 });
      run(v, 0.1);
      const k = v.k;
      eq(v.set({ w: 800, h: 400 }), 'late', 'iOS says the final size late');
      eq(v.k, k, 'and the movement goes on'); ok(v.moving);
      run(v, 1);
      eq(v.set({ w: 800, h: 400, other: true }), 'size', 'the borders changed');
      eq(v.set({ w: 400, h: 800 }, false), 'size', 'reduced motion, or nobody is looking');
      eq([v.moving, v.k].join(), 'false,1');
      let last = 0;
      for (let t = 0; t <= TURN_S; t += 0.01) { const k = turnEase(t); ok(k >= last && k <= 1, 'the ease only goes forward'); last = k; }
      v.set({ w: 800, h: 400 }); v.step(0.016); v.step(2);
      ok(v.k < 0.2, 'a frozen frame delays the turn, it does not skip it');
    }],
    ['layout: corrected on the way, the scene goes on from where it is drawn', () => {
      const a = fitGrid(390, 844, { top: 120, bottom: 0 }), b = fitGrid(844, 390, { top: 60, bottom: 0 }), c = fitGrid(844, 380, { top: 80, bottom: 0 });
      const now = mixGrid(a, b, 0.7), on = mixGrid(unmixGrid(now, c, 0.7), c, 0.7);
      for (const q of ['ls', 'rs', 'b', 'unit', 'tall']) ok(near(on[q], now[q], 1e-6), q);
      ok(near(on.gc - on.h / 2, now.gc - now.h / 2, 1e-6) && near(on.cy - on.h / 2, now.cy - now.h / 2, 1e-6), 'the same place on the glass');
      ok(near(mixGrid(unmixGrid(now, c, 0.7), c, 1).gc, c.gc, 1e-6), 'and arrives at the new place');
    }],
    ['layout: the way between two shapes starts and ends exactly on them', () => {
      const a = fitGrid(400, 800, { top: 110, bottom: 0 }), b = fitGrid(800, 400, { top: 60, bottom: 0 });
      const start = buildLayout(mixGrid(a, b, 0)), end = buildLayout(mixGrid(a, b, 1)), old = buildLayout(a);
      eq(JSON.stringify(end), JSON.stringify(computeLayout(800, 400, { top: 60, bottom: 0 })));
      const p = makeProjector(old), q = makeProjector(start);
      for (let l = 0; l < 4; l++) for (let r = 0; r < 3; r++) {
        const s = p.slot(l, r), t = q.slot(l, r);
        ok(near(s.x - 200, t.x - 400) && near(s.y - 400, t.y - 200), `slot ${l},${r} seen from the middle`);
      }
    }],
    ['layout: what the camera draws and where the thumbs are asked to cut stay the same point at any roll', () => {
      const L = computeLayout(800, 400, { top: 60, bottom: 0 }), proj = makeProjector(L), cam = new THREE.PerspectiveCamera();
      const v = createView();
      v.set({ w: 400, h: 800, angle: 0 }); v.set({ w: 400, h: 800, angle: 90 });
      for (let i = 0; i < 40; i++) {
        applyCamera(cam, L, makeScreen(400, 800, v.roll));
        cam.updateMatrixWorld(true);
        for (const [l, r] of [[0, 0], [3, 2], [1, 1]]) {
          const c = new THREE.Vector3(L.laneX[l], L.rowY[r], 0).project(cam);
          const box = v.toBox((c.x + 1) * 200, (1 - c.y) * 400), slot = proj.slot(l, r);
          ok(near(box.x, slot.x, 0.05) && near(box.y, slot.y, 0.05), `roll ${v.roll.toFixed(1)} slot ${l},${r}: ${box.x},${box.y} / ${slot.x},${slot.y}`);
        }
        v.step(1 / 60);
      }
    }],
  ];
}
