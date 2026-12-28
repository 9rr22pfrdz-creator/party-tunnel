// The third family, "Flash": everything flat. One colour at a time fills the whole picture, big shapes tone on tone move on the beat, what stands
// beside the lane is black with a lit border. How it moves in time (measured on a film of a game of this kind): a colour stays for some seconds and slides
// slowly; before a change the picture falls into the black; then three or four colours in a row, each on a blow of the music, and the last one stays.
// On the plain beat only the white shapes pulse. At the drop a wall of colour arrives with the beat. The lane stays black: the blocks are always on the dark.
import { THREE, U, ground, rgb } from '../kit.js';
import { ribbon } from '../ritmo.js';

const v = (value) => ({ value }), SLOTS = 22, BACK = 3, EACH = 6, WALL = 0.5;
const PAL = {      // dark, tone, lit border, accent (never yellow nor sea green: those are the hands), how far the colour slides (degrees)
  viola: ['#1d0254', '#5a18cc', '#d9c6ff', '#ff3fc8', 26], fucsia: ['#410237', '#b50c90', '#ffc4f0', '#7a5bff', 24], blu: ['#03146a', '#1746e6', '#c2d6ff', '#ff4f9a', 28],
  rosso: ['#46040f', '#c8142f', '#ffd0c4', '#ff7a4a', -24], verde: ['#023a28', '#0a9660', '#c8ffe2', '#ff5078', -22], arancio: ['#471500', '#d94f0a', '#ffe0bd', '#ff3d5e', -16], notte: ['#0b0b1a', '#34345e', '#ffffff', '#ff3057', 20],
};
const F = {
  uP0: v([0, 1, 2, 3].map(() => new THREE.Vector3())), uP1: v([0, 1, 2, 3].map(() => new THREE.Vector3())), uPt: v(new THREE.Vector2()), uFront: v(999), uWallR: v(0), uWallC: v(0), uStepB: v(0), uAmp: v(0.6), uLv: v(0), uHold: v(0), uInv: v(0),
  uSeed: v(0), uPop: v(0), uCutL: v(new THREE.Vector4(0, 0, 0, 9)), uCutR: v(new THREE.Vector4(0, 0, 0, 9)), uT: v(0), uTi: v(0), uPer: v(6), uMix: v(new THREE.Vector3(1, 1, 1)), uEye: v(3),
};
const HEAD = /* glsl */`uniform vec3 uP0[4],uP1[4]; uniform vec2 uPt,uRes,uHor,uCam,uBend; uniform vec3 uMix,uHandL,uHandR; uniform vec4 uCutL,uCutR; uniform float uFront,uWallR,uWallC,uStepB,uAmp,uLv,uHold,uInv,uPop,uSeed,uT,uTi,uPer,uEye,uBeat,uKick,uMid,uHigh,uTime;
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); } float h1(float n){ return fract(sin(n*127.1)*43758.5453); } float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }`;
const SKY = /* glsl */`varying vec2 vU;
float S(float e,float x){ float w=fwidth(x)*.75+1e-5; return smoothstep(e-w,e+w,x); }
/** Half and half, with clean edges even when the bands are thin. x: how far along, y: the line between the two. */
vec2 two(float x){ float w=min(.5,fwidth(x)); float f=fract(x),t=abs(f-.5)*2.; float a=smoothstep(.5-w,.5+w,t); a=mix(a,.5,smoothstep(.30,.50,w)); return vec2(a,(1.-smoothstep(.02+w*.6,.04+w*1.8,abs(t-.5)))*(1.-smoothstep(.12,.3,w))); }
float sqr(vec2 p){ p=abs(p); return pow(pow(p.x,5.)+pow(p.y,5.),.2); }
vec2 pattern(float id,vec2 p){ float B=uStepB,r=length(p)+1e-4,tw=.35+.75*uLv;
  if(id<.5){ vec2 q=rot(.35*sin(B*.3927)+tw*.55*log(r+.02))*p; return two(log(sqr(q)+.012)*1.9-B*.5); }                                     // squares inside squares, turning
  if(id<1.5){ float a=atan(p.y,p.x)/6.2831853*10.+tw*1.1*log(r+.03)*(mod(floor(B/8.),2.)*2.-1.)+B*.25; float w=fwidth(a); if(w>5.) a=0.; return two(a)*smoothstep(.02,.14,r); }      // rays that bend
  if(id<2.5){ vec2 q=rot(.12*sin(B*.3927))*p; float m=max(abs(q.x),abs(q.y))+1e-4; bool sd=abs(q.x)>abs(q.y); vec2 g=vec2(.62/m+B*.5,((sd?q.y:q.x)/m*.5+.5)*3.); vec2 i=floor(g),f=fract(g); float h=h2(i+uSeed+(sd?17.:0.)+(q.x+q.y>0.?31.:0.)),far=smoothstep(.05,.2,m); float w=max(fwidth(g.x),fwidth(g.y));
    vec2 e=min(f,1.-f); float ln=1.-smoothstep(.02,.05+w,min(e.x,e.y)); float on=step(.80,h2(i*1.7+floor(B)*.31+uSeed+(sd?5.:0.)))*uBeat; return vec2(step(.5,h)*.75+on*.9,ln*step(w,.3))*far; }                          // a corridor of tiles: some light up on the beat
  if(id<3.5){ float y=abs(p.x)*1.15-p.y*sign(p.y+.0001)*.0-abs(p.y); return two((abs(p.x)*.9+abs(p.y))*mix(3.2,4.2,uLv)-B*.5); }                    // big arrows that open outwards
  if(id<4.5){ vec2 q=rot(.7854+.10*sin(B*.7854))*p; vec2 g=q*3.4+vec2(0.,-B*.25); vec2 a=two(g.x),b=two(g.y); return vec2(abs(a.x-b.x),max(a.y,b.y)*.7); }                            // a chessboard on its corner
  vec2 q=rot(.62)*p; vec2 a=two(q.x*3.+B*.25); float R=.26+.05*uBeat; vec2 c=vec2(0.,.33); float d=sqr(rot(.25*sin(B*.3927))*(p-c)); float k=S(R,d); vec2 b=two(d*7.-B*.5); return mix(b,a*vec2(.7,1.),k); }                       // stripes, and a target made of squares
/** One colour for everything. P: its four shades. */
vec3 paintIt(vec3 P[4],float id,vec2 p,float m){ vec2 k=pattern(id,p); vec3 c=mix(P[0],P[1],clamp(k.x*uAmp+uBeat*.05*uLv,0.,1.2)); c+=(P[1]*.75+P[2]*.16)*uPop;                       // uPop: a blow lights the whole colour, then it dies c+=(P[2]*.10+P[1]*.55)*k.y*(.35+.65*uLv); c+=P[1]*.35*smoothstep(.35,1.1,length(p));
  c*=1.-.90*m; vec3 lt=mix(mix(P[2],vec3(1.),.45),P[3],k.x*.55); c=mix(c,lt,uInv*(1.-.92*m)); return c; }
void main(){ float mn=min(uRes.x,uRes.y); vec2 p0=(vU-uHor)*uRes/mn,p=rot(uCam.y)*p0/uCam.x; float dn=max(0.,-p0.y),m=exp(-pow(abs(p0.x)/(.19+.40*dn),3.))*smoothstep(.20,-.03,p0.y);      // around the lane it is always dark
  vec3 P[4]; float id=uPt.x,ed=0.; if(uWallR>0.){ float x=sqr(p0-vec2(0.,uWallC))/uWallR,w=fwidth(x); if(x<1.){ P=uP1; id=uPt.y; } else P=uP0; ed=(1.-smoothstep(.030+w,.034+w*2.5,abs(x-1.)))+.35*exp(-abs(x-1.)*9.); } else P=uP0;
  vec3 c=paintIt(P,id,p,m); c*=1.-.94*uHold*(uWallR>0.?step(1.,sqr(p0-vec2(0.,uWallC))/uWallR):1.); c+=vec3(1.)*ed*(1.-.6*m);
  for(int i=0;i<2;i++){ vec4 C=i==0?uCutL:uCutR; if(C.w<.22){ vec2 q=rot(-C.z)*((vU-C.xy)*uRes/mn); float a=C.w/.22,R=.12+.16*a,s=max(abs(q.x),abs(q.y)); c=mix(c,i==0?uHandL:uHandR,(1.-smoothstep(R-.004,R+.004,s))*(1.-a)*.50); } }                                      // a cut throws a flat square of light
  gl_FragColor=vec4(c,1.); }`;

