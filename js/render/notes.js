// Party Tunnel — the notes: flat blocks that split in two, with a white arrow where the cut starts.
//
// How a block talks: dark and soft while it waits; it gathers a little colour as it comes; then it snaps to its full colour, and its
// rim turns to the light one, exactly when a cut starts to count (config.js, cutCue). It never goes toward white: the arrow is
// white, always, and must be read on it. Which hand: warm = left, cool = right, all the way. No other mark on a block.
//
// Local space of a block: the cut goes from +y to -y, the player is at +z. Diagonal notes are the same block turned.

import * as THREE from 'three';
import { COLORS, COLOR_SHIFT, DIRS, SCORING, WORLD, cutCue, noteZ } from '../config.js';
import { NOTE_SIZE, drawZ, sizeBoost, projectWorld } from './layout.js';
import { HANDS, uni, rgb, vec3, clamp01, smooth } from './flat.js';
import { INK, STYLES, blockShape, hullShape } from './block.js';

const LINK_SCALE = 0.64;       // chain links are smaller blocks (tools/validate_maps.py reads it)
const MAX = 120, BITS = 420;
const HALF_LIFE = 0.42;        // s, the two halves
// What is left of a cut must not hide the next note of the same place: on fast charts it goes away sooner
// (Esperto: as little as 0.18 s later). 1 down to Difficile, 0.7 on Esperto.
const FULL_LEAD = 1.55, MIN_PACE = 0.6;
const DARK = '#0a0610';
const DECO = 7, DECO_DIRS = ['U', 'DR', 'L', 'UR', 'D', 'UL', 'R', 'DL'];


// ---- shaders ----------------------------------------------------------------------------------------------------------------
// aCut: the side that is left (xy) and whether it is a half (w). aFx: 0 left / 1 right, 1 = no arrow (any way), 1 = lost.
// aGo: how near the moment to cut 0..1 (1: a cut counts), at the right moment, a cut counts now.
const VERT = /* glsl */`
attribute vec3 aGo,aFx; attribute vec4 aCut; attribute float aPart; uniform float uHull; varying vec3 vGo,vP,vN,vFx; varying vec4 vCut; varying float vPart;
void main(){ vP=position; vN=normal; vPart=aPart; vCut=aCut; vGo=aGo; vFx=aFx; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }`;
const FRAG = /* glsl */`
uniform float uHull,uOutline,uBeat; uniform vec3 uInk,uDark,uFullL,uFullR,uLightL,uLightR; varying vec3 vGo,vP,vN,vFx; varying vec4 vCut; varying float vPart;
/** How far out we are in a square with round corners: h at its border. */
float rd(vec2 p,float h,float r){ vec2 q=abs(p)-(h-r); return length(max(q,0.))+min(max(q.x,q.y),0.)+h-r; }
void main(){
  if(vCut.w>.5&&dot(vP.xy,vCut.xy)<0.) discard;
  vec3 hd=vFx.x<.5?uFullL:uFullR,acc=vFx.x<.5?uLightL:uLightR; float lost=vFx.z,m=rd(vP.xy,.5,.15),w=fwidth(m)*.8,k=vGo.x,dg=vP.x+vP.y,dw=fwidth(dg)*.8,tw=smoothstep(-dw,dw,dg);
  if(uHull>.5){ gl_FragColor=vec4(mix(uInk,acc,vGo.z*(1.-lost)),1.); return; }
  if(vPart>.5){ if(vFx.y>.5) discard; gl_FragColor=vec4(vPart>1.5?vec3(mix(1.,.55,lost)):uInk,1.); return; }
  if(!gl_FrontFacing){ gl_FragColor=vec4(vCut.w>.5?mix(acc,vec3(1.),.25):hd*.4,1.); return; }                                            // the face left by the cut
  if(lost>.5) hd=hd*.25+vec3(.12,.12,.14);
  if(vN.z<.5){ gl_FragColor=vec4(hd*mix(.46,.30,uOutline),1.); return; }                                                                   // flat colours: no light and no shade
  vec3 c,lit=mix(hd,acc,.16*vGo.y)*mix(.90,1.,tw); float f=k>.995?1.:.34*k*k;                                                              // it waits, it gathers, it snaps
  if(uOutline>.5){ c=mix(mix(uDark,hd*.30,.12+.12*uBeat),lit,f); c=mix(c,mix(hd,acc,k*.6),smoothstep(.385-w,.385+w,m)); c=mix(c,mix(mix(hd,vec3(1.),.5),acc,k),smoothstep(.455-w,.455+w,m)); }
  else { c=mix(hd*mix(.80,1.,tw)*.42,lit,f); c=mix(c,mix(mix(hd,vec3(1.),.35)*.8,acc,k),smoothstep(.425-w,.425+w,m)); }
  if(vFx.y>.5){ float s=max(abs(vP.x),abs(vP.y)); c=mix(c,uInk,1.-smoothstep(.195-w,.195+w,s)); c=mix(c,vec3(1.),1.-smoothstep(.150-w,.150+w,s)); }      // any way: a white square instead of the arrow
  gl_FragColor=vec4(c,1.);
}`;
const HALO_VERT = /* glsl */`
attribute vec3 aGo,aFx; attribute vec4 aCut; uniform vec3 uFullL,uFullR; varying vec3 vC; varying vec2 vQ; varying float vK;
void main(){ vQ=position.xy; vC=aFx.x<.5?uFullL:uFullR; vK=(1.-.75*aCut.w)*(1.-aFx.z)*(.30+.55*aGo.x+.75*aGo.z+.7*aGo.y); gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position.xy,-.56,1.); }`;
const HALO_FRAG = /* glsl */`
uniform float uBeat; varying vec3 vC; varying vec2 vQ; varying float vK;
void main(){ float m=max(0.,length(max(abs(vQ)-.42,0.))); gl_FragColor=vec4(vC*vC*(exp(-m*5.5)-.012)*(.42+.20*uBeat)*vK,1.); }`;
const BIT_VERT = 'attribute vec3 aC; varying vec3 vC; void main(){ vC=aC; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }';
const BIT_FRAG = 'varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }';

