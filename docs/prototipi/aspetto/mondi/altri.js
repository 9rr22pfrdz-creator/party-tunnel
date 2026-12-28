// More places: over the Moon, over a world that does not exist, close to a star, inside a nebula. Same rules as viaggio.js.
import { THREE, U } from '../kit.js';
import { planet, hush, globe } from './spazio.js';
import { load, start, dome, finish, G } from './viaggio.js';

/** Ground of a small world flown over: q the ray seen from up there, P where it lands, g the place on the ground (it runs towards us), far 0..1. */
const GROUND = (D, pit, run) => /* glsl */`
    float pit=${pit.toFixed(4)},cp=cos(pit),sp=sin(pit); vec3 q=vec3(r.x,r.y*cp+r.z*sp,r.z*cp-r.y*sp); const float D=${D.toFixed(4)}; float B=D*q.y,h=B<0.?B*B-(D*D-1.):-1.,el=asin(clamp(q.y,-1.,1.))+acos(1./D),u=atan(q.x,-q.z),fly=uProg*${run.toFixed(2)}+uFly*.00006;
    float t=h>0.?-B-sqrt(h):0.; vec3 P=vec3(0.,D,0.)+q*t; vec2 g=vec2(atan(P.x,P.y),atan(-P.z,P.y)+fly); float fa=h>0.?clamp(t/sqrt(D*D-1.),0.,1.):1.;`;
/** Hills on the edge of the world: how high at u; they slide as we go. */
const HILLS = 'float hill(float u,float s,float k,float o){ float x=u*s+o; return (textureLod(tZ,vec2(x,o*3.1+.13),3.).r*.78+textureLod(tZ,vec2(x*3.1,o*1.7+.4),2.).r*.17+textureLod(tZ,vec2(x*9.,o+.7),1.).g*.05)*k; }';
const ease = () => { const k = U.uProg.value; return k * k * (3 - 2 * k); };
const wide = () => { const R = U.uRes.value, mn = Math.min(R.x, R.y); return Math.max(1, R.x / mn * 0.9) / Math.max(0.5, Math.min(1, (1 - U.uHor.value.y) * R.y / mn / 0.78)); };

