// Space: four trips. Always dark where the notes come from; what lights the scene is a planet, a disc of fire, a galaxy.
// The heavy pictures (skins of the planets, nebulas, the bent light of the black hole) are painted once and then only moved.
import { THREE, U, Solid, stream, sky, ground, rng, glsl, rgb } from '../kit.js';

const NOISE = /* glsl */`precision highp float;
float hs(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<9;i++){if(i>=o)break;s+=a*n3(p);p=p*2.03+vec3(17.1,3.7,9.2);a*=.5;}return s;}
float rd(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<9;i++){if(i>=o)break;s+=a*(1.-abs(n3(p)*2.-1.));p=p*2.07+vec3(5.3,11.7,2.1);a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
`;
/** Smaller pictures for slow machines. */
export const BAKE = { k: 1 };
const cam = new THREE.Camera(), quad = new THREE.PlaneGeometry(2, 2);
/** Paints a picture once. frag writes o (rgba) from uv; ball: P is the point of the sphere under uv (a skin to wrap). */
export function paint(gl, w, h, frag, { ball = false, float = false, uni = {}, near = false } = {}) {
  if (!float) { w = Math.round(w * BAKE.k); h = Math.round(h * BAKE.k); }
  const t = new THREE.WebGLRenderTarget(w, h, { type: float ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: !float, minFilter: float ? (near ? THREE.NearestFilter : THREE.LinearFilter) : THREE.LinearMipmapLinearFilter, magFilter: near ? THREE.NearestFilter : THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: ball ? THREE.ClampToEdgeWrapping : THREE.MirroredRepeatWrapping, anisotropy: float ? 1 : 8 });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: uni, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `${NOISE}varying vec2 vU;${Object.keys(uni).map((k) => `uniform sampler2D ${k};`).join('')}void main(){vec2 uv=vU;vec4 o=vec4(0.,0.,0.,1.);${ball ? 'float lo=uv.x*6.28318,la=(uv.y-.5)*3.14159;vec3 P=vec3(sin(lo)*cos(la),sin(la),cos(lo)*cos(la));' : ''}${frag}gl_FragColor=o;}` });
  const s = new THREE.Scene(); s.add(new THREE.Mesh(quad, m)); s.children[0].frustumCulled = false;
  gl.setRenderTarget(t); gl.render(s, cam); gl.setRenderTarget(null); m.dispose(); t.texture.userData = { rt: t }; return t.texture;
}
export const V2 = (x, y) => new THREE.Vector2(x, y), V3 = (a) => new THREE.Vector3(...a);
/** A square on the sky, uSize wide each way from uPos (in widths of the short side, from the point the notes come from). */
export function plate(frag, uni, order, head = '') {
  const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, uOff: { value: V2(0, 0) }, ...uni },
    vertexShader: 'uniform vec2 uCam;uniform vec2 uRes,uHor,uPos,uOff;uniform float uSize;varying vec2 vQ;varying vec2 vP;void main(){vQ=position.xy*uSize;float s=min(uRes.x,uRes.y),w=max(1.,uRes.x/s*.9);float k=clamp((1.-uHor.y)*uRes.y/s/.78,.5,1.);vP=uPos*vec2(w,k)+(uOff+vQ)*k;float cR=cos(uCam.y),sR=sin(uCam.y);vec2 z=mat2(cR,sR,-sR,cR)*vP*uCam.x;gl_Position=vec4((z*s/uRes+uHor)*2.-1.,1.,1.);}',
    fragmentShader: `precision highp float;uniform float uTime,uBeat,uBar,uCount,uKick,uMid,uProg,uFly,uGo,uWarp,uFlash,uShock,uMode;uniform vec3 uA,uB;varying vec2 vQ,vP;float hx(float n){return fract(sin(n*127.1)*43758.5453);}mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}${head}void main(){vec3 c=vec3(0.);float a=0.;${frag} gl_FragColor=vec4(c,a);}` }));
  m.frustumCulled = false; m.renderOrder = order; return m;
}
/** A planet: skin (rgb + height), light from L, air, and rings if any. extra: more shader (N, day, u, v are there). */
export function planet({ skin, more = null, pos, r, L, air = [0, 0, 0], airK = 14, spin = 0.004, start = 0, tilt = 0, lat = 0, bump = 0, ring = null, extra = '', move = null, land = null, order = -80 }) {
  const uni = { tM: { value: skin }, tX: { value: more || skin }, uPos: { value: V2(...pos) }, uSize: { value: r * (ring ? ring.out + 0.1 : 1.6) }, uR: { value: r }, uL: { value: V3(L).normalize() }, uAir: { value: V3(air) }, uTurn: { value: V3([start, tilt, lat]) } };
  const m = plate(/* glsl */`
  vec2 q=vQ/uR; float r=length(q),px=fwidth(r)*1.2; vec3 L=uL;
  ${ring ? `float rT=${ring.tilt.toFixed(3)}; mat2 rR=rot(${ring.roll.toFixed(3)}); vec3 nR=vec3(0.,cos(rT),sin(rT)); vec3 Lr=vec3(rR*L.xy,L.z);` : ''}
  if(r<1.+px){ vec3 N=vec3(q,sqrt(max(0.,1.-r*r))),M=N; M.xy=rot(uTurn.y)*M.xy; M.yz=rot(uTurn.z)*M.yz;
    float lon=atan(M.x,M.z)/6.28318+uTurn.x+uTime*${spin.toFixed(5)},v=asin(clamp(M.y,-1.,1.))/3.14159+.5; float u1=fract(lon),u2=fract(lon+.5)-.5,u=fwidth(u1)<=fwidth(u2)+1e-5?u1:u2;
    vec4 t=texture2D(tM,vec2(u,v)); ${bump ? `vec2 g=vec2(dFdx(t.a),dFdy(t.a))/max(px,.0005); N=normalize(N-vec3(g*${bump.toFixed(3)},0.)*step(r,.985));` : ''}
    float d=dot(N,L),day=smoothstep(-.06,.45,d); c=t.rgb*day*1.2; vec3 aD=uAir*smoothstep(-.3,.5,d);
    ${ring ? `vec3 Nr=vec3(rR*vec2(q),sqrt(max(0.,1.-r*r))); float tt=-dot(Nr,nR)/dot(Lr,nR); if(tt>0.){float k=length(Nr+Lr*tt); if(k>${ring.in.toFixed(2)}&&k<${ring.out.toFixed(2)}) c*=1.-.75*band1(k);}` : ''}
    ${extra} c+=aD*pow(1.-max(0.,sqrt(max(0.,1.-r*r))),2.6)*1.1; a=1.-smoothstep(1.-px,1.+px*.2,r); c*=a; }
  if(r>=1.-px&&r<1.6){ float k=exp(-(r-1.)*${airK.toFixed(1)})*smoothstep(-.45,.6,dot(vec3(q/r,0.),L))*smoothstep(1.6,1.2,r)*smoothstep(1.-px,1.,r); c+=uAir*k*.85; }
  ${ring ? `vec2 w=rR*q; float wy=w.y/sin(rT),k=length(vec2(w.x,wy)); if(k>${ring.in.toFixed(2)}&&k<${ring.out.toFixed(2)}&&(w.y<0.||r>1.)){ vec3 P3=vec3(w.x,w.y,-wy*cos(rT)); float dl=dot(P3,Lr); float sh=dl<0.&&length(P3-Lr*dl)<1.?.06:1.; float D=band1(k); vec3 rc=mix(${glsl(ring.c1)},${glsl(ring.c2)},fract(sin(floor(k*38.)*12.9)*437.5)*.6+.2)*(.35+.65*D)*sh; c=mix(c,rc,D*.92); a=max(a,D*.92);}` : ''}`,
  uni, order, ring ? `uniform sampler2D tM,tX;uniform float uR;uniform vec3 uL,uAir,uTurn;float hh(float n){return fract(sin(n*127.1)*43758.5);}float nn(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(hh(i),hh(i+1.),f);}
    float band1(float k){float x=(k-${ring.in.toFixed(2)})/${(ring.out - ring.in).toFixed(2)};float d=.25+.75*nn(k*22.);d*=.55+.45*nn(k*90.);d*=smoothstep(0.,.05,x)*smoothstep(1.,.95,x);d*=1.-.9*smoothstep(.59,.6,x)*smoothstep(.66,.65,x);return clamp(d*1.15,0.,1.);}` : 'uniform sampler2D tM,tX;uniform float uR;uniform vec3 uL,uAir,uTurn;');
  m.uni = uni;
  if (move) m.onBeforeRender = () => { const k = U.uProg.value, e = k * k * (3 - 2 * k), R = U.uRes.value; if (land && R.x > R.y * 1.2) { uni.uPos.value.set(land[0], land[1] + 0.03 * e); return; } uni.uPos.value.set(pos[0] + (move[0] - pos[0]) * e, pos[1] + (move[1] - pos[1]) * e); };
  return m;
}
/** Deep sky: a painted nebula, three layers of stars that slide as the ship moves. */
const deep = (tex, { neb = 1, drift = 0.05, tint = '#dfe8ff' } = {}) => {
  const m = sky({ head: `uniform sampler2D tN; vec3 st(vec2 p,float k,float th,float s){vec2 g=p*k,i=floor(g),f=fract(g)-.5;float h=h2(i);if(h<th)return vec3(0.);vec2 o=(vec2(h1(h*91.),h1(h*37.))-.5)*.7;float r=length(f-o)/k*uRes.x/max(1.,uRes.x/uRes.y);float w=.35+1.5*pow(h1(h*53.),6.);float tw=.75+.25*sin(uTime*(1.+3.*h1(h*17.))+h*90.);return mix(vec3(1.,.82,.62),${glsl(tint)},h1(h*71.)*1.4)*exp(-r*r*2.2/(w*w))*(.25+.9*h1(h*29.))*tw*s;}`,
    frag: `vec2 z=p*rot(.05*uProg); c=texture2D(tN,z*.36+vec2(.5+uProg*${drift.toFixed(3)},.46)).rgb*${neb.toFixed(2)}; vec2 s=z+vec2(uProg*.05,0.); c+=st(s,42.,.80,.7)+st(s*1.03+vec2(uProg*.03,3.),24.,.86,1.)+st(s*1.06+vec2(uProg*.06,7.),90.,.72,.45); c+=(h2(uv*uRes+fract(uTime))-.5)/255.*1.5;` });
  m.material.uniforms.tN = { value: tex }; return m;
};
/** The dark in the middle: nothing bright behind the notes. */
export const hush = (k = 0.6) => plate(`float d=exp(-pow(vP.x/(.2-.22*min(0.,vP.y)),2.)*1.1)*smoothstep(.13,-.03,vP.y); a=d*${k.toFixed(2)};`, { uPos: { value: V2(0, 0) }, uSize: { value: 5 } }, -40);
/** The way: dark glass with thin lines. It takes the colour of what is around, softly, from the side where that is. */
function way(scene, { a, b, side = 0 }) {
  const g = new THREE.Group(); g.name = 'path'; scene.add(g);
  g.add(ground({ width: 2.62, y: -0.12, order: 1, transparent: true, far: 105, frag: `float x=q.x/uLane,e=abs(x),fz=1.-smoothstep(18.,82.,d); vec3 A=${glsl(a)},B=${glsl(b)};
    c=vec3(.010,.014,.030); a=.74; float w=n2(vec2(x*2.2,q.y*.16))*.6+n2(vec2(x*7.,q.y*.5))*.4; float m=exp(-pow((x-(${(side * 0.95).toFixed(2)}))/.75,2.))*smoothstep(1.,26.,d); c+=A*m*(.10+.34*w*w); c+=B*exp(-pow((x+${(side * 0.8).toFixed(2)})/.9,2.))*.05*w;
    vec2 lw=vec2(fwidth(x),fwidth(q.y)); float ed=1.-smoothstep(.010,.010+lw.x*1.4,abs(e-1.24)); float mid=1.-smoothstep(.005,.005+lw.x*1.3,e); float ln=1.-smoothstep(.003,.003+lw.x*1.2,abs(e-.625)); vec3 T=mix(B,A,smoothstep(-1.2,1.2,x*${side < 0 ? '-1.' : '1.'}));
    float tk=abs(fract(q.y/6.+.5)-.5)*6.; tk=(1.-smoothstep(.02,.02+lw.y*1.3,tk))*step(e,1.24); c+=T*(ed*(.75+.35*uBeat)+mid*.34+ln*.13+tk*(.16+.2*uBeat)*smoothstep(50.,10.,d)); a=max(a,ed*.95);
    float hL=uHit.x*step(x,0.)+uHit.y*step(0.,x); c+=mix(uHandL,uHandR,step(0.,x))*hL*.16*(1.-smoothstep(0.,20.,d)); a*=step(e,1.255)*fz;` }));
}
const dust = (tint, n = 90) => { const R = rng(5), I = []; for (let i = 0; i < n; i++) { const s = R() < 0.5 ? -1 : 1; I.push({ x: s * (2.2 + R() * 9), y: -3 + R() * 11, z: R() * 100, s: 0.5 + R() }); } return stream(new Solid().box(0.018, 0.018, 0.55, { c: tint, glow: 1 }).geo(), I, 100, { transparent: true, frag: 'a=.5*smoothstep(95.,50.,vD);' }); };
export function rock(seed) {
  const g = new THREE.SphereGeometry(1, 22, 15), P = g.attributes.position, r = rng(seed), K = Array.from({ length: 9 }, () => [r() * 6 - 3, r() * 6 - 3, r() * 6 - 3, r() * 6.3, 0.05 + r() * 0.1]);
  for (let i = 0; i < P.count; i++) { let [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)], k = 1; for (const [a, b, c, f, m] of K) k += m * Math.sin(a * x * 1.4 + b * y * 1.4 + c * z * 1.4 + f); k = 0.75 + (k - 0.75) * 0.9; P.setXYZ(i, x * k * 1.25, y * k * 0.85, z * k); }
  g.computeVertexNormals(); return g;
}
export const base = { fog: '#04050b', fogR: [55, 100], shade: '#0b0f1c', ui: '#0a0e1c', step: 6, flat: true, bend: 0.00011, dark: true };

