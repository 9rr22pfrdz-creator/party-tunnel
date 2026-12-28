// «Palco principale»: down the catwalk through the crowd. Everybody jumps on the beat, the big screen turns, flames on the first of the bar.
import { Solid, stream, ground, sky, lights, glsl, rng, THREE } from '../kit.js';
export const look = { fog: '#c22a4e', fogR: [20, 100], shade: '#7a2f78', sun: [0.0, 0.7, -0.35], notes: 'caramella', ui: '#4a0f33', step: 6 };
export function build(scene) {
  const R = rng(33), add = (m) => { scene.add(m); return m; };
  add(sky({ frag: `float y=p.y; c=mix(${glsl('#c22a4e')},${glsl('#6a1748')},smoothstep(.1,1.1,y)); vec2 q=p-vec2(.0,.36); float a=atan(q.y,q.x),r=length(q);
    vec2 b=abs(p-vec2(0.,.36)); float scr=step(b.x,.46)*step(b.y,.33);                      // the big screen
    float ray=S(.0,sin(a*8.+uTime*.35)); vec3 d1=mix(${glsl('#ff5a36')},${glsl('#ffb02e')},ray); float rg=fract(r*5.5-uTime*.5-uBeat*.25); 
    vec3 disc=mix(${glsl('#fff1cf')},${glsl('#ff3f6c')},step(.5,fract(r*22.-uCount*.5))); d1=mix(d1,disc,1.-S(.17+.03*uBeat,r)); d1=mix(d1,${glsl('#4a0f33')},1.-S(.062+.02*uBeat,r)); d1=mix(d1,${glsl('#fff1cf')},1.-S(.022,r)); d1=mix(d1,${glsl('#fff1cf')},band(.215+.03*uBeat,.23+.03*uBeat,r));
    c=mix(c,d1,scr); c=mix(c,${glsl('#4a0f33')},(step(b.x,.485)*step(b.y,.355))*(1.-scr)); vec2 bl=fract(vec2((b.x>.46?p.y:p.x)*26.,.5)); 
    for(int s=-1;s<2;s+=2){vec2 k=p-vec2(float(s)*.62,.18);vec2 kb=abs(k);if(kb.x<.115&&kb.y<.26){c=${glsl('#3a0c2b')};vec2 g=vec2(k.x,mod(k.y+.26,.17)-.085);float gr=length(g);c=mix(c,${glsl('#8a2450')},1.-S(.074,gr));c=mix(c,${glsl('#ff7a3c')},1.-S(.05+.012*uKick,gr));c=mix(c,${glsl('#4a0f33')},1.-S(.022+.006*uKick,gr));}}
    float hd=.055+.022*n2(vec2(p.x*34.,3.))+.018*uBeat*step(.4,n2(vec2(p.x*20.,8.)))+.03*step(.8,h1(floor(p.x*40.)))*S(.3,1.-abs(fract(p.x*40.)-.5)*2.); c=mix(c,${glsl('#7a1a48')},1.-S(hd,y)); c=mix(c,${glsl('#ff9a4a')},.25*smoothstep(.2,.0,y)*(1.-step(y,hd))); if(y<0.)c=${glsl('#c22a4e')};` }));
  add(ground({ y: -0.75, frag: `c=mix(${glsl('#4a0f33')},${glsl('#5e1540')},n2(q*2.)); c=mix(c,${glsl('#c22a4e')},smoothstep(25.,95.,d));` }));
  const path = new THREE.Group(); path.name = 'path'; scene.add(path);
  path.add(ground({ width: 2.9, y: -0.14, frag: `float x=q.x/uLane; c=${glsl('#2e0a26')}; c=mix(c,${glsl('#fff1cf')},band(1.36,1.43,abs(x))); c=mix(c,${glsl('#c22a4e')},smoothstep(30.,100.,d));` }));
  for (const k of [-1, 1]) path.add(ground({ dim: 0.5, width: 1.16, x: k * 0.625, y: -0.1, order: 1, frag: `vec2 l=vec2(q.x/uLane-(${(k * 0.625).toFixed(3)}),q.y); vec2 g=vec2(l.x/.29+2.,l.y/1.16),t=floor(g),f=fract(g); float on=step(.66,h2(t+uCount*vec2(1.7,3.1))),far=1.-smoothstep(12.,46.,d); vec3 A=${glsl(k < 0 ? '#ff8f2e' : '#1fb8bd')},B=${glsl(k < 0 ? '#ffd04a' : '#7af0dc')}; c=mix(A*.62,mix(A,B,uBeat),mix(.33,on,far)); float gap=max(S(.93,f.y),S(.92,abs(f.x-.5)*2.)); c=mix(c,${glsl('#2e0a26')},gap*far); c=mix(c,B,uHit.${k < 0 ? 'x' : 'y'}*.8*(1.-smoothstep(0.,14.,d))); c=mix(c,${glsl('#c22a4e')},smoothstep(30.,100.,d)*.9);` }));
  // the crowd: three people drawn once, two arms up, copied hundreds of times
  const COL = ['#ff5f6d', '#ff9a3d', '#ffd04a', '#d13f8a', '#8a3fb0', '#2fb5b5', '#fff1cf'], SK = ['#7a3b2e', '#c9805a', '#f0b48a'];
  const man = (sk, pose) => { const s = new Solid(); s.cyl(0.17, 0.24, 0.75, 8, { tint: 1, at: [0, 0.45, 0] }).ball(0.17, { c: sk, at: [0, 1.02, 0] }, 10).ball(0.185, { c: pose === 1 ? '#ffd04a' : '#2e0a26', at: [0, 1.07, 0.03], s: [1, 0.85, 1] }, 10);
    const arm = (k, x, y, l) => s.tube([[k * 0.19, 0.72, 0], [k * (0.19 + x * 0.6), 0.72 + y * 0.45, 0], [k * (0.19 + x), 0.72 + y, 0]], 0.055, { c: sk }, 5, 5).ball(0.075, { c: sk, at: [k * (0.19 + x), 0.76 + y, 0] }, 6);
    arm(-1, 0.18, pose === 2 ? -0.35 : 0.72); arm(1, pose === 1 ? 0.05 : 0.22, 0.75); if (pose === 1) s.box(0.1, 0.17, 0.03, { c: '#fff6e0', glow: 1, at: [0.24, 1.62, 0.02] }); return s.geo(); };
  [0, 1, 2].forEach((p) => { const r = rng(50 + p), I = []; for (let i = 0; i < 150; i++) { const k = r() < 0.5 ? -1 : 1, x = 2.0 + Math.pow(r(), 1.2) * 7.5; I.push({ x: k * x, y: -0.75 + (x - 2) * 0.05, z: r() * 120, ry: (r() - 0.5) * 0.7, s: 0.95 + r() * 0.3, tint: COL[(r() * 7) | 0], seed: r() }); }
    add(stream(man(SK[p], p), I, 120, { deform: `float ph=step(.35,seed); float j=abs(sin((uTime*.0+seed*.5)*3.14)); float hop=(1.-pow(1.-uBeat,2.))*.0+ (1.-uBeat)*uBeat*4.; off.y+=hop*(.22+.3*uKick)*mix(.45,1.,seed); if(p.y>.7) p.x+=.09*sin(uTime*5.+seed*30.)*(p.y-.7); p.y*=1.+.06*(1.-uBeat);`, frag: 'c=mix(c,vec3(1.,.72,.42),.55*smoothstep(.2,.9,n.y)*(1.-glow));' })); });
  // trusses with lamps, and beams of light
  const tr = new Solid(), W = 2.5, H = 5.0, IN = '#2e0a26', TR = [], BM = [], LG = [];
  const bar = (a, b, r = 0.035) => tr.tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], r, { c: IN, c2: '#7a1a48' }, 1, 5);
  for (const k of [-1, 1]) { for (const o of [-0.14, 0.14]) bar([k * W + o, -0.7, 0], [k * W + o, H, 0]); for (let y = 0; y < 9; y++) bar([k * W + (y % 2 ? -0.14 : 0.14), -0.7 + y * 0.63, 0], [k * W + (y % 2 ? 0.14 : -0.14), -0.07 + y * 0.63, 0], 0.022); }
  for (const o of [0, 0.3]) bar([-W - 0.14, H - 0.3 + o, 0], [W + 0.14, H - 0.3 + o, 0]); for (let x = 0; x < 14; x++) bar([-W + x * 0.36, H - (x % 2 ? 0 : 0.3), 0], [-W + (x + 1) * 0.36, H - (x % 2 ? 0.3 : 0), 0], 0.02);
  const LX = [-1.8, -0.6, 0.6, 1.8]; for (const x of LX) tr.cyl(0.1, 0.17, 0.3, 10, { c: '#4a0f33', at: [x, H - 0.5, 0.05] }).ball(0.13, { c: '#fff6d8', glow: 1, at: [x, H - 0.64, 0.05] }, 8);
  for (let i = 0; i < 8; i++) { TR.push({ z: i * 15 }); LX.forEach((x, j) => { const t = ['#ffd04a', '#ff7ab0', '#7af0dc', '#ff8f2e'][(i + j) % 4]; BM.push({ x, y: H - 0.64, z: i * 15, tint: t, seed: (j + i * 0.5) % 4 / 4 }); LG.push({ x, y: H - 0.66, z: i * 15 - 0.1, s: 1.5, tint: t }); }); }
  add(stream(tr.geo(), TR, 120)); add(lights(LG, 120, { power: 0.75, deform: 'p*=.7+.7*uBeat;' }));
  const cone = new THREE.ConeGeometry(1.0, 6.5, 18, 1, true); cone.translate(0, -3.25, 0);
  add(stream(new Solid().add(cone, { tint: 1, glow: 1 }).geo(), BM, 120, { add: true, order: 4, side: THREE.DoubleSide, deform: 'float an=.75*sin(uTime*1.1+seed*6.28+off.x); p.xy=rot(an)*p.xy;', frag: 'a=.17*smoothstep(-6.5,-.2,vP.y)*(.55+.9*uMid);a*=smoothstep(2.,12.,vD);' }));
  // flames on the first beat of the bar
  const fl = new Solid(); for (const [w, h, c, z] of [[0.55, 2.6, '#ff5a2e', 0], [0.38, 1.9, '#ff9f2e', 0.05], [0.2, 1.2, '#fff1a8', 0.1]]) fl.cut([[-w * 0.4, 0], [-w, h * 0.35], [-w * 0.45, h * 0.5], [-w * 0.55, h * 0.78], [0, h], [w * 0.35, h * 0.66], [w * 0.6, h * 0.55], [w, h * 0.3], [w * 0.4, 0]], 0.02, { c, glow: 1, at: [0, 0, z] });
  add(stream(fl.geo(), Array.from({ length: 16 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * 1.95, y: -0.6, z: (i >> 1) * 15 + 7.5 })), 120, { deform: 'float bb=smoothstep(.02,.4,uBar); p.x+=.14*sin(uTime*14.+p.y*4.+seed*9.)*p.y*.5; p.xy*=vec2(.4+.6*bb,bb*(.9+.14*sin(uTime*23.+seed*30.)));' }));
  // paper rain
  const pp = new Solid().box(0.11, 0.07, 0.008, { tint: 1, glow: 0.4 }), PR = []; for (let i = 0; i < 240; i++) PR.push({ x: (R() - 0.5) * 11, y: R() * 8, z: R() * 60, tint: COL[(R() * 7) | 0] });
  add(stream(pp.geo(), PR, 60, { deform: 'float ta=uTime*(3.+seed*4.)+seed*40.; p.yz=rot(ta)*p.yz; ry=ta*.7; off.y=7.5-mod(uTime*(.9+seed*.7)+aOff.y,8.3); off.x+=.4*sin(uTime*1.4+seed*50.);' }));
}