// ---- low over the Moon, while the Earth rises
export const luna = { look: { ...G, sun: [-0.8, 0.4, 0.3], a: '#ffe3bd', b: '#6fb2ff' }, async build(scene, gl) {
  const uni = await start(scene, gl, 'neb_terra'), [skin, more] = await globe(gl);
  scene.add(dome(uni, '', /* glsl */`
    if(p.y>-.05){ vec2 z=p*rot(.9)*.85+vec2(uProg*.03,-uProg*.05); vec3 mw=gas(z*.44+vec2(.35,.40),vec2(uProg*.04,-.03)); c=mw*mw*.42+mw*.05; c+=stars(z); c+=comet(p,(uMode>.6?8.:16.),6.,wd); c+=vec3(.16,.34,.85)*exp(-length(p-vec2(.08,.42))*3.4)*.16; }`, null, { run: false }));
  const E = planet({ skin, more, pos: [0.12, 0.30], move: [0.04, 0.45], r: 0.262, land: [0.32, 0.30], L: [-0.80, 0.30, 0.42], air: [0.26, 0.55, 1.2], airK: 22, spin: 0.0016, start: 0.055, tilt: 0.36, lat: 0.30,
    extra: `vec4 x=texture2D(tX,vec2(u+uTime*.0006,v)); float water=1.-smoothstep(.02,.2,t.a); vec3 Hh=normalize(L+vec3(0.,0.,1.)); c*=1.25; c+=vec3(1.,.90,.72)*pow(max(0.,dot(normalize(vec3(q,sqrt(max(0.,1.-r*r)))),Hh)),42.)*water*.75*day;
      vec4 xs=texture2D(tX,vec2(u+uTime*.0006+.0022,v-.0012)); c*=1.-.45*xs.r*(1.-x.r); float cd=smoothstep(-.08,.45,d); vec3 cc=mix(vec3(1.,.50,.26),vec3(1.),smoothstep(-.02,.35,d)); c=mix(c,cc*cd*(1.02+.35*(x.b-xs.b)),x.r*.94);
      float ng=1.-smoothstep(-.20,.05,d),li=texture2D(tX,vec2(u,v)).g; c+=(vec3(1.,.60,.24)*pow(li,1.2)*1.5+vec3(1.,.9,.7)*pow(li,3.)*1.6)*ng*(1.-x.r*.7)*(.8+.5*uBeat); vec2 bg=vec2(u,v)*vec2(60.,30.),bi=floor(bg); float bh=fract(sin(dot(bi+uCount*3.7,vec2(12.9,78.2)))*43758.5); c+=vec3(.6,.75,1.)*step(.965,bh)*x.r*ng*uBeat*1.6; aD+=vec3(.06,.16,.42)*.35;` });
  scene.add(E);
  uni.tS = { value: await load(gl, 'suolo_luna', { v: 'Repeat' }) };
  scene.add(dome(uni, `uniform sampler2D tS; ${HILLS}`, /* glsl */`${GROUND(1.020, 0.262, 0.30)}
    float m1=hill(u,.80,.300,.20+fly*.16)-.128,m2=hill(u,1.35,.220,.63+fly*.30)-.100; vec3 L=normalize(vec3(-.86,.20,.30)); al=0.;
    if(h>0.){ al=1.; vec2 a=g*vec2(3.1,3.1); vec4 s1=texture2D(tS,a),s2=texture2D(tS,a*4.7+.3),s3=texture2D(tS,a*17.+.7); float nr=1.-smoothstep(.06,.42,fa); vec2 sl=(s1.rg-.5)*2.4*(1.-.45*fa)+(s2.rg-.5)*1.5*(.10+.90*nr)+(s3.rg-.5)*1.1*nr; vec3 N=normalize(vec3(-sl.x,1.,sl.y));
      float d=dot(N,L),li=smoothstep(.0,.62,d); vec3 A=mix(vec3(.50,.46,.43),vec3(.80,.76,.70),s1.b*.7+s2.b*.3); c=A*mix(li*li,.30,.35*fa)*.80*vec3(1.05,.98,.88); c+=A*vec3(.05,.10,.22)*(.25+.75*max(0.,dot(N,normalize(vec3(.1,.5,-.8)))))*.55; c*=mix(1.,.30,smoothstep(.02,-.75,p.y));                      // the sun low from the left, and the blue light of the Earth
      float ea=pow(max(0.,1.-abs(u-.08)*2.2),2.)*smoothstep(.35,1.,fa); c+=vec3(.10,.22,.55)*ea*.10; }
    for(int k=0;k<2;k++){ float m=k==0?m1:m2; if(el<m&&h<=0.||el<m&&el>0.){ float e2=.012,m0=k==0?hill(u+e2,.80,.300,.20+fly*.16)-.128:hill(u+e2,1.35,.220,.63+fly*.30)-.100,sl=(m0-m)/e2; vec4 tx=texture2D(tZ,vec2(u*1.6,el*4.)),t2=texture2D(tZ,vec2(u*6.,el*13.)); float li=smoothstep(-.10,.85,sl*1.5+(tx.r-.5)*1.7+(t2.g-.5)*.8+.30); float dp=smoothstep(0.,.05,m-el); c=mix(vec3(.62,.58,.53)*(k==0?.62:.95)*li*li,vec3(.05,.08,.15)*.5,dp*.35); c*=.35+.65*smoothstep(-.02,.03,el); al=1.; } }
    for(int i=0;i<3;i++){ float bb=BT*.5+float(i)*.333,id=floor(bb)*3.+float(i),f=fract(bb)*2.; float s=h1(id*3.3)<.5?-1.:1.; vec2 S=vec2(s*(.16+.42*h1(id*1.7)*wd),.018-.14*h1(id*5.1)); float sz=.5+1.2*(.018-S.y)/.14; vec2 e=p-S; e.y*=2.6; float l=length(e)/sz;      // small stones fall on the Moon, in time
      c+=(vec3(1.,.86,.62)*(exp(-l*l*2600.)*7.+exp(-l*22.)*.30)*exp(-6.*f)+mix(vec3(.6,.7,.9),uA,.5)*exp(-sq((l-.02-.16*(1.-exp(-3.*f)))*70./(1.+f*2.)))*exp(-3.6*f)*.38*step(-.012,p.y*0.+.012))*(.35+.8*uMode)*al; }`, null, { over: true }));
  scene.add(hush(0.70)); await finish(scene, gl, { a: '#ffe0b8', b: '#74b4ff', side: 1, stone: '#8d8a86', rocks: 0.5 });
} };