// ---- 1. dawn over the Earth
/** The Earth by day: the ground (with the seas in alpha), then clouds and the lights of the towns. */
export const globe = async (gl) => {
  const im = await new THREE.TextureLoader().loadAsync('./terra.png'); im.wrapS = THREE.RepeatWrapping;
  const skin = paint(gl, 2048, 1024, `float ld=smoothstep(.35,.65,texture2D(tL,uv).r); float la2=abs(la)/1.5708; float h=fb(P*5.,8),m=fb(P*2.3+4.,6),mt=rd(P*7.,7);
    vec3 sea=mix(vec3(.010,.045,.13),vec3(.02,.12,.22),fb(P*3.,5)); sea=mix(sea,vec3(.04,.24,.30),smoothstep(.02,.45,texture2D(tL,uv,4.).r)*.6);
    float dry=smoothstep(.12,.3,la2)*smoothstep(.46,.3,la2); dry=clamp(dry*1.1+(m-.5)*1.5,0.,1.); vec3 g=mix(vec3(.06,.15,.05),vec3(.17,.24,.09),h),s=mix(vec3(.50,.36,.20),vec3(.68,.53,.33),h); vec3 l=mix(g,s,dry); l=mix(l,vec3(.33,.30,.24),smoothstep(.5,.66,mt)*.6); l=mix(l,vec3(.86,.9,.95),smoothstep(.72,.8,la2+h*.12-.05)+smoothstep(.66,.74,mt)*smoothstep(.3,.55,la2)*.8);
    vec3 cc=mix(sea,l,ld); cc=mix(cc,vec3(.88,.93,.98),smoothstep(.83,.87,la2+h*.08-.03)); o=vec4(cc,ld*(.4+.5*mt));`, { ball: true, uni: { tL: { value: im } } });
  const more = paint(gl, 2048, 1024, `vec3 q=P; float la3=la; q.xz=rot(.7*sin(la*3.))*q.xz; vec3 w=vec3(fb(q*2.6,5),fb(q*2.6+7.,5),fb(q*2.6+13.,5))-.5; float cl=fb(q*vec3(3.2,4.6,3.2)+w*3.2,9); float z=.5+.10*cos(la3*7.)-.06*smoothstep(.6,1.4,abs(la3)); o=vec4(smoothstep(z,z+.26,cl),texture2D(tL,uv).g,smoothstep(z-.05,z+.3,cl),1.);`, { ball: true, uni: { tL: { value: im } } });
  return [skin, more];
};
export const terra = { look: { ...base, notes: 'cristallo', sun: [0.7, 0.3, -0.2] }, async build(scene, gl) {
  const [skin, more] = await globe(gl);
  const neb = paint(gl, 1024, 1024, `vec3 p=vec3(uv*3.,1.); float w=fb(p+fb(p*1.7,5)*1.5,7); float b=exp(-pow((uv.x*.8+uv.y-.95)*3.2,2.)); o.rgb=vec3(.010,.014,.032)+vec3(.05,.07,.15)*pow(w,2.5)*b*2.6;`);
  scene.add(deep(neb));
  // the ship goes by: the Earth comes down from the top left, the sun climbs over its edge
  const L = [0.72, 0.52, -0.42];
  scene.add(planet({ skin, more, pos: [-0.62, 0.74], move: [-0.46, 0.60], r: 0.74, L, air: [0.28, 0.56, 1.15], airK: 17, spin: 0.0009, start: 0.4080, tilt: -0.36, lat: 1.14,
    extra: `vec4 x=texture2D(tX,vec2(u+uTime*.0004,v)); float water=1.-smoothstep(.02,.2,t.a); vec3 H=normalize(L+vec3(0.,0.,1.)); c+=vec3(1.,.78,.5)*pow(max(0.,dot(normalize(vec3(q,sqrt(max(0.,1.-r*r)))),H)),60.)*water*.8*day;
      float cd=smoothstep(-.1,.4,d); vec3 cc=mix(vec3(1.,.55,.30),vec3(1.),smoothstep(-.02,.35,d)); c=mix(c,cc*cd*1.05,x.r*.92); c+=vec3(.012,.022,.05)*(1.-day)*(.6+.9*x.r);
      float ng=1.-smoothstep(-.22,.06,d); float li=texture2D(tX,vec2(u,v)).g; c+=(vec3(1.,.62,.26)*pow(li,1.25)*1.25+vec3(1.,.9,.7)*pow(li,3.)*1.1)*ng*(1.-x.r*.6); c+=vec3(.020,.030,.055)*smoothstep(.2,.7,t.a)*ng;
      c+=vec3(1.,.42,.14)*smoothstep(-.2,.02,d)*smoothstep(.24,.02,d)*.16; aD+=vec3(.10,.22,.5)*.35;` }));
  // the sun behind the edge
  const uP = { value: V2(0, 0) }, uO = { value: V2(0, 0) }, sun = plate(`float r=length(vQ); vec2 q=vQ; float an=atan(q.y,q.x); float k=smoothstep(.0,.5,uProg+.25); vec3 w=vec3(1.,.90,.74),o=vec3(1.,.52,.2); c=w*exp(-r*r*2600.)*2.+w*.020/(r+.012)*smoothstep(.6,.0,r)+o*exp(-r*9.)*.34; c+=w*exp(-abs(q.y)*160.)*exp(-abs(q.x)*7.)*.45; float ry=pow(abs(sin(an*3.+.4)),60.)*.5+pow(abs(sin(an*5.+1.7)),90.)*.3; c+=o*ry*exp(-r*10.)*.7; c*=k*(.92+.08*uBeat); a=0.;`, { uPos: uP, uOff: uO, uSize: { value: 0.7 } }, -78);
  sun.onBeforeRender = () => { const k = U.uProg.value, e = k * k * (3 - 2 * k), X = -0.62 + 0.16 * e, Y = 0.74 - 0.14 * e, a = 0.05 - 0.10 * e, R = 0.74 * (1.0 + 0.035 * Math.min(1, e * 2.2)); uP.value.set(X, Y); uO.value.set(R * Math.cos(a), R * Math.sin(a)); };
  scene.add(sun, hush(0.62)); way(scene, { a: '#ffb27a', b: '#5b93ff', side: -1 }); scene.add(dust('#9fb8ff', 70));
} };

