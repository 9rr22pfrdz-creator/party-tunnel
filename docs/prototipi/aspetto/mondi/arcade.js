// «Sala giochi»: a sweet world made of little cubes. The hills are the bars of an equaliser, hearts and stars go round, a pixel planet keeps the beat.
import { Solid, stream, ground, sky, glsl, rng, THREE } from '../kit.js';
export const look = { fog: '#ffc9e0', fogR: [26, 100], shade: '#9a7fd6', sun: [0.35, 0.85, 0.45], notes: 'pixel', ui: '#3a1a78', step: 6 };
const PIC = {
  heart: ['.xx...xx.', 'xwxx.xxxx', 'xwxxxxxxx', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....'],
  star: ['....x....', '...xwx...', '...xxx...', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '..xxxxx..', '.xx...xx.', '.x.....x.'],
  gem: ['..xxxxx..', '.xwwxxxx.', 'xxwxxxxxx', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....'],
  note: ['...xxxxxx', '...xwwwwx', '...xxxxxx', '...x....x', '...x....x', '.xxx..xxx', 'xxxx.xxxx', '.xx...xx.'],
};
export function build(scene) {
  const R = rng(9), add = (m) => { scene.add(m); return m; };
  add(sky({ head: `float cl(vec2 p,float s,float th){p.x+=uTime*s;vec2 g=floor(p*46.)/46.;float n=n2(vec2(g.x*3.1,g.y*8.+s*90.))*.7+n2(g*17.)*.3;return step(th,n);}`,
    frag: `vec2 g=floor(p*46.)/46.; float y=g.y; c=mix(${glsl('#ffe3c2')},${glsl('#ffb3d4')},smoothstep(.0,.3,y)); c=mix(c,${glsl('#c58bf0')},smoothstep(.25,.7,y)); c=mix(c,${glsl('#7d5be6')},smoothstep(.6,1.1,y)); c=floor(c*22.+.5)/22.;
    vec2 q=(p-vec2(.0,.24))/(1.+.035*uBeat); vec2 h=(floor(q*34.)+.5)/34.; float r=length(h); vec3 pl=mix(${glsl('#ff6fb1')},${glsl('#ff9ed0')},step(.0,h.y+h.x*.4-.02)); pl=mix(pl,${glsl('#d94f9f')},step(.21,r)); pl=mix(pl,${glsl('#fff2f8')},step(length(h-vec2(-.09,.1)),.045)); pl=mix(pl,${glsl('#d94f9f')},step(length(h-vec2(.08,-.07)),.05)+step(length(h-vec2(.12,.09)),.03));
    float ring=abs(h.y-h.x*.28); vec2 e=vec2(h.x,(h.y-h.x*.28)*3.4); float er=length(e); bool rg=er>.32&&er<.43; bool front=h.y-h.x*.28<0.;
    if(rg&&!front) c=${glsl('#ffe27a')}; if(r<.24) c=pl; if(rg&&(front||r>=.24)) c=mix(${glsl('#fff3b8')},${glsl('#ffb84a')},step(.375,er));
    float w=cl(p*vec2(1.,1.),.012,.66)*step(.34,y); c=mix(c,vec3(1.),w*.75); vec2 s=floor(p*60.); c=mix(c,vec3(1.),step(.988,h2(s))*step(.5,y)*step(.4,fract(uTime*.5+h1(s.x))));
    float hl=floor((n2(vec2(g.x*4.+5.,2.))*.13+.015+.03*uMid)*46.)/46.; c=mix(c,${glsl('#c79bf5')},step(y,hl)); if(p.y<0.)c=${glsl('#ffc9e0')};` }));
  add(ground({ y: -0.5, frag: `vec2 t=floor(q/1.4); float k=mod(t.x+t.y,2.); c=mix(${glsl('#8f6bf0')},${glsl('#a783fa')},k); float pu=step(.86,h2(t+floor(uCount*.5)*3.)); c=mix(c,${glsl('#ff8ad0')},pu*uBeat*.8); c=mix(c,${glsl('#ffc9e0')},smoothstep(24.,95.,d));` }));
  const path = new THREE.Group(); path.name = 'path'; scene.add(path);
  for (const k of [-1, 1]) {
    const A = k < 0 ? '#ff9f45' : '#22b8d6', B = k < 0 ? '#ffb765' : '#4ccfe6';
    path.add(ground({ dim: 0.5, width: 1.14, x: k * 0.625, y: -0.1, order: 1, frag: `vec2 l=vec2((q.x/uLane-(${(k * 0.625).toFixed(3)}))/.57,q.y/.57); vec2 t=floor(vec2(l.x*2.+2.,l.y*2.)); float m=mod(t.x+t.y,2.); float soft=smoothstep(50.,14.,d); c=mix(${glsl(A)},${glsl(B)},mix(.5,m,soft)); vec2 f=fract(vec2(l.x*2.,l.y*2.)); c=mix(c,vec3(1.),step(.86,f.y)*.28*soft); float e=abs(l.x); c=mix(c,${glsl('#fff6ff')},step(.9,e)); float run=step(fract(q.y/12.-uTime*.0),.5); c=mix(c,vec3(1.),uHit.${k < 0 ? 'x' : 'y'}*.6*(1.-smoothstep(0.,14.,d))); c=mix(c,${glsl('#ffc9e0')},smoothstep(28.,95.,d)*.9);` }));
    const side = new Solid().box(0.02, 0.4, 0.6, { tint: 1 }).geo(); void side;
  }
  // the hills: columns that follow the music
  const cube = new Solid().box(1, 1, 1, { tint: 1, at: [0, 0.5, 0] }).geo(), C = [], pal = [['#ff7eb6', '#ff9cc8'], ['#8d6bff', '#a98cff'], ['#4fd3ff', '#7fe2ff'], ['#ffd257', '#ffe07f'], ['#5fe0b0', '#87edc6']];
  for (let z = 0; z < 40; z++) for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const g = Math.floor(z / 4) * 2 + k * 3 + (s > 0 ? 1 : 0), p = pal[g % 5]; C.push({ x: s * (3.1 + k * 1.5), y: -0.5, z: z * 1.5 * 2, s: [1.42, 0.7 + k * 0.75 + R() * 0.9, 1.42 * 2], tint: p[(z + k) % 2], seed: R() }); }
  add(stream(cube, C, 120, { deform: `float lev=mix(mix(uKick,uMid*1.3,step(.33,seed)),uHigh*1.8,step(.66,seed)); scl.y*=.55+1.25*lev+.12*sin(uTime*2.+seed*30.); scl.y=floor(scl.y*4.+.5)/4.+.25; scl.y=max(.25,scl.y);`,
    frag: `if(n.y>.5) c=mix(c,vec3(1.),.42); else { float st=fract(vW.y*2.); c*=1.-.12*step(.5,st); c=mix(c,vec3(1.),.25*step(.9,fract((vW.y+.5)*2.))); }` }));
  // gates of blocks
  const G = [], blk = new Solid().box(0.5, 0.5, 0.5, { tint: 1 }).box(0.3, 0.3, 0.54, { tint: 1, glow: 0.7 }).geo(), gp = ['#ff5fa8', '#ffd257', '#4fd3ff', '#8d6bff'];
  for (let i = 0; i < 10; i++) { const c = gp[i % 4], d = gp[(i + 1) % 4]; let j = 0; const b = (x, y) => G.push({ x: x * 0.52, y: y * 0.52 - 0.2, z: i * 12, tint: j++ % 2 ? c : d, seed: j % 2 ? 0.25 : 0.75 });
    for (let y = 0; y < 9; y++) { b(-4.8, y); b(4.8, y); } for (let x = -3; x <= 3; x++) b(x * 1.0, 11); for (const s of [-1, 1]) { b(s * 4.3, 9); b(s * 4, 10); } }
  add(stream(blk, G, 120, { deform: 'p*=1.+.16*uBeat*step(.5,seed)+.16*(1.-uBeat)*step(seed,.5)*.6;' }));
  // toys in the air
  for (const [name, c, n, sd] of [['heart', '#ff4f8b', 7, 3], ['star', '#ffc93c', 8, 5], ['gem', '#2fd6c3', 6, 7], ['note', '#6b45f0', 6, 11]]) {
    const s = new Solid(), P = PIC[name], u = 0.17; P.forEach((r, y) => [...r].forEach((q, x) => { if (q !== '.') s.box(u, u, u * 2.2, { c: q === 'w' ? '#ffffff' : c, at: [(x - (r.length - 1) / 2) * u, (P.length / 2 - y) * u, 0], glow: 0.25 }); }));
    const r = rng(sd), I = []; for (let i = 0; i < n; i++) { const k = r() < 0.5 ? -1 : 1; I.push({ x: k * (3 + r() * 5), y: 3.6 + r() * 4, z: (i + r()) * 120 / n, s: 0.8 + r() * 0.6 }); }
    add(stream(s.geo(), I, 120, { deform: 'ry=uTime*1.3+seed*20.; off.y+=.35*sin(uTime*1.6+seed*17.)+.25*uBeat;' }));
  }
}
