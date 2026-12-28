// Paints the big pictures of the space version once, here, with far more work than a phone could do while playing.
// node dipingi.cjs OUTFOLDER name[,name…]   (then dipingi.py makes them small enough to travel)
const { chromium } = require('playwright'), fs = require('fs');
const N = /* glsl */`
float hs(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
const mat3 M=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fb(vec3 p,int o){float a=.5,s=0.;for(int i=0;i<10;i++){if(i>=o)break;s+=a*n3(p);p=M*p*2.03+vec3(17.1,3.7,9.2);a*=.5;}return s;}
float rd(vec3 p,int o){float a=.5,s=0.,w=1.;for(int i=0;i<10;i++){if(i>=o)break;float n=1.-abs(n3(p)*2.-1.);n*=n;s+=a*n*w;w=clamp(n*1.6,0.,1.);p=M*p*2.07+vec3(5.3,11.7,2.1);a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 v3(vec3 p,int o){return vec3(fb(p,o),fb(p+vec3(31.4,7.7,2.2),o),fb(p+vec3(5.1,19.3,41.7),o))-.5;}
`;
const BALL = 'float lo=uv.x*6.2831853,la=(uv.y-.5)*3.14159265;vec3 P=vec3(sin(lo)*cos(la),sin(la),cos(lo)*cos(la));';
/** A cloud of gas with depth: light crosses it, dust stops it. DEN: how thick at q; COL: its colours. */
const cloud = ({ thr, k, A, B, C, star, seed, warp = 0.9, sc = 1.5, dust = 0.8, gain = 1, base = '.006,.008,.018' }) => `
float den(vec3 p){vec3 q=p*${sc.toFixed(2)}+vec3(${seed});vec3 w=v3(q*.9,4);q+=w*${warp.toFixed(2)}*2.;float f=fb(q,8)*.62+rd(q*1.3+w,6)*.42;return max(0.,f-${thr.toFixed(2)});}
void main(){vec2 uv=gl_FragCoord.xy/uFull+uOffs/uFull;vec2 s=uv*2.-1.;vec3 r=normalize(vec3(s,1.7)),c=vec3(0.);float T=1.,z=.5+.03*hs(vec3(gl_FragCoord.xy+uOffs,1.));vec3 S=vec3(${star});
 for(int i=0;i<46;i++){vec3 p=r*z;float d=den(p);if(d>.001){vec3 l=S-p;float D=length(l);l/=D;float sh=den(p+l*.05)+den(p+l*.13)*1.6+den(p+l*.3)*2.4;float li=exp(-sh*5.)/(.12+D*D*2.2);
  vec3 em=mix(vec3(${A}),vec3(${B}),smoothstep(.0,.30,d))*(.16+li*1.15)+vec3(${C})*pow(li,1.6)*.55;float du=smoothstep(.40,.62,fb(p*2.6+vec3(9.,${seed.split(',')[0]},2.),5))*${dust.toFixed(2)};em*=1.-du*.85;
  float a=1.-exp(-d*${k.toFixed(1)}*.055*(1.+du*3.));c+=T*a*em;T*=1.-a;if(T<.02)break;}z+=.055;}
 c+=T*vec3(${base});c=pow(max(c*${gain.toFixed(2)},0.),vec3(1.12));c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.6)*.8);gl_FragColor=vec4(c,1.);}`;
