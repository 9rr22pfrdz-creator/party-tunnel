// «Festa al tramonto»: a floating walk over the sea, towards a huge coral sun. Palms, islands, strings of lights and little flags.
import { Solid, stream, ground, sky, lights, still, glsl, rng, THREE } from '../kit.js';
export const look = { fog: '#ff9e63', fogR: [22, 100], shade: '#8f5a9c', sun: [0.15, 0.55, 0.45], notes: 'pacco', ui: '#4b1c60', step: 6 };
export function build(scene) {
  const R = rng(4), add = (m) => { scene.add(m); return m; };
  add(sky({ head: `
float hill(float x,float s,float a){return a*(n2(vec2(x*s,s))*.65+n2(vec2(x*s*2.3,s+9.))*.35);}
float puff(vec2 p,float y,float sp,float sd){float x=p.x*1.6+uTime*sp+sd;float h=(smoothstep(.45,.95,n2(vec2(x*1.4,sd)))*.8+smoothstep(.4,.9,n2(vec2(x*3.1,sd+4.)))*.45)*.085;return band(y-h*.12,y+h,p.y)*smoothstep(.004,.012,h);}`,
  frag: `float y=p.y; c=mix(${glsl('#ffd07a')},${glsl('#ff8d5c')},smoothstep(.0,.22,y)); c=mix(c,${glsl('#e2487c')},smoothstep(.18,.5,y)); c=mix(c,${glsl('#7a2a85')},smoothstep(.45,.85,y)); c=mix(c,${glsl('#3d1a63')},smoothstep(.8,1.2,y));
  vec2 s=p-vec2(.0,.135); float r=length(s),k=.27+.012*uBeat;
  for(int i=3;i>0;i--){float q=k+float(i)*(.075+.018*uKick);c=mix(c,${glsl('#ffe9b0')},.13*(1.-S(q,r)));}
  vec3 sun=mix(${glsl('#ff2f5e')},${glsl('#ff6a3c')},smoothstep(.22,-.2,s.y)); c=mix(c,sun,1.-S(k,r)); c=mix(c,${glsl('#ff8f5a')},(1.-S(k*.62,r))*.55); c=mix(c,${glsl('#ffc27a')},(1.-S(k*.3+.02*uBeat,r))*.6);
  c=mix(c,${glsl('#ffb27d')},puff(p,.30,.012,3.)*.9); c=mix(c,${glsl('#ff9aa0')},puff(p,.52,.018,11.)*.75); c=mix(c,${glsl('#c04a90')},puff(p,.74,.024,23.)*.7);
  for(int i=0;i<5;i++){float f=float(i);vec2 b=p-vec2(fract(f*.37+uTime*.012)*2.-1.,.36+.07*sin(f*3.)+.02*sin(uTime+f));float w=abs(b.x);c=mix(c,${glsl('#4b1c60')},(1.-S(.0035,abs(b.y-w*.45+w*w*9.*(1.+.4*sin(uTime*5.+f)))))*step(w,.028));}
  float h1_=hill(p.x+3.,2.6,.13)*smoothstep(.08,.42,abs(p.x)),h2_=hill(p.x-7.,4.1,.10)*smoothstep(.2,.55,abs(p.x));
  c=mix(c,${glsl('#c9487f')},1.-S(h1_-.002,y)); c=mix(c,${glsl('#8b2f7d')},1.-S(h2_-.004,y)); if(y<0.)c=${glsl('#ff9e63')};` }));
  add(ground({ y: -0.55, frag: `
  float near=1.-smoothstep(4.,60.,d); c=mix(${glsl('#f0607a')},${glsl('#5a2478')},near); c=mix(c,${glsl('#ff9e63')},smoothstep(45.,105.,d));
  float wv=sin(q.x*.5+q.y*.22+uTime*.6)+sin(q.x*.23-q.y*.35+uTime*.4); vec2 g=vec2(q.x*.22+wv*.12,q.y*.55); float id=h2(floor(vec2(g.x*1.+h1(floor(g.y))*7.,g.y)));
  float dash=band(.35,.62,fract(g.y))*step(.52,id)*smoothstep(70.,20.,d); c=mix(c,${glsl('#8a3a96')},dash*.8);
  float sx=q.x-uBend.x*d*d*.0, col=1.-smoothstep(.0,1.5+d*.085,abs(sx)); float sh=band(.3,.66,fract(q.y*.42+.06*sin(q.x*2.+uTime*2.)))*step(.25,h2(floor(vec2(q.x*.7+9.,q.y*.42)))); c=mix(c,${glsl('#ff7d5c')},sh*col*.95*smoothstep(1.,9.,d)); c=mix(c,${glsl('#ffd07a')},sh*(1.-smoothstep(.0,.4+d*.03,abs(sx)))*.8*smoothstep(3.,16.,d));` }));
  // two rows of painted boards, one for each thumb
  const path = new THREE.Group(); scene.add(path);
  for (const k of [-1, 1]) {
    const c1 = k < 0 ? '#ffb14a' : '#35b9c4', c2 = k < 0 ? '#e8743f' : '#2487a8';
    const m = ground({ dim: 0.5, width: 1.12, x: k * 0.625, y: -0.12, order: 1, transparent: true, frag: `float b=q.y/1.5,f=fract(b),id=h1(floor(b)); vec3 A=${glsl(c1)},B=${glsl(c2)}; c=mix(A,B,.25+.55*id); c=mix(c,A*1.12,step(.93,h1(floor(b)+5.))*.6);
      float e=abs(q.x-(${(k * 0.625).toFixed(3)})*uLane); c=mix(c,vec3(1.,.95,.82),band(.44*uLane,.50*uLane,e)*.9); c=mix(c,vec3(1.,.95,.82),uHit.${k < 0 ? 'x' : 'y'}*.55*(1.-smoothstep(0.,14.,d))); c*=1.-.28*S(.93,f); a=1.-S(.965,f)*smoothstep(60.,10.,d); c=mix(c,${glsl('#ff9e63')},smoothstep(30.,100.,d)*.85);` });
    path.add(m);
  }
  path.name = 'path';
  // a palm on its little island
  const palm = new Solid();
  palm.ball(1, { c: '#ffd08a', c2: '#ffe3a8', s: [1.5, 0.34, 1.2], at: [0, -0.62, 0] }, 14).ball(1, { c: '#ff9e63', s: [1.8, 0.2, 1.45], at: [0, -0.66, 0] }, 14);
  palm.tube([[0, -0.4, 0], [0.12, 1.3, 0], [0.45, 2.7, 0], [0.95, 3.9, 0]], 0.13, { c: '#5b2350', c2: '#a24a4e' }, 14, 7);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 6.283 + 0.2, n = [], m = []; for (let j = 0; j <= 7; j++) { const t = j / 7, w = 0.27 * Math.sin(Math.PI * Math.pow(t, 0.7)) + 0.015; n.push([t * 1.9, 0.5 * Math.sin(t * 2.2) - t * t * 1.25 + w]); m.unshift([t * 1.9, 0.5 * Math.sin(t * 2.2) - t * t * 1.25 - w * (0.6 + 0.4 * (j % 2))]); }
    palm.cut([...n, ...m], 0.05, { c: i % 2 ? '#1f7a72' : '#2a9a7c', c2: i % 2 ? '#48b37f' : '#7ccf7e', at: [0.95, 3.85, 0], rot: [0, a, 0] });
  }
  for (const [x, z] of [[0.8, 0.12], [1.08, 0.1], [0.95, -0.16]]) palm.ball(0.13, { c: '#7a2f45', at: [x, 3.72, z] }, 8);
  const pg = palm.geo(), P = [];
  for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; P.push({ x: s * (3.6 + R() * 5.5), y: 0, z: i * 8.6 + R() * 3, ry: s > 0 ? 3.14 + R() * 0.8 : R() * 0.8, s: 0.8 + R() * 0.55 }); }
  add(stream(pg, P, 120, { deform: 'float hh=max(0.,p.y); p.x+=hh*hh*.012*sin(uTime*1.3+seed*9.)*(1.+uKick); p.y*=1.+.03*uBeat;' }));
  // strings of lights and paper flags across the way
  const arc = new Solid(), W = 2.35, H = 4.7, bulbs = [];
  for (const k of [-1, 1]) arc.cyl(0.05, 0.07, H + 1, 7, { c: '#5b2350', at: [k * W, H / 2 - 0.5, 0] }).ball(0.13, { c: '#ffe9b0', glow: 1, at: [k * W, H + 0.1, 0] }, 8);
  const cat = (t) => [(-1 + 2 * t) * W, H - 0.95 * (1 - Math.pow(2 * t - 1, 2)) * 0.9, 0];
  arc.tube([0, 0.17, 0.33, 0.5, 0.67, 0.83, 1].map(cat), 0.016, { c: '#4b1c60' }, 30, 4);
  const F = ['#ff4f79', '#fff1cf', '#ffc23f', '#35c4c0', '#b04ec4'];
  for (let i = 1; i < 12; i++) { const [x, y] = cat(i / 12); if (i % 2) { arc.ball(0.085, { c: '#fff3c4', glow: 1, at: [x, y - 0.1, 0] }, 8); bulbs.push([x, y - 0.1]); } else arc.cut([[-0.17, 0], [0.17, 0], [0, -0.38]], 0.015, { c: F[(i / 2) % 5], glow: 0.35, at: [x, y, 0] }); }
  const A = [], BL = []; for (let i = 0; i < 10; i++) { A.push({ z: i * 12 }); for (const [x, y] of bulbs) BL.push({ x, y, z: i * 12, s: 0.75, tint: '#ffd68a', seed: 0 }); }
  add(stream(arc.geo(), A, 120, { deform: 'p.y+=(p.y>2.8&&abs(p.x)<2.2)?.05*sin(uTime*2.+p.x*2.+off.z*.2)-.08*uBeat:0.;' }));
  add(lights(BL, 120, { power: 0.55, deform: 'p*=.7+.7*uBeat; off.y+=.05*sin(uTime*2.+off.x*2.+off.z*.2)-.08*uBeat;' }));
  // lanterns going up into the sky, and boats
  const lan = new Solid().cyl(0.34, 0.24, 0.62, 8, { c: '#ffe08a', c2: '#ff7a4a', glow: 0.8 }).cyl(0.36, 0.36, 0.05, 8, { c: '#c23b5e', at: [0, 0.32, 0] }); const LN = [];
  for (let i = 0; i < 22; i++) LN.push({ x: (R() < 0.5 ? -1 : 1) * (2.6 + R() * 9), y: 3 + R() * 7, z: R() * 120, s: 0.7 + R() * 0.7, ry: R() * 3 });
  add(stream(lan.geo(), LN, 120, { speed: 0.55, deform: 'off.y+=.5*sin(uTime*.5+seed*20.); off.x+=.3*sin(uTime*.37+seed*31.);' }));
  const boat = new Solid().cut([[-0.9, 0.1], [0.9, 0.1], [0.6, -0.3], [-0.6, -0.3]], 0.5, { c: '#fff1cf', c2: '#ff4f79' }).cyl(0.03, 0.03, 1.7, 5, { c: '#5b2350', at: [0, 0.9, 0] }).cut([[0.06, 0.25], [0.06, 1.7], [0.85, 0.3]], 0.03, { c: '#ffe9b0', c2: '#ffffff', glow: 0.4 }).cut([[-0.06, 0.25], [-0.06, 1.4], [-0.6, 0.3]], 0.03, { c: '#35c4c0', glow: 0.3 });
  add(stream(boat.geo(), [{ x: -7, z: 20, s: 1.1 }, { x: 9, z: 55, s: 1.4 }, { x: -12, z: 80, s: 1.6 }, { x: 6.5, z: 100, s: 1 }].map((b) => ({ ...b, y: -0.25 })), 120, { deform: 'p.xy=rot(.08*sin(uTime*1.4+seed*9.))*p.xy; off.y+=.08*sin(uTime*1.8+seed*5.);' }));
}
