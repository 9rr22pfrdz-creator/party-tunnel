// Prototype of a new look — shared drawing kit: a flat, illustrated style. Colours are plain sRGB, there is no glow pass.
// Everything is bent by the same two numbers (the road curves away), and repeated things run on the GPU ("streams").
import * as THREE from 'three';
THREE.ColorManagement.enabled = false;

export const rgb = (h) => { const v = parseInt(h.slice(1), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
export const col = (h) => new THREE.Color(...rgb(h));
export const glsl = (h) => `vec3(${rgb(h).map((x) => x.toFixed(4)).join(',')})`;
/** Always the same "random" numbers. */
export function rng(seed = 1) { let s = seed * 7919 + 13; return () => { s = (s * 16807) % 2147483647; return (s & 0xfffffff) / 0x10000000; }; }

const v = (value) => ({ value });
/** Shared by every material. uBeat: 1 on the beat and falling; uBar the same for the bar; uKick: how loud the low end is now. */
export const U = {
  uTime: v(0), uTravel: v(0), uBend: v(new THREE.Vector2(0, 0.0005)), uBeat: v(0), uBar: v(0), uCount: v(0),
  uKick: v(0), uMid: v(0), uHigh: v(0), uHit: v(new THREE.Vector2()), uHandL: v(col('#ffe42e')), uHandR: v(col('#3dffcf')), uEnergy: v(0),
  uProg: v(0), uFly: v(0), uGo: v(0), uWarp: v(0), uFlash: v(0), uShock: v(9), uMode: v(0), uRock: v(0), uBoost: v(0), uPace: v(1), uCam: v(new THREE.Vector2(1, 0)), uA: v(col('#ffffff')), uB: v(col('#ffffff')), uFog: v(col('#ffffff')), uFogR: v(new THREE.Vector2(30, 105)), uSun: v(new THREE.Vector3(0.3, 0.8, 0.5).normalize()),
  uShade: v(col('#888888')), uLane: v(1), uRes: v(new THREE.Vector2(1, 1)), uHor: v(new THREE.Vector2(0.5, 0.5)),
};
const UNI = /* glsl */`
uniform float uPace,uRock,uBoost,uProg,uFly,uGo,uWarp,uFlash,uShock,uMode,uTime,uTravel,uBeat,uBar,uCount,uKick,uMid,uHigh,uEnergy,uLane; uniform vec2 uBend,uHit,uFogR,uRes,uHor; uniform vec2 uCam; uniform vec3 uA,uB,uFog,uSun,uShade,uHandL,uHandR;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 bend(vec3 w){float d=max(0.,-w.z);w.y-=uBend.y*d*d;w.x+=uBend.x*d*d;return w;}
`;
const FRAG = /* glsl */`
float S(float e,float x){float w=fwidth(x)*.75+1e-5;return smoothstep(e-w,e+w,x);}
float band(float a,float b,float x){return S(a,x)-S(b,x);}
`;

// ---- solids: many simple shapes in one geometry, each with its colour --------------------------------
export class Solid {
  constructor() { this.parts = []; }
  /** c: colour, c2: colour at the top (a gradient), glow: how much it ignores light and haze, tint: how much it takes the colour of the copy. */
  add(geo, { c = '#ffffff', c2 = null, at = [0, 0, 0], rot = [0, 0, 0], s = [1, 1, 1], glow = 0, tint = 0 } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.computeBoundingBox();
    const { min, max } = g.boundingBox, P = g.attributes.position, n = P.count, A = rgb(c), B = c2 ? rgb(c2) : A;
    const C = new Float32Array(n * 3), I = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const k = c2 ? (P.getY(i) - min.y) / Math.max(1e-6, max.y - min.y) : 0;
      for (let j = 0; j < 3; j++) C[i * 3 + j] = A[j] + (B[j] - A[j]) * k;
      I[i * 2] = glow; I[i * 2 + 1] = tint;
    }
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...(Array.isArray(s) ? s : [s, s, s]))));
    this.parts.push({ p: g.attributes.position.array, n: g.attributes.normal.array, c: C, i: I });
    return this;
  }
  box(w, h, d, o) { return this.add(new THREE.BoxGeometry(w, h, d), o); }
  cyl(r0, r1, h, n, o) { return this.add(new THREE.CylinderGeometry(r0, r1, h, n), o); }
  ball(r, o, n = 12) { return this.add(new THREE.SphereGeometry(r, n, Math.max(6, n * 0.7 | 0)), o); }
  /** A flat outline (x, y pairs) with thickness d. */
  cut(pts, d, o) {
    const sh = new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0], q[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
    return this.add(g, o);
  }
  tube(pts, r, o, n = 24, sides = 6) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), n, r, sides), o); }
  geo() {
    const g = new THREE.BufferGeometry(), join = (k) => { let n = 0; for (const p of this.parts) n += p[k].length; const a = new Float32Array(n); n = 0; for (const p of this.parts) { a.set(p[k], n); n += p[k].length; } return a; };
    g.setAttribute('position', new THREE.BufferAttribute(join('p'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(join('n'), 3));
    g.setAttribute('color', new THREE.BufferAttribute(join('c'), 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(join('i'), 2));
    return g;
  }
}

const VERT = (deform, head, stream) => /* glsl */`
attribute vec3 color; attribute vec2 aInfo;
${stream ? 'attribute vec4 aOff,aScl; attribute vec3 aTint; uniform float uPeriod,uNear,uSpd;' : ''}
varying vec3 vC,vW,vP,vN; varying float vG,vD,vS;
${UNI}${head}
void main(){
  vec3 p=position,c=color,n=normal; float glow=aInfo.x,seed=0.; vec3 off=vec3(0.); float ry=0.;
  ${stream ? `seed=aScl.w; c=mix(c,c*aTint,aInfo.y); ry=aOff.w; off=vec3(aOff.xy,uNear-mod(aOff.z-${['uTravel', 'uTravel', 'uFly', 'uRock'][stream]}*uSpd,uPeriod)); vec3 scl=aScl.xyz;` : 'vec3 scl=vec3(1.);'}
  ${deform}
  p*=scl; float cy=cos(ry),sy=sin(ry); p.xz=vec2(p.x*cy+p.z*sy,-p.x*sy+p.z*cy); n.xz=vec2(n.x*cy+n.z*sy,-n.x*sy+n.z*cy);
  vec4 w=${stream ? 'vec4(p+off,1.)' : 'modelMatrix*vec4(p,1.)'};
  vP=position; vN=n; vS=seed; vG=glow; vC=c; vW=w.xyz; vD=max(0.,-w.z);
  gl_Position=projectionMatrix*viewMatrix*vec4(bend(w.xyz),1.);
}`;
const SOLID_FRAG = (frag, head) => /* glsl */`
varying vec3 vC,vW,vP,vN; varying float vG,vD,vS;
${UNI}${FRAG}${head}
void main(){
  vec3 c=vC,n=normalize(vN); float glow=vG,a=1.;
  float l=smoothstep(-.25,.5,dot(n,uSun));
  ${frag}
  c*=mix(mix(uShade,vec3(1.),l),vec3(1.),glow);
  c=mix(c,uFog,smoothstep(uFogR.x,uFogR.y,vD)*(1.-glow*.45));
  gl_FragColor=vec4(c,a);
}`;
function material(vert, frag, o = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, uniforms: { ...U, ...(o.uniforms || {}) }, side: o.side ?? THREE.FrontSide,
    transparent: !!(o.transparent || o.add), depthWrite: o.depthWrite ?? !(o.transparent || o.add), depthTest: o.depthTest ?? true,
    blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}
/** One thing that stays where it is. deform / frag: a few lines of shader (p, c, n, glow, off, ry, scl, seed / c, a, glow, l). */
export function still(geo, o = {}) {
  const m = new THREE.Mesh(geo, material(VERT(o.deform || '', o.head || '', false), SOLID_FRAG(o.frag || '', o.fhead || ''), o));
  m.frustumCulled = false; return m;
}
/** Copies that run towards the player for ever. items: { x, y, z, ry, s, seed, tint }. */
export function stream(geo, items, period, o = {}) {
  const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  const n = items.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4), T = new Float32Array(n * 3);
  items.forEach((q, i) => {
    const s = Array.isArray(q.s) ? q.s : [q.s ?? 1, q.s ?? 1, q.s ?? 1], t = q.tint ? rgb(q.tint) : [1, 1, 1];
    A.set([q.x || 0, q.y || 0, q.z || 0, q.ry || 0], i * 4); B.set([...s, q.seed ?? ((i * 0.61803) % 1)], i * 4); T.set(t, i * 3);
  });
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aScl', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(T, 3));
  g.instanceCount = n;
  const m = new THREE.Mesh(g, material(VERT(o.deform || '', o.head || '', o.fly === 'rock' ? 3 : o.fly ? 2 : 1), SOLID_FRAG(o.frag || '', o.fhead || ''),
    { ...o, uniforms: { uPeriod: v(period), uNear: v(o.near ?? 10), uSpd: v(o.speed ?? 1), ...(o.uniforms || {}) } }));
  m.frustumCulled = false; if (o.order) m.renderOrder = o.order; return m;
}
/** The ground: a long strip; frag gets q = (x, z that runs with the road), d = distance, and writes c. */
export function ground({ width = 160, y = 0, far = 120, dim = 1, frag, head = '', order = 0, transparent, x = 0 }) {
  const g = new THREE.PlaneGeometry(width, far + 12, 1, 90); g.rotateX(-Math.PI / 2); g.translate(x, y, 12 - (far + 12) / 2);
  const m = new THREE.Mesh(g, material(/* glsl */`varying vec2 vQ; varying float vD; ${UNI} void main(){vec4 w=modelMatrix*vec4(position,1.);vQ=vec2(w.x,-w.z+uTravel);vD=max(0.,-w.z);gl_Position=projectionMatrix*viewMatrix*vec4(bend(w.xyz),1.);}`,
    /* glsl */`varying vec2 vQ; varying float vD; ${UNI}${FRAG}${head} void main(){vec2 q=vQ;float d=vD,a=1.;vec3 c=vec3(0.);${frag} ${dim < 1 ? `c=mix(vec3(dot(c,vec3(.33))),c,.7)*mix(${dim.toFixed(2)},1.,smoothstep(25.,90.,d));` : ''} gl_FragColor=vec4(c,a);}`, { transparent }));
  m.frustumCulled = false; m.renderOrder = order; return m;
}
/** The sky: the whole screen, behind everything. p = place from the horizon in widths of the short side (y up), uv 0..1. */
export function sky({ frag, head = '' }) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material('varying vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}',
    /* glsl */`varying vec2 vU; ${UNI}${FRAG}${head} void main(){vec2 uv=vU,p=(uv-uHor)*uRes/min(uRes.x,uRes.y);vec3 c=vec3(0.);${frag} gl_FragColor=vec4(c,1.);}`, { depthTest: false, depthWrite: false }));
  m.frustumCulled = false; m.renderOrder = -100; return m;
}
/** Soft round lights: { x, y, z, s, tint, seed } on the road (additive). */
export function lights(items, period, o = {}) {
  const g = new Solid().add(new THREE.PlaneGeometry(1, 1), { glow: 1, tint: 1 }).geo();
  return stream(g, items, period, { add: true, order: 5, frag: `float r=length(vP.xy)*2.;a=pow(max(0.,1.-r),2.2)*${(o.power ?? 0.8).toFixed(2)};${o.frag || ''}`, ...o, deform: o.deform || '' });
}
export { THREE };
