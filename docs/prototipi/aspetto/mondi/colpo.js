// The moment of the drop. For the rest of the song nothing comes towards the player; at a drop, for two bars, something happens and then it is over.
// Everything here is made of the same little squares: they stand together as frames that stop dead and fly to pieces, they jet up beside the lane, or
// they pile up as bars of sound. Nothing keeps a memory: where each square is comes from the time alone.
import { THREE, U } from '../kit.js';

const SLOTS = 9, NX = 20, NY = 22, v = (value) => ({ value }), vec4s = () => v(Array.from({ length: SLOTS }, () => new THREE.Vector4()));
const B = { uKind: v(0), uA1: vec4s(), uA2: vec4s(), uHalf: v(new THREE.Vector2(2.8, 3)), uEnv: v(0), uBeatN: v(0), uBeatF: v(0) };
/** What can happen. copies: how many times the squares when it bursts; slow: the speed of the burst; mono: beats without any colour. at: on which beat it stops; z: how far from the player; turn: how it is turned; hold: how many beats it stands before it flies to pieces. */
export const DROPS = {
  frenata: { name: 'Frenata', hits: [...[0, 2, 4, 6, 7].map((at, k) => ({ at, z: -17, turn: k % 2 ? Math.PI / 4 : 0, hold: k < 3 ? 1 : 0.5, tint: k % 2 })), { at: 8, z: -15, turn: 0, hold: 0.75, tint: 2, big: 1.25 }] },
  unico: { name: 'Colpo unico', hits: [{ at: 0, z: -19, turn: 0, hold: 2, tint: 0, big: 1.2, copies: 3, slow: 0.62, shake: 1 }] },
  pila: { name: 'Pila', hits: [0, 1].flatMap((bar) => [-38, -28, -20.5, -15].map((z, j) => ({ at: bar * 4 + j, z, turn: (bar ? -1 : 1) * j * 0.13, hold: 4 - j + (3 - j) * 0.07, tint: j % 2, big: bar && j === 3 ? 1.1 : 1 }))) },
  incastro: { name: 'Incastro', hits: [0, 2, 4, 6, 8].map((at, k) => ({ at, z: k === 4 ? -15 : -17, turn: k % 2 ? Math.PI / 4 : 0, hold: 1, tint: k === 4 ? 2 : k % 2, split: true })) },
  mosaico: { name: 'Mosaico', mosaic: true },
  fontane: { name: 'Fontane', jets: Array.from({ length: 9 }, (_, k) => ({ at: k, side: k % 4 === 0 ? 0 : k % 2 ? 1 : -1 })) },
  onde: { name: 'Colonne', bars: 8 },
  negativo: { name: 'Bianco e nero', mono: 8, hits: [{ at: 6, z: -19, turn: 0, hold: 2, tint: 0, big: 1.2, copies: 3, slow: 0.62, shake: 1 }] },      // the frame bursts and the colour is back
};

for (const D of Object.values(DROPS)) if (D.hits) D.all = D.hits.flatMap((h) => Array(h.copies || 1).fill(h));

