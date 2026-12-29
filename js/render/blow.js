// Party Tunnel — a light touch on top of a drop. The setting does the real change (scenery.js); here a few frames made of little
// squares stop dead, stand for a beat or two and fly to pieces: two bars at most, once for each drop.
// Nothing keeps a memory: where every square is comes from the time alone.

import * as THREE from 'three';
import { GLSL, uni } from './flat.js';
import { FAST } from './worlds.js';

const SLOTS = 9, NX = 20, NY = 22;
/**
 * hits: the frames. at: the beat it stops on; z: how far from the player (m); turn: how it is turned; hold: beats before it bursts;
 * copies: how many times the squares when it bursts; slow: speed of the burst; tint 0 and 1: the two colours, 3: black with a lit border;
 * split: two halves that lock together. mono: how many beats without any colour.
 */
export const BLOWS = {
  none: {},
  mono: { mono: 8, hits: [{ at: 6, z: -19, turn: 0, hold: 2, tint: 0, big: 1.2, copies: 3, slow: 0.62, shake: 1 }] },   // the frame bursts and the colour is back
  one: { hits: [{ at: 0, z: -19, turn: 0, hold: 2, tint: 0, big: 1.2, copies: 3, slow: 0.62, shake: 1 }] },
  halves: { hits: [0, 2, 4, 6].map((at, k) => ({ at, z: -17, turn: k % 2 ? Math.PI / 4 : 0, hold: 1, tint: k % 2, split: true })) },
  pile: { hits: [-38, -28, -20.5, -15].map((z, j) => ({ at: j, z, turn: j * 0.13, hold: 4 - j + (3 - j) * 0.07, tint: j === 3 ? 1 : 3 })) },
};
for (const b of Object.values(BLOWS)) b.all = (b.hits || []).flatMap((h) => Array(h.copies || 1).fill(h));