// ---- 2. the giant with the rings, its moons, and the stones that turn around it
export const anelli = { look: { ...base, notes: 'cristallo', sun: [-0.75, 0.55, 0.35] }, build(scene, gl) {
  const skin = paint(gl, 2048, 1024, `float y=uv.y; vec3 w=vec3(fb(P*vec3(2.,9.,2.),6),fb(P*vec3(2.,9.,2.)+5.,6),fb(P*vec3(3.,12.,3.)+9.,6))-.5; float b=la*7.+w.x*1.1+w.y*.7; float s=fb(vec3(0.,la*13.+w.x*2.4,3.),5),t2=fb(P*vec3(5.,26.,5.)+w*4.,8);
    vec3 A=vec3(.30,.13,.17),B=vec3(.80,.45,.33),C=vec3(.96,.80,.62); float k=.5+.5*sin(b*1.7+s*5.); vec3 cc=mix(A,B,smoothstep(.1,.6,k)); cc=mix(cc,C,smoothstep(.55,.95,k)*(.4+.6*s)); cc*=.72+.62*t2;
    vec2 e=vec2((uv.x-.42)*9.,(la+.42)*8.5); float er=length(e); vec3 q=P*20.; float sw=fb(vec3(rot(er*2.6)*e*2.2,2.),7); cc=mix(cc,mix(vec3(.62,.17,.12),vec3(.98,.70,.50),sw),smoothstep(1.,.72,er)); cc=mix(cc,vec3(.98,.86,.72),smoothstep(.16,.0,abs(er-1.06))*.55); o=vec4(cc,t2*.3);`, { ball: true });
  const moon = paint(gl, 1024, 512, `float h=fb(P*4.,8); float cr=0.; for(int i=0;i<4;i++){float s=3.+float(i)*4.; vec3 g=P*s,id=floor(g); float m=9.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 n=id+vec3(x,y,z); vec3 c=n+vec3(hs(n),hs(n+7.),hs(n+13.)); m=min(m,length(g-c)/(.25+.45*hs(n+3.)));} cr+=(smoothstep(.75,1.,m)-smoothstep(1.,1.25,m))*.5-(1.-smoothstep(.6,.95,m))*.35;} float v=.40+.35*h+cr*.10; o=vec4(mix(vec3(.62,.60,.60),vec3(.86,.80,.74),h)*v*1.3,clamp(.5+h*.3+cr*.22,0.,1.));`, { ball: true });
  const neb = paint(gl, 1024, 1024, `vec3 p=vec3(uv*2.6,4.); float q=fb(p*1.5,6); float w=fb(p+vec3(q,q*1.4,0.)*1.7,8),v=fb(p*1.3+vec3(8.)+q,7); o.rgb=vec3(.010,.012,.026)+vec3(.13,.05,.16)*pow(w,3.)*2.2*smoothstep(.2,.9,1.-uv.x+uv.y*.3)+vec3(.02,.09,.14)*pow(v,3.)*1.7;`);
  scene.add(deep(neb, { drift: 0.07 }));
  scene.add(planet({ skin, pos: [0.36, 0.40], move: [0.22, 0.46], r: 0.25, L: [-0.75, 0.42, 0.42], air: [0.55, 0.30, 0.22], airK: 26, spin: 0.006, tilt: 0.32, lat: 0.2, ring: { in: 1.3, out: 2.35, tilt: 0.36, roll: 0.36, c1: '#c9a88c', c2: '#f4e6d2' } }));
  scene.add(planet({ skin: moon, pos: [-0.36, 0.60], move: [-0.27, 0.52], r: 0.052, L: [-0.75, 0.42, 0.42], spin: 0.002, start: 0.3, bump: 0.05, order: -79 }));
  scene.add(planet({ skin: moon, pos: [-0.05, 0.27], move: [-0.14, 0.30], r: 0.016, L: [-0.75, 0.42, 0.42], spin: 0.002, order: -79 }));
  scene.add(hush(0.6)); way(scene, { a: '#ffbe94', b: '#8fb4d8', side: 1 });
  [11, 23].forEach((s, j) => { const R = rng(s), I = []; for (let i = 0; i < 17; i++) { const k = R() < 0.5 ? -1 : 1; I.push({ x: k * (4.4 + R() * 9), y: -4 + R() * 9.5, z: (i + R()) * 7, s: 0.22 + Math.pow(R(), 3) * 1.1, seed: R() }); }
    scene.add(stream(new Solid().add(rock(s), { c: '#8d7f7a' }).geo(), I, 119, { speed: j ? 0.8 : 1, deform: 'float ta=uTime*(.25+seed*.5)+seed*40.; p.xy=rot(ta)*p.xy; n.xy=rot(ta)*n.xy; p.yz=rot(ta*.7)*p.yz; n.yz=rot(ta*.7)*n.yz;', frag: 'float g=n2(vP.xy*5.+vP.z*4.)*.6+n2(vP.yz*13.)*.4; c*=.55+.75*g; c=mix(c,c*vec3(1.25,1.,.85),l);' })); });
  scene.add(dust('#ffd9bf', 60));
} };

