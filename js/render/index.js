// Party Tunnel — renderer entry point (SPEC "Renderer").
// Owns the WebGL renderer, camera/layout + projector, the setting of the song (scenery.js),
// the notes, the cube of the menus and the 2D sheet, plus quality and stats.
// Everything is flat and drawn straight on the screen: no lights, no passes after it.

import * as THREE from 'three';
import { COLORS, COLOR_SHIFT } from '../config.js';
import { fitGrid, mixGrid, unmixGrid, buildLayout, makeProjector, applyCamera, makeScreen } from './layout.js';
import { createScenery } from './scenery.js';
import { createNotes } from './notes.js';
import { createFx2D } from './fx2d.js';
import { createMenuCube } from './menucube.js';

const DPR_CAP = { high: 2, low: 1.25 };
const DEFAULT_INSETS = { top: 60, bottom: 0 };

const EMPTY_FS = {
  now: 0, dt: 0, songTime: 0, leadTime: 2, colorShift: COLOR_SHIFT, early: 0.2, notes: [], blades: [],
  levels: { bass: 0, mid: 0, high: 0, rms: 0 }, combo: 0, multiplier: 1, energy: 0.5, paused: false,
};

export function createRenderer({ glCanvas, fxCanvas, settings } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 220);
  const env = createScenery(scene);
  const notes = createNotes(scene);
  const fx = fxCanvas ? createFx2D(fxCanvas) : null;
  notes.setFx(fx);
  const cube = createMenuCube(scene);

  let gl = null;
  let quality = settings && settings.quality === 'low' ? 'low' : 'high';
  let insets = { ...DEFAULT_INSETS };
  let cssW = 0, cssH = 0, dprIn = 1, pr = 1;           // the glass
  let boxW = 0, boxH = 0, roll = 0, k = 1;             // the player's upright box on it, and the turn (js/view.js)
  let grid = null, gridFrom = null, goalKey = '';
  let layout = null, projector = null;
  let sized = '';
  let sceneKind = 'menu';
  let lost = false;
  let frames = 0, winStart = 0, fps = 60, lastNow = 0;
  let drawCalls = 0, triangles = 0, songTime = 0;

  // ---- WebGL setup (guarded: a device without WebGL still gets a working projector + fx)
  function createGL() {
    try {
      gl = new THREE.WebGLRenderer({
        canvas: glCanvas, antialias: true, alpha: false, depth: true, stencil: false,
        powerPreference: 'high-performance', preserveDrawingBuffer: false,
      });
    } catch (e) {
      console.warn('[render] WebGL unavailable', e);
      gl = null;
      return;
    }
    gl.setClearColor(new THREE.Color(COLORS.BG), 1);
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping = THREE.NoToneMapping;
    gl.info.autoReset = false;
  }
  // A setting is prepared in the background, so that the menus never stop while its shader is made.
  env.setCompiler((mat) => {
    if (!gl || lost) return Promise.resolve();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false;
    return gl.compileAsync(m, camera, scene).then(() => m.geometry.dispose());
  });

  function onLost(e) { e.preventDefault(); lost = true; }
  function onRestored() {
    lost = false;                  // Three makes its state, buffers and programs again by itself
    if (cssW > 0) { applySize(true); relayout(); }
  }
  if (glCanvas) {
    glCanvas.addEventListener('webglcontextlost', onLost, false);
    glCanvas.addEventListener('webglcontextrestored', onRestored, false);
  }
  createGL();

  // ---- sizing / layout -------------------------------------------------------
  function relayout() {
    const goal = fitGrid(boxW, boxH, insets);
    const key = [boxW, boxH, insets.top, insets.bottom].join();
    if (gridFrom && k > 0 && k < 1 && key !== goalKey) gridFrom = unmixGrid(grid, goal, k);   // corrected on the way: from what is drawn now
    goalKey = key;
    grid = gridFrom && k < 1 ? mixGrid(gridFrom, goal, k) : goal;
    const screen = makeScreen(cssW, cssH, roll);
    layout = buildLayout(grid);
    projector = makeProjector(layout);
    applyCamera(camera, layout, screen);
    env.setLayout(layout);
    env.setScreen(screen);
    notes.setLayout(layout);
    if (fx) fx.setBox(boxW, boxH, roll);
  }
  /** Drawing buffers: made again only when the glass, its density or the quality really changed (it costs a hiccup). */
  function applySize(force = false) {
    pr = Math.max(0.75, Math.min(dprIn || 1, DPR_CAP[quality]));
    const key = [cssW, cssH, dprIn, quality].join();
    if (key === sized && !force) return;
    sized = key;
    if (gl) {
      gl.setPixelRatio(pr);
      gl.setSize(cssW, cssH, true);
    }
    if (fx) { fx.setQuality(quality); fx.resize(cssW, cssH, dprIn); }
  }
  /** w × h: the glass. box: the player's screen on it, when it is turned (the phone app). */
  function resize(w, h, dpr, box) {
    cssW = Math.max(1, Math.round(w || 0)); cssH = Math.max(1, Math.round(h || 0));
    boxW = box ? box.w : cssW; boxH = box ? box.h : cssH;
    dprIn = dpr || 1;
    applySize();
    relayout();
  }
  function ensureSized() {
    if (layout) return;
    const w = (typeof window !== 'undefined' && window.innerWidth) || 844;
    const h = (typeof window !== 'undefined' && window.innerHeight) || 390;
    resize(w, h, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  }

  function setQuality(q) {
    const nq = q === 'low' ? 'low' : 'high';
    if (nq === quality) return;
    quality = nq;
    notes.setQuality(quality);
    if (cssW > 0) { applySize(); relayout(); }
  }
  notes.setQuality(quality);
  notes.setStyle(settings && settings.block);

  // ---- frame -------------------------------------------------------------------
  function frame(fsIn) {
    const fs = fsIn || EMPTY_FS;
    ensureSized();
    const now = Number.isFinite(fs.now) ? fs.now : performance.now();
    if (!winStart) winStart = now;
    frames++;
    if (now - winStart >= 500) { fps = frames * 1000 / (now - winStart); frames = 0; winStart = now; }
    if (lastNow && now - lastNow > 1000) { frames = 0; winStart = now; } // resumed after a long stall
    lastNow = now;
    let dt = Number.isFinite(fs.dt) ? fs.dt : 1 / 60;
    dt = Math.max(0, Math.min(0.1, dt));
    const dtSim = fs.paused ? 0 : dt;

    songTime = fs.songTime || 0;
    env.update(fs, dtSim);
    notes.update(fs, sceneKind, dtSim, env.beat);
    if (gl && !lost) {
      try {
        gl.info.reset();
        gl.render(scene, camera);
        drawCalls = gl.info.render.calls; triangles = gl.info.render.triangles;
      } catch (e) {
        console.warn('[render] frame failed', e);
      }
    }
    if (fx) fx.draw(fs, dt, !!fs.paused, layout.boxPx);
  }

  return {
    resize,
    /** The phone is being turned: what is drawn now is where the movement starts. Then resize() / setInsets() for the new shape. */
    beginTurn() { gridFrom = grid; k = 0; },
    /** One frame of the turn: k 0 → 1, roll in degrees. */
    turn(progress, rollDeg) {
      if (progress === k && rollDeg === roll) return;
      k = progress; roll = rollDeg;
      if (k >= 1) gridFrom = null;
      if (cssW > 0) relayout();
    },
    setQuality,
    setInsets(ins) {
      insets = {
        top: Math.max(0, Number(ins && ins.top) || 0),
        bottom: Math.max(0, Number(ins && ins.bottom) || 0),
      };
      if (cssW > 0) relayout();
    },
    /** 'full' | 'outline': how the blocks are drawn. */
    setBlock(style) { notes.setStyle(style); },
    /** Menus: the setting of this song; null: the first screen. */
    setSong(id) { env.show(id || null); },
    setScene(s) {
      sceneKind = s === 'game' ? 'game' : 'menu';
      env.setScene(sceneKind);
      if (sceneKind === 'game') cube.hide();
      notes.clear();
      if (fx) fx.clear();
    },
    loadMap(map) {
      env.loadMap(map || null);
      notes.clear();
      if (fx) fx.clear();
      if (gl && !lost) try { gl.compile(scene, camera); } catch (e) { console.warn('[render] compile', e); }      // here, not at the first note
    },
    /** Practice: the same chart from an earlier point; the sparks of the last cuts stay in the air. */
    rewind(map) { env.loadMap(map || null); notes.clear(); if (fx) fx.clearCuts(); },
    /** Marathon: the song after this one, prepared in time (its id), and then in its place (its chart). */
    prepare(id) { env.prepare(id); },
    goOn(map) {
      env.loadMap(map, true); notes.clear(); if (fx) fx.clearCuts();
      if (gl && !lost) try { gl.compile(scene, camera); } catch (e) { console.warn('[render] compile', e); }
    },
    getProjector() { ensureSized(); return projector; },
    frame,
    /** The cube to cut in the menus (menucube.js): px on the player's screen. */
    menu: {
      shade(a) { cube.shade(a); },
      draw(o) { ensureSized(); cube.draw(layout, o); },
      /** x, y: where the swipe is; dx, dy: which way it goes (y down, like the screen). */
      cut(x, y, dx, dy, color) { cube.split(dx, -dy); if (fx) fx.sparks(x, y, dx, dy, color); },
    },
    noteCut(note, info) { notes.noteCut(note, info); env.cut(note.hand, info); if (fx) fx.cut(info.bladeId, info.dirX, info.dirY); },
    noteMissed() { env.slip(songTime); },
    noteBadCut(note, info) { notes.noteBadCut(note, info); env.slip(songTime); },
    flash(kind) { env.flash(kind); if (fx) fx.flash(kind); },
    getStats() {
      return { fps: Math.round(fps * 10) / 10, quality, drawCalls, triangles, webgl: !!gl, contextLost: lost };
    },
    dispose() {
      if (glCanvas) {
        glCanvas.removeEventListener('webglcontextlost', onLost);
        glCanvas.removeEventListener('webglcontextrestored', onRestored);
      }
      if (gl) gl.dispose();
      gl = null;
    },
    // debugging / self-tests (not part of SPEC)
    get _debug() { return { THREE, gl, scene, camera, layout, notes, env }; },
  };
}
