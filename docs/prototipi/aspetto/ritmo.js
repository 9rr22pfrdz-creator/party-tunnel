// What runs beside the lane in the version "Ritmo": square gates of light with round corners, and slivers of light on the two sides.
// Everything comes at the speed of the blocks, and a gate crosses the line of the cut on every beat. Nothing here ever speeds up:
// a good streak only adds a few more slivers, one step at a time.
import { THREE, U, rng } from './kit.js';

const GATES = 22, BACK = 3, SLIVERS = 260, DEEP = 84, SEG = 9, v = (value) => ({ value });
const R = { uT: v(0), uTi: v(0), uPer: v(6), uRun: v(0), uDense: v(0.4), uGlow: v(1), uWhite: v(0), uStep: v(0), uHalf: v(0.4), uMid2: v(new THREE.Vector2(0, 2)), uFlat: v(0), uBig: v(1) };
const HEAD = /* glsl */`uniform float uT,uTi,uPer,uRun,uDense,uGlow,uWhite,uStep,uHalf,uFlat,uBig,uTime,uBeat,uKick,uHigh; uniform vec2 uBend,uMid2; uniform vec3 uA,uB;
vec3 bend(vec3 w){ float d=max(0.,-w.z); w.y-=uBend.y*d*d; w.x+=uBend.x*d*d; return w; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }`;
const make = (geo, vertexShader, fragmentShader, order) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...U, ...R }, vertexShader: HEAD + vertexShader, fragmentShader: HEAD + fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = order; return m; };

