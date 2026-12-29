// Party Tunnel — the setting around the lane: flat colours, big shapes that move on the beat, and the lane itself.
//
// How it moves with the music: one colour at a time fills the picture and slides slowly; before a change the picture falls into the
// black; then a few quick colours, each on a beat, and the last one stays. Every part of the song has its own way of standing around
// the player: hung at the far end, on two sides born from the edges of the lane, on slanting lines (worlds.js: calm, drop, after).
// Nothing comes at the player during the song: at a drop it is the setting that changes, with a light touch on top (blow.js).
//
// What must stay true (the player has to read the notes): the lane is almost black and a dark veil always hangs where the notes come
// from; the notes are the only thing with their two colours; at most three flashes a second on the whole picture.
//
// Materials here are opaque or drawn before the notes: Three draws what is `transparent` after everything opaque.

import * as THREE from 'three';
import { WORLD } from '../config.js';
import { GLSL, HANDS, uni, rgb, vec3, quick, clamp01 } from './flat.js';
import { TOOLS, family, figureCode } from './figures.js';
import { WORLDS, HOME, PALETTES, FAST, worldOf, makePlan } from './worlds.js';
import { BLOWS, createBlow } from './blow.js';

const SLOTS = 22, BACK = 3, EACH = 6;      // what stands beside the lane: how many rows, how many behind the player, how many things a side
const OPENING = 0.5;                       // s: before a drop a square opens from the far end with the next setting inside
const STEP = 6;                            // m of lane between two lines, stretched so that one passes at every beat with the notes
const STREAK_S = 15;                       // s without mistakes to bring the setting to its best, in four steps
const MODE = { far: 0, walls: 1, plain: 1, rise: 1, slant: 2, behind: 3 };
const MENU_BPM = 84;
const CALM_S = 0.4;                        // s on the same song in the menus before the shader of its game is made: never while its picture is coming in

const UNIFORMS = /* glsl */`
uniform vec3 uP0[4],uP1[4],uHandL,uHandR; uniform vec4 uCutL,uCutR; uniform vec2 uFig,uMode,uLean,uRes,uHor,uCam,uHit;
uniform float uUnit,uFB,ufb,uStepB,uAmp,uLv,uHold,uInv,uPop,uSeed,uT,uTi,uPer,uEye,uGo,uLit,uRise,uDiag,uFoc,uLane,uBeat,uKick,uMid,uFront,uWallR,uWallC,uVeil,uTravel,uPace; uniform vec3 uMix;
${GLSL}`;

const SKY_VERT = /* glsl */`uniform vec2 uGlass,uTurn,uRes; varying vec2 vU;
void main(){ vec2 s=position.xy*.5*uGlass; s=vec2(s.x*uTurn.x-s.y*uTurn.y,s.x*uTurn.y+s.y*uTurn.x); vU=s/uRes+.5; gl_Position=vec4(position.xy,1.,1.); }`;