// ---- a world that does not exist: rivers of light, sharp mountains, a giant behind them
export const alieno = { look: { ...G, sun: [0.5, 0.45, -0.6], a: '#ff6fd0', b: '#8f7bff' }, async build(scene, gl) {
  const uni = await start(scene, gl, 'neb_anelli'), giant = await load(gl, 'gigante', { v: 'Edge' }), stone = await load(gl, 'luna', { v: 'Edge' });
  scene.add(dome(uni, '', /* glsl */`
    if(p.y>-.05){ vec2 z=p*rot(-.5)*.85+vec2(uProg*.04,-uProg*.02); vec3 g=gas(z*.42+vec2(.55,.36),vec2(.04,-.03)).brg; float hh=max(p.y,0.); c=g*.05+g*g*.30; c+=stars(z)*(.35+.65*smoothstep(.05,.5,hh)); c+=comet(p,(uMode>.6?8.:16.),3.,wd);
    c+=mix(vec3(.95,.20,.55),vec3(.20,.07,.42),smoothstep(0.,.34,hh))*exp(-hh*4.6)*.62; float an=texture2D(tZ,vec2(p.x*.32+uTime*.006,.31)).r,an2=texture2D(tZ,vec2(p.x*.8-uTime*.010,.72)).g,ry=texture2D(tZ,vec2(p.x*4.5+an*2.,.5+hh*.12+uTime*.012)).r,ce=.30+.34*an+.10*p.x; float cu=smoothstep(-.02,.03,hh-ce)*exp(-max(0.,hh-ce)*7.)*smoothstep(.34,.62,an2); c+=mix(vec3(.30,1.,.35),vec3(.10,.55,1.),smoothstep(0.,.26,hh-ce))*cu*(.20+1.1*ry*ry)*(.55+1.3*uMid+.5*uBeat*uMode); }      // green curtains in the sky`, null, { run: false }));
  const L = [0.62, 0.40, 0.10];
  scene.add(planet({ skin: giant, pos: [-0.24, 0.42], move: [-0.17, 0.50], r: 0.30, land: [-0.33, 0.34], L: [0.80, 0.42, -0.05], air: [0.95, 0.42, 0.95], airK: 12, spin: 0.002, tilt: -0.42, order: -90, ring: { in: 1.38, out: 2.15, tilt: 0.30, roll: 0.42, c1: '#6a3f9c', c2: '#ffc2e6' },
    extra: 'float lm=dot(t.rgb,vec3(.35,.45,.2)); vec3 k=mix(mix(vec3(.05,.03,.22),vec3(.36,.10,.55),smoothstep(.08,.40,lm)),vec3(1.,.62,.72),smoothstep(.40,.92,lm)); c=k*day*1.15*(c.g/max(.001,t.g*day*1.2));' }));
  scene.add(planet({ skin: stone, pos: [0.34, 0.66], move: [0.30, 0.71], r: 0.055, land: [0.36, 0.30], L, spin: 0.002, bump: 0.05, start: 0.4, air: [0.25, 0.5, 0.5], airK: 40, extra: 'c*=vec3(.75,1.05,1.05);' }));
  uni.tS = { value: await load(gl, 'suolo_alieno', { v: 'Repeat' }) };
  scene.add(dome(uni, `uniform sampler2D tS; ${HILLS} float peak(float u,float s,float k,float o){ float x=u*s+o,a=textureLod(tZ,vec2(x,o*3.1+.13),0.).b,b=textureLod(tZ,vec2(x*3.3,o*1.7+.4),0.).b; return (pow(a,2.2)*1.25+pow(b,2.)*.35)*k; }`, /* glsl */`${GROUND(1.013, 0.205, 0.26)}
    vec3 L=normalize(vec3(.55,.30,-.55)),fog=mix(vec3(.50,.10,.42),vec3(.95,.28,.50),smoothstep(-.6,.5,u+.1))*.42; al=0.; float wv=.55+.9*pow(.5+.5*cos(6.2831853*(g.y*7.-fly*7.+BT*.5)),4.)*mix(.6,1.5,uMode)+.35*uKick;                  // the light in the rivers runs away from us, in time
    if(el>-.01&&el<.30) for(int k=0;k<3;k++){ float f=float(k),m=peak(u,.34+.26*f,.250-.052*f,.17+f*.41+fly*(.05+.07*f))-.030; if(el<m){ float e2=.004,m0=peak(u+e2,.34+.26*f,.250-.052*f,.17+f*.41+fly*(.05+.07*f))-.030,sl=(m0-m)/e2,tx=texture2D(tZ,vec2(u*6.,el*5.+f*.3)).b; float li=smoothstep(.1,1.3,-sl*.8+(tx-.5)*1.8); c=mix(vec3(.055,.030,.10),vec3(1.,.42,.55),li*li*.50)*(.55+.25*f); c+=vec3(1.,.45,.75)*exp(-(m-el)*190.)*.30; c=mix(c,fog,(.66-.20*f)*exp(-max(el,0.)*(13.+7.*f))+.12*(2.-f)); al=1.; } }
    if(h>0.&&el<.002){ al=1.; vec2 a=g*3.4; vec4 s1=texture2D(tS,a),s2=texture2D(tS,a*4.3+.3); float nr=1.-smoothstep(.10,.6,fa); vec2 sl=(s1.rg-.5)*2.4+(s2.rg-.5)*1.7*(.3+.7*nr); vec3 N=normalize(vec3(-sl.x,1.,sl.y)); float d=max(0.,dot(N,L)),li=smoothstep(.12,.95,d);
      c=mix(vec3(.020,.014,.045),vec3(.36,.13,.32),li*li); float gb=textureLod(tS,a,4.).b,gw=s1.b*s1.b+.20*s2.b*s2.b*nr; c+=mix(vec3(1.,.10,.50),vec3(1.,.80,.62),smoothstep(.35,1.,s1.b))*gw*wv*1.9+vec3(.95,.12,.60)*gb*gb*wv*.75; c*=mix(1.,.38,smoothstep(.0,-.75,p.y)); c=mix(c,fog,pow(fa,5.)*.85); }`, null, { over: true }));
  scene.add(hush(0.72)); await finish(scene, gl, { a: '#ff86d6', b: '#a08dff', side: 1, stone: '#5b4a72', rocks: 0.6 });
} };

