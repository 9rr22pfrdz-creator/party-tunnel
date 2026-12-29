// The moment of the drop. For the rest of the song nothing comes towards the player; at a drop, for two bars, something happens and then it is over.
// Everything here is made of the same little squares: they stand together as frames that stop dead and fly to pieces, they jet up beside the lane, or
// they pile up as bars of sound. Nothing keeps a memory: where each square is comes from the time alone.
import { THREE, U } from '../kit.js';

const SLOTS = 9, NX = 20, NY = 22, v = (value) => ({ value }), vec4s = () => v(Array.from({ length: SLOTS }, () => new THREE.Vector4()));
const B = { uKind: v(0), uA1: vec4s(), uA2: vec4s(), uHalf: v(new THREE.Vector2(2.8, 3)), uRn: v(0), uRl: v(8), uRk: v(0), uRe: v(0), uLean: v(1) };
/** What can happen. hits: frames; at: on which beat it stops, z: how far from the player, turn: how it is turned, hold: how many beats it stands before it flies to pieces, copies: how many times
 *  the squares when it bursts, slow: the speed of the burst. mono: beats without any colour. rib: shapes that come out of the two edges of the lane and lean outwards (wave, wings, ribbons, blades),
 *  from: on which beat they start, k: how strong. jets: rows of squares shot out of the edges. */
export const DROPS = {
  auto: { name: 'Uno per mappa' },
  unico: { name: 'Colpo unico', hits: [{ at: 0, z: -19, turn: 0, hold: 2, tint: 0, big: 1.2, copies: 3, slow: 0.62, shake: 1 }], rib: { kind: 2, from: 2, k: 0.7 } },
  pila: { name: 'Pila', hits: [0, 1].flatMap((bar) => [-38, -28, -20.5, -15].map((z, j) => ({ at: bar * 4 + j, z, turn: (bar ? -1 : 1) * j * 0.13, hold: 4 - j + (3 - j) * 0.07, tint: j % 2, big: bar && j === 3 ? 1.1 : 1 }))) },
  incastro: { name: 'Incastro', hits: [0, 2, 4, 6, 8].map((at, k) => ({ at, z: k === 4 ? -15 : -17, turn: k % 2 ? Math.PI / 4 : 0, hold: 1, tint: k === 4 ? 2 : k % 2, split: true })) },
  negativo: { name: 'Bianco e nero', mono: 8, hits: [{ at: 6, z: -19, turn: 0, hold: 2, tint: 0, big: 1.2, copies: 3, slow: 0.62, shake: 1 }] },      // the frame bursts and the colour is back
  onda: { name: 'Onda', rib: { kind: 1 } },
  ali: { name: 'Ali', rib: { kind: 2 } },
  nastri: { name: 'Nastri', rib: { kind: 3 } },
  lame: { name: 'Lame', rib: { kind: 4 } },
  getti: { name: 'Getti', jets: true },
  niente: { hidden: true },
};
for (const D of Object.values(DROPS)) if (D.hits) D.all = D.hits.flatMap((h) => Array(h.copies || 1).fill(h));