function decor() {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1, 1, 1), A = []; for (const k of ['position', 'normal']) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index);
  for (let i = 0; i < SLOTS; i++) for (const s of [-1, 1]) for (let j = 0; j < EACH; j++) A.push(i - BACK, s, j);
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(A), 3)); g.instanceCount = A.length / 3;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...F }, vertexShader: HEAD + /* glsl */`
    attribute vec3 aI; varying vec3 vP,vN,vS; varying float vF,vK,vH,vW;
    void main(){ float id=mod(uTi+aI.x+512.,512.),z=(uT-aI.x)*uPer,s=aI.y,j=aI.z,h=h1(id*1.37+j*7.1+s*3.3+uSeed),k=h1(id*2.91+j*5.3+s*1.7+uSeed),bar=floor(id/4.),hb=h1(bar*3.7+s*2.1+uSeed); vec3 c,d; float a=0.,on=1.; float up=uMid*.9+uKick*.8;
      if(j<.5){ float top=-1.7+floor(hb*3.)*.55+mod(id,4.)*.42; d=vec3(1.7,9.,uPer*1.002); c=vec3(s*3.75,top-4.5,z); on=uMix.x; }                                   // steps that climb beside us, four by four
      else if(j<1.5){ float bt=6.9-floor(h1(bar*5.1+s+uSeed)*3.)*.6-mod(id,4.)*.35; d=vec3(1.7,9.,uPer*1.002); c=vec3(s*3.75,bt+4.5,z); on=uMix.x; }
      else if(j<2.5){ float top=.4+floor(h*5.)*1.1+up*(.5+k); d=vec3(2.1,14.,uPer*1.002); c=vec3(s*(6.4+k*1.2),top-7.,z); on=uMix.y; }                                 // towers farther out: they follow the sound
      else if(j<3.5){ float bt=8.4-floor(k*4.)*1.0-up*(.4+h); d=vec3(2.1,14.,uPer*1.002); c=vec3(s*(6.4+h*1.2),bt+7.,z); on=uMix.y; }
      else { on=uMix.z*step(j<4.5?.25:.55,k); float w=.75+1.1*h*h; d=vec3(w,w,.5); c=vec3(s*(3.5+h*3.2),j<4.5?.2+k*3.:4.+k*4.5,z); a=(h-.5)*1.2+s*1.5708*(uStepB*.25+k); d*=1.+.18*uBeat; }                          // squares that turn a quarter at a time
      if(on<.02) d*=0.; else if(on<1.) d*=on; vec3 p=position*d; if(j>3.5) p.xy=rot(a)*p.xy; p+=c; p.y-=uEye; p.xy=rot(-uCam.y)*p.xy*mix(1.,uCam.x,.7); p.y+=uEye; float dd=max(0.,-z); p.y-=uBend.y*dd*dd; p.x+=uBend.x*dd*dd;
      vP=position; vN=normal; vS=d; vF=smoothstep(26.,74.,-z); vK=step(uFront,-z); vH=k; vW=j; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(z>8.5) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: HEAD + /* glsl */`varying vec3 vP,vN,vS; varying float vF,vK,vH,vW;
    void main(){ vec3 D=vK>.5?uP1[0]:uP0[0],T=vK>.5?uP1[1]:uP0[1],Lg=vK>.5?uP1[2]:uP0[2],A=vK>.5?uP1[3]:uP0[3]; vec3 n=abs(vN); vec2 q=n.z>.5?vP.xy:n.x>.5?vP.zy:vP.xz,s=n.z>.5?vS.xy:n.x>.5?vS.zy:vS.xz; vec2 e=(.5-abs(q))*s; float d=min(e.x,e.y),w=fwidth(d)+1e-4;
      bool fr=n.z>.5,sq=vW>3.5; if(!sq&&fr) d=min(e.y,e.x+smoothstep(.0,1.3,e.y)*9.); float ln=1.-smoothstep(sq?.10:.07,(sq?.10:.07)+w*1.3,d),gl=exp(-d*5.); vec3 c=vec3(.012,.008,.022)+T*.10*gl;
      if(fr){ c+=mix(T,Lg,.35)*gl*(.30+.25*uBeat); if(!sq){ float d2=abs(d-.24); c=mix(c,T,(1.-smoothstep(.025,.025+w*1.3,d2))*.9); } if(sq){ vec2 aq=abs(q)*s; float in_=1.-S1(.5*s.x*(.18+.62*uBeat),max(aq.x,aq.y),w); c=mix(c,mix(A,vec3(1.),step(.45,vH)),in_); } c=mix(c,mix(Lg,vec3(1.),.6),ln); }
      else { float tp=1.-smoothstep(.06,.06+w*1.3,n.x>.5?e.y:e.y); c=sq?mix(c,T,ln):mix(c+T*.05,mix(T,Lg,.55),tp); }                                        // along the sides only the edge at the top: a clean outline of steps
      c=mix(c,vec3(0.),uInv*.9*(1.-ln)); c=mix(c,Lg,uHold*ln*.4); c=mix(c,D*(1.-.9*uHold),vF); gl_FragColor=vec4(c,1.); }`.replace('void main', 'float S1(float e,float x,float w){ return smoothstep(e-w,e+w,x); }\n    void main') }));
  m.frustumCulled = false; return m;
}
/** The gates of this family: a black frame with lit borders, one on every beat; the first of the bar is full of colour. */
function gates() {
  const g = new THREE.InstancedBufferGeometry(), [P, S, I] = ribbon(2.7, 2.9, 0.75, 0.24); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 2)); g.setIndex(I);
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SLOTS }, (_, i) => i - BACK), 1)); g.instanceCount = SLOTS;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { ...U, ...F, uMid2: GATE }, vertexShader: HEAD + /* glsl */`attribute vec2 aS; attribute float aI; uniform vec2 uMid2; varying float vX,vK,vA,vB,vF,vD;
    void main(){ float id=mod(uTi+aI+512.,512.),z=(uT-aI)*uPer; vX=aS.x; vK=step(uFront,-z); vB=1.-min(1.,mod(id,8.)); vec2 p=rot(.62*sin(id*.0981748))*position.xy; p*=1.+.035*vB*uBeat; vec3 w=vec3(p+uMid2,z); w.y-=uEye; w.xy=rot(-uCam.y)*w.xy; w.y+=uEye; float d=max(0.,-z); w.y-=uBend.y*d*d; w.x+=uBend.x*d*d;
      vF=smoothstep(24.,70.,-z); vD=smoothstep(5.,24.,-z); vA=smoothstep(-72.,-50.,z)*smoothstep(8.,4.,z); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); if(mod(id,2.)>.5) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: HEAD + /* glsl */`varying float vX,vK,vA,vB,vF,vD; void main(){ vec3 D=vK>.5?uP1[0]:uP0[0],T=vK>.5?uP1[1]:uP0[1],Lg=vK>.5?uP1[2]:uP0[2],A=vK>.5?uP1[3]:uP0[3]; float x=abs(vX),w=fwidth(vX); vec3 c=mix(vec3(.012,.008,.022),mix(A,vec3(1.),.35*uBeat),vB*(.80+.2*uBeat)); c=mix(c,mix(mix(T,Lg,.5),mix(Lg,vec3(1.),.5),vD),smoothstep(.70-w,.70+w,x));                      // white borders only far away: near and wide they would flicker
      c=mix(c,vec3(0.),uInv*.9*step(x,.7)); c=mix(c,D*(1.-.9*uHold),vF); gl_FragColor=vec4(c,vA*(1.-smoothstep(1.-w*1.5,1.,x))); }` })); m.frustumCulled = false; m.renderOrder = 0.4; m.name = 'gates'; return m;
}
const GATE = v(new THREE.Vector2(0, 2));
const lane = /* glsl */`float x=q.x/uLane,e=abs(x),qy=(q.y-uTravel)*uPace+uTravel; vec3 Lg=uP0[2],A=uP0[3],T=uP0[1]; if(uFront<900.&&d>uFront){ Lg=uP1[2]; A=uP1[3]; T=uP1[1]; } c=vec3(.010,.007,.018); a=.965; vec2 lw=vec2(fwidth(x),fwidth(qy));
    float far=smoothstep(88.,30.,d),tk=abs(fract(qy/6.+.5)-.5)*6.; tk=1.-smoothstep(.045,.045+lw.y*1.3,tk); float bar=step(.875,fract(qy/24.+.125)); float sq=step(.5,fract(qy/6.))*step(.625,e);
    c+=T*.16*sq*far; c=mix(c,mix(T,Lg,.35),tk*(.35+.35*bar)*far); c=mix(c,mix(T,Lg,.30),(1.-smoothstep(.008,.008+lw.x*1.3,e))*.9*far); c=mix(c,T*.9,(1.-smoothstep(.005,.005+lw.x*1.3,abs(e-.625)))*.6*far);
    float run=fract(qy/24.); c=mix(c,mix(Lg,vec3(1.),.5),smoothstep(1.185-lw.x,1.185+lw.x,e)*max(far,.35)); c+=A*exp(-abs(e-1.18)*14.)*.45*step(e,1.19)*far*(.6+.4*uBeat);
    float hL=uHit.x*step(x,0.)+uHit.y*step(0.,x); c=mix(c,mix(uHandL,uHandR,step(0.,x)),hL*.26*(1.-smoothstep(0.,24.,d))*step(e,1.18)); a*=step(e,1.255)*(1.-smoothstep(60.,90.,d));`;