// ---- a world too close to its star, blown away by it
export const stella = { look: { ...G, sun: [-0.35, 0.75, -0.55], a: '#a9d0ff', b: '#ff7fb0' }, async build(scene, gl) {
  const uni = { ...await start(scene, gl, 'neb_buco'), uC: { value: new THREE.Vector3() }, uW: { value: new THREE.Vector2() } }, stone = await load(gl, 'luna', { v: 'Edge' });
  scene.add(dome(uni, 'uniform vec3 uC; uniform vec2 uW; float gr(vec2 s){ return texture2D(tZ,s).b; }', /* glsl */`
    vec2 z=p*rot(.3)*.85+vec2(uProg*.03,0.); vec3 g=gas(z*.45+vec2(.30,.60),vec2(.03,.02)).bgr; c=g*.05+g*g*.20; c+=stars(z)*.8; vec2 e=p-uC.xy; float R=uC.z,l=length(e),a=atan(e.x,-e.y),k=l/R; vec2 dn=e/l;
    if(k<1.){ float zz=sqrt(1.-k*k); vec2 s=e/R/(.42+.58*zz)*.62+vec2(uTime*.0035,0.); vec2 w=(vec2(gr(s*1.3+uTime*.004),gr(s*1.3+.4-uTime*.003))-.5)*.10; float n1=gr(s*2.1+w),n2=gr(s*6.3+w*2.4+uTime*.006),n3=texture2D(tZ,s*15.+w*4.).r,sp=smoothstep(.60,.76,texture2D(tZ,s*.62+w+.21).r);
      float T=.20+.42*n1*n1+.55*n2*n1+.26*(n3-.5)+.25*pow(1.-zz,2.5); T*=1.+.20*uKick; T*=1.-.75*sp; T+=.30*sp*pow(n2,3.); c=mix(vec3(.010,.045,.26),vec3(.05,.34,1.),smoothstep(.10,.42,T)); c=mix(c,vec3(.62,.90,1.),smoothstep(.38,.72,T)); c=mix(c,vec3(1.15),smoothstep(.78,1.15,T)); c*=.80; c+=vec3(.35,.75,1.5)*pow(1.-zz,5.)*.9; }
    else { float n=texture2D(tZ,vec2(a*.55,.2+uTime*.002)).r,st=texture2D(tZ,vec2(a*1.9+n*.3,k*.10-uTime*.012)).r,s2=texture2D(tZ,vec2(a*6.+n,k*.22-uTime*.03)).g; float q=k-1.; c+=vec3(.22,.55,1.35)*(exp(-q*26.)*1.3+exp(-q*(4.2-2.4*n))*(.18+1.3*pow(st,2.4)+.45*pow(s2,3.))*(.62+.42*uKick)); }
    for(int i=0;i<5;i++){ float f=float(i),sd=floor(BT/16.+f*.2)*5.+f,ph=fract(BT/16.+f*.2),aa=-.95+f*.47+.22*(h1(sd*1.9)-.5),sz=(.055+.11*h1(sd*3.7))*(.55+.75*smoothstep(0.,.5,ph)),op=smoothstep(0.,.12,ph)*smoothstep(1.,.72,ph); vec2 F=uC.xy+vec2(sin(aa),-cos(aa))*R,nn=vec2(sin(aa),-cos(aa)),tt=vec2(nn.y,-nn.x),d=p-F; if(dot(d,d)>sz*sz*6.5) continue; vec2 lo=vec2(dot(d,tt),dot(d,nn)); lo.y=lo.y/(1.15+.5*h1(sd)); float rr=length(lo-vec2(0.,sz*.28)); if(k<.995) op*=.35;
      float wb=texture2D(tZ,lo*3.4+vec2(f*.3,uTime*.02)).b-.5,wd2=.0050+.016*texture2D(tZ,lo*6.+uTime*.015).r; float ar=exp(-sq((rr-sz*(1.+wb*.17))/wd2))+.30*exp(-sq((rr-sz*(.74+wb*.5))/(wd2*1.6)))+.10*exp(-abs(rr-sz)*34.); c+=mix(vec3(1.,.13,.42),vec3(1.,.72,.78),clamp(ar*.8,0.,1.))*ar*op*(1.1+1.1*uKick+.7*uBeat*uMode); }                                        // arches of fire that rise and break
    { vec2 T0=uW,D=normalize(T0-uC.xy); vec2 d=p-T0; float al1=dot(d,D),pe=dot(d,vec2(-D.y,D.x)); if(al1>-.12){ float x=max(0.,al1),w=.080+x*.34; pe+=(texture2D(tZ,vec2(x*.8-uTime*.05,.3)).r-.5)*.24*x; float n=texture2D(tZ,vec2(pe/w*.22+.3,x*.75-uTime*.11)).b,n2=texture2D(tZ,vec2(pe/w*.7,x*1.9-uTime*.22)).r; c+=mix(vec3(.55,.85,1.3),vec3(1.,.28,.55),smoothstep(0.,.42,x))*exp(-sq(pe/w)*1.6)*exp(-x*3.0)*smoothstep(-.12,.03,al1)*(.12+1.6*n*n*(.4+n2))*(.75+.5*uKick); } }                                        // the air of the world, torn away`,
  (m) => { const e = ease(), w = wide(), R = U.uRes.value; if (R.x > R.y * 1.2) { m.uC.value.set(1.25, 0.60, 0.56); m.uW.value.set(0.62, 0.22 + 0.06 * e); return; } m.uC.value.set((-0.26 + 0.10 * e) * Math.min(w, 1.7), 1.06 - 0.06 * e, 0.62 + 0.05 * e); m.uW.value.set(0.17 - 0.05 * e, 0.265 + 0.055 * e); }));
  scene.add(planet({ skin: stone, pos: [0.17, 0.265], move: [0.12, 0.32], r: 0.074, land: [0.159, 0.22], L: [-0.42, 0.78, -0.40], spin: 0.003, bump: 0.05, start: 0.3, air: [0.55, 0.85, 1.4], airK: 17, extra: 'c*=vec3(1.5,1.6,1.9); c+=vec3(1.,.30,.10)*pow(t.r,3.)*(1.-day)*.35;' }));
  scene.add(hush(0.66)); await finish(scene, gl, { a: '#a9d0ff', b: '#ff86b4', side: -1, stone: '#5d6a80', rocks: 0.9 });
} };