/** The outline of a square with round corners, as a ribbon. */
export function ribbon(rx, ry, r, w) {
  const P = [], S = [], I = [], at = [], n = 4 * (SEG + 1);
  for (let q = 0; q < 4; q++) for (let i = 0; i <= SEG; i++) { const a = (q + i / SEG) * Math.PI / 2, sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1; at.push([sx * (rx - r) + Math.cos(a) * r, sy * (ry - r) + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
  let len = 0; const L = at.map((p, i) => { const b = at[(i + 1) % n], l = len; len += Math.hypot(b[0] - p[0], b[1] - p[1]); return l; });
  for (let i = 0; i <= n; i++) { const [x, y, nx, ny] = at[i % n], u = i === n ? 1 : L[i] / len; P.push(x - nx * w, y - ny * w, 0, x + nx * w, y + ny * w, 0); S.push(-1, u, 1, u); if (i < n) I.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
  return [new Float32Array(P), new Float32Array(S), I];
}

export function createRhythm() {
  const group = new THREE.Group(), gg = new THREE.InstancedBufferGeometry(), [P, S, I] = ribbon(2.7, 2.9, 0.9, 0.2);
  gg.setAttribute('position', new THREE.BufferAttribute(P, 3)); gg.setAttribute('aS', new THREE.BufferAttribute(S, 2)); gg.setIndex(I);
  gg.setAttribute('aI', new THREE.InstancedBufferAttribute(Float32Array.from({ length: GATES }, (_, i) => i - BACK), 1)); gg.instanceCount = GATES;
  // id: which half beat it stands for. Even = on the beat, 0 modulo 8 = the first of the bar
  group.add(make(gg, /* glsl */`attribute vec2 aS; attribute float aI; varying vec2 vS; varying vec3 vC,vD; varying float vK,vI,vG;
    void main(){ float id=mod(uTi+aI+512.,512.),z=(uT-aI)*uPer; vS=aS; vI=id; float beat=1.-mod(id,2.),bar=1.-min(1.,mod(id,8.));
      float tilt=.62*sin(id*.0981748)+.05*sin(id*1.7); vec2 p=rot(tilt)*position.xy; p*=1.+.03*bar*uBeat; vec4 w=vec4(bend(vec3(p+uMid2,z)),1.);
      float far=smoothstep(-70.,-9.,z),near=beat>.5?.10+.90*smoothstep(1.,-9.,z):smoothstep(-5.,-15.,z),gone=smoothstep(9.1,7.,z); vK=(beat>.5?mix(.80,1.25,bar):uHalf)*far*far*far*near*gone*uGlow*(1.+.45*uKick);
      float h=id*.5; vG=smoothstep(-2.,-12.,z); vC=mix(uA,uB,.5+.5*sin(h*1.9)); vD=mix(uB,uA,.5+.5*sin(h*1.9+.7)); gl_Position=projectionMatrix*viewMatrix*w; }`, /* glsl */`
    varying vec2 vS; varying vec3 vC,vD; varying float vK,vI,vG;
    void main(){ float x=vS.x,u=vS.y*6.2831853,core=exp(-x*x*20.),glow=exp(-x*x*3.2)*(1.-x*x)*.34*vG;          // close to us only the thin line is left: wide and bright, twice a beat, it would flicker
      vec3 k=mix(vC,vD,smoothstep(.30,.70,.5+.5*sin(u+vI*.9)));
      float n=.5+.5*sin(u*3.+vI*2.1-uTime*1.3)*sin(u*5.-vI*1.3+uTime*.9),run=pow(.5+.5*sin(u*2.-uTime*3.2+vI),14.);                      // it burns unevenly, and a spark runs around it
      k=mix(k,vec3(1.),uWhite); vec3 c=k*(core*(.75+.65*n)+glow*(.7+.6*n))+mix(k,vec3(1.),.6)*core*core*(.30+.55*run+.8*uWhite+.5*uStep); if(uFlat>.5){ float w=fwidth(x); c=mix(vC,vec3(1.),uWhite)*(1.-smoothstep(.42-w,.42+w,abs(x)))+vD*exp(-x*x*3.)*(1.-x*x)*.30; gl_FragColor=vec4(c*min(1.,vK*1.5),1.); return; } gl_FragColor=vec4(c*vK*(1.+.35*uWhite+.5*uStep),1.); }`, 0.4));

  const q = rng(19), B = new THREE.BoxGeometry(1, 1, 1), sg = new THREE.InstancedBufferGeometry(), A = [], C = [];
  for (const k of ['position']) sg.setAttribute(k, B.attributes[k]); sg.setIndex(B.index);
  while (A.length < SLIVERS * 4) { const a = q() * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); if (Math.abs(c) < 0.42) continue; const m = Math.pow(Math.pow(Math.abs(c), 6) + Math.pow(Math.abs(s), 6), -1 / 6), r = m * (1.03 + Math.pow(q(), 1.5) * 1.5); A.push(c * r * 2.75, s * r * 3.6, q() * DEEP, A.length / 4 / SLIVERS); C.push(q(), 0.7 + q() * 1.9, 0.012 + Math.pow(q(), 3) * 0.030); }
  sg.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); sg.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(C), 3)); sg.instanceCount = SLIVERS;
  group.add(make(sg, /* glsl */`attribute vec4 aP; attribute vec3 aC; varying vec3 vC; varying float vK,vZ;
    void main(){ float z=9.-mod(aP.z-uRun,${DEEP}.),on=smoothstep(aP.w,aP.w+.05,uDense*1.05); vec3 p=position*(uFlat>.5?vec3(vec2(.05+aC.z*4.2)*uBig,.02):vec3(aC.z*2.,aC.z*2.,aC.y)); vZ=position.z+.5; vec4 w=vec4(bend(p+vec3(aP.xy+uMid2,z)),1.);
      vK=on*smoothstep(-76.,-38.,z)*smoothstep(9.,4.,z)*(.55+.9*aC.x*aC.x)*(1.+.5*uBeat+.6*uHigh+1.6*uWhite+.8*uStep); vC=mix(mix(uA,uB,step(.5,fract(aC.x*7.))),vec3(1.),.30+.7*uWhite); gl_Position=projectionMatrix*viewMatrix*w; }`,
    'varying vec3 vC; varying float vK,vZ; void main(){ gl_FragColor=vec4(vC*vK*(uFlat>.5?1.:mix(.10,1.5,vZ*vZ)),1.); }', 4));

  return { group, u: R,
    /** The gates stand just outside the grid of the blocks; upright screens get them a little taller. */
    layout(L) { const rx = Math.max(L.gridW / 2 + 1.4, 2.7), ry = Math.max(rx * (L.portrait ? 1.08 : 0.86), 2.7), [p] = ribbon(rx, ry, Math.min(rx, ry) * 0.36, 0.2); gg.attributes.position.array.set(p); gg.attributes.position.needsUpdate = true; R.uMid2.value.set(0, ry - 0.85); },
    /** b: beats since the start; speed: metres in a second, the same as the blocks; bpm. */
    gates(on) { group.children[0].visible = on; },
    run(b, speed, bpm, dt) { const h = b * 2; R.uTi.value = ((Math.floor(h) % 512) + 512) % 512; R.uT.value = h - Math.floor(h); R.uPer.value = speed * 30 / bpm; R.uRun.value = (R.uRun.value + speed * dt) % (DEEP * 1000); },
  };
}