const SKY_MAIN = /* glsl */`
/** Where the picture stands (mode). 0: hung at the far end. 1: on two sides that start from the edges of the lane; th says how they lean: flat like a plain, open like an arena, or closed over our heads.
 *  2: slanting lines that leave the edges and close in a V above. 3: like 1, with the far picture seen between the two sides. Gives back where on the picture we are (x: along the lane, y: away from its edge)
 *  and how much of it is seen; below zero: the open sky between the sides, and y is how far above them. */
vec3 arena(vec2 p,float mode,float th){ vec2 e=vec2(1.27*uLane,-.12-uEye),q=vec2(abs(p.x),p.y); float s=sin(th),c=cos(th);
  if(mode>1.5&&mode<2.5){ float k=q.y*c-q.x*s,d=q.x*c+q.y*s,C0=e.y*c-e.x*s,D0=e.x*c+e.y*s; return vec3(-(k+.30),d-(k<0.?k/C0*D0:k/c*s),k<0.?1.:.999); }
  float d=q.x*s-q.y*c; if(d<.002) return vec3(0.,.002-d,-1.); float l=(e.x*s-e.y*c)/d,z=l*uFoc; return vec3(.95*log(z/15.),((l*q.x-e.x)*c+(l*q.y-e.y)*s)/8.5,smoothstep(75.,20.,z)); }
/** One colour for everything. P: its four shades. uPop: a blow lights the whole colour, then it dies. */
vec3 paint(vec3 P[4],float id,vec2 p,float m){ vec2 k=pattern(id,p); vec3 c=mix(P[0],P[1],clamp(k.x*uAmp+uBeat*.05*uLv,0.,1.2)); c+=(P[1]*.75+P[2]*.16)*uPop; c+=(P[2]*.10+P[1]*.55)*k.y*(.35+.65*uLv)*.6; c+=P[1]*.22*smoothstep(.35,1.1,length(p));
  c=mix(c,P[3]*(.85+.3*uBeat),AC); c=mix(c,mix(P[2],vec3(1.),.25),LT); c*=1.-BK*.94; vec3 lt=mix(mix(P[2],vec3(1.),.45),P[3],k.x*.55); c*=1.-.90*m; c=mix(c,lt,uInv*(1.-.92*m)); return c; }
void main(){ vec2 p0=(vU-uHor)*uRes/uUnit,p=rot(uCam.y)*p0/uCam.x; float dn=max(0.,-p0.y),m=uVeil*exp(-pow(abs(p0.x)/(.19+.40*dn),3.))*smoothstep(.20,-.03,p0.y);      // around the lane it is always dark
  float ed=0.; bool st=false; if(uWallR>0.){ float x=sqr(p0-vec2(0.,uWallC))/uWallR,w=fwidth(x); st=x<1.; ed=(1.-smoothstep(.030+w,.034+w*2.5,abs(x-1.)))+.35*exp(-abs(x-1.)*9.); }      // before a drop: a square that opens from the far end, with the next setting inside
  else if(uRise>=0.){ float r=arena(p,2.,uDiag).y,w=fwidth(r),R=uRise*1.8; st=r>R; ed=.75*(1.-smoothstep(.010,.010+w*1.5,abs(r-R)))*(1.-uRise); }      // everywhere else: the new setting grows out of the edges of the lane and pushes the old one away
  vec3 P[4]; float id,mode,th; if(st){ P=uP1; id=uFig.y; mode=uMode.y; th=uLean.y; } else { P=uP0; id=uFig.x; mode=uMode.x; th=uLean.x; }
  float fog=1.,up=9.,sky=0.; vec2 pp=p; if(mode>.5){ vec3 a=arena(p,mode,th); if(a.z<0.){ sky=1.; fog=mode>2.5?.88*smoothstep(.0,.13,a.y):0.; up=a.y; } else { up=a.y; fog=a.z; pp=vec2(a.x,a.y-.02); if(mode<1.5||mode>2.5) m*=.35; } }
  float wu=fwidth(up); vec3 c=paint(P,id,pp,m);
  if(mode>.5){ c=mix(P[0]*.6,c,fog); if(sky>.5) c+=P[1]*.30*exp(-up*7.)*(1.-m); else { float f=fract(uStepB*.5),y=f*1.7; c=mix(c,mix(P[2],vec3(1.),.4),fog*(1.-m)*(1.-f)*(1.-smoothstep(.010,.010+wu*1.5,abs(up-y)))*step(.02,f)); if(mode<1.5||mode>2.5||fog>.9995) c+=(P[1]*.55+P[3]*.15)*fog*(1.-m)*exp(-max(0.,up)*5.)*(.55+.45*uBeat); } }      // the sides are lit from the edges they are born from, and a line of light climbs them
  c*=1.-.94*uHold*(uWallR>0.?(st?0.:1.):1.); c+=vec3(1.)*ed*(1.-.6*m);
  for(int i=0;i<2;i++){ vec4 C=i==0?uCutL:uCutR; if(C.w<.22){ vec2 q=rot(-C.z)*((vU-C.xy)*uRes/uUnit); float a=C.w/.22,R=.12+.16*a,s=max(abs(q.x),abs(q.y)); c=mix(c,i==0?uHandL:uHandR,(1.-smoothstep(R-.004,R+.004,s))*(1.-a)*.50); } }      // a cut throws a flat square of light
  gl_FragColor=vec4(c,1.); }`;

const DECO_VERT = UNIFORMS + /* glsl */`
attribute vec3 aI; varying vec3 vP,vN,vS; varying float vF,vK,vH,vW;
void main(){ float id=mod(uTi+aI.x+512.,512.),z=(uT-aI.x)*uPer,s=aI.y,j=aI.z,h=h1(id*1.37+j*7.1+s*3.3+uSeed),k=h1(id*2.91+j*5.3+s*1.7+uSeed),bar=floor(id/4.),hb=h1(bar*3.7+s*2.1+uSeed); vec3 c,d; float a=0.,on=1.,up=uMid*.9+uKick*.8;
  if(j<.5){ float top=-1.7+floor(hb*3.)*.55+mod(id,4.)*.42; d=vec3(1.7,9.,uPer*1.002); c=vec3(s*3.75,top-4.5,z); on=abs(uMix.x); }                                    // steps that climb beside us, four by four
  else if(j<1.5){ float bt=6.9-floor(h1(bar*5.1+s+uSeed)*3.)*.6-mod(id,4.)*.35; d=vec3(1.7,9.,uPer*1.002); c=vec3(s*3.75,bt+4.5,z); on=max(0.,uMix.x); }
  else if(j<2.5){ float top=.4+floor(h*5.)*1.1+up*(.5+k); d=vec3(2.1,14.,uPer*1.002); c=vec3(s*(6.4+k*1.2),top-7.,z); on=abs(uMix.y); }                                  // towers farther out: they follow the sound
  else if(j<3.5){ float bt=8.4-floor(k*4.)*1.0-up*(.4+h); d=vec3(2.1,14.,uPer*1.002); c=vec3(s*(6.4+h*1.2),bt+7.,z); on=max(0.,uMix.y); }
  else { on=uMix.z*step(j<4.5?.25:.55,k); float w=.75+1.1*h*h; d=vec3(w,w,.5); c=vec3(s*(3.5+h*3.2),j<4.5?.2+k*3.:4.+k*4.5,z); a=(h-.5)*1.2+s*1.5708*(uStepB*.25+k); d*=1.+.18*uBeat; }      // squares that turn a quarter at a time
  if(on<.02) d*=0.; else if(on<1.) d*=on; vec3 p=position*d; if(j>3.5) p.xy=rot(a)*p.xy; p+=c; p.y-=uEye; p.xy=rot(-uCam.y)*p.xy*mix(1.,uCam.x,.7); p.y+=uEye;
  vP=position; vN=normal; vS=d; vF=smoothstep(26.,74.,-z); vK=step(uFront,-z); vH=k; vW=j; gl_Position=z>8.5?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.); }`;