/** Where each ray ends after passing by the hole: the disc seen directly, and seen again bent over it. */
export const bent = (gl) => paint(gl, 1280, 1280, `vec2 s=(uv*2.-1.)*9.; float inc=.155; vec3 ro=vec3(0.,sin(inc),cos(inc))*26.; vec3 f=-normalize(ro),r=vec3(1.,0.,0.),up=cross(r,f); up=-up; vec3 rd=normalize(f*26.+r*s.x+up*s.y); vec3 p=ro+rd*14.,v=rd; float hh=dot(cross(p,v),cross(p,v)); vec2 A=vec2(0.),B=vec2(0.); int k=0;
    for(int i=0;i<420;i++){ float R=length(p); if(R<1.02||R>40.)break; float dt=clamp(R*.035,.02,.35); vec3 ac=-1.5*hh*p/pow(R,5.); v+=ac*dt; vec3 q=p+v*dt; if(q.y*p.y<0.){ vec2 h=mix(p,q,p.y/(p.y-q.y)).xz; float hr=length(h); if(hr>2.4&&hr<8.6){ if(k==0)A=h; else if(k==1)B=h; k++; } } p=q; } o=vec4(A,B);`, { float: true, near: true });
// ---- 3. the black hole: the light bends around it and shows the back of the disc above and below
export const buco = { look: { ...base, notes: 'cristallo', sun: [0, 0.8, -0.3] }, build(scene, gl) {
  const hits = bent(gl);
  const fire = paint(gl, 1024, 1024, `vec3 p=vec3(cos(uv.x*6.28318)*1.6,sin(uv.x*6.28318)*1.6,uv.y*9.); float a=fb(p+vec3(0.,0.,fb(p*2.,5)*1.2),8),b=fb(vec3(cos(uv.x*6.28318)*4.,sin(uv.x*6.28318)*4.,uv.y*34.),7); o=vec4(vec3(clamp(a*.75+b*.55-.12,0.,1.)),1.);`);
  const neb = paint(gl, 1024, 1024, `vec3 p=vec3(uv*3.,9.); float w=fb(p+fb(p*1.6,6)*1.6,8); o.rgb=vec3(.008,.009,.018)+vec3(.09,.045,.03)*pow(w,3.)*1.6+vec3(.02,.04,.08)*pow(fb(p*1.4+3.,7),3.)*1.4;`);
  scene.add(deep(neb, { drift: 0.03, tint: '#fff0dd' }));
  const uP = { value: V2(0.03, 0.40) }, bh = plate(/* glsl */`vec2 q=rot(.16)*vQ/uSize; float b=length(q)*9.; vec4 h=texture2D(tH,q*.5+.5);
    float cap=1.-smoothstep(2.50,2.62,b); a=cap; vec4 H=ly(h.zw); c+=H.rgb*.75; a=max(a,H.a*.75); vec4 F=ly(h.xy); c=c*(1.-F.a)+F.rgb; a=a+(1.-a)*F.a;
    c+=vec3(1.,.82,.58)*exp(-pow((b-2.66)*7.,2.))*.55; c+=vec3(1.,.45,.16)*(.055*exp(-abs(b-3.)*.55)+.10*exp(-abs(q.y*9.)*1.5)*exp(-b*.22))*smoothstep(9.,6.,b)*(.9+.25*uKick)*(1.-cap);`,
  { tH: { value: hits }, tF: { value: fire }, uPos: uP, uSize: { value: 0.62 } }, -80, `uniform sampler2D tH,tF;uniform float uSize;
    vec4 ly(vec2 p){float r=length(p);if(r<2.42||r>8.58)return vec4(0.);float an=atan(p.y,p.x)/6.28318;float e=smoothstep(2.45,3.3,r)*smoothstep(8.5,5.2,r);float w=uTime*.05;float A=texture2D(tF,vec2(an+w,r*.13)).r,B=texture2D(tF,vec2(an*2.+w*1.9,r*.21+.4)).r;float d=clamp((A*.75+B*.6-.34)*2.1,0.,1.6)*e;
    float bm=pow(1.+.52*p.x/r*inversesqrt(max(1.,r*.45)),3.);float T=pow(3./r,.8)*sqrt(bm);vec3 k=mix(vec3(.55,.07,.015),vec3(1.,.42,.10),smoothstep(.25,.75,T));k=mix(k,vec3(1.,.86,.62),smoothstep(.65,1.25,T));k=mix(k,vec3(1.,.98,.95),smoothstep(1.2,1.8,T));float al=clamp(d*1.5,0.,1.);return vec4(k*d*min(1.6,.55+.75*bm*.8),al*.95);}`);
  bh.onBeforeRender = () => { const k = U.uProg.value; uP.value.set(0.10 - 0.16 * k, 0.36 + 0.05 * k); bh.material.uniforms.uSize.value = 0.60 + 0.08 * k; };
  scene.add(bh, hush(0.55)); way(scene, { a: '#ff9a4a', b: '#c9b8a8', side: 0 }); scene.add(dust('#ffcf9f', 70));
} };