const angleOf = (dir) => { const d = DIRS[dir]; return d ? Math.atan2(d.x, d.y) : 0; };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const NONE = [0, 0, 0];

export function createNotes(scene) {
  const U = { uFullL: uni(vec3(HANDS.L.full)), uFullR: uni(vec3(HANDS.R.full)), uLightL: uni(vec3(HANDS.L.light)), uLightR: uni(vec3(HANDS.R.light)), uInk: uni(vec3(rgb(INK))), uDark: uni(vec3(rgb(DARK))), uBeat: uni(0), uOutline: uni(0) };
  const at = { aGo: 3, aFx: 3, aCut: 4 };
  for (const k in at) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(MAX * at[k]), at[k]); at[k].setUsage(THREE.DynamicDrawUsage); }
  const root = new THREE.Group(); scene.add(root);
  const mesh = (vs, fs, o, order) => { const m = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, ...o }), MAX); m.frustumCulled = false; m.count = 0; m.renderOrder = order; root.add(m); return m; };
  const body = mesh(VERT, FRAG, { side: THREE.DoubleSide, uniforms: { ...U, uHull: uni(0) } }, 10), hull = mesh(VERT, FRAG, { side: THREE.BackSide, uniforms: { ...U, uHull: uni(1) } }, 10);
  const halo = mesh(HALO_VERT, HALO_FRAG, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U }, 9);
  body.instanceMatrix.setUsage(THREE.DynamicDrawUsage); hull.instanceMatrix = halo.instanceMatrix = body.instanceMatrix;                   // the same blocks: one upload
  const dress = (g) => { for (const k in at) g.setAttribute(k, at[k]); return g; };
  halo.geometry = dress(new THREE.PlaneGeometry(2.5, 2.5));

  let style = '';
  function setStyle(s) {
    s = STYLES[s] ? s : 'full'; if (s === style) return; const o = STYLES[style = s];
    body.geometry.dispose(); hull.geometry.dispose(); U.uOutline.value = s === 'outline' ? 1 : 0;
    body.geometry = dress(blockShape(o));
    hull.geometry = dress(hullShape(o));
  }
  setStyle('full');

  // ---- what flies out of a cut: little flat squares
  const bits = Array.from({ length: BITS }, () => ({ on: false })), chips = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: BIT_VERT, fragmentShader: BIT_FRAG }), BITS);
  const chipCol = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 3), 3); chipCol.setUsage(THREE.DynamicDrawUsage); chips.geometry.setAttribute('aC', chipCol); chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chips.frustumCulled = false; chips.count = 0; chips.renderOrder = 11; root.add(chips);
  const MISS = rgb(COLORS.MISS), WHITE = [1, 1, 1]; let next = 0;
  function chip(x, y, z, vx, vy, vz, size, life, c) { const p = bits[next]; next = (next + 1) % BITS; Object.assign(p, { on: true, x, y, z, vx, vy, vz, size, life, age: 0, c }); }

  // ---- state
  const halves = Array.from({ length: 48 }, () => ({ on: false, side: new Float32Array(2), go: [0, 0, 0] })); let nextHalf = 0;
  const events = []; let L = null, fx = null, quality = 'high', pace = 1, n = 0, clock = 0;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Z = new THREE.Vector3(), E = new THREE.Euler(), G = [0, 0, 0], scr = { x: 0, y: 0 };

  function put(x, y, z, turn, scale, hand, go, { side = null, any = 0, lost = 0, rx = 0, ry = 0 } = {}) {
    if (n >= MAX) return; const k = NOTE_SIZE * scale;
    E.set(rx, ry, turn, 'ZXY'); body.setMatrixAt(n, M.compose(P.set(x, y, z), Q.setFromEuler(E), Z.set(k, k, k)));
    at.aGo.setXYZ(n, go[0], go[1], go[2]); at.aFx.setXYZ(n, hand === 'R' ? 1 : 0, any, lost); at.aCut.setXYZW(n, side ? side[0] : 0, side ? side[1] : 0, 0, side ? 1 : 0); n++;
  }
  /** What a block says `left` seconds before its moment. */
  function cue(left, shift, early) {
    G[0] = cutCue(left, shift, early); G[1] = clamp01(1 - (Math.abs(left) - SCORING.TIMING_FULL_WITHIN) / 0.02); G[2] = left <= early ? 1 : 0; return G;
  }

  function apply({ type, note, info }, fs) {
    if (!note || !(note.lane >= 0 && note.row >= 0)) return;
    const left = note.t - fs.songTime, x = L.laneX[note.lane], y = L.rowY[note.row], z = Math.min(0.4, drawZ(noteZ(left, fs.leadTime))), link = !!(note.chain && note.chain.index > 0), size = link ? LINK_SCALE : 1;
    let dx = info.dirX, dy = -info.dirY; const d = DIRS[note.dir];
    if (!(dx * dx + dy * dy > 1e-4)) { dx = d ? d.x : 1; dy = d ? -d.y : 0; }
    let px = info.x, py = info.y; if (!Number.isFinite(px) || !Number.isFinite(py)) { projectWorld(L, x, y, z, scr); px = scr.x; py = scr.y; }
    const hand = note.hand === 'R' ? 'R' : 'L', { full, light } = HANDS[hand], out = note.lane < 2 ? -1 : 1, few = quality === 'low' ? 0.5 : 1;
    if (type === 'cut') {
      const a = angleOf(note.dir), ca = Math.cos(-a), sa = Math.sin(-a), go = cue(left, fs.colorShift, fs.early);
      for (const s of [-1, 1]) {
        const h = halves[nextHalf]; nextHalf = (nextHalf + 1) % halves.length; const nx = -dy * s, ny = dx * s;
        Object.assign(h, { on: true, x, y, z, a, s, dx, dy, nx, ny, age: 0, hand, size, any: d ? 0 : 1, out, r: 2.4 + Math.random() * 2 });
        h.side[0] = nx * ca - ny * sa; h.side[1] = nx * sa + ny * ca; h.go[0] = go[0]; h.go[1] = go[1]; h.go[2] = go[2];
      }
      const many = Math.round((link ? 14 : 27) * few);
      for (let i = 0; i < many; i++) {
        const s = Math.random() < 0.5 ? -1 : 1, f = Math.random(), v = 1.2 + 3.6 * f, w = (Math.random() - 0.5) * 2.4;
        chip(x + (Math.random() - 0.5) * 0.35, y + (Math.random() - 0.5) * 0.35, 0.1 + Math.random() * 0.3, dx * v * 0.8 - dy * s * v * 0.75 + w, dy * v * 0.8 + dx * s * v * 0.75 + w * 0.4, Math.random() * 2.4, 0.03 + f * 0.035, (0.45 + Math.random() * 0.5) * pace, f < 0.5 ? full : f < 0.85 ? light : WHITE);
      }
      // one number for each swipe: the links of a chain would pile them up on the same place
      if (fx && !link && Number.isFinite(info.score)) fx.popup(px, py, info.word || Math.round(info.score), info.word ? COLORS.WORD[info.word] : COLORS.QUALITY[info.quality] || '#ffffff', pace, note.lane === 1 || note.lane === 2);
    } else {                                      // the wrong way: it breaks into pieces
      for (let i = 0; i < 26 * few; i++) { const t = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 3.5, f = Math.random(); chip(x, y, z + 0.1, Math.cos(t) * v, Math.sin(t) * v, Math.random() * 1.5, 0.03 + f * 0.05, 0.3 + Math.random() * 0.3, f < 0.45 ? MISS : f < 0.8 ? full.map((q) => q * 0.4) : light); }
      if (fx) fx.cross(px, py);
    }
  }

  function update(fs, scene, dt, beat = 0) {
    if (!L) return; n = 0; clock += dt; U.uBeat.value = beat;
    const st = fs.songTime, lead = fs.leadTime > 0 ? fs.leadTime : 2, shift = fs.colorShift > 0 ? fs.colorShift : COLOR_SHIFT, early = fs.early > 0 ? fs.early : 0.2;
    pace = Math.max(MIN_PACE, Math.min(1, 1 - (FULL_LEAD - lead)));
    for (const e of events) apply(e, { songTime: st, leadTime: lead, colorShift: shift, early }); events.length = 0;

    const list = scene === 'game' ? fs.notes : null;
    if (list) for (let i = list.length - 1; i >= 0; i--) {              // the far ones first
      const note = list[i], left = note.t - st; if (note.state === 'cut' || note.state === 'bad') continue;
      const z = noteZ(left, lead), lost = note.state !== 'incoming'; if (z < -WORLD.SPAWN_DIST || (z > WORLD.DESPAWN_Z && !lost)) continue;
      const born = clamp01((WORLD.SPAWN_DIST + z) / 6), gone = lost ? Math.max(0, 1 + (left + 0.2) * 3.2) : 1; if (gone <= 0) continue;
      const link = note.chain && note.chain.index > 0 ? LINK_SCALE : 1;
      // the size never beats with the music: a block that swells and shrinks seems to come forward in jerks
      put(L.laneX[note.lane], L.rowY[note.row] - (lost ? (1 - gone) * 0.4 : 0), drawZ(z), angleOf(note.dir), sizeBoost(z) * (1 - Math.pow(1 - born, 3)) * gone * link, note.hand, lost ? NONE : cue(left, shift, early), { any: DIRS[note.dir] ? 0 : 1, lost: lost ? 1 : 0 });
    }
    for (const h of halves) {
      if (!h.on) continue; h.age += dt; const t = h.age / pace, u = t / HALF_LIFE; if (u >= 1) { h.on = false; continue; }
      const e = 1.9 * (1 - Math.exp(-t * 5)); let mx = h.nx * e * 0.42 + h.dx * e * 0.35; if (mx * h.out < 0) mx *= 0.4;      // away from each other, but not toward the middle, where the next arrows are read
      put(h.x + mx, h.y + h.ny * e * 0.42 + h.dy * e * 0.35, h.z + t * 1.2, h.a - h.s * t * h.r, h.size * (1 - u * u * u), h.hand, h.go, { side: h.side, any: h.any, ry: h.s * t * 3.2 });
    }
    if (scene === 'menu') drift();
    body.count = hull.count = halo.count = n; root.visible = true;
    if (n) { body.instanceMatrix.clearUpdateRanges(); body.instanceMatrix.addUpdateRange(0, n * 16); body.instanceMatrix.needsUpdate = true; for (const k in at) { at[k].clearUpdateRanges(); at[k].addUpdateRange(0, n * at[k].itemSize); at[k].needsUpdate = true; } }

    let j = 0; E.set(0, 0, 0); Q.identity();
    for (const p of bits) {
      if (!p.on) continue; p.age += dt; if (p.age >= p.life) { p.on = false; continue; }
      const drag = Math.exp(-dt); p.vx *= drag; p.vy *= drag; p.vz *= drag; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = p.size * (1 - Math.pow(p.age / p.life, 4));
      chips.setMatrixAt(j, M.compose(P.set(p.x, p.y, p.z), Q, Z.set(k, k, k))); chipCol.setXYZ(j, p.c[0], p.c[1], p.c[2]); j++;
    }
    chips.count = j; if (j) { chips.instanceMatrix.needsUpdate = true; chipCol.needsUpdate = true; }
  }

  /** The menus: a few lazy blocks that cross the picture. */
  function drift() {
    for (let i = 0; i < DECO; i++) {
      const per = 10 + 4 * hash(i * 9.1), u = (((clock / per + hash(i * 3.3)) % 1) + 1) % 1, a = hash(i * 5.7) * Math.PI * 2 + clock * 0.04, r = 1.7 + 1.5 * hash(i * 7.9), show = smooth(0, 0.2, u) * smooth(1, 0.8, u);
      G[0] = clamp01(u * 1.6 - 0.2); G[1] = 0; G[2] = u > 0.75 ? 1 : 0;
      put(Math.cos(a) * r * 1.4, L.eyeY - 0.3 + Math.sin(a) * r, -62 + u * 50, angleOf(DECO_DIRS[i % 8]), show, i % 2 ? 'R' : 'L', G, { rx: 0.25 * Math.sin(clock * 0.4 + i), ry: 0.35 * Math.sin(clock * 0.3 + i * 2) });
    }
  }

  return {
    update, setStyle,
    setLayout(l) { L = l; },
    setQuality(q) { quality = q; },
    setFx(f) { fx = f; },
    noteCut(note, info) { if (events.length < 64) events.push({ type: 'cut', note, info: info || {} }); },
    noteBadCut(note, info) { if (events.length < 64) events.push({ type: 'bad', note, info: info || {} }); },
    clear() { for (const h of halves) h.on = false; for (const p of bits) p.on = false; events.length = 0; n = 0; body.count = hull.count = halo.count = chips.count = 0; },
  };
}