export function createBlow(F, HEAD) {
  const cells = []; for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const e = Math.min(x, NX - 1 - x, y, NY - 1 - y); if (e < 2) cells.push([(x + 0.5) / NX * 2 - 1, (y + 0.5) / NY * 2 - 1, x, y]); }
  const g = new THREE.InstancedBufferGeometry(), C = [], E = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const inside = (x, y) => x > 1 && x < NX - 2 && y > 1 && y < NY - 2, out = (x, y) => x < 0 || y < 0 || x >= NX || y >= NY, lit = (x, y) => (inside(x, y) || out(x, y) ? 1 : 0);
  for (let s = 0; s < SLOTS; s++) cells.forEach(([cx, cy, x, y], i) => { C.push(cx, cy, s, i); E.push(lit(x - 1, y), lit(x + 1, y), lit(x, y - 1), lit(x, y + 1)); });
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(C), 4)); g.setAttribute('aE', new THREE.InstancedBufferAttribute(new Float32Array(E), 4)); g.instanceCount = C.length / 4;
  const N = cells.length;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, ...F, ...B }, vertexShader: HEAD + /* glsl */`attribute vec4 aC,aE; uniform vec4 uA1[${SLOTS}],uA2[${SLOTS}]; uniform vec2 uHalf,uMid2; uniform float uKind,uEnv,uBeatN,uBeatF,uLane; varying vec2 vQ; varying vec4 vE; varying vec3 vC; varying float vL;
    void main(){ int s=int(aC.z+.5); vec4 a=uA1[s],b=uA2[s]; float n=aC.z*${N}.+aC.w,h=h1(n*1.37+b.w),k=h1(n*2.91+b.w+7.),j=h1(n*5.33+b.w+3.); vec3 w; vec2 q=position.xy,cell=uHalf*2./vec2(${NX}.,${NY}.); vQ=position.xy; vE=vec4(0.); vL=0.; bool on=a.z>0.;
      if(uKind<.5){ float e=max(0.,a.y),gone=1.-smoothstep(.30+.45*k,.42+.50*k,e); vec2 p=aC.xy*uHalf*a.z+sign(aC.xy)*b.y,dir=normalize(aC.xy+vec2(h-.5,k-.5)*.9);                       // the squares of a frame, then the same squares flying away
        p+=dir*(4.+13.*h*h)*(1.-exp(-3.4*e))/3.4*a.z*1.6; q=rot((j-.5)*9.*e)*(q*cell*a.z*gone*(a.y>0.?.94:1.004)); p=rot(b.x)*(p+q); w=vec3(p+uMid2,a.x+(j-.35)*7.*e); vE=a.y>0.?vec4(0.):aE; vL=a.w; if(gone<=0.) on=false;
        vC=b.z>1.5?mix(uP0[2],vec3(1.),.5):b.z>.5?uP0[3]:uP0[1]*1.15; if(a.y>0.) vC=j<.40?vC:j<.56?mix(uP0[2],vec3(1.),.6):uP0[3]; }
      else if(uKind<1.5){ float e=a.y,sd=h<.5?-1.:1.,life=.55+.75*k,at=floor(j*3.); float late=.10*h1(n*9.1); e-=late; on=on&&e>0.&&e<life&&(b.y==0.||b.y==sd);                                 // jets of squares from the two edges of the lane
        float up=8.5+7.*h1(n*3.7+b.w); vec2 p=vec2(sd*(1.31*uLane+.18+.35*k+(.4+1.9*h1(n*4.3))*e),-.1+up*e-8.5*e*e); float sz=(.24+.40*h1(n*7.9))*(1.-e/life); q=rot(floor(k*4.)*.7854+e*3.*(k-.5))*q*sz; w=vec3(p+q,-11.-at*9.5); vC=k<.45?uP0[1]*1.2:k<.75?mix(uP0[2],vec3(1.),.6):uP0[3]; }
      else { float c=floor(n/20.),row=n-c*20.,sd=mod(c,2.)*2.-1.,d=floor(c*.5),hh=h1(d*3.7+sd+uBeatN*1.9),was=h1(d*3.7+sd+uBeatN*1.9-1.9); float level=uEnv*(1.5+mix(was,hh,min(1.,uBeatF*9.))*15.*(.45+.55*exp(-2.2*uBeatF)));                            // two walls of sound: columns of squares that jump on the beat
        on=c<34.&&row<level; float top=floor(level); w=vec3(vec2(sd*(1.31*uLane+.95),-.05+row*.44)+q*.36,-8.5-d*3.1); vC=row>top-.5?vec3(1.):row>top-2.5?uP0[3]:vec3(.012,.008,.02); vC*=1.-.75*smoothstep(24.,64.,8.5+d*3.1); }
      vC=mix(vC,vec3(.02,.01,.03),smoothstep(.25,.6,uInv)); w.y-=uEye; w.xy=rot(-uCam.y)*w.xy; w.y+=uEye; float dd=max(0.,-w.z); w.y-=uBend.y*dd*dd; w.x+=uBend.x*dd*dd; gl_Position=on?projectionMatrix*viewMatrix*vec4(w,1.):vec4(2.,2.,2.,1.); }`,
    fragmentShader: /* glsl */`varying vec2 vQ; varying vec4 vE; varying vec3 vC; varying float vL; uniform float uInv; void main(){ vec2 e=.5-abs(vQ),w=fwidth(vQ)*1.2; float l=0.; if(vQ.x<0.) l=max(l,vE.x*(1.-smoothstep(.24,.24+w.x,e.x))); else l=max(l,vE.y*(1.-smoothstep(.24,.24+w.x,e.x))); if(vQ.y<0.) l=max(l,vE.z*(1.-smoothstep(.24,.24+w.y,e.y))); else l=max(l,vE.w*(1.-smoothstep(.24,.24+w.y,e.y)));
      gl_FragColor=vec4(mix(mix(vC,vec3(1.),vL),mix(vec3(1.),vec3(.02,.01,.03),smoothstep(.25,.6,uInv)),l),1.); }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 0.4; mesh.name = 'blow';
  return { mesh, uniforms: B,
    /** Puts every square where it must be at t. Gives back how hard something has just hit (0..1), for the blow of the camera, and how much the picture lights up with it: only on the beat, never at every little burst, or it would flash seven times a second. */
    run({ kind, t, b, map, half, mid }) {
      const D = DROPS[kind] || DROPS.frenata, beat = 60 / map.bpm * (map.bpm > 160 ? 2 : 1), ahead = 0.62 * Math.min(beat, 0.5); B.uHalf.value.set(...half); mesh.material.uniforms.uMid2.value.copy(mid);
      let on = false, hit = 0, pop = 0; const last = (map.events || []).filter((e) => e.type === 'drop' && e.t - ahead <= t).pop(), a = last ? t - last.t : 1e9; for (const q of B.uA1.value) q.set(0, -1, 0, 0);
      if (D.hits) { B.uKind.value = 0; D.all.forEach((h, k) => {
        const at = h.at * beat, x = a - at, boom = (x - h.hold * beat) * (h.slow || 1); if (x < -ahead || boom > 1) return; on = true; const u = 1 + x / ahead, back = Math.exp(-13 * Math.max(0, x));
        // it flies in at full speed, stops dead with a little recoil, creeps on, flies to pieces
        const z = h.split ? h.z : x < 0 ? -100 + (h.z + 100) * u : h.z + 1.5 * back * Math.sin(x * 34) + 0.7 * x, s = k % SLOTS;
        B.uA1.value[s].set(z, boom > 0 ? boom : -1, h.big || 1, x < 0 ? 0 : Math.max(0.9 * Math.exp(-11 * x), boom > 0 ? 0.6 * Math.exp(-14 * boom) : 0)); B.uA2.value[s].set(h.turn + (h.shake && x > 0 && boom < 0 ? 0.05 * Math.sin(x * 47) * x / (h.hold * beat) : 0), h.split && x < 0 ? 7 * Math.pow(1 - u, 1) : 0, h.tint, k * 13.7);
        if (x >= 0) { hit = Math.max(hit, Math.exp(-10 * x)); pop = Math.max(pop, 0.7 * Math.exp(-10 * x)); } if (boom > 0) { hit = Math.max(hit, 0.8 * Math.exp(-9 * boom)); if (h.hold > 1.5) pop = Math.max(pop, 0.8 * Math.exp(-7 * boom)); } }); }
      else if (D.jets) { B.uKind.value = 1; D.jets.forEach((h, k) => { const x = a - h.at * beat; if (x < 0 || x > 1.5) return; on = true; B.uA1.value[k % SLOTS].set(0, x, 1, 0); B.uA2.value[k % SLOTS].set(0, h.side, 0, k * 13.7); hit = Math.max(hit, 0.6 * Math.exp(-10 * x)); }); }
      else if (D.bars) { B.uKind.value = 2; const n = a / beat, e = n < 0 ? 0 : Math.min(1, n * 6) * Math.max(0, Math.min(1, (D.bars + 0.5 - n) * 1.2)); on = e > 0; B.uEnv.value = e; B.uBeatN.value = Math.max(0, Math.floor(n)) % 64; B.uBeatF.value = n - Math.floor(n); hit = on ? 0.35 * Math.exp(-9 * (n - Math.floor(n)) * beat) : 0; }
      mesh.visible = on; return { hit, pop };
    } };
}