// ---- inside a nebula, below pillars of dust where stars are born
export const nebulosa = { look: { ...G, sun: [0.25, 0.8, -0.3], a: '#ffc081', b: '#5fb0ff' }, async build(scene, gl) {
  const uni = { ...await start(scene, gl, 'neb_anelli'), tP: { value: await load(gl, 'pilastri', { u: 'Mirror' }) } };
  scene.add(dome(uni, 'uniform sampler2D tP; vec3 pl_(vec2 s){ return textureLod(tP,s,2.2).rgb; } vec3 pl(vec2 s,float l){ vec3 k=textureLod(tP,s,l).rgb; return k*k; }', /* glsl */`
    float e=smoothstep(0.,1.,uProg),zm=.80-.10*e; vec2 dr=vec2(.030*sin(uTime*.05)+.05*(e-.5),0.); float dv=max(1.,wd*.62)*mix(1.,1.42,step(1.2,uRes.x/uRes.y)),v0=mix(.295+.05*e,.58,step(1.2,uRes.x/uRes.y)); vec2 s=p*zm/dv+vec2(.50,v0); vec3 b=pl(s,4.5); float lm=dot(b,vec3(.4,.4,.2)),near=smoothstep(.22,.02,lm)*smoothstep(.02,.35,b.r/(b.b+.02)+.12); s+=dr*(near-.35)*.55; s+=(texture2D(tZ,s*2.+uTime*.004).rg-.5)*.0035*(1.-near);
    c=texture2D(tP,s).rgb; c+=(c-pl_(s))*.9; c=max(c,0.); c=c*c; float l=dot(c,vec3(.33)); c*=.72+1.1*smoothstep(.03,.5,l);
    vec2 Sp=(vec2(.50+.5*.2267*1.0,.5+.5*.975)-vec2(.50,v0))/zm*dv; vec2 to=(Sp-p); vec3 ra=vec3(0.); vec2 ds=to*zm/dv/9.; vec2 q=s; float w=1.; for(int i=0;i<8;i++){ q+=ds*(.7+.3*grain_(gl_FragCoord.xy)); vec3 k=pl(q,3.); ra+=k*smoothstep(.10,.45,k.b)*w; w*=.86; } c+=ra*vec3(.45,.62,1.)*(.040+.075*uKick+.05*uBeat*uMode);      // light that comes down between the pillars and breathes with the bass
    c+=stars(p*rot(.2)*.85+dr)*(1.-smoothstep(.02,.22,l*(1.-near)))*(1.-near)*.9;
    for(int i=0;i<11;i++){ float f=float(i)+3.,a=h1(f*7.1)*6.283,rr=.32*pow(h1(f*3.7),.7); vec2 S1=Sp+vec2(cos(a),sin(a)*.75)*rr*vec2(1.2,1.)-vec2(.02,.12),d=p-S1; float m=.25+1.4*pow(h1(f*9.7),3.),tw=1.+.8*exp(-3.5*fract(BT+h1(f)*.5))*step(.5,h1(f+floor(BT)*.37))*(.4+uMode); float r2=dot(d,d); c+=mix(vec3(.62,.80,1.),vec3(1.,.90,.80),h1(f*5.3))*m*tw*(.000050/(r2+.000012)+exp(-abs(d.x)*900.)*exp(-abs(d.y)*24.)*.9+exp(-abs(d.y)*900.)*exp(-abs(d.x)*24.)*.9); }                 // the young stars, with their crosses
    c+=comet(p,(uMode>.6?8.:16.),5.,wd); c*=mix(1.,.45,smoothstep(.02,-.55,p.y));`.replace('grain_(gl_FragCoord.xy)', 'h2(gl_FragCoord.xy*.37)')));
  scene.add(hush(0.70)); await finish(scene, gl, { a: '#ffc48c', b: '#6db6ff', side: 1, stone: '#6d5a58', rocks: 0.8 });
} };