export function createBlow(F, HEAD) {
  const cells = []; for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const e = Math.min(x, NX - 1 - x, y, NY - 1 - y); if (e < 2) cells.push([(x + 0.5) / NX * 2 - 1, (y + 0.5) / NY * 2 - 1, x, y]); }
  const g = new THREE.InstancedBufferGeometry(), C = [], E = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const inside = (x, y) => x > 1 && x < NX - 2 && y > 1 && y < NY - 2, out = (x, y) => x < 0 || y < 0 || x >= NX || y >= NY, lit = (x, y) => (inside(x, y) || out(x, y) ? 1 : 0);
  for (let s = 0; s < SLOTS; s++) cells.forEach(([cx, cy, x, y], i) => { C.push(cx, cy, s, i); E.push(lit(x - 1, y), lit(x + 1, y), lit(x, y - 1), lit(x, y + 1)); });
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(C), 4)); g.setAttribute('aE', new THREE.InstancedBufferAttribute(new Float32Array(E), 4)); g.instanceCount = C.length / 4;
  const N = cells.length;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, ...F, ...B }, vertexShader: HEAD + /* glsl */`attribute vec4 aC,aE; uniform vec4 uA1[${SLOTS}],uA2[${SLOTS}]; uniform vec2 uHalf,uMid2; uniform float uKind,uRn,uRl,uLean; varying vec2 vQ; varying vec4 vE; varying vec3 vC; varying float vL;
    void main(){ int s=int(aC.z+.5); vec4 a=uA1[s],b=uA2[s]; float n=aC.z*${N}.+aC.w,h=h1(n*1.37+b.w),k=h1(n*2.91+b.w+7.),j=h1(n*5.33+b.w+3.); vec3 w; vec2 q=position.xy,cell=uHalf*2./vec2(${NX}.,${NY}.); vQ=position.xy; vE=vec4(0.); vL=0.; bool on=a.z>0.;
      if(uKind<.5){ float e=max(0.,a.y),gone=1.-smoothstep(.30+.45*k,.42+.50*k,e); vec2 p=aC.xy*uHalf*a.z+sign(aC.xy)*b.y,dir=normalize(aC.xy+vec2(h-.5,k-.5)*.9);                       // the squares of a frame, then the same squares flying away
        p+=dir*(4.+13.*h*h)*(1.-exp(-3.4*e))/3.4*a.z*1.6; q=rot((j-.5)*9.*e)*(q*cell*a.z*gone*(a.y>0.?.94:1.004)); p=rot(b.x)*(p+q); w=vec3(p+uMid2,a.x+(j-.35)*7.*e); vE=a.y>0.?vec4(0.):aE; vL=a.w; if(gone<=0.) on=false;
        vC=b.z>1.5?mix(uP0[2],vec3(1.),.5):b.z>.5?uP0[3]:uP0[1]*1.15; if(a.y>0.) vC=j<.40?vC:j<.56?mix(uP0[2],vec3(1.),.6):uP0[3]; }
      else { float row=floor(n/24.),q0=n-row*24.,sd=q0<12.?-1.:1.,kk=mod(q0,12.),x=uRn-mod(row,2.),cyc=mod(x,2.),tau=cyc*.74-kk*.046-(6.-row)*.02; float th=uLean-.10;                                     // rows of squares shot out of the two edges, one row on one beat and the next on the other
        on=on&&row<7.&&x>0.&&x-cyc<uRl-1.9&&tau>0.&&tau<1.; vec2 dir=vec2(sd*cos(th),sin(th)); q=rot(sd*(1.5708-th))*q*mix(1.05,.36,kk/11.)*smoothstep(0.,.08,tau)*smoothstep(1.,.75,tau); w=vec3(vec2(sd*(1.31*uLane+.3),-.05)+dir*(13.*(1.-(1.-tau)*(1.-tau)))+q,-10.5-row*6.2);
        vC=kk<1.?vec3(1.):mod(row,2.)<.5?uP0[1]*1.15:uP0[3]; vC*=1.-.6*smoothstep(28.,64.,-w.z); }
      vC=mix(vC,vec3(.02,.01,.03),smoothstep(.25,.6,uInv)); w.y-=uEye; w.xy=rot(-uCam.y)*w.xy; w.y+=uEye; float dd=max(0.,-w.z); w.y-=uBend.y*dd*dd; w.x+=uBend.x*dd*dd; gl_Position=on?projectionMatrix*viewMatrix*vec4(w,1.):vec4(2.,2.,2.,1.); }`,
    fragmentShader: /* glsl */`varying vec2 vQ; varying vec4 vE; varying vec3 vC; varying float vL; uniform float uInv; void main(){ vec2 e=.5-abs(vQ),w=fwidth(vQ)*1.2; float l=0.; if(vQ.x<0.) l=max(l,vE.x*(1.-smoothstep(.24,.24+w.x,e.x))); else l=max(l,vE.y*(1.-smoothstep(.24,.24+w.x,e.x))); if(vQ.y<0.) l=max(l,vE.z*(1.-smoothstep(.24,.24+w.y,e.y))); else l=max(l,vE.w*(1.-smoothstep(.24,.24+w.y,e.y)));
      gl_FragColor=vec4(mix(mix(vC,vec3(1.),vL),mix(vec3(1.),vec3(.02,.01,.03),smoothstep(.25,.6,uInv)),l),1.); }` }));
  const ribs = createRibs(F, HEAD);
  mesh.frustumCulled = false; mesh.renderOrder = 0.4; mesh.name = 'blow';
  return { mesh, ribs,
    /** Puts every square where it must be at t. Gives back how hard something has just hit (0..1), for the blow of the camera, and how much the picture lights up with it: only on the beat, never at every little burst, or it would flash seven times a second. */
    run({ kind, t, map, half, mid, lean }) {
      const D = DROPS[kind] || DROPS.unico, beat = 60 / map.bpm * (map.bpm > 160 ? 2 : 1), ahead = 0.62 * Math.min(beat, 0.5); B.uHalf.value.set(...half); mesh.material.uniforms.uMid2.value.copy(mid);
      let on = false, hit = 0, pop = 0; const last = (map.events || []).filter((e) => e.type === 'drop' && e.t - ahead <= t).pop(), a = last ? t - last.t : 1e9; for (const q of B.uA1.value) q.set(0, -1, 0, 0);
      if (D.hits) { B.uKind.value = 0; D.all.forEach((h, k) => {
        const at = h.at * beat, x = a - at, boom = (x - h.hold * beat) * (h.slow || 1); if (x < -ahead || boom > 1) return; on = true; const u = 1 + x / ahead, back = Math.exp(-13 * Math.max(0, x));
        // it flies in at full speed, stops dead with a little recoil, creeps on, flies to pieces
        const z = h.split ? h.z : x < 0 ? -100 + (h.z + 100) * u : h.z + 1.5 * back * Math.sin(x * 34) + 0.7 * x, s = k % SLOTS;
        B.uA1.value[s].set(z, boom > 0 ? boom : -1, h.big || 1, x < 0 ? 0 : Math.max(0.9 * Math.exp(-11 * x), boom > 0 ? 0.6 * Math.exp(-14 * boom) : 0)); B.uA2.value[s].set(h.turn + (h.shake && x > 0 && boom < 0 ? 0.05 * Math.sin(x * 47) * x / (h.hold * beat) : 0), h.split && x < 0 ? 7 * Math.pow(1 - u, 1) : 0, h.tint, k * 13.7);
        if (x >= 0) { hit = Math.max(hit, Math.exp(-10 * x)); pop = Math.max(pop, 0.7 * Math.exp(-10 * x)); } if (boom > 0) { hit = Math.max(hit, 0.8 * Math.exp(-9 * boom)); if (h.hold > 1.5) pop = Math.max(pop, 0.8 * Math.exp(-7 * boom)); } }); }
      const n = a / beat - (D.rib?.from || 0), len = 8 - (D.rib?.from || 0), run = n >= 0 && n < len + 0.5; B.uRn.value = Math.max(0, n); B.uRl.value = len; B.uLean.value = lean;
      if (D.jets) { B.uKind.value = 1; for (const q of B.uA1.value) q.set(0, 0, 1, 0); on = n >= 0 && n < len + 1; }
      ribs.visible = !!D.rib && run; if (ribs.visible) { B.uRk.value = D.rib.kind; B.uRe.value = (D.rib.k || 1) * Math.min(1, n * 8 + 0.2) * Math.min(1, Math.max(0, (len + 0.5 - n) * 2)); }
      if (run && !D.hits) hit = Math.max(hit, 0.35 * Math.exp(-9 * (n - Math.floor(n)) * beat));
      mesh.visible = on; return { hit, pop };
    } };
}

