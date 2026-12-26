// Party Tunnel — renderer entry point (SPEC "Renderer").
// Owns the WebGL renderer, camera/layout + projector, the psychedelic
// environment, the notes and the 2D fx overlay, plus quality and stats.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { COLORS, COLOR_SHIFT } from '../config.js';
import { fitGrid, mixGrid, unmixGrid, buildLayout, makeProjector, applyCamera, makeScreen } from './layout.js';
import { createEnvironment } from './environment.js';
import { createNotes } from './notes.js';
import { createFx2D } from './fx2d.js';
import { createMenuCube } from './menucube.js';

const DPR_CAP = { high: 2, low: 1.25 };
const BLOOM = { strength: 0.47, radius: 0.05, threshold: 1.0, smooth: 0.25, scale: 0.5 };
// What glows: the brightest channel decides, not the luminance. With luminance (Three's default) gold
// and aqua bloom long before pink and blue do, and the two hands would shine differently.
const BLOOM_PICK = /* glsl */`
uniform sampler2D tDiffuse;
uniform float luminosityThreshold;
uniform float smoothWidth;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float v = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, v), 1.0);
}`;
const DEFAULT_INSETS = { top: 60, bottom: 0 };

const EMPTY_FS = {
  now: 0, dt: 0, songTime: 0, leadTime: 2, colorShift: COLOR_SHIFT.START, notes: [], blades: [],
  levels: { bass: 0, mid: 0, high: 0, rms: 0 }, combo: 0, multiplier: 1, energy: 0.5, paused: false,
};

export function createRenderer({ glCanvas, fxCanvas, settings } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 220);
  const env = createEnvironment(scene);
  const notes = createNotes(scene);
  const fx = fxCanvas ? createFx2D(fxCanvas) : null;
  notes.setFx(fx);
  const cube = createMenuCube(scene);

  let gl = null, composer = null, bloom = null, bloomOK = false;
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
  let drawCalls = 0, triangles = 0;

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
    const ext = gl.extensions;
    bloomOK = !!(ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
  }
  function buildComposer() {
    disposeComposer();
    if (!gl || quality !== 'high' || !bloomOK) return;
    try {
      composer = new EffectComposer(gl);
      composer.addPass(new RenderPass(scene, camera));
      bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
      bloom.materialHighPassFilter.fragmentShader = BLOOM_PICK;
      bloom.highPassUniforms.smoothWidth.value = BLOOM.smooth;
      const origSetSize = bloom.setSize.bind(bloom);
      bloom.setSize = (w, h) => origSetSize(Math.max(2, Math.round(w * BLOOM.scale)), Math.max(2, Math.round(h * BLOOM.scale)));
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      if (cssW > 0) { composer.setPixelRatio(pr); composer.setSize(cssW, cssH); }
    } catch (e) {
      console.warn('[render] bloom disabled', e);
      disposeComposer();
      bloomOK = false;
    }
  }
  function disposeComposer() {
    if (composer) {
      try { for (const p of composer.passes) if (p.dispose) p.dispose(); composer.dispose(); } catch (e) { /* ignore */ }
    }
    composer = null; bloom = null;
  }

  function onLost(e) { e.preventDefault(); lost = true; }
  function onRestored() {
    lost = false;
    // Three re-initialises its GL state and re-uploads buffers/programs lazily;
    // our render targets are rebuilt explicitly to be safe.
    buildComposer();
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
    env.setPixelInfo(pr, screen);
    notes.setLayout(layout, screen);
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
      if (composer) { composer.setPixelRatio(pr); composer.setSize(cssW, cssH); }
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
    if (nq === quality && (nq === 'low' || composer || !bloomOK || !gl)) return;
    quality = nq;
    notes.setQuality(quality);
    env.setQuality(quality);
    buildComposer();
    if (cssW > 0) { applySize(); relayout(); }
  }
  notes.setQuality(quality);
  env.setQuality(quality);
  buildComposer();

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

    env.update(fs, dtSim);
    notes.update(fs, sceneKind, dtSim);
    if (gl && !lost) {
      try {
        gl.info.reset();
        if (composer) composer.render(dtSim);
        else gl.render(scene, camera);
        drawCalls = gl.info.render.calls; triangles = gl.info.render.triangles;
      } catch (e) {
        console.warn('[render] frame failed', e);
      }
    }
    if (fx) fx.draw(fs, dt, !!fs.paused);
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
    setTheme(theme) { env.setTheme(theme || null); },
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
    },
    /** Practice: the same chart from an earlier point; the sparks of the last cuts stay in the air. */
    rewind(map) { env.loadMap(map || null); notes.clear(); },
    getProjector() { ensureSized(); return projector; },
    frame,
    /** The cube to cut in the menus (menucube.js): px on the player's screen. */
    menu: {
      shade(a) { cube.shade(a); },
      draw(o) { ensureSized(); cube.draw(layout, o); },
      /** x, y: where the swipe is; dx, dy: which way it goes (y down, like the screen). */
      cut(x, y, dx, dy, color) { cube.split(dx, -dy); if (fx) fx.sparks(x, y, dx, dy, color); },
    },
    noteCut(note, info) { notes.noteCut(note, info); },
    noteMissed(note) { notes.noteMissed(note); },
    noteBadCut(note, info) { notes.noteBadCut(note, info); },
    flash(kind) { env.flash(kind); if (fx) fx.flash(kind); },
    getStats() {
      return { fps: Math.round(fps * 10) / 10, quality, drawCalls, triangles, webgl: !!gl, contextLost: lost, bloom: !!composer };
    },
    dispose() {
      disposeComposer();
      if (glCanvas) {
        glCanvas.removeEventListener('webglcontextlost', onLost);
        glCanvas.removeEventListener('webglcontextrestored', onRestored);
      }
      if (gl) gl.dispose();
      gl = null;
    },
    // debugging / self-tests (not part of SPEC)
    get _debug() { return { THREE, gl, scene, camera, layout, notes, env, composer }; },
  };
}