const quick = (f) => 1 - Math.pow(1 - f, 4), tint = new THREE.Color();
export function flash(o) {
  let plan = null, of = null, shape = 0;
  /** Where the picture changes: at every event of the song, and every four bars in between. Around each change some quick colours, one on each beat. */
  const make = (map) => {
    const E = map.events || [], beat = 60 / map.bpm, four = beat * 16, marks = [{ t: 0 }, ...E.filter((e) => e.t > 1 && e.type !== 'fill' && e.type !== 'impact')], P = [];
    marks.forEach((m, i) => { const end = marks[i + 1]?.t ?? map.duration; for (let t = m.t, k = 0; t < end - four * 0.45 || !k; t += four, k++) P.push({ t, drop: !k && m.type === 'drop' }); });
    const at = (i) => PAL[o.pal[((i % o.pal.length) + o.pal.length) % o.pal.length]], shots = [];
    P.forEach((p, i) => { const pat = o.pat[i % o.pat.length], end = P[i + 1]?.t ?? map.duration, put = (t, pal, pop, q = {}) => shots.push({ t, pal, pat, pop, from: p.t, end, ...q });
      if (p.drop) { put(p.t, at(i + 1), 1, { drop: true }); put(p.t + beat, at(i + 3), 0.55); put(p.t + beat * 2, at(i + 1), 0.55); put(p.t + beat * 3, at(i), 0.8); }
      else { if (i && p.t - P[i - 1].t > beat * 7) { const was = o.pat[(i - 1) % o.pat.length], f = P[i - 1].t; shots.push({ t: p.t - beat * 2, pal: at(i + 2), pat: was, pop: 0.45, from: f, end: p.t }, { t: p.t - beat, pal: at(i - 1), pat: was, pop: 0.45, from: f, end: p.t }); } put(p.t, at(i), i ? 0.8 : 0); } });
    return shots.sort((a, b) => a.t - b.t);
  };
  const shades = (u, p, age) => { for (let k = 0; k < 4; k++) { tint.set(...rgb(p[k])); if (k < 2) tint.offsetHSL(p[4] / 360 * age, 0, k ? 0.05 * age : 0.015 * age); u.value[k].set(tint.r, tint.g, tint.b); } };
  return {
    look: { fog: '#05030c', fogR: [90, 120], shade: '#ffffff', sun: [0.3, 0.8, 0.5], a: '#ffffff', b: '#ff3fc8', notes: 'piatto', ui: '#0b0616', step: 6, flat: true, bend: 0.00011, dark: true, flash: true },
    build(scene) {
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...U, ...F }, vertexShader: 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: HEAD + SKY })); sky.frustumCulled = false; sky.renderOrder = -100;
      const g = new THREE.Group(); g.name = 'path'; const m = ground({ width: 2.62, y: -0.12, order: 1, transparent: true, far: 105, head: 'uniform vec3 uP0[4],uP1[4]; uniform float uFront;', frag: lane }); Object.assign(m.material.uniforms, F); g.add(m); this.gates = gates(); shape = 0; scene.add(sky, decor(), this.gates, g);
    },
    tick({ map, t, b, S, K, L, light, rh }) {
      if (of !== map) { of = map; plan = make(map); } let i = 0; while (i + 1 < plan.length && plan[i + 1].t <= t + 0.004) i++; const now = plan[i], next = plan.slice(i + 1).find((q) => q.drop), w = next ? 1 - (next.t - t) / WALL : -1, beat = 60 / map.bpm;
      const size = L.gridW * 7 + L.portrait; if (shape !== size) { shape = size; const rx = Math.max(L.gridW / 2 + 1.5, 2.8), [p] = ribbon(rx, Math.max(rx * (L.portrait ? 1.08 : 0.86), 2.7), 0.75, 0.24); this.gates.geometry.attributes.position.array.set(p); this.gates.geometry.attributes.position.needsUpdate = true; } GATE.value.copy(rh.u.uMid2.value);
      const held = (t - now.from) / Math.max(1, now.end - now.from); shades(F.uP0, now.pal, held); F.uPt.value.x = now.pat; F.uCutL.value = light.cutL; F.uCutR.value = light.cutR;
      if (w > 0) { shades(F.uP1, next.pal, 0); F.uPt.value.y = next.pat; const z = 64 - 66 * w, d = z + 9.5, mn = Math.min(L.w, L.h); F.uFront.value = z; F.uWallR.value = L.f * 3 / d / mn; F.uWallC.value = (rh.u.uMid2.value.y - L.eyeY) * L.f / d / mn; } else { F.uFront.value = 999; F.uWallR.value = 0; }
      const f = b - Math.floor(b), age = t - now.t; F.uStepB.value = Math.floor(b) + quick(f); F.uSeed.value = Math.round(now.from * 3.7) % 97; F.uLv.value += (K.lv - F.uLv.value) * 0.1; F.uAmp.value = 0.52 + 0.20 * S.on + 0.16 * K.lv;
      // the falls into the black: a whole beat before a drop, half a beat before the quick colours of a plain change
      const turn = plan[i + 1]; F.uHold.value = next && next.t - t < beat ? S.pull : turn && turn.from === now.from && turn.pop && turn.t - t < beat * 0.5 && age > beat * 2 ? 0.7 * (1 - (turn.t - t) / beat * 2) : 0;
      F.uHold.value = Math.max(F.uHold.value, 0.8 * K.brake);                 // a mistake: the light goes down for a moment
      let hit = now.pop * Math.exp(-(now.t === now.from ? 3 : 4.5) * age); for (const [q, k] of map.bass || []) if (q <= t && t - q < 0.9 && !plan.some((p) => p.pop && Math.abs(p.t - q) < 0.6)) hit = Math.max(hit, k * (0.25 + 0.20 * K.lv) * Math.exp(-5 * (t - q))); F.uPop.value = hit;
      F.uInv.value = now.drop ? (age < 0.09 ? 1 : Math.exp(-(age - 0.09) * 9)) : 0; F.uEye.value = L.eyeY; F.uMix.value.set(...o.mix); for (const k of ['uT', 'uTi', 'uPer']) F[k].value = rh.u[k].value;
      const near = w > 0.72 ? next.pal : now.pal; U.uA.value.set(...rgb(near[2])); U.uB.value.set(...rgb(near[3])); light.brake.value = 0;
    },
  };
}
export const scatole = flash({ pal: ['viola', 'fucsia', 'blu', 'rosso', 'viola', 'verde'], pat: [2, 0, 4, 2, 0, 5], mix: [0, 0, 1] });
export const vortice = flash({ pal: ['verde', 'viola', 'arancio', 'blu', 'fucsia'], pat: [0, 1, 0, 1, 5], mix: [0, 0, 0.8] });
export const torri = flash({ pal: ['notte', 'rosso', 'viola', 'blu', 'fucsia'], pat: [5, 2, 3, 0, 4], mix: [1, 1, 0] });
export const frecce = flash({ pal: ['blu', 'fucsia', 'viola', 'arancio', 'blu', 'rosso'], pat: [3, 4, 3, 2, 3, 1], mix: [1, 0, 0.9] });