const JOBS = {
  neb_terra: [1536, 1536, cloud({ thr: .505, k: 26, gain: 3.4, A: '.12,.22,.62', B: '.70,.46,.44', C: '1.,.76,.52', star: '.05,.35,1.9', seed: '3.,1.,7.', dust: .9 })],
  neb_anelli: [1536, 1536, cloud({ thr: .49, k: 24, gain: 3.6, A: '.04,.30,.44', B: '.52,.16,.52', C: '.55,.95,1.', star: '-.35,.45,1.6', seed: '14.,6.,3.' })],
  neb_buco: [1536, 1536, cloud({ thr: .51, k: 26, A: '.36,.07,.05', B: '.75,.26,.08', C: '1.,.70,.35', star: '.0,.2,2.', seed: '21.,8.,4.', base: '.006,.007,.013' })],
  neb_galassia: [1536, 1536, cloud({ thr: .50, k: 26, gain: 2.0, A: '.16,.10,.58', B: '.80,.16,.50', C: '1.,.62,.80', star: '.45,.60,1.4', seed: '31.,2.,9.' })],
  // the pillars: three columns of dust, taller than worlds, worn away by the young stars above them
  pilastri: [1536, 1536, `vec3 W;
   float pil(vec3 p,vec3 q){float k=0.;for(int j=0;j<4;j++){vec4 a=j==0?vec4(-.26,.46,1.55,.165):j==1?vec4(.06,.12,1.75,.115):j==2?vec4(.36,-.10,1.45,.105):vec4(-.62,-.12,1.95,.14);float dy=a.y-p.y,ax=a.x+(j==2?-.16:.12)*dy+W.x*.20+sin(p.y*3.+float(j)*2.)*.035,r=a.w*(.62+.42*max(0.,dy));vec2 h=vec2(length(vec2(p.x-ax,(p.z-a.z)*.8))/r,max(0.,-dy)/(a.w*1.1));k=max(k,1.55-length(h));}
     float f=(fb(q*2.4+W*2.,7)-.5)*2.4+(rd(q*3.1+W,7)-.42)*1.5+(rd(q*11.+W*3.,5)-.42)*.75;return smoothstep(.22,.74,k+f*.46);}
   vec2 den(vec3 p){vec3 q=p*1.5+vec3(4.,2.,8.);W=v3(q*.9,4);vec3 g=q+W*1.9;float f=fb(g,7)*.62+rd(g*1.2+W,5)*.42;return vec2(max(0.,f-.575)*.95*smoothstep(1.05,1.6,p.z+.5*p.y),p.y>.95?0.:pil(p,q));}
   void main(){vec2 uv=(gl_FragCoord.xy+uOffs)/uFull,s=uv*2.-1.;vec3 r=normalize(vec3(s.x,s.y,1.7)),c=vec3(0.);float T=1.,z=.95+.03*hs(vec3(gl_FragCoord.xy+uOffs,1.));vec3 S=vec3(.20,.86,1.5);
    for(int i=0;i<42;i++){vec3 p=r*z;vec2 d=den(p);if(d.x+d.y>.002){vec3 l=S-p;float D=length(l);l/=D;vec2 a1=den(p+l*.035),a2=den(p+l*.11);float sh=a1.y*1.2+a2.y*1.9+(a1.x+a2.x)*2.2,li=exp(-sh*2.9)/(.18+D*D*1.35);
      vec3 gas=mix(vec3(.03,.22,.42),vec3(.62,.12,.46),smoothstep(-.15,.55,-p.y+W.y*2.2+.1))*(.22+1.25*li)+vec3(1.,.70,.80)*pow(li,2.)*.10;vec3 dust=vec3(.034,.016,.040)+mix(vec3(.85,.20,.16),vec3(1.,.74,.42),clamp(li*.55,0.,1.))*pow(li,1.35)*.62;
      float a=1.-exp(-(d.x*1.5+d.y*9.)*.045*4.);vec3 em=(gas*d.x*1.5*2.6+dust*d.y*9.)/(d.x*1.5+d.y*9.+1e-4);c+=T*a*em;T*=1.-a;if(T<.02)break;}z+=.030;}
    vec2 sp=S.xy/S.z*1.7,e=s-sp;float D=length(e),hz=fb(vec3(s*2.2,3.)+v3(vec3(s*2.,1.),5)*1.6,8);vec3 bg=vec3(.10,.32,.66)*exp(-D*1.10)*(.30+1.5*hz)+vec3(.72,.16,.48)*exp(-length(s-vec2(.1,-.45))*1.25)*(.10+1.9*hz*hz)+vec3(.9,.95,1.)*exp(-D*5.5)*.5+vec3(.006,.008,.020);
    c+=T*bg;c=c*1.35;c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.6)*.7);gl_FragColor=vec4(sqrt(max(c,0.)),1.);}`],
  // the gas giant: every point is followed backwards along the winds, so the bands curl and tear like real ones
  gigante: [3072, 1536, `float psi(vec3 p){return fb(p*vec3(5.,8.,5.),4)*.20+fb(p*17.+4.,4)*.055;}
   void main(){vec2 uv=(gl_FragCoord.xy+uOffs)/uFull;${BALL}vec3 p=P,O=normalize(vec3(sin(2.55)*cos(-.36),sin(-.36),cos(2.55)*cos(-.36)));float e=.004;
    for(int i=0;i<18;i++){float y=asin(clamp(p.y,-1.,1.));vec3 ea=normalize(vec3(p.z,0.,-p.x)+1e-5),no=cross(p,ea);float s0=psi(p);float gx=(psi(p+ea*e)-s0)/e,gy=(psi(p+no*e)-s0)/e;float ed=.35+.65*pow(abs(cos(y*11.+sin(y*7.)*.8)),2.);
      vec3 v=ea*(sin(y*11.+sin(y*7.)*.8)*2.4*smoothstep(1.5,.7,abs(y))+gy*ed)-no*gx*ed;vec3 q=p-O;float R=length(q*vec3(.62,1.15,.62));v=mix(v,cross(p,q)*(-26.),exp(-R*R*60.));p=normalize(p-v*.0085);}
    float y=asin(clamp(p.y,-1.,1.));vec3 st=p*vec3(3.,15.,3.);float d=fb(st+v3(st,4),8),f=fb(vec3(y*16.,3.,1.),4),g=rd(p*vec3(9.,30.,9.),6),b=sin(y*11.+1.1+f*2.2)*.5+.5,b2=sin(y*27.+f*3.)*.5+.5;
    vec3 A=vec3(.25,.08,.09),B=vec3(.74,.33,.18),C=vec3(.98,.82,.62),D=vec3(.36,.42,.58);vec3 c=mix(A,B,smoothstep(.05,.55,b*.7+(d-.5)*.9+.1));c=mix(c,C,smoothstep(.42,.95,b*.8+(d-.5)*1.1));c=mix(c,D,smoothstep(.60,.98,b2*.6+(d-.5)*1.2+.1)*.45);c*=.62+.80*d;c+=vec3(.95,.72,.50)*pow(g,2.5)*.30;
    float R=length((P-O)*vec3(.62,1.15,.62));c=mix(c,mix(vec3(.62,.13,.06),vec3(1.,.56,.30),fb(p*vec3(16.,30.,16.),6)*1.25),smoothstep(.17,.11,R)*.85);c=mix(c,vec3(1.,.92,.80),exp(-pow((R-.182)*50.,2.))*.45);
    c=mix(c,vec3(.34,.30,.38)*(.55+d),smoothstep(.95,1.35,abs(asin(P.y))));gl_FragColor=vec4(pow(c,vec3(1.2))*1.12,1.);}`],
  luna: [2048, 1024, `void main(){vec2 uv=(gl_FragCoord.xy+uOffs)/uFull;${BALL}float H=fb(P*3.,9)*.9+rd(P*6.,8)*.35,ray=0.;
    for(int o=0;o<6;o++){float s=2.2*pow(1.85,float(o));vec3 g=P*s+float(o)*11.3,id=floor(g);for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 n=id+vec3(x,y,z);float h=hs(n+3.);if(h<.42)continue;vec3 c=n+vec3(hs(n),hs(n+7.),hs(n+13.));float R=.16+.36*hs(n+5.)*h,d=length(g-c)/R;float a=1.15-.09*float(o);
      if(d<1.)H+=(d*d-1.)*.16*a*(.7+.3*n3(P*60.));H+=exp(-pow((d-1.05)*6.,2.))*.13*a;if(d<.22&&R>.35)H+=(.22-d)*.4;if(h>.94)ray+=exp(-d*.75)*pow(n3(normalize(g-c)*9.+n),3.)*.9;}}
    float m=smoothstep(.40,.62,fb(P*1.7+4.,6));float v=mix(.30,.62,m)+(H-.5)*.42+ray*.30;vec3 c=mix(vec3(.80,.78,.80),vec3(.95,.88,.80),fb(P*2.+9.,4))*v;gl_FragColor=vec4(c,clamp(.5+(H-.55)*.42,0.,1.));}`],
  ghiaccio: [2048, 1024, `void main(){vec2 uv=(gl_FragCoord.xy+uOffs)/uFull;${BALL}vec3 w=v3(P*2.2,6),w2=v3(P*5.+w*2.,5);float h=fb(P*2.6+w*1.6,9),cr=0.;for(int o=0;o<4;o++){float s=2.6*pow(1.9,float(o));vec3 q=P*s+w*1.2+float(o)*7.;cr=max(cr,pow(1.-abs(n3(q)*2.-1.),26.)*(1.-.14*float(o)));}float fr=rd(P*7.+w2*1.5,8);
    vec3 c=mix(vec3(.02,.13,.26),vec3(.10,.46,.60),smoothstep(.30,.66,h));c=mix(c,vec3(.62,.88,.94),smoothstep(.50,.72,h+fr*.18));c=mix(c,vec3(.95,.99,1.),smoothstep(.40,.8,fr)*.5+smoothstep(.70,.86,abs(uv.y-.5)*2.+h*.25));c=mix(c,mix(vec3(.55,.22,.30),vec3(.10,.75,.85),h),cr*.62);gl_FragColor=vec4(c,clamp(h*.5+fr*.4-cr*.3,0.,1.));}`],
  galassia: [2560, 2560, `void main(){vec2 uv=(gl_FragCoord.xy+uOffs)/uFull;vec2 s=uv*2.-1.;float r=length(s);vec3 w0=v3(vec3(s*2.4,2.),6),w1=v3(vec3(s*8.,5.),5);vec2 t=s+w0.xy*.17*smoothstep(0.,.3,r)+w1.xy*.030;float R=length(t)+1e-4,a=atan(t.y,t.x);float ph=a*2.-log(R)*5.2;
    float arm=pow(.5+.5*cos(ph),1.7),arm2=pow(.5+.5*cos(ph+2.2),4.)*.55,A=max(arm,arm2);float f1=fb(vec3(t*9.,5.),9),f2=rd(vec3(t*13.+w1.xy*2.,8.),8),f3=fb(vec3(t*34.,3.),7);float fall=exp(-r*2.5)*smoothstep(1.,.62,r);
    float D=(A*(.12+1.7*f1*f1+.5*f3*f3)+.05)*fall;float lane=smoothstep(.30,.72,f2*(.45+.75*pow(.5+.5*cos(ph+.95),2.)))*smoothstep(.03,.16,r);
    vec3 blue=vec3(.30,.52,1.),vio=vec3(.62,.30,.98),gold=vec3(1.,.74,.42);vec3 c=mix(blue,vio,smoothstep(.36,.62,fb(vec3(t*3.,1.),5)))*D*3.1;c+=gold*exp(-r*6.2)*(.55+.6*f1);
    float hii=smoothstep(.60,.78,fb(vec3(t*20.,1.),7))*arm*smoothstep(.10,.2,r);c+=vec3(1.,.22,.42)*hii*fall*6.;c+=vec3(1.,.75,.85)*pow(hii,3.)*fall*9.;c=mix(c,vec3(.10,.035,.03)*D*3.+vec3(.20,.09,.05)*exp(-r*7.),lane*.86);
    for(int o=0;o<3;o++){vec2 g=(uv+float(o)*.37)*(420.+float(o)*330.);vec2 i=floor(g);float h=hs(vec3(i,float(o)));vec2 q=fract(g)-.5-(vec2(hs(vec3(i,7.)),hs(vec3(i,9.)))-.5)*.7;float th=1.-(.02+.30*D);if(h>th)c+=mix(blue+.25,mix(vec3(1.),gold,hs(vec3(i,3.))),.6)*exp(-dot(q,q)*26.)*pow(hs(vec3(i,5.)),4.)*(.35+2.2*fall)*(1.-lane*.5);}
    gl_FragColor=vec4(pow(c,vec3(1.1)),1.);}`],
  // the disc of the black hole, unrolled: across = around, up = outwards; torn into threads by the turning
  fuoco: [2048, 1024, `void main(){vec2 uv=(gl_FragCoord.xy+uOffs)/uFull;float a=uv.x*6.2831853,r=uv.y;float s=0.,k=0.;for(int o=0;o<3;o++){float n=1.+float(o)*1.0;float tw=a+r*(3.+float(o)*2.2);vec3 p=vec3(cos(tw)*1.3*n,sin(tw)*1.3*n,r*(20.+float(o)*26.));vec3 w=v3(p*vec3(1.,1.,.35),4)*1.4;s+=rd(p+w,7)*(.55-.13*float(o));k+=fb(p*vec3(1.,1.,.5)+w*1.6,7)*(.5-.1*float(o));}
    float b=fb(vec3(cos(a)*.9,sin(a)*.9,r*3.+5.),5);gl_FragColor=vec4(clamp(pow(s*1.05,1.35)*(.55+b),0.,1.),clamp(k*.95,0.,1.),b,1.);}`],
};
(async () => {
  const [, , out, names] = process.argv, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
  for (const n of names.split(',')) {
    const k = +(process.env.K || 1), [w, h, f] = JOBS[n].map((x) => (typeof x === 'number' ? Math.round(x * k) : x)), t0 = Date.now();
    const url = await p.evaluate(async ([w, h, f]) => {
      const T = 256, c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false }), big = new ImageData(w, h), px = new Uint8Array(T * T * 4);
      const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; }, pr = g.createProgram();
      g.attachShader(pr, sh(g.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}')); g.attachShader(pr, sh(g.FRAGMENT_SHADER, f)); g.linkProgram(pr); g.useProgram(pr);
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      g.uniform2f(g.getUniformLocation(pr, 'uFull'), w, h); const uo = g.getUniformLocation(pr, 'uOffs'); g.viewport(0, 0, T, T);
      for (let y = 0; y < h; y += T) for (let x = 0; x < w; x += T) { g.uniform2f(uo, x, y); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, 0, T, T, g.RGBA, g.UNSIGNED_BYTE, px); for (let j = 0; j < T && y + j < h; j++) big.data.set(px.subarray(j * T * 4, j * T * 4 + Math.min(T, w - x) * 4), ((h - 1 - y - j) * w + x) * 4); }
      let s = ''; const d = big.data; for (let i = 0; i < d.length; i += 32766) s += btoa(String.fromCharCode(...d.subarray(i, i + 32766))); return s;
    }, [w, h, 'precision highp float;uniform vec2 uFull,uOffs;' + N + f]);
    fs.writeFileSync(`${out}/${n}.${w}x${h}.raw`, Buffer.concat(url.match(/.{1,43688}/g).map((x) => Buffer.from(x, 'base64')))); console.log(n, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
  await b.close();
})().catch((e) => { console.error(String(e).slice(0, 1500)); process.exit(1); });
