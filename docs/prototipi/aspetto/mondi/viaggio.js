// The grand version of the four trips: we fly. Each sky is one place seen with a real eye (rays that meet a globe, a plane of ice, a disc),
// so it opens up when it is near and closes far away. The big pictures come from dipingi.cjs; here they are lit and moved.
import { THREE, U, Solid, stream, ground, rng, glsl, col } from '../kit.js';
import { paint, planet, hush, rock, bent, base, V2 } from './spazio.js';

export const load = async (gl, n, { u = 'Repeat', v = 'Mirror' } = {}) => { const W = { Repeat: THREE.RepeatWrapping, Mirror: THREE.MirroredRepeatWrapping, Edge: THREE.ClampToEdgeWrapping }, t = await new THREE.TextureLoader().loadAsync(`./cielo/${n}.webp`); t.wrapS = W[u]; t.wrapT = W[v]; t.anisotropy = 8; gl.initTexture(t); return t; };
/** Noise that repeats, painted once: r, g soft clouds, b threads, a grains. */
const grain = (gl) => paint(gl, 512, 512, `
  #define sm(x) ((x)*(x)*(3.-2.*(x)))
  #define PN(p,P) mix(mix(hs(vec3(mod(floor(p),P),1.)),hs(vec3(mod(floor(p)+vec2(1.,0.),P),1.)),sm(fract(p).x)),mix(hs(vec3(mod(floor(p)+vec2(0.,1.),P),1.)),hs(vec3(mod(floor(p)+1.,P),1.)),sm(fract(p).x)),sm(fract(p).y))
  float a=0.,b=0.,c=0.,k=.5,P=4.; for(int i=0;i<7;i++){ vec2 q=uv*P; a+=k*PN(q,P); b+=k*PN((q+P*.37+3.),P); c+=k*(1.-abs(PN((q+P*.71+5.),P)*2.-1.)); k*=.5; P*=2.; } vec2 g=uv*256.; float P2=256.; o=vec4(a,b,c,PN(g,P2));`);