const DECO_FRAG = UNIFORMS + /* glsl */`
varying vec3 vP,vN,vS; varying float vF,vK,vH,vW; float S1(float e,float x,float w){ return smoothstep(e-w,e+w,x); }
void main(){ vec3 D=vK>.5?uP1[0]:uP0[0],T=vK>.5?uP1[1]:uP0[1],Lg=vK>.5?uP1[2]:uP0[2],A=vK>.5?uP1[3]:uP0[3],n=abs(vN); vec2 q=n.z>.5?vP.xy:n.x>.5?vP.zy:vP.xz,s=n.z>.5?vS.xy:n.x>.5?vS.zy:vS.xz,e=(.5-abs(q))*s; float d=min(e.x,e.y),w=fwidth(d)+1e-4;
  bool fr=n.z>.5,sq=vW>3.5; if(!sq&&fr) d=min(e.y,e.x+smoothstep(.0,1.3,e.y)*9.); float ln=1.-smoothstep(sq?.10:.07,(sq?.10:.07)+w*1.3,d),gl=exp(-d*5.); vec3 c=vec3(.012,.008,.022)+T*.10*gl;
  if(fr){ c+=mix(T,Lg,.35)*gl*(.30+.25*uBeat); if(!sq){ float d2=abs(d-.24); c=mix(c,T,(1.-smoothstep(.025,.025+w*1.3,d2))*.9); } else { vec2 aq=abs(q)*s; float in_=1.-S1(.5*s.x*(.18+.62*uBeat),max(aq.x,aq.y),w); c=mix(c,mix(A,vec3(1.),step(.45,vH)),in_); } c=mix(c,mix(Lg,vec3(1.),.6),ln); }
  else { float tp=1.-smoothstep(.06,.06+w*1.3,e.y); c=sq?mix(c,T,ln):mix(c+T*.05,mix(T,Lg,.55),tp); }                                      // along the sides only the edge at the top: a clean outline of steps
  c=mix(c,vec3(0.),uInv*.9*(1.-ln)); c=mix(c,Lg,uHold*ln*.4); c=mix(c,D*(1.-.9*uHold),vF); gl_FragColor=vec4(c,1.); }`;

const LANE_VERT = /* glsl */`uniform float uTravel; varying vec2 vQ; varying float vD; void main(){ vec4 w=modelMatrix*vec4(position,1.); vQ=vec2(w.x,-w.z+uTravel); vD=max(0.,-w.z); gl_Position=projectionMatrix*viewMatrix*w; }`;
const LANE_FRAG = UNIFORMS + /* glsl */`
varying vec2 vQ; varying float vD;
void main(){ float x=vQ.x/uLane,e=abs(x),d=vD,qy=(vQ.y-uTravel)*uPace+uTravel,far=smoothstep(88.,30.,d); vec3 Lg=uP0[2],A=uP0[3],T=uP0[1],c=vec3(.010,.007,.018); if(d>uFront){ Lg=uP1[2]; A=uP1[3]; T=uP1[1]; } vec2 lw=vec2(fwidth(x),fwidth(qy));
  float tk=abs(fract(qy/${STEP}.+.5)-.5)*${STEP}.; tk=1.-smoothstep(.045,.045+lw.y*1.3,tk); float bar=step(.875,fract(qy/${STEP * 4}.+.125)),sq=step(.5,fract(qy/${STEP}.))*step(.625,e);
  c+=T*.16*sq*far; c=mix(c,mix(T,Lg,.35),tk*(.35+.35*bar)*far); c=mix(c,mix(T,Lg,.30),(1.-smoothstep(.008,.008+lw.x*1.3,e))*.9*far); c=mix(c,T*.9,(1.-smoothstep(.005,.005+lw.x*1.3,abs(e-.625)))*.6*far);
  c=mix(c,mix(Lg,vec3(1.),.5),smoothstep(1.185-lw.x,1.185+lw.x,e)*max(far,.35)); c+=A*exp(-abs(e-1.18)*14.)*.45*step(e,1.19)*far*(.6+.4*uBeat);
  float hL=uHit.x*step(x,0.)+uHit.y*step(0.,x); c=mix(c,mix(uHandL,uHandR,step(0.,x)),hL*.26*(1.-smoothstep(0.,24.,d))*step(e,1.18));
  gl_FragColor=vec4(c,.965*step(e,1.255)*(1.-smoothstep(60.,90.,d))); }`;