/** Flat shapes that stand on the two edges of the lane and lean outwards, like the sides of an open box. */
function createRibs(F, HEAD) {
  const g = new THREE.InstancedBufferGeometry(), A = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (let row = 0; row < 3; row++) for (let i = 33; i >= 0; i--) A.push(-1, i, row, 1, i, row);
  g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(A), 3)); g.instanceCount = A.length / 3;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, ...F, ...B }, vertexShader: HEAD + /* glsl */`attribute vec3 aR; uniform float uRk,uRn,uRe,uLean; varying vec2 vQ,vS; varying vec3 vC; varying float vE;
    void main(){ float s=aR.x,i=aR.y,row=aR.z,n=uRn,z=-(9.+i*3.3),wd=.95,lo=0.,len=0.,th=uLean; bool on=true; vC=vec3(.012,.008,.02); vE=1.;
      if(uRk<1.5){ wd=1.05; float c=mix(-76.,6.,fract(n*.5)),g=exp(-pow((z-c)/7.,2.)),g2=exp(-pow((z-c-41.)/7.,2.))*step(1.,n)+exp(-pow((z-c+41.)/7.,2.)); g=max(g,.55*g2); len=.35+7.6*g; on=row<.5&&i<20.; vC=mix(mod(i,2.)<.5?uP0[1]*.8:vec3(.012,.008,.02),mod(i,2.)<.5?uP0[3]:mix(uP0[2],vec3(1.),.4),smoothstep(.35,.85,g)); }      // a swell that starts at the far end and rolls up to the player, one every two beats
      else if(uRk<2.5){ float d=max(0.,n-i*.02),f=fract(d),e=exp(-3.4*f),me=mod(floor(d)+i,2.); len=1.1+(me<.5?6.4:2.6)*e; th+=.34*(e-.45); on=row<.5&&i<20.; wd=me<.5?1.15:.75; vC=me<.5?mix(uP0[1],uP0[3],step(.5,mod(floor(i*.5),2.))):vC; }                                                                                          // wings: they beat, one row and then the other
      else if(uRk<3.5){ z=-(7.5+i*1.9)+position.x*1.9; wd=0.; float a=z*.20+n*1.5708+row*1.1; lo=.7+row*2.5+1.05*sin(a)*(.6+.4*row); len=.95+.35*sin(a*.5+row); vC=row<.5?uP0[1]*1.1:row<1.5?vec3(.012,.008,.02):uP0[3]; vE=0.; }                                                                                         // three ribbons that ripple towards the player
      else { on=row<.5&&i<8.&&abs(s-(mod(i,2.)*2.-1.))<.5; float d=mod(n*2.-(7.-i),8.); on=on&&n*2.>=7.-i; z=-(9.5+i*5.4); wd=1.15; len=11.*(1.-exp(-8.*d))*(1.-smoothstep(1.6,2.6,d)); th-=.16; vC=mix(mod(i,4.)<2.?uP0[1]*1.1:uP0[3],vec3(1.),.85*exp(-5.*d)); }                                              // blades: one every half beat, left and right, nearer and nearer
      lo*=uRe; len*=uRe; if(len<.12) on=false; float h=lo+position.y*len; vS=vec2(wd<.01?1.9:wd,len); vQ=vec2(position.x,position.y)*vS; vec3 w=vec3(s*(1.31*uLane+.12+cos(th)*h-sin(th)*position.x*wd+.5*sin(th)*wd),-.06+sin(th)*h+cos(th)*position.x*wd,z);
      vC*=1.-.72*smoothstep(26.,66.,-z); vC=mix(vC,vec3(.02,.01,.03),smoothstep(.25,.6,uInv)); w.y-=uEye; w.xy=rot(-uCam.y)*w.xy; w.y+=uEye; float dd=max(0.,-w.z); w.y-=uBend.y*dd*dd; w.x+=uBend.x*dd*dd; gl_Position=on?projectionMatrix*viewMatrix*vec4(w,1.):vec4(2.,2.,2.,1.); }`,
    fragmentShader: HEAD + /* glsl */`varying vec2 vQ,vS; varying vec3 vC; varying float vE; void main(){ float ex=vS.x*.5-abs(vQ.x),ey=min(vQ.y,vS.y-vQ.y),wx=fwidth(vQ.x)*1.2,wy=fwidth(vQ.y)*1.2; float l=max(vE*(1.-smoothstep(.085,.085+wx,ex)),1.-smoothstep(.10,.10+wy,ey)); gl_FragColor=vec4(mix(vC,mix(vec3(1.),vec3(.02,.01,.03),smoothstep(.25,.6,uInv)),l),1.); }` }));
  m.frustumCulled = false; m.renderOrder = 0.42; m.name = 'ribs'; m.visible = false; return m;
}