const HEAD = /* glsl */`precision highp float; varying vec2 vU; uniform float uBoost,uProg,uFly,uGo,uWarp,uFlash,uMode,uTime,uTravel,uBeat,uBar,uCount,uKick,uMid,uHigh; uniform vec2 uRes,uHor,uCam; uniform vec3 uA,uB; uniform sampler2D tZ,tN;
#define PI 3.14159265
float h1(float n){return fract(sin(n*127.1)*43758.5453);} float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);} float sq(float x){return x*x;}
float BT;
vec3 star1(vec2 z,float k,float th){ vec2 g=z*k,i=floor(g),f=fract(g)-.5; float h=h2(i); if(h<th) return vec3(0.); float a=h1(h*91.),b=h1(h*37.),e=h1(h*53.); vec2 o=(vec2(a,b)-.5)*.6; vec2 d=(f-o)/k*min(uRes.x,uRes.y); float w=.42+1.1*pow(e,7.),r2=dot(d,d); float tw=.72+.28*sin(uTime*(1.+4.*a)+h*90.);
  vec3 c=mix(vec3(1.,.70,.45),vec3(.62,.78,1.),smoothstep(.2,.8,b)); c=mix(c,vec3(1.),.45); float br=.14+.42*e+3.4*pow(e,16.); return c*(exp(-r2*.9/(w*w))*br+pow(e,14.)*.10*exp(-r2*.012))*tw; }
vec3 stars(vec2 z){ return star1(z,78.,.80)*.40+star1(z*1.01+3.,36.,.86)*.62+star1(z*1.03+7.,11.,.86)*1.1; }
/** Gas with depth: what is bright is nearer, and slides more. */
vec3 gas(vec2 z,vec2 par){ float d=dot(textureLod(tN,z,3.5).rgb,vec3(.8)); return texture2D(tN,z+par*d).rgb; }
/** The stars become lines when we run: they slide along the four walls of a corridor with the shape of the screen, most of them on the two tall sides.
 *  B: half the screen, so the walls end in its corners. The middle stays empty. z: how far, 1 at the edge of the screen. */
vec3 rush(vec2 p,vec2 B){ vec2 q=abs(p)/B; float m=max(q.x,q.y); if(m<.16) return vec3(0.); bool sd=q.x>q.y; float z=1./m,s=(sd?p.y/B.y:p.x/B.x)*z,wl=sd?(p.x<0.?0.:1.):(p.y<0.?2.:3.),mn=min(uRes.x,uRes.y),ln=sd?B.y:B.x; float on=sd?mix(.22,1.,smoothstep(.04,.34,abs(s))):(p.y>0.?.9:.6*smoothstep(.62,.8,abs(s))); vec3 c=vec3(0.);
  for(int i=0;i<3;i++){ float N=(sd?12.:6.)+float(i)*(sd?5.:3.),x=(s*.5+.5)*N,id=floor(x),h=h1(id*1.31+wl*57.+float(i)*131.+.7),g=h1(id*2.17+wl*23.+float(i)*71.+.3); if(g<mix(.30,.44,uBoost)) continue; g=(g-.3)/.7;
    float w=abs(fract(x)-.5-(h-.5)*.6)*2.*ln*m*mn/N,P=4.6,u=fract((z+uFly*.060*(.7+.6*g))/P+h)*P,l=(.25+2.2*uWarp)*(.45+.75*h),wd=.35+1.9*m*(.25+g*g); float k=smoothstep(0.,.02+.05*z,u)*pow(max(0.,1.-u/l),1.4); c+=mix(mix(uA,uB,h),vec3(1.),.38)*k*exp(-w*w/(wd*wd))*(.45+1.7*g*g); }
  return c*on*smoothstep(.20,.62,m); }
/** A shooting star now and then, always on a beat. */
vec3 comet(vec2 p,float per,float sd,float wd){ float b=BT/per,id=floor(b)+sd,f=fract(b)*per/2.6; if(f>1.) return vec3(0.); float s=h1(id*3.1)<.5?-1.:1.; vec2 A=vec2(-s*(.1+.5*h1(id*7.3))*wd,.75+.25*h1(id*1.9)),D=normalize(vec2(s,-.25-.45*h1(id*5.7))); vec2 H=A+D*f*1.5*wd; vec2 q=p-H; float al=-dot(q,D),pe=length(q+D*al); float L=.55; float k=al>0.?exp(-al/L*3.2)*exp(-sq(pe/(.0022+.004*al))):0.; float fd=sin(PI*f); return mix(vec3(1.),uA,smoothstep(0.,.3,al))*(k*1.6+exp(-dot(q,q)*26000.)*6.)*fd; }
`;
/** The whole sky. p: place from where the blocks come from, in widths of the short side; r: the ray; wd: how wide the screen is. */
export function dome(uni, head, frag, near = null, { over = false, run = true } = {}) {      // over: painted on the planets (al: how solid); run: here pass the lines of hyperspace
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...U, ...uni }, vertexShader: 'varying vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `${HEAD}${head}void main(){ BT=uTravel/6.; float mn=min(uRes.x,uRes.y),kk=clamp((1.-uHor.y)*uRes.y/mn/.78,.5,1.); vec2 p0=(vU-uHor)*uRes/mn/kk,p=rot(uCam.y)*p0/uCam.x; float wd=max(1.,uRes.x/mn*.9)/kk; vec3 r=normalize(vec3(p,-1.3)),c=vec3(0.); float al=1.; ${frag}
 vec3 ru=vec3(0.); ${run ? `if(uWarp>.01){ c*=1.-.35*uWarp; ru=rush(p0,vec2(.5*uRes.x,max(uHor.y,1.-uHor.y)*uRes.y)/mn/kk)*uWarp*(2.2+1.1*uBoost)*(1.-.85*exp(-sq(p0.x/(.20+.46*max(0.,-p0.y))))*smoothstep(.22,-.05,p0.y)); }` : 'c*=1.-.35*uWarp;'} gl_FragColor=vec4(max(c,0.)*al+ru,al); }`, blending: over ? THREE.CustomBlending : THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  m.frustumCulled = false; m.renderOrder = over ? -70 : -100; if (near) m.onBeforeRender = () => near(m.material.uniforms); return m;
}
/** Dark glass with thin lines; light runs along the edges towards us, in time. */
function way(scene, { a, b, side = 0 }) {
  const g = new THREE.Group(); g.name = 'path'; scene.add(g);
  g.add(ground({ width: 2.62, y: -0.12, order: 1, transparent: true, far: 105, frag: `float x=q.x/uLane,e=abs(x),fz=1.-smoothstep(18.,85.,d); vec3 A=${glsl(a)},B=${glsl(b)}; c=vec3(.006,.009,.020); a=.80;
    float w=n2(vec2(x*2.2,q.y*.16))*.6+n2(vec2(x*7.,q.y*.5))*.4,m=exp(-pow((x-(${(side * 0.95).toFixed(2)}))/.75,2.))*smoothstep(1.,26.,d); c+=A*m*(.08+.30*w*w)+B*exp(-pow((x+${(side * 0.8).toFixed(2)})/.9,2.))*.05*w;
    vec2 lw=vec2(fwidth(x),fwidth(q.y)); vec3 T=mix(B,A,smoothstep(-1.2,1.2,x*${side < 0 ? '-1.' : '1.'})); float ed=1.-smoothstep(.012,.012+lw.x*1.4,abs(e-1.24)),gl=exp(-abs(e-1.24)*15.),mid=1.-smoothstep(.005,.005+lw.x*1.3,e),ln=1.-smoothstep(.003,.003+lw.x*1.2,abs(e-.625));
    float qy=(q.y-uTravel)*uPace+uTravel,tk=abs(fract(qy/6.+.5)-.5)*6./uPace; tk=(1.-smoothstep(.02,.02+lw.y*1.3,tk))*step(e,1.24); float run=pow(fract(qy/24.),7.)*step(.02,1.-fract(qy/24.)); vec3 H=mix(T,vec3(1.),.35);
    c+=T*(ed*(.85+.5*uBeat)+mid*.30+ln*.12+tk*(.15+.22*uBeat)*smoothstep(50.,10.,d)); c+=H*run*(ed*2.6+gl*.20)*(.6+.4*uMode); a=max(a,ed*.96);
    float hL=uHit.x*step(x,0.)+uHit.y*step(0.,x); c+=mix(uHandL,uHandR,step(0.,x))*hL*(.13+.30*gl)*(1.-smoothstep(0.,22.,d)); a*=step(e,1.255)*fz;` }));
}
/** What goes by: lines of dust, stones lit from one side, small lamps that pass on the beat. */
function traffic(scene, { a, b, stone = '#6d6a72', rocks = 1 }) {
  const R = rng(7), I = []; for (let i = 0; i < 120; i++) { const s = R() < 0.5 ? -1 : 1; I.push({ x: s * (2.7 + Math.pow(R(), 1.6) * 9), y: -5 + R() * 17, z: R() * 130, s: 0.5 + R(), tint: R() < 0.5 ? a : b }); }
  const old = (m) => { m.name = 'old'; scene.add(m); };
  old(stream(new Solid().box(0.022, 0.022, 1, { tint: 1, glow: 1 }).geo(), I, 130, { fly: true, add: true, order: 4, deform: 'scl=vec3(scl.x,scl.x,scl.z*(.25+uGo*1.5+uWarp*5.)); vec2 sl=vec2(off.x<0.?-.115:.115,(off.y-2.)*.022); p.xy-=sl*p.z*scl.z/scl.x; off.xy-=sl*off.z;', frag: 'c=mix(c,vec3(1.),.3)*1.5; a=smoothstep(110.,40.,vD)*smoothstep(-6.,6.,vD)*(.35+.4*min(uGo,2.));' }));
  const L = []; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) L.push({ x: s * 1.72, y: -0.1, z: i * 12 + 4, tint: s < 0 ? a : b });
  old(stream(new Solid().box(0.05, 0.05, 0.8, { tint: 1, glow: 1 }).geo(), L, 108, { add: true, order: 5, near: 8, deform: 'off.x*=uLane;', frag: 'c=mix(c,vec3(1.),.45)*(2.2+2.*uBeat); a=smoothstep(95.,50.,vD);' }));
  if (!rocks) return;
  [11, 23, 37].forEach((s, j) => { const Q = rng(s), K = [], n = j === 2 ? 4 : 13; for (let i = 0; i < n * rocks; i++) { const k = Q() < 0.5 ? -1 : 1, big = j === 2; K.push({ x: k * (big ? 9 + Q() * 8 : 2.9 + Math.pow(Q(), 1.3) * 7), y: big ? -7 + Q() * 16 : -4.5 + Q() * 11, z: (i + Q()) * 170 / (n * rocks), s: big ? 2.6 + Q() * 2.4 : 0.16 + Math.pow(Q(), 3) * 1.25, seed: Q() }); }
    scene.add(stream(new Solid().add(rock(s), { c: stone }).geo(), K, 170, { fly: 'rock', speed: 0.8 + j * 0.12, uniforms: { tZ: scene.userData.tZ }, fhead: 'uniform sampler2D tZ;', deform: 'float fz=-off.z; off.x+=(off.x<0.?-1.:1.)*fz*.085; off.y+=(fract(seed*7.3)-.40)*fz*.40; scl*=smoothstep(168.,120.,fz); float ta=uTime*(.22+seed*.5)*(scl.x>2.?.25:1.)+seed*40.; p.xy=rot(ta)*p.xy; n.xy=rot(ta)*n.xy; p.yz=rot(ta*.7)*p.yz; n.yz=rot(ta*.7)*n.yz;',
      frag: 'vec3 V=normalize(cameraPosition-vW); vec2 g1=vP.xy*.32+vS,g2=vP.yz*.32+vS*3.; float t1=texture2D(tZ,g1).b*.5+texture2D(tZ,g2).b*.5,t2=texture2D(tZ,g1*3.7).r*.5+texture2D(tZ,g2*3.7).r*.5; n=normalize(n+vec3(t1-.5,t2-.5,t1-t2)*1.3); float hl=max(0.,dot(n,uSun)),rm=pow(1.-max(0.,dot(normalize(vN),V)),3.); c=c*(.35+1.1*t1*t2*1.8); c=c*(vec3(.030,.034,.05)+mix(uA,vec3(1.),.45)*hl*3.6)+uB*rm*.55*smoothstep(-.5,.4,dot(n,-uSun))+uA*uFlash*.25*c; glow=1.; c*=1.-smoothstep(85.,150.,vD);' })); });
}
export const finish = async (scene, gl, o) => { way(scene, o); traffic(scene, o); };
export const start = async (scene, gl, neb) => { scene.userData.tZ = { value: grain(gl) }; return { tZ: scene.userData.tZ, tN: { value: await load(gl, neb, { u: 'Mirror' }) } }; };
export const G = { ...base, notes: 'energia', hdr: true, bend: 0.00011 };

// ---- 1. low over the sleeping Earth, towards the dawn
export const terra = { look: { ...G, sun: [0.55, 0.25, -0.5], a: '#ff9d5c', b: '#4fa0ff' }, async build(scene, gl) {
  const uni = { ...await start(scene, gl, 'neb_terra'), tM: { value: await load(gl, 'mappa', { u: 'Edge', v: 'Edge' }) }, uW: { value: new THREE.Matrix3() } };
  const r = Math.PI / 180, la = 37.5 * r, lo = 1 * r, hd = 73 * r, u0 = new THREE.Vector3(Math.sin(lo) * Math.cos(la), Math.sin(la), Math.cos(lo) * Math.cos(la)), no = new THREE.Vector3(-Math.sin(lo) * Math.sin(la), Math.cos(la), -Math.cos(lo) * Math.sin(la)), ea = new THREE.Vector3(Math.cos(lo), 0, -Math.sin(lo));
  const f0 = no.clone().multiplyScalar(Math.cos(hd)).addScaledVector(ea, Math.sin(hd)), ri = new THREE.Vector3().crossVectors(f0, u0); let s0 = null, sp = 0;
  scene.add(dome(uni, /* glsl */`uniform sampler2D tM; uniform mat3 uW;`, /* glsl */`
    float pit=.655-.05*uProg,cp=cos(pit),sp=sin(pit); vec3 q=vec3(r.x,r.y*cp+r.z*sp,r.z*cp-r.y*sp); const float D=1.10; float B=D*q.y,h=B*B-(D*D-1.),alt=sqrt(max(0.,D*D-B*B))-1.;
    float rise=-.030+.062*smoothstep(.0,.85,uProg),az=.27*min(wd,1.6),el=-.4297+rise; vec3 S=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)); float ca=dot(normalize(q.xz),normalize(S.xz)),near=pow(max(0.,ca),18.),wide=pow(max(0.,ca),4.),day=smoothstep(-.05,.03,rise); float u=atan(q.x,-q.z);
    vec3 warm=vec3(1.,.42,.12),blue=vec3(.10,.34,1.);
    if(h>0.&&B<0.){ float t=-B-sqrt(h); vec3 P=vec3(0.,D,0.)+q*t,W=uW*vec3(P.x,P.y,-P.z); float lat=asin(clamp(W.y,-1.,1.)),lon=atan(W.x,W.z); vec2 g=vec2((lon*180./PI+30.)/136.,(lat*180./PI-4.)/68.),gs=g*vec2(2.,1.);
      vec4 n1=texture2D(tZ,gs*9.),n2=texture2D(tZ,gs*41.); vec4 m=texture2D(tM,g+(n2.rg-.5)*.0011); float ld=smoothstep(.42,.58,m.r),mu=max(0.,dot(P,-q)),hz=pow(1.-mu,3.);
      c=mix(vec3(.0025,.0075,.020)*(.7+.6*n1.r),vec3(.010,.012,.017)*(.4+1.6*n1.b*n2.r),ld); c+=vec3(.012,.03,.055)*(1.-ld)*smoothstep(.02,.5,texture2D(tM,g,3.5).r);
      float li=m.g,sk=texture2D(tZ,gs*110.).a,gw=texture2D(tM,g,3.2).g; float wv=.75+.55*pow(.5+.5*cos(6.2831853*(length(P.xz)*3.2-BT*.5)),6.)*mix(.7,1.4,uMode); vec3 lc=mix(vec3(1.,.50,.16),vec3(1.,.86,.62),smoothstep(.35,.95,li)); lc=mix(lc,vec3(.62,.90,1.),step(.86,n2.g)*.5);
      float cl=smoothstep(.50,.74,texture2D(tZ,gs*3.1+vec2(uTime*.0006,0.)+(n1.rg-.5)*.05).r*.72+n1.g*.34); float thin=1.-cl*.82;
      c+=lc*(li*li*(.35+1.7*sk*sk)*1.5+pow(li,4.)*2.6+gw*gw*.30)*wv*thin; c+=lc*gw*cl*.12; c=mix(c,vec3(.030,.040,.066)*(.5+n1.b),cl*.62);
      vec2 cg=g*vec2(52.,26.),ci=floor(cg); float rr=h2(ci+floor(BT)*.37+3.),st=step(mix(.955,.90,uMode),rr)*exp(-3.6*fract(BT))*(.75+.25*sin(uTime*70.)); vec2 cf=fract(cg)-.5; c+=vec3(.55,.70,1.)*st*exp(-dot(cf,cf)*13.)*(.25+cl)*(.5+1.2*n1.b)*3.2;
      vec3 low=mix(blue*.20,warm*1.2,near*day)*(.25+1.4*wide*day)+blue*.10; c=mix(c,low,hz*.75); c+=warm*pow(max(0.,1.-mu),2.)*near*day*.35; c+=vec3(.05,.55,.34)*pow(1.-mu,5.)*.35*smoothstep(.25,-.5,u)*(.6+uMid);
    } else {
      float ab=exp(-max(alt,0.)/.018); vec2 z=p*rot(.35)*.92-vec2(.0,uFly*.00020); vec3 mw=gas(z*.44+vec2(.5,.62),vec2(uProg*.05,-.03)); c=(mw*mw*.30+mw*.10)*(1.-ab*.8); c+=stars(z*1.0)*(1.-ab); c+=comet(p,(uMode>.6?8.:16.),0.,wd);
      float a1=exp(-alt/.0060),a2=exp(-alt/.0170); c+=a2*mix(blue,mix(blue,vec3(1.,.55,.30),.55),near)*(.50+2.0*wide*day); c+=a1*mix(vec3(.35,.70,1.),mix(warm,vec3(1.,.85,.6),day),near)*(.55+3.4*near*day+.5*wide*day); c+=exp(-sq((alt-.030)/.0045))*vec3(.16,.50,.20)*.34;
      float an=texture2D(tZ,vec2(u*.34+uTime*.0035,.31)).r,an2=texture2D(tZ,vec2(u*.9-uTime*.006,.72)).g,ry=texture2D(tZ,vec2(u*5.5+an*1.5,alt*.6+uTime*.01)).r; float cu=smoothstep(.40,.72,an*.6+an2*.5)*smoothstep(.0,.012,alt)*exp(-alt/(.030+.045*an2)); cu*=(.35+1.5*ry*ry)*smoothstep(.22,-.12,u/min(wd,1.6)); c+=mix(vec3(.06,1.,.50),vec3(.62,.16,1.),smoothstep(.02,.095,alt))*cu*(1.25+1.5*uMid+.9*uBeat*uMode);
      float sd=acos(clamp(dot(q,S),-1.,1.)); c+=vec3(1.,.90,.72)*30.*smoothstep(.0125,.0095,sd);
    }
    float sd=acos(clamp(dot(q,S),-1.,1.)),vis=smoothstep(-.012,.012,rise); c+=vec3(1.,.62,.30)*(.0045/(sd*sd+.0035))*.20*(.15+.85*vis); 
    vec2 e=vec2(u-az,asin(clamp(q.y,-1.,1.))-el); float a=atan(e.y,e.x); c+=vec3(1.,.70,.42)*vis*(exp(-abs(e.y)*150.)*exp(-abs(e.x)*4.5)*.75+pow(abs(sin(a*3.+.5)),70.)*exp(-sd*9.)*.7)*(1.+.5*uBeat);`,
  (m) => { const th = 0.02 + U.uProg.value * 0.50 + U.uFly.value * 0.00012, c = Math.cos(th), s = Math.sin(th), U1 = u0.clone().multiplyScalar(c).addScaledVector(f0, s), F1 = f0.clone().multiplyScalar(c).addScaledVector(u0, -s); m.uW.value.set(ri.x, U1.x, F1.x, ri.y, U1.y, F1.y, ri.z, U1.z, F1.z); }));
  scene.add(hush(0.62)); await finish(scene, gl, { a: '#ff9d5c', b: '#5b9dff', side: 1, stone: '#5c6270', rocks: 0.6 });
} };

// ---- 2. under the rings of a giant, among the ice
const rings = (o) => ({ look: { ...G, sun: o.L || [-0.8, 0.45, 0.25], a: o.a, b: o.b }, async build(scene, gl) {
  const uni = { ...await start(scene, gl, o.neb), tG: { value: await load(gl, 'gigante', { v: 'Edge' }) }, tR: { value: paint(gl, 2048, 4, 'float x=uv.x; vec3 q=vec3(x*60.,1.,1.),q2=vec3(x*420.,5.,1.),q3=vec3(x*1300.,9.,1.); float d=.20+.62*n3(q)+.42*(n3(q2)-.5)+.30*(n3(q3)-.5); d*=smoothstep(.0,.05,x)*smoothstep(1.,.965,x); d*=mix(.45,1.,smoothstep(.12,.30,x)); d*=1.-.95*smoothstep(.600,.606,x)*smoothstep(.662,.656,x); d*=1.-.8*smoothstep(.885,.888,x)*smoothstep(.899,.896,x); o=vec4(clamp(d,0.,1.),n3(vec3(x*90.,3.,3.))*.7+n3(q2+4.)*.3,0.,1.);') }, uC: { value: new THREE.Vector3() }, uX: { value: new THREE.Vector3() }, uY: { value: new THREE.Vector3() }, uQ: { value: new THREE.Vector3() }, uL: { value: new THREE.Vector3(...(o.L || [-0.80, 0.42, 0.34])).normalize() } };
  const luna = await load(gl, 'luna', { v: 'Edge' });
  scene.add(dome(uni, /* glsl */`uniform sampler2D tG,tR; uniform vec3 uC,uX,uY,uQ,uL; const float I=1.22,O=2.55; vec2 rg(float k){ return texture2D(tR,vec2((k-I)/(O-I),.5)).rg*step(I,k)*step(k,O); }`, /* glsl */`
    vec2 z=p*rot(-.4)*.8+vec2(-uProg*.05,uProg*.02); vec3 g=gas(z*.42+vec2(.40,.66),vec2(.04+uProg*.05,-.03))${o.gas || ''}; c=g*.07+g*g*.26; c+=stars(z); c+=comet(p,(uMode>.6?8.:16.),4.,wd);
    float b=dot(uC,r),DD=dot(uC,uC),h=b*b-(DD-1.),ms=sqrt(max(0.,DD-b*b)),tP=1e5; vec3 L=uL;
    vec3 cl=normalize(r*b-uC); c+=${o.air}*exp(-(ms-1.)*13.)*step(1.,ms)*smoothstep(-.35,.8,dot(cl,L))*.62;
    float tR0=dot(uC,uY)/dot(r,uY); vec3 X=r*tR0-uC; float k=length(X); vec2 rr=tR0>0.?rg(k):vec2(0.); vec3 rc=vec3(0.); float ra=0.;
    if(rr.x>0.){ float dl=dot(X,L),sh=dl<0.?smoothstep(.985,1.03,length(X-L*dl)):1.; float nr=smoothstep(2.2,.5,tR0); vec2 fl=vec2(dot(X,uX),dot(X,uQ)); vec4 q1=texture2D(tZ,fl*2.6),q2=texture2D(tZ,fl*11.); float gr=mix(1.,.55+.55*q1.b+.45*q2.r,nr); float fw=pow(max(0.,dot(r,L)),5.);
      rc=mix(${o.r1},${o.r2},rr.y)*(.30+.95*rr.x)*gr*(.03+.97*sh)*(1.05+1.6*fw); rc+=vec3(1.,.95,.9)*step(.80,texture2D(tZ,fl*26.).a)*nr*pow(texture2D(tZ,fl*7.+uTime*.01).r,3.)*sh*2.4; ra=clamp(rr.x*1.15,0.,.97); }
    vec3 pc=vec3(0.); float pa=0.;
    if(h>0.){ tP=b-sqrt(h); vec3 N=r*tP-uC; float la=asin(clamp(dot(N,uY),-1.,1.)),lo=atan(dot(N,uX),dot(N,uQ))/6.2831853+uTime*.0022+.12; float u1=fract(lo),u2=fract(lo+.5)-.5,u=fwidth(u1)<=fwidth(u2)+1e-5?u1:u2; vec2 tu=vec2(u,la/PI+.5); vec4 dn=texture2D(tZ,tu*vec2(7.,18.)); vec3 s=texture2D(tG,tu+(dn.rg-.5)*vec2(.0030,.0016)).rgb; s*=.80+.42*dn.b; ${o.skin || ''}
      float d=dot(N,L),ld=smoothstep(-.10,.62,d); float tt=-dot(N,uY)/dot(L,uY),sh=0.; if(tt>0.) sh=rg(length(N+L*tt)).x; vec3 li=mix(${o.dusk},vec3(1.06,1.,.95),smoothstep(-.02,.42,d))*ld; pc=s*s*1.0*li*(1.-.80*sh)*1.35+s*li*(1.-.80*sh)*.45;
      float mu=max(0.,dot(N,-r)); pc+=${o.air}*pow(1.-mu,3.2)*smoothstep(-.25,.55,d)*1.05; pc+=s*vec3(.10,.16,.26)*.16*(1.-ld);
      vec2 cg=tu*vec2(46.,23.),ci=floor(cg); float st=step(mix(.93,.86,uMode),h2(ci+floor(BT)*.31))*exp(-3.4*fract(BT))*(.7+.3*sin(uTime*66.)); vec2 cf=fract(cg)-.5; pc+=vec3(.62,.72,1.)*st*exp(-dot(cf,cf)*11.)*dn.b*(1.-ld)*3.4; pa=smoothstep(0.,fwidth(h)*1.6+1e-5,h); }
    if(tR0<tP){ c=mix(c,pc,pa); c=mix(c,rc,ra); } else { c=mix(c,rc,ra); c=mix(c,pc,pa); }`,
  (m) => { const pr = U.uProg.value, e = pr * pr * (3 - 2 * pr), R = U.uRes.value, mn = Math.min(R.x, R.y), k = Math.max(0.5, Math.min(1, (1 - U.uHor.value.y) * R.y / mn / 0.78)), w = Math.max(1, R.x / mn * 0.9) / k; const [yy, cc] = o.pose(e, w), y = new THREE.Vector3(...yy).normalize(); m.uY.value.copy(y); m.uX.value.set(0, 0, 1).cross(y).normalize(); m.uQ.value.crossVectors(m.uX.value, y); m.uC.value.set(cc[0], cc[1], -1.3).normalize().multiplyScalar(cc[2]); }));
  const L = o.L || [-0.8, 0.42, 0.34]; for (const q of o.moons(luna)) scene.add(planet({ L, ...q }));
  scene.add(hush(0.66)); await finish(scene, gl, { a: o.la, b: o.lb, side: o.side, stone: o.stone, rocks: 1.3 });
} });
export const anelli = rings({ neb: 'neb_anelli', a: '#ffb27a', b: '#4fc7e8', la: '#ffbe94', lb: '#5cc4e6', side: 1, stone: '#8b8078', air: 'vec3(1.,.55,.34)', dusk: 'vec3(1.,.36,.18)', r1: 'vec3(.52,.36,.27)', r2: 'vec3(1.,.90,.76)', pose: (e, w) => [[-0.42 + 0.10 * e, 0.86, -0.34 + 0.16 * e], [(0.42 - 0.22 * e) * w, 0.52 - 0.02 * e, 2.75 - 0.35 * e]],
  moons: (skin) => [{ skin, pos: [-0.47, 0.30], move: [-0.40, 0.46], r: 0.115, spin: 0.0015, start: 0.3, bump: 0.06, tilt: 0.3, air: [0.10, 0.10, 0.12], airK: 60 }] });
/** A giant that does not exist: green ice and violet storms, with rings of rose. */
export const gemelli = rings({ neb: 'neb_galassia', L: [0.66, 0.50, 0.42], a: '#8dffd0', b: '#d08bff', la: '#8dffd0', lb: '#c99bff', side: -1, stone: '#77708c', gas: '.brg*vec3(.55,.8,.9)', air: 'vec3(.22,1.,.72)', dusk: 'vec3(.55,.20,1.)', r1: 'vec3(.34,.10,.50)', r2: 'vec3(1.,.62,.86)',
  skin: 'float lm=dot(s,vec3(.35,.45,.2)),sp=smoothstep(.06,.74,s.r-s.g*1.05); s=mix(mix(vec3(.02,.05,.20),vec3(.02,.38,.46),smoothstep(.06,.36,lm)),vec3(.62,1.,.78),smoothstep(.34,.86,lm)); s=mix(s,vec3(.62,.16,.95)*(.35+lm*1.3),sp*.85);',
  pose: (e, w) => [[0.62 - 0.10 * e, 0.66, -0.50 + 0.20 * e], [(-0.36 + 0.20 * e) * w, 0.58 - 0.04 * e, 2.55 - 0.32 * e]],
  moons: (skin) => [{ skin, pos: [0.36, 0.33], move: [0.30, 0.42], r: 0.075, spin: 0.002, start: 0.1, bump: 0.05, tilt: 0.5, air: [0.30, 0.12, 0.42], airK: 26, extra: 'c*=vec3(1.05,.72,1.25);' }, { skin, pos: [0.13, 0.70], move: [0.20, 0.74], r: 0.030, spin: 0.002, start: 0.7, bump: 0.05, air: [0.1, 0.3, 0.25], airK: 40, extra: 'c*=vec3(.75,1.1,.95);' }] });

// ---- 3. in front of the black hole
export const buco = { look: { ...G, sun: [0.1, 0.75, -0.55], a: '#ff8a3a', b: '#6f8dff' }, async build(scene, gl) {
  const uni = { ...await start(scene, gl, 'neb_buco'), tH: { value: bent(gl) }, tF: { value: await load(gl, 'fuoco') } };
  scene.add(dome(uni, /* glsl */`uniform sampler2D tH,tF;
    vec4 ly(vec2 p){ float r=length(p); if(r<2.40||r>8.6) return vec4(0.); float an=atan(p.y,p.x)/6.2831853,om=2.3*pow(r,-1.5),e=smoothstep(2.42,3.2,r)*smoothstep(8.6,4.9,r); float f1=fract(uTime*.045),f2=fract(uTime*.045+.5); vec3 A=texture2D(tF,vec2(an+f1*om*3.6,(r-2.4)*.155)).rgb,B=texture2D(tF,vec2(an+f2*om*3.6+.37,(r-2.4)*.155)).rgb,T=mix(A,B,abs(f1*2.-1.)); vec3 F=texture2D(tF,vec2(an*3.+uTime*om*.10,r*.42)).rgb;
      float d=clamp(T.r*1.35+T.g*.55+(F.r-.45)*.55-.30,0.,1.8)*e; float bm=pow(1.+.56*p.x/r*inversesqrt(max(1.,r*.42)),3.2),tm=pow(3./r,.95)*pow(bm,.42); vec3 k=mix(vec3(.38,.030,.010),vec3(1.,.26,.04),smoothstep(.18,.62,tm)); k=mix(k,vec3(1.,.66,.28),smoothstep(.55,1.0,tm)); k=mix(k,vec3(1.,.95,.88),smoothstep(.95,1.5,tm)); k=mix(k,vec3(.78,.90,1.25),smoothstep(1.45,2.2,tm));
      vec2 hp=vec2(cos(BT*.785),sin(BT*.785))*3.7; float hot=exp(-dot(p-hp,p-hp)*3.5)*(.6+2.6*uBeat*(.6+.6*uMode)); float al=clamp(d*1.6,0.,1.); return vec4(k*(d*(.30+.92*bm)*(1.+.30*uKick)+hot*d*1.4),al*.97); }`, /* glsl */`
    float e=smoothstep(0.,1.,uProg); vec2 ce=vec2((.10-.16*e)*wd,.47); float sz=.92+.20*e+.02*uBeat; vec2 q=p-ce; float rr=length(q),rE=.40*sz; vec2 ln=q*(1.-rE*rE/max(rr*rr,.002));                            // the light of what is behind goes around
    vec2 z=ln*rot(.3)*.85+vec2(uProg*.04,0.); vec3 g=gas(z*.45+vec2(.52,.60),vec2(.03,uProg*.04)); c=g*.55+g*g*.8; c+=stars(z)*1.1; c+=comet(p,(uMode>.6?8.:16.),9.,wd);
    vec2 sP=vec2(-.44*wd,.40); float sa=atan(sP.y,sP.x),ph=mod(atan(q.y,q.x)-sa+12.566,6.2831853),r0=length(sP),rs=r0*exp(-ph*.20)*(1.+.03*sin(ph*3.)); float dd=(rr-rs)/(.010+.030*ph*.35+.012); float thr=texture2D(tZ,vec2(ph*.7-uTime*.03,rr*2.6)).b; c+=mix(vec3(.45,.68,1.),vec3(1.,.55,.30),smoothstep(.6,3.6,ph))*exp(-dd*dd)*smoothstep(4.6,2.2,ph)*smoothstep(.0,.05,ph)*pow(thr,2.)*1.5;
    float s2=dot(q-sP,q-sP); c+=vec3(.50,.72,1.)*(.00050/(s2+.00006))*(1.+.4*uBeat)+vec3(1.)*6.*smoothstep(.00040,.00022,s2);                                                                                    // a blue sun being drunk
    vec2 w=rot(.17)*q/sz; float b=length(w)*9.; 
    vec2 jw=vec2(w.x,w.y); float jy=jw.y-.16; if(jy>0.){ float jr=.012+.075*jy,jn=texture2D(tZ,vec2(jw.x/jr*.10,jy*.8-uTime*.35)).r; float pl=.45+1.1*pow(.5+.5*cos(6.2831853*(jy*1.6-BT*.5)),5.)*(.6+.8*uMode); c+=mix(vec3(.45,.62,1.5),vec3(.62,.30,1.2),smoothstep(0.,.6,jy))*exp(-sq(jw.x/jr))*exp(-jy*2.3)*(.5+1.2*jn)*pl*.62; }
    vec4 h=texture2D(tH,clamp(w*.5+.5,0.,1.)); float in1=step(max(abs(w.x),abs(w.y)),.995),cap=1.-smoothstep(2.52,2.62,b); c*=1.-cap; vec4 H=ly(h.zw)*in1; c=c*(1.-H.a*.7)+H.rgb*.8; vec4 F=ly(h.xy)*in1; c=c*(1.-F.a)+F.rgb; c+=vec3(1.,.80,.55)*exp(-sq((b-2.66)*8.))*1.5*(1.+.5*uBeat); c+=vec3(1.,.32,.08)*(.050*exp(-abs(b-3.)*.5))*(1.-cap)*(1.+.6*uKick);`));
  scene.add(hush(0.60)); await finish(scene, gl, { a: '#ff9a4a', b: '#7f97ff', side: 0, stone: '#6a5a52', rocks: 1 });
} };

// ---- 4. a whole spiral, seen from three quarters
export const galassia = { look: { ...G, sun: [-0.4, 0.6, -0.4], a: '#ffc58f', b: '#6f9dff' }, async build(scene, gl) {
  const uni = { ...await start(scene, gl, 'neb_galassia'), tG: { value: await load(gl, 'galassia', { u: 'Edge', v: 'Edge' }) }, uC: { value: new THREE.Vector3() }, uX: { value: new THREE.Vector3() }, uY: { value: new THREE.Vector3() }, uQ: { value: new THREE.Vector3() } };
  scene.add(dome(uni, /* glsl */`uniform sampler2D tG; uniform vec3 uC,uX,uY,uQ; vec3 gx(vec2 s,float l){ if(max(abs(s.x),abs(s.y))>.998) return vec3(0.); vec3 k=l>0.?texture2D(tG,s*.5+.5,l).rgb:texture2D(tG,s*.5+.5,-.4).rgb; return k*k; }`, /* glsl */`
    vec2 z=p*rot(.2)*.85+vec2(uProg*.05,-uProg*.02); vec3 g=gas(z*.42+vec2(.60,.66),vec2(-.03+uProg*.05,.03)); c=g*.035+g*g*.09; c+=stars(z)*.9; c+=comet(p,(uMode>.6?8.:16.),2.,wd);
    float dn=dot(r,uY),hC=dot(uC,uY); mat2 tr=rot(-uTime*.012-uProg*.30); vec3 sum=vec3(0.);
    for(int i=0;i<3;i++){ float o=(float(i)-1.)*.020,t=(hC+o)/dn; if(t<=0.) continue; vec3 X=r*t-uC-uY*o; vec2 s=tr*vec2(dot(X,uX),dot(X,uQ)); float rs=length(s); sum+=i==1?gx(s,0.)*.80:gx(s,2.6)*.22;
      if(i==1){ float ar=pow(.5+.5*cos(atan(s.y,s.x)*2.-log(rs+.01)*5.4+BT*1.5708),6.); sum*=1.+(.22+.75*uMode)*ar*smoothstep(.06,.3,rs)*(.35+.9*uKick); }                                             // the arms light up one after the other, in time
      float sc=46.+float(i)*21.; vec2 a=s*sc,ii=floor(a),f=fract(a)-.5; float hh=h2(ii+float(i)*9.); vec2 oo=(vec2(h1(hh*91.),h1(hh*37.))-.5)*.7; float px=max(length(dFdx(a)),length(dFdy(a)))+1e-4,ds=length(f-oo),e=h1(hh*53.); if(px<.5) sum+=mix(vec3(.60,.78,1.),vec3(1.,.80,.62),e)*step(.55,hh)*exp(-sq(ds/(px*(.45+.6*pow(e,5.)))))*(.10+1.8*pow(e,9.))*smoothstep(.95,.5,rs)*smoothstep(.5,.2,px); }
    c=c*(1.-clamp(dot(sum,vec3(.6)),0.,.9))+sum*1.25+sum*sum*.55;
    vec3 v=r*dot(uC,r)-uC; float d2=dot(v,v)+sq(dot(v,uY))*2.2; c+=vec3(1.,.72,.42)*(.0026/(d2+.0036))*.42*(1.+.45*uBeat)+vec3(1.,.92,.80)*exp(-d2*900.)*1.7; c+=vec3(1.,.60,.36)*exp(-sqrt(d2)*8.)*.10;
    { vec3 C2=normalize(vec3((-.36+.05*uProg)*wd,.95,-1.3))*7.,Y2=normalize(vec3(-.55,.30,.78)),X2=normalize(cross(Y2,vec3(0.,0.,1.))),Q2=cross(X2,Y2); float t=dot(C2,Y2)/dot(r,Y2); vec3 X=r*t-C2; vec2 s=rot(1.1)*vec2(dot(X,X2),dot(X,Q2)); vec3 k=gx(s,1.5); c+=k*vec3(.75,.9,1.25)*.9; }                      // its little sister, far away
    for(int i=0;i<3;i++){ float id=floor(BT*.5+float(i)*.5)*3.+float(i),f=fract(BT*.5+float(i)*.5)*2.; float a=h1(id*1.3)*6.283,rs=.20+.48*h1(id*2.7); vec3 T=uC+uX*cos(a)*rs+uQ*sin(a)*rs; if(T.z>-.15) continue; vec2 tp=T.xy/-T.z*1.3,q=p-tp; float I=exp(-2.3*f)*smoothstep(0.,.06,f)*(.5+.7*uMode)*smoothstep(.04,.16,length(vec2(tp.x,min(tp.y,0.)*.3+max(tp.y,0.)))); c+=mix(vec3(.70,.82,1.),vec3(1.,.70,.90),h1(id*4.4))*I*(.00030/(dot(q,q)+.00005)+exp(-abs(q.x)*700.)*exp(-abs(q.y)*26.)*2.4+exp(-abs(q.y)*700.)*exp(-abs(q.x)*26.)*2.4); }`,
  (m) => { const pr = U.uProg.value, e = pr * pr * (3 - 2 * pr), R = U.uRes.value, mn = Math.min(R.x, R.y), k = Math.max(0.5, Math.min(1, (1 - U.uHor.value.y) * R.y / mn / 0.78)), w = Math.max(1, R.x / mn * 0.9) / k;
    const la = R.x > R.y * 1.2, v = new THREE.Vector3(la ? (0.30 - 0.04 * e) * w : (0.03 - 0.03 * e) * w, la ? 0.10 : 0.50 - 0.03 * e, -1.3).normalize(), up = new THREE.Vector3(0, 1, 0).addScaledVector(v, -v.y).normalize(), ri = new THREE.Vector3().crossVectors(v, up), inc = 1.03 - 0.10 * e, ro = 0.50 - 0.06 * e;   // tilted towards us, and a little on its side
    const y = v.clone().multiplyScalar(-Math.cos(inc)).addScaledVector(up, Math.sin(inc) * Math.cos(ro)).addScaledVector(ri, Math.sin(inc) * Math.sin(ro)).normalize(); m.uY.value.copy(y); m.uX.value.set(0, 0, 1).cross(y).normalize(); m.uQ.value.crossVectors(m.uX.value, y); m.uC.value.copy(v).multiplyScalar(1.62 - 0.32 * e); }));
  scene.add(hush(0.72)); await finish(scene, gl, { a: '#ffc58f', b: '#6f9dff', side: -1, stone: '#6b6880', rocks: 0.9 });
} };
export { col, V2 };