// ---- 4. a galaxy, and three worlds that do not exist
export const galassia = { look: { ...base, notes: 'cristallo', sun: [-0.5, 0.6, 0.3] }, build(scene, gl) {
  const gal = paint(gl, 2048, 2048, `vec2 s=uv*2.-1.; float r=length(s),an=atan(s.y,s.x); vec3 p=vec3(s*5.,2.); vec2 w=vec2(fb(p,6),fb(p+9.,6))-.5; vec2 t=s+w*.13; float r2=length(t)+1e-4,a2=atan(t.y,t.x); float ph=a2*2.-log(r2)*5.4; float arm=pow(.5+.5*cos(ph),2.2),arm2=pow(.5+.5*cos(ph*1.+1.9),5.); float f1=fb(vec3(t*13.,5.),8),f2=fb(vec3(t*30.,8.),7);
    float fall=exp(-r*3.1)*smoothstep(1.,.72,r); float D=arm*(.25+1.5*f1*f1)+.22*arm2*f1; float lane=smoothstep(.45,.95,pow(.5+.5*cos(ph+.85),3.)*(.35+f2*1.3)); vec3 blue=vec3(.42,.58,1.),vio=vec3(.66,.38,.95),gold=vec3(1.,.80,.54);
    vec3 cc=mix(blue,vio,smoothstep(.35,.65,fb(p*.8,4)))*D*fall*2.7; cc*=1.-.78*lane*smoothstep(.06,.2,r); cc+=vec3(1.,.32,.50)*smoothstep(.62,.78,fb(vec3(t*24.,1.),6))*arm*fall*5.; cc+=gold*(exp(-r*r*95.)*1.5+exp(-r*8.5)*.62)*(1.-.35*lane); vec2 g=uv*760.; float h=hs(vec3(floor(g),1.)); cc+=mix(blue,vec3(1.),h)*step(.975,h)*exp(-dot(fract(g)-.5,fract(g)-.5)*9.)*(D*.8+.08)*fall*5.; o=vec4(cc,1.);`);
  const ice = paint(gl, 1024, 512, `vec3 w=vec3(fb(P*2.4,6),fb(P*2.4+5.,6),fb(P*2.4+9.,6))-.5; float h=fb(P*3.+w*2.5,8),k=rd(P*4.+w*2.,8); vec3 cc=mix(vec3(.05,.20,.30),vec3(.20,.55,.62),h*1.2); cc=mix(cc,vec3(.80,.95,.98),smoothstep(.58,.76,k)); cc=mix(cc,vec3(.93,.98,1.),smoothstep(.62,.8,abs(uv.y-.5)*2.+h*.2)); o=vec4(cc,k*.6);`, { ball: true });
  const lava = paint(gl, 1024, 512, `vec3 w=vec3(fb(P*3.,6),fb(P*3.+5.,6),fb(P*3.+9.,6))-.5; float h=fb(P*4.+w*2.,8),k=rd(P*3.4+w*1.6,7); vec3 cc=mix(vec3(.20,.06,.05),vec3(.52,.20,.12),h); cc=mix(cc,vec3(.95,.62,.36),smoothstep(.6,.8,h)); o=vec4(cc,k*.6);`, { ball: true });
  const neb = paint(gl, 1024, 1024, `vec3 p=vec3(uv*2.4,14.); float q=fb(p*1.4,6); float w=fb(p+q*2.,8),v=fb(p*1.2+6.+q,8); o.rgb=vec3(.009,.009,.024)+vec3(.09,.04,.17)*pow(w,3.)*2.+vec3(.03,.07,.15)*pow(v,3.)*1.6;`);
  scene.add(deep(neb, { drift: 0.06 }));
  const uP = { value: V2(-0.14, 0.42) }, g = plate(`vec2 q=rot(.52)*vQ/uSize; float th=${Math.sin(0.62).toFixed(4)}; vec2 s=vec2(q.x,q.y/th); float r=length(s); vec2 t=rot(uTime*.012)*s; vec3 k=vec3(0.); if(r<1.)k=texture2D(tG,t*.5+.5).rgb; vec2 b=q*vec2(1.,1.35); k+=vec3(1.,.80,.55)*(exp(-dot(b,b)*130.)*.9+exp(-length(b)*13.)*.32); c=k*1.12; a=0.;`, { tG: { value: gal }, uPos: uP, uSize: { value: 0.66 } }, -90, 'uniform sampler2D tG;uniform float uSize;');
  g.onBeforeRender = () => { const k = U.uProg.value; uP.value.set(-0.10 - 0.10 * k, 0.43 - 0.03 * k); }; scene.add(g);
  const L = [-0.8, 0.35, 0.28];
  scene.add(planet({ skin: ice, pos: [0.47, 0.20], move: [0.37, 0.25], r: 0.135, L, air: [0.24, 0.62, 0.85], airK: 20, spin: 0.005, tilt: 0.3, bump: 0.02 }));
  scene.add(planet({ skin: lava, pos: [0.33, 0.66], move: [0.24, 0.70], r: 0.046, L, air: [0.6, 0.25, 0.12], airK: 26, spin: 0.008, bump: 0.03 }));
  scene.add(planet({ skin: ice, pos: [-0.42, 0.13], move: [-0.36, 0.11], r: 0.021, L, air: [0.3, 0.4, 0.7], airK: 26, spin: 0.01, start: 0.4 }));
  scene.add(hush(0.6)); way(scene, { a: '#a99bff', b: '#7fd6e6', side: -1 }); scene.add(dust('#c9c2ff', 80));
} };
export { rgb };