/** U: the uniforms of the scenery (uP0 the colours, uInv, uCam, uEye). */
export function createBlow(U) {
  const own = { uA1: uni(Array.from({ length: SLOTS }, () => new THREE.Vector4())), uA2: uni(Array.from({ length: SLOTS }, () => new THREE.Vector4())), uHalf: uni(new THREE.Vector2(2.8, 3)), uMid: uni(new THREE.Vector2(0, 2)) };
  const cells = [], C = [], E = [], geo = new THREE.InstancedBufferGeometry();
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) if (Math.min(x, NX - 1 - x, y, NY - 1 - y) < 2) cells.push([(x + 0.5) / NX * 2 - 1, (y + 0.5) / NY * 2 - 1, x, y]);
  const free = (x, y) => (x < 0 || y < 0 || x >= NX || y >= NY || (x > 1 && x < NX - 2 && y > 1 && y < NY - 2) ? 1 : 0);   // nothing on that side: the border goes there
  for (let s = 0; s < SLOTS; s++) cells.forEach(([cx, cy, x, y], i) => { C.push(cx, cy, s, i); E.push(free(x - 1, y), free(x + 1, y), free(x, y - 1), free(x, y + 1)); });
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(C), 4)); geo.setAttribute('aE', new THREE.InstancedBufferAttribute(new Float32Array(E), 4)); geo.instanceCount = C.length / 4;
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, ...own },
    vertexShader: /* glsl */`attribute vec4 aC,aE; uniform vec4 uA1[${SLOTS}],uA2[${SLOTS}]; uniform vec3 uP0[4]; uniform vec2 uHalf,uMid,uCam; uniform float uEye,uInv; varying vec2 vQ; varying vec4 vE; varying vec3 vC; varying float vL;
    ${GLSL}
    void main(){
      int s=int(aC.z+.5); vec4 a=uA1[s],b=uA2[s]; float n=aC.z*${cells.length}.+aC.w,h=h1(n*1.37+b.w),k=h1(n*2.91+b.w+7.),j=h1(n*5.33+b.w+3.); vec2 q=position.xy,cell=uHalf*2./vec2(${NX}.,${NY}.);
      float e=max(0.,a.y),gone=1.-smoothstep(.30+.45*k,.42+.50*k,e); vec2 p=aC.xy*uHalf*a.z+sign(aC.xy)*b.y,dir=normalize(aC.xy+vec2(h-.5,k-.5)*.9);      // the squares of a frame, then the same squares flying away
      p+=dir*(4.+13.*h*h)*(1.-exp(-3.4*e))/3.4*a.z*1.6; q=rot((j-.5)*9.*e)*(q*cell*a.z*gone*(a.y>0.?.94:1.004)); p=rot(b.x)*(p+q);
      vQ=position.xy; vE=a.y>0.?vec4(0.):aE; vL=a.w;
      vec3 light=mix(uP0[2],vec3(1.),.6); vC=b.z>2.5?vec3(.012,.008,.02):b.z>.5?uP0[3]:uP0[1]*1.15;
      if(a.y>0.){ if(b.z>2.5) vC=j<.5?uP0[1]*1.15:uP0[3]; vC=j<.40?vC:j<.56?light:uP0[3]; }
      vC=mix(vC,vec3(.02,.01,.03),smoothstep(.25,.6,uInv));
      vec3 w=vec3(p+uMid,a.x+(j-.35)*7.*e); w.y-=uEye; w.xy=rot(-uCam.y)*w.xy; w.y+=uEye; gl_Position=a.z>0.&&gone>0.?projectionMatrix*viewMatrix*vec4(w,1.):vec4(2.,2.,2.,1.);
    }`,
    fragmentShader: /* glsl */`varying vec2 vQ; varying vec4 vE; varying vec3 vC; varying float vL; uniform float uInv;
    void main(){ vec2 e=.5-abs(vQ),w=fwidth(vQ)*1.2; float x=(vQ.x<0.?vE.x:vE.y)*(1.-smoothstep(.24,.24+w.x,e.x)),y=(vQ.y<0.?vE.z:vE.w)*(1.-smoothstep(.24,.24+w.y,e.y));
      gl_FragColor=vec4(mix(mix(vC,vec3(1.),vL),mix(vec3(1.),vec3(.02,.01,.03),smoothstep(.25,.6,uInv)),max(x,y)),1.); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 0.4; mesh.visible = false;
  const out = { hit: 0, pop: 0 };
  return {
    mesh,
    hide() { mesh.visible = false; },
    /**
     * Puts every square where it must be at t. drops: when the drops fall. half: half the frame (m), mid: its middle.
     * Gives back how hard something has just hit (for the blow of the camera) and how much the picture lights up with it: only on the
     * beat, never at every little burst, or it would flash seven times a second.
     */
    run(kind, t, bpm, drops, half, mid) {
      out.hit = out.pop = 0; mesh.visible = false;
      const D = BLOWS[kind] || BLOWS.none; if (!D.all.length) return out;
      const beat = 60 / bpm * (bpm > FAST ? 2 : 1), ahead = 0.62 * Math.min(beat, 0.5); let last = -1e9;
      for (const d of drops) if (d - ahead <= t) last = d;
      const a = t - last; if (a > 10 * beat) return out;
      own.uHalf.value.set(half[0], half[1]); own.uMid.value.set(mid[0], mid[1]);
      for (const q of own.uA1.value) q.set(0, -1, 0, 0);
      D.all.forEach((h, k) => {
        const x = a - h.at * beat, boom = (x - h.hold * beat) * (h.slow || 1); if (x < -ahead || boom > 1) return;
        mesh.visible = true; const u = 1 + x / ahead, back = Math.exp(-13 * Math.max(0, x));
        // it flies in at full speed, stops dead with a little recoil, creeps on, flies to pieces
        const z = h.split ? h.z : x < 0 ? -100 + (h.z + 100) * u : h.z + 1.5 * back * Math.sin(x * 34) + 0.7 * x, s = k % SLOTS;
        own.uA1.value[s].set(z, boom > 0 ? boom : -1, h.big || 1, x < 0 ? 0 : Math.max(0.9 * Math.exp(-11 * x), boom > 0 ? 0.6 * Math.exp(-14 * boom) : 0));
        own.uA2.value[s].set(h.turn + (h.shake && x > 0 && boom < 0 ? 0.05 * Math.sin(x * 47) * x / (h.hold * beat) : 0), h.split && x < 0 ? 7 * (1 - u) : 0, h.tint, k * 13.7);
        if (x >= 0) { out.hit = Math.max(out.hit, Math.exp(-10 * x)); out.pop = Math.max(out.pop, 0.7 * Math.exp(-10 * x)); }
        if (boom > 0) { out.hit = Math.max(out.hit, 0.8 * Math.exp(-9 * boom)); if (h.hold > 1.5) out.pop = Math.max(out.pop, 0.8 * Math.exp(-7 * boom)); }
      });
      return out;
    },
  };
}