export function createScenery(scene) {
  const four = () => uni([0, 1, 2, 3].map(() => new THREE.Vector3())), two = (x, y) => uni(new THREE.Vector2(x, y));
  const U = {
    uP0: four(), uP1: four(), uHandL: uni(vec3(HANDS.L.light)), uHandR: uni(vec3(HANDS.R.light)), uCutL: uni(new THREE.Vector4(0, 0, 0, 9)), uCutR: uni(new THREE.Vector4(0, 0, 0, 9)),
    uFig: two(0, 0), uMode: two(0, 0), uLean: two(1, 1), uRes: two(400, 800), uGlass: two(400, 800), uTurn: two(1, 0), uHor: two(0.5, 0.6), uCam: two(1, 0), uHit: two(0, 0), uMix: uni(new THREE.Vector3()),
    uUnit: uni(400), uFB: uni(0), ufb: uni(0), uStepB: uni(0), uAmp: uni(0.6), uLv: uni(0), uHold: uni(0), uInv: uni(0), uPop: uni(0), uSeed: uni(0), uT: uni(0), uTi: uni(0), uPer: uni(6), uEye: uni(3), uGo: uni(0), uLit: uni(0.5),
    uRise: uni(-1), uDiag: uni(0.9), uFoc: uni(1), uLane: uni(1), uBeat: uni(0), uKick: uni(0), uMid: uni(0), uFront: uni(999), uWallR: uni(0), uWallC: uni(0), uVeil: uni(1), uTravel: uni(0), uPace: uni(1),
  };

  // ---- meshes -----------------------------------------------------------------
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); sky.frustumCulled = false; sky.renderOrder = -100; scene.add(sky);
  /** One shader for each set of figures; the last few are kept, so that a song seen in the menus starts at once. */
  const skies = new Map();
  const skyMaterial = (names) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: U, vertexShader: SKY_VERT, fragmentShader: UNIFORMS + 'varying vec2 vU;\n' + TOOLS + figureCode(names) + SKY_MAIN });
  /** Menus: a single shader with the first figure of every song, made once while the game loads. Another song is then only another number and four colours, there in the next picture. */
  const front = { names: [...new Set([HOME, ...Object.values(WORLDS)].map((w) => w.fig[0]))], ready: false, asked: false };
  front.mat = skyMaterial(front.names);
  function skyFor(world) {
    const names = family(world.fig), key = names.join();
    let s = skies.get(key);
    if (s) skies.delete(key);
    else s = { names, ready: false, mat: skyMaterial(names) };
    skies.set(key, s);
    for (const [k, old] of skies) if (skies.size > 5 && old !== s && old.mat !== sky.material) { old.mat.dispose(); skies.delete(k); }
    return s;
  }

  const deco = (() => {
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1, 1, 1), A = [];
    for (const k of ['position', 'normal']) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index);
    for (let i = 0; i < SLOTS; i++) for (const s of [-1, 1]) for (let j = 0; j < EACH; j++) A.push(i - BACK, s, j);
    g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(A), 3)); g.instanceCount = A.length / 3;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: DECO_VERT, fragmentShader: DECO_FRAG })); m.frustumCulled = false; scene.add(m); return m;
  })();
  const lane = (() => {
    const g = new THREE.PlaneGeometry(2.62, 117, 1, 90); g.rotateX(-Math.PI / 2); g.translate(0, -0.12, 12 - 58.5);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: LANE_VERT, fragmentShader: LANE_FRAG })); m.frustumCulled = false; m.renderOrder = 0.2; scene.add(m); return m;
  })();
  const blow = createBlow(U); scene.add(blow.mesh);

  // ---- state ------------------------------------------------------------------
  let L = null, kind = 'menu', world = HOME, figs = null, compile = null;
  let map = null, plan = [], drops = [], bpm = 120, beats = null, first = 0, kCache = 0, streakFull = 60;
  let clock = 0, was = 0, lastT = 0, seen = 0;
  const S = {};                                    // the song: on (how lively), pull (the breath before a drop), age and k (the blow), hot
  const K = {};                                    // the streak: n notes in a row, lv 0..1, brake (a mistake)
  const lv = { kick: 0, mid: 0, slow: 0, last: -9, hit: 0 };
  let extra = 0, fail = 0, failing = false;
  const mixes = [0, 0, 0];
  const frame = { half: [2.8, 3], mid: [0, 2] };
  const tint = new THREE.Color();

  function reset() {
    Object.assign(S, { on: 0.6, pull: 0, age: 9, k: 0, hot: 0 }); Object.assign(K, { n: 0, lv: 0, brake: 0, gear: 0, last: -9 });
    U.uCutL.value.w = U.uCutR.value.w = 9; U.uHit.value.set(0, 0); U.uFront.value = 999; U.uWallR.value = 0; U.uRise.value = -1; U.uInv.value = U.uHold.value = U.uPop.value = 0; U.uCam.value.set(1, 0);
    lv.last = -9; lv.hit = 0; extra = fail = 0; failing = false; blow.hide(); mixes.fill(0); kCache = 0; seen = lastT = was = 0;
  }
  reset();

  function use(w, f = skyFor(w)) { world = w; figs = f; sky.material = f.mat; }
  use(HOME, front);

  // ---- the clock of the song: beats, with the first of every bar on a multiple of four ----------------------------------
  function beatAt(t) {
    if (!beats) return t * bpm / 60;
    const n = beats.length; let k;
    if (t < beats[0]) k = (t - beats[0]) / (beats[1] - beats[0]);
    else if (t >= beats[n - 1]) k = n - 1 + (t - beats[n - 1]) / (beats[n - 1] - beats[n - 2]);
    else {
      let i = Math.min(kCache, n - 2); while (beats[i] > t) i--; while (beats[i + 1] <= t) i++;
      kCache = i; k = i + (t - beats[i]) / (beats[i + 1] - beats[i]);
    }
    return k - first;
  }

  // ---- colours --------------------------------------------------------------------
  const cache = new Map();
  const shadesOf = (name) => { let p = cache.get(name); if (!p) cache.set(name, p = PALETTES[name].map((c) => (typeof c === 'string' ? rgb(c) : c))); return p; };
  /** The four shades of a palette into u; the colour slides while the shot lasts (age 0..1). */
  function shades(u, pal, age) {
    for (let k = 0; k < 4; k++) {
      tint.setRGB(pal[k][0], pal[k][1], pal[k][2]);
      if (k < 2) tint.offsetHSL(pal[4] / 360 * age, 0, k ? 0.05 * age : 0.015 * age);
      u.value[k].set(tint.r, tint.g, tint.b);
    }
  }

  /** How the sides lean. In a rise they climb one step on every beat, until they close over our heads; at a drop they are flung wide open and settle. */
  function lean(p, t, b) {
    const open = L.portrait ? 1.16 : 0.80;
    if (p.where === 'plain') return 0.17;
    if (p.where === 'slant') return open * 0.76;
    if (p.where === 'rise') {
      const total = (p.z - p.a) * bpm / 60, n = Math.max(0, (t - p.a) * bpm / 60), k = Math.min(1, (Math.floor(n) + quick(n - Math.floor(n))) / Math.max(1, total - 1));
      const shut = Math.PI - Math.atan2(2.6 + L.eyeY + 0.12, 1.27 * U.uLane.value), low = p.was === 'walls' || p.was === 'behind' ? open : p.was === 'plain' ? 0.17 : 0.08;
      return low + (shut - low) * k;
    }
    return open - (p.hot && p.k < 4 && t >= p.a ? 0.42 * Math.exp(-3.2 * (t - p.a)) + 0.05 * Math.exp(-4 * (b - Math.floor(b))) : 0);
  }
  /** The figure n seen from where p stands. x: 'x' what is there, 'y' what is coming. */
  function stand(x, p, fig, t, b) {
    const mode = p.where === 'rise' && p.was !== 'walls' && p.was !== 'plain' ? 3 : MODE[p.where] || 0;
    U.uMode.value[x] = mode; U.uLean.value[x] = lean(p, t, b);
    U.uFig.value[x] = Math.max(0, figs.names.indexOf(mode === 2 ? flat(fig) : fig));
  }
  const flat = (fig) => FLAT.get(fig) || fig;

  /** The sound as it is now: the kick and the middle, and a blow when the bass comes in after a silence. */
  function listen(levels, t, dt) {
    const q = levels || { bass: 0, mid: 0 }, kick = clamp01((q.bass - 0.30) * 1.5);
    lv.kick += (kick - lv.kick) * Math.min(1, dt * 30); lv.mid += ((q.mid || 0) - lv.mid) * Math.min(1, dt * 20);
    if (kick - lv.slow > 0.42 && t - lv.last > 0.40) { lv.last = t; lv.hit = 0.30 + 0.18 * K.lv; }
    lv.slow += (kick - lv.slow) * Math.min(1, dt * 3); lv.hit *= Math.exp(-5 * dt);
  }

  function beat(b) {
    const f = b - Math.floor(b);
    U.uFB.value = Math.floor(b); U.ufb.value = quick(f); U.uStepB.value = Math.floor(b) + quick(f); U.uBeat.value = Math.exp(-4.2 * f);
    U.uKick.value = lv.kick; U.uMid.value = lv.mid;
    return f;
  }

  // ---- a frame of the menus: the setting of the song in front, quiet and slow -------------------------------------------------
  function menuFrame(levels, dt) {
    clock += dt; listen(levels, clock, dt);
    const b = clock * MENU_BPM / 60, f = beat(b);
    U.uVeil.value = 0; U.uCam.value.set(1 + 0.02 * lv.kick, 0.05 * Math.sin(clock * 0.13)); U.uGo.value += dt * 0.35; U.uLit.value = 0.40; U.uSeed.value = 11; U.uLv.value = 0.2;
    shades(U.uP0, shadesOf(world.pal[0]), 0.5 + 0.5 * Math.sin(clock * 0.1)); sky.visible = figs !== front || front.ready; U.uAmp.value += ((sky.visible ? world === HOME ? 0.36 : 0.50 : 0) - U.uAmp.value) * Math.min(1, dt * 7); U.uPop.value = 0.10 * lv.kick * Math.exp(-3 * f);
    const p = { where: 'far', k: 9 }; stand('x', p, world.fig[0], 0, b); U.uMix.value.set(0, 0, 0);
    if (soon && (calm += dt) > CALM_S) { api.prepare(soon); soon = null; }
  }

  // ---- a frame of the game ---------------------------------------------------------------------------------------------------
  function gameFrame(fs, dt) {
    const t = fs.songTime, lead = fs.leadTime > 0 ? fs.leadTime : 2, speed = WORLD.SPAWN_DIST / lead, one = 60 / bpm, fast = bpm > FAST, b = beatAt(t), f = b - Math.floor(b);
    if (t < seen) seen = t - 1e-3;
    listen(fs.levels, t, dt); beat(world.half ? b / 2 : b);

    // the streak and the parts of the song
    const g = Math.min(4, Math.floor(K.n / streakFull * 4 + 1e-6)); K.gear = g; K.lv += (g / 4 - K.lv) * (1 - Math.exp(-4 * dt)); K.brake *= Math.exp(-2.2 * dt);
    let on = 0.6; for (const e of map.events || []) { if (e.t > t) break; on = { drop: 1, build: 0.75, break: 0.45, fill: 0.7 }[e.type] ?? on; if (e.t > seen) { if (e.type === 'drop') { S.age = 0; S.k = 1; S.hot = 1; S.pull = 0; } else if (e.type === 'impact') { S.age = 0; S.k = 0.42; S.hot = Math.max(S.hot, 0.42); } } }
    seen = t; S.on += (on - S.on) * (1 - Math.exp(-2 * dt)); S.age += dt; S.hot *= Math.exp(-0.5 * dt);
    let i = 0; while (i + 1 < plan.length && plan[i + 1].t <= t + 0.004) i++;
    const now = plan[i]; let next = null; for (let j = i + 1; j < plan.length; j++) if (plan[j].drop) { next = plan[j]; break; }
    const left = next ? next.t - t : 1e9, hold = Math.min(one, 0.62);
    if (left < hold) { const x = 1 - left / hold; S.pull = x * x * (3 - 2 * x); } else S.pull *= Math.exp(-25 * dt);

    // the camera takes the blow; nothing else ever moves it but a breath on the beat
    const k = S.k, a = S.age, punch = k * 0.34 * Math.exp(-4 * a) * Math.cos(a * 10) * Math.min(1, a * 22), far = !(MODE[now.p.where] > 0);
    U.uCam.value.set(1 + punch - 0.10 * S.pull + 0.014 * U.uBeat.value, (far ? 0.035 : 0.010) * Math.sin(t * 0.17) + k * 0.10 * Math.exp(-3.6 * a) * Math.sin(a * 11));

    // what is on, and what comes with the next drop
    const w = next ? 1 - left / OPENING : -1, held = clamp01((t - now.from) / Math.max(1, now.end - now.from)), age = t - now.t;
    shades(U.uP0, shadesOf(now.pal), held);
    if (w > 0) {
      shades(U.uP1, shadesOf(next.pal), 0); const z = 64 - 66 * w, d = z + 9.5;
      U.uFront.value = z; U.uWallR.value = L.f * 3 / d / L.unit; U.uWallC.value = (frame.mid[1] - L.eyeY) * L.f / d / L.unit;
    } else { U.uFront.value = 999; U.uWallR.value = 0; }
    const run = b - was; was = b; if (run > 0 && run < 2) U.uGo.value = (U.uGo.value + run * (world.go || 0.5) * (0.7 + Math.max(0, S.on - 0.6) * 1.6 + 0.3 * K.lv)) % 4096;
    U.uLit.value = left < one * 2 ? 0.55 * Math.max(0, left / one - 1) : now.drop ? 0.92 : 0.30 + 0.34 * held + 0.14 * K.lv;      // the lights come on little by little, go out together before a drop and come back with it
    U.uSeed.value = Math.round(now.from * 3.7) % 97; U.uLv.value += (K.lv - U.uLv.value) * 0.1; U.uAmp.value = 0.52 + 0.20 * S.on + 0.16 * K.lv; U.uVeil.value = 1;

    // the falls into the black: a whole beat before a drop, half a beat before the quick colours of a plain change; a mistake for a moment
    const turn = plan[i + 1]; let dark = left < one ? S.pull : turn && turn.from === now.from && turn.pop && turn.t - t < one * 0.5 && age > one * 2 ? 0.7 * (1 - (turn.t - t) / one * 2) : 0;
    if (failing) fail += (1 - fail) * Math.min(1, dt * 2.5);
    U.uHold.value = Math.max(dark, 0.8 * K.brake, 0.85 * fail);

    // the blows of light. After a drop the whole colour beats with the music; very fast songs only on every other beat
    let pop = now.pop * Math.exp(-(now.t === now.from ? 3 : 4.5) * age); const heat = Math.max(0, (S.on - 0.8) * 5), bar1 = ((Math.floor(b) % 4) + 4) % 4 === 0, slow = fast ? b - Math.floor(b / 2) * 2 : f;
    if (heat < 0.3 && age > 0.6 && !(turn && turn.t - t < 0.6)) pop = Math.max(pop, lv.hit);
    pop = Math.max(pop, (heat * (bar1 ? 0.55 : 0.36) + 0.10) * (0.65 + 0.35 * K.lv) * Math.exp(-5.5 * slow * one));
    extra *= Math.exp(-3.5 * dt); U.uPop.value = Math.max(pop, extra) * (1 - fail);
    let inv = now.drop ? (age < 0.10 ? 1 : Math.exp(-(age - 0.10) * 8)) : 0;
    for (const e of map.events || []) if (e.type === 'impact' && e.t <= t && t - e.t < 0.6) inv = Math.max(inv, 0.75 * Math.exp(-9 * (t - e.t)));
    U.uInv.value = inv;
    const mono = BLOWS[world.blow].mono;
    if (mono) { let last = -1e9; for (const d of drops) if (d <= t) last = d; if (t - last < mono * one * (fast ? 2 : 1)) [0.02, 0.22, 0.95, 1].forEach((x, n) => U.uP0.value[n].setScalar(x)); }      // the colour goes: only the notes keep theirs

    // where it stands
    U.uRise.value = -1; stand('x', now.p, now.fig, t, b); const grow = one * (fast ? 3 : 1.5);
    if (w > 0) stand('y', next.p, next.fig, next.t, b);
    else if (t - now.from < grow && !now.p.drop && now.p.where !== 'rise') {
      let before = null; for (let j = i - 1; j >= 0; j--) if (plan[j].from < now.from) { before = plan[j]; break; }
      if (before && before.p.where !== now.p.where) { shades(U.uP1, shadesOf(before.pal), 1); stand('y', before.p, before.fig, t, b); U.uRise.value = 1 - Math.pow(1 - (t - now.from) / grow, 2); }
    }
    const jump = Math.abs(t - lastT) > 0.5; lastT = t;
    world.deco.forEach((x, n) => { const to = far ? x : n < 2 ? 0 : x * 0.6; mixes[n] += (to - mixes[n]) * (jump ? 1 : Math.min(1, dt * 9)); if (Math.abs(mixes[n]) < 0.01) mixes[n] = 0; }); U.uMix.value.set(...mixes);

    // the lane and what stands beside it run at the speed of the notes
    const h = b * 2; U.uTi.value = ((Math.floor(h) % 512) + 512) % 512; U.uT.value = h - Math.floor(h); U.uPer.value = speed * one / 2; U.uPace.value = STEP / (speed * one); U.uTravel.value = b * STEP + WORLD.HIT_Z * U.uPace.value;
    const hit = blow.run(world.blow, t, bpm, drops, frame.half, frame.mid); U.uCam.value.x += 0.045 * hit.hit; U.uPop.value = Math.max(U.uPop.value, 0.45 * hit.pop);
    U.uHit.value.multiplyScalar(Math.exp(-7 * dt)); U.uCutL.value.w += dt; U.uCutR.value.w += dt;
  }

  let soon = null, calm = 0;                      // the song in front: when the player stays on it, its own shader is made ready for the game
  const api = {
    setLayout(l) {
      L = l; const lw = l.laneSpacing / 0.625; U.uLane.value = lw; lane.scale.x = lw; U.uEye.value = l.eyeY;
      const rx = Math.max(l.gridW / 2 + 1.35, 2.65), ry = Math.max(rx * (l.portrait ? 1.1 : 0.9), 2.65), gate = Math.max(l.gridW / 2 + 1.4, 2.7);
      frame.half = [rx, ry]; frame.mid = [0, Math.max(gate * (l.portrait ? 1.08 : 0.86), 2.7) - 0.85];
      U.uRes.value.set(l.w, l.h); U.uUnit.value = l.unit; U.uHor.value.set(l.cx / l.w, 1 - l.cy / l.h); U.uFoc.value = l.f / l.unit; U.uDiag.value = (l.portrait ? 1.16 : 0.80) * 0.76;
    },
    /** screen: the glass and how it is turned (layout.js, makeScreen). */
    setScreen(screen) { U.uGlass.value.set(screen.sw, screen.sh); U.uTurn.value.set(screen.cos, screen.sin); },
    /** How a shader is prepared without stopping the menus: (mesh) => Promise. */
    setCompiler(f) { compile = f; },
    /** Menus: the song in front (null: the first screen). It is there at once: no fade, nothing to wait for. */
    show(id) {
      const w = id ? worldOf(id) : HOME;
      if (kind === 'game') { use(w); return; }
      use(w, front); soon = id; calm = 0;
      if (front.asked) return;
      front.asked = true; const done = () => { front.ready = true; };
      if (compile) compile(front.mat).then(done, done); else done();
    },
    /** The setting of a song that comes soon: its shader is made while another one plays. */
    prepare(id) { const s = skyFor(worldOf(id)); if (!s.ready && compile) compile(s.mat).then(() => { s.ready = true; }, () => {}); },
    setScene(s) { kind = s === 'game' ? 'game' : 'menu'; reset(); deco.visible = lane.visible = kind === 'game'; if (kind === 'menu') U.uAmp.value = 0; },
    /** goesOn (marathon): the streak of the song before is still alive. */
    loadMap(m, goesOn = false) {
      const share = K.n / streakFull, { lv: high, gear } = K;
      reset(); map = m; if (!m) return;
      const w = worldOf(m.song); use(w); figs.ready = sky.visible = true; soon = null;
      bpm = m.bpm > 0 ? m.bpm : 120; beats = Array.isArray(m.beats) && m.beats.length > 1 ? m.beats : null; first = 0;
      const d = m.downbeats && m.downbeats[0]; if (beats && Number.isFinite(d)) { let best = 1; beats.forEach((x, n) => { if (Math.abs(x - d) < best) { best = Math.abs(x - d); first = n % 4; } }); }
      plan = makePlan(w, m); drops = plan.filter((q) => q.drop).map((q) => q.t);
      streakFull = Math.max(8, (m.notes || []).length / Math.max(20, m.duration || 120) * STREAK_S);
      if (goesOn) Object.assign(K, { n: share * streakFull, lv: high, gear });
    },
    /** The sky of this song, to be prepared before it starts. */
    get material() { return sky.material; },
    /** A note was cut: x, y in px on the player's screen, dirX, dirY the swipe (y down). */
    cut(hand, info) {
      K.n = Math.min(streakFull * 1.15, K.n + 1); const c = hand === 'R' ? U.uCutR.value : U.uCutL.value, x = Number.isFinite(info.x) ? info.x : info.cx, y = Number.isFinite(info.y) ? info.y : info.cy;
      if (L && Number.isFinite(x)) c.set(x / L.w, 1 - y / L.h, Math.atan2(-(info.dirY || 0), info.dirX || 1), 0); U.uHit.value[hand === 'R' ? 'y' : 'x'] = 1;
    },
    /** Two notes lost together are one mistake. The light goes down for a moment and the streak falls one step. */
    slip(t) { if (Math.abs(t - K.last) < 0.35) return; K.last = t; K.brake = Math.min(1, 0.25 + K.lv * 1.1); K.n = Math.max(0, K.gear - 1) / 4 * streakFull; },
    flash(what) { if (what === 'fail') failing = true; else extra = what === 'finish' || what === 'next' ? 1 : 0.6; },
    update(fs, dt) { if (!L) return; if (kind === 'game' && map && plan.length) gameFrame(fs, dt); else menuFrame(fs.levels, dt); },
    /** 1 on the beat, falling. */
    get beat() { return U.uBeat.value; },
    get debug() { return { U, world, plan, S, K, figs, visible: sky.visible }; },
  };
  return api;
}
const FLAT = new Map();
for (const w of [HOME, ...Object.values(WORLDS)]) for (const n of w.fig) { const f = family([n]); if (f.length > 1) FLAT.set(n, f[1]); }
