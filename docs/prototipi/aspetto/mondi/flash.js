// The third family, "Flash": everything flat. One colour at a time fills the whole picture, big shapes tone on tone move on the beat, what stands
// beside the lane is black with a lit border. How it moves in time (measured on a film of a game of this kind): a colour stays for some seconds and slides
// slowly; before a change the picture falls into the black; then three or four colours in a row, each on a blow of the music, and the last one stays.
// On the plain beat only the white shapes pulse. At the drop a wall of colour arrives with the beat. The lane stays black: the blocks are always on the dark.
import { THREE, U, ground, rgb } from '../kit.js';
import { createBlow, DROPS } from './colpo.js';

const v = (value) => ({ value }), SLOTS = 22, BACK = 3, EACH = 6, WALL = 0.5;
const PAL = {      // dark, tone, lit border, accent (never yellow nor sea green: those are the hands), how far the colour slides (degrees)
  viola: ['#1d0254', '#5a18cc', '#d9c6ff', '#ff3fc8', 26], fucsia: ['#410237', '#b50c90', '#ffc4f0', '#7a5bff', 24], blu: ['#03146a', '#1746e6', '#c2d6ff', '#ff4f9a', 28],
  indaco: ['#0a0638', '#3a2bd6', '#cfd2ff', '#ff6a3d', 24], magenta: ['#3a0125', '#d3127a', '#ffd0ea', '#4f7bff', -30], ottanio: ['#02283a', '#0a7fb0', '#c6f0ff', '#ff4fa3', 22], oro: ['#3d1700', '#e06a00', '#ffe9c4', '#c23bff', -14], ghiaccio: ['#0c1430', '#5a78c8', '#ffffff', '#ff4f6d', 16], prugna: ['#24013f', '#8a1fd0', '#f0d0ff', '#ff7a3d', -26], cremisi: ['#38000f', '#e0123a', '#ffd6d6', '#7a4bff', 14], nero: ['#050509', '#17172b', '#ffffff', '#b04bff', 30],
  rosso: ['#46040f', '#c8142f', '#ffd0c4', '#ff7a4a', -24], verde: ['#023a28', '#0a9660', '#c8ffe2', '#ff5078', -22], arancio: ['#471500', '#d94f0a', '#ffe0bd', '#ff3d5e', -16], notte: ['#0b0b1a', '#34345e', '#ffffff', '#ff3057', 20],
  // the night album: almost black, one neon at a time
  insegna: ['#09030f', '#c21fe0', '#f6d6ff', '#ff3a5e', 26], freno: ['#100306', '#ff1f3a', '#ffdcd6', '#6a5bff', 10], metro: ['#020617', '#1f5cff', '#d3e2ff', '#ff3a7a', 24], asfalto: ['#07080d', '#4d567a', '#ffffff', '#ff3048', 14], lampione: ['#0c0502', '#f0560e', '#ffe4d2', '#8a5bff', -10], via: ['#01100a', '#0fae58', '#d4ffe6', '#ff4d6d', -14], rosa: ['#10020b', '#ff2a8c', '#ffdcee', '#4f7bff', -20], gelo: ['#04080f', '#6f93e8', '#ffffff', '#ff3a7a', 12],
};
const F = {
  uP0: v([0, 1, 2, 3].map(() => new THREE.Vector3())), uP1: v([0, 1, 2, 3].map(() => new THREE.Vector3())), uPt: v(new THREE.Vector2()), uFront: v(999), uWallR: v(0), uWallC: v(0), uStepB: v(0), uAmp: v(0.6), uLv: v(0), uHold: v(0), uInv: v(0),
  uSeed: v(0), uPop: v(0), uCutL: v(new THREE.Vector4(0, 0, 0, 9)), uCutR: v(new THREE.Vector4(0, 0, 0, 9)), uT: v(0), uTi: v(0), uPer: v(6), uMix: v(new THREE.Vector3(1, 1, 1)), uEye: v(3), uTw: v(new THREE.Vector2(0.62, 0)), uGo: v(0), uLit: v(0.5), uAr: v(new THREE.Vector2()), uSl: v(new THREE.Vector2(1, 1)), uRise: v(-1), uDiag: v(0.9), uFoc: v(1),
};
const HEAD = /* glsl */`uniform vec3 uP0[4],uP1[4]; uniform vec2 uPt,uAr,uSl,uRes,uHor,uCam,uBend,uTw; uniform vec3 uMix,uHandL,uHandR; uniform vec4 uCutL,uCutR; uniform float uFront,uWallR,uWallC,uStepB,uAmp,uLv,uHold,uInv,uPop,uSeed,uT,uTi,uPer,uEye,uGo,uLit,uRise,uDiag,uFoc,uLane,uBeat,uKick,uMid,uHigh,uTime;
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); } float h1(float n){ return fract(sin(n*127.1)*43758.5453); } float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }`;
const SKY = /* glsl */`varying vec2 vU;
float S(float e,float x){ float w=fwidth(x)*.75+1e-5; return smoothstep(e-w,e+w,x); }
/** Half and half, with clean edges even when the bands are thin. x: how far along, y: the line between the two. */
vec2 two(float x){ float w=min(.5,fwidth(x)); float f=fract(x),t=abs(f-.5)*2.; float a=smoothstep(.5-w,.5+w,t); a=mix(a,.5,smoothstep(.30,.50,w)); return vec2(a,(1.-smoothstep(.02+w*.6,.04+w*1.8,abs(t-.5)))*(1.-smoothstep(.12,.3,w))); }
float LT=0.,AC=0.,BK=0.;                                   // what a pattern may add: lit border, accent, black
float cs(float a,float b,float w){ return smoothstep(a-w,a+w,b); }
vec2 twoW(float x,float w){ w=min(.5,w); float f=fract(x),t=abs(f-.5)*2.; float a=smoothstep(.5-w,.5+w,t); return vec2(mix(a,.5,smoothstep(.30,.50,w)),0.); }
float angW(float a){ return min(fwidth(a),fwidth(fract(a+.5))); }                 // the angle jumps behind: take the smaller step
float starsAt(vec2 p,float n,float k){ vec2 g=p*n,i=floor(g),f=fract(g)-.5; float h=h2(i+uSeed); vec2 o=(vec2(h2(i+3.1),h2(i+7.7))-.5)*.6; float s=.05+.12*h2(i+1.3); float on=step(1.-k,h)*(.45+.55*step(.5,h2(i+floor(uStepB)))); vec2 q=abs(f-o); return on*(1.-S(s,max(q.x,q.y))); }
float sqr(vec2 p){ p=abs(p); return pow(pow(p.x,5.)+pow(p.y,5.),.2); }
/** The night album: straight lines and grids. Each song has one figure of its own, seen in three ways: windows (16-18), trails (19-21), crossings (22-24), circuits (25-27). */
vec2 trails(vec2 q,float n,float len,float dir){ float y=q.y*n,l=floor(y),f=abs(fract(y)-.5),h=h1(l*1.7+uSeed),g=h1(l*3.1+uSeed),w=fwidth(y); float u=q.x*len*(.7+.6*g)-dir*uGo*(.35+.55*h)+h*9.,x=fract(u),uw=fwidth(u); float on=(1.-smoothstep(.20+.22*g-w,.20+.22*g+w,f))*smoothstep(0.,uw*1.5,x)*(1.-smoothstep(.72-uw,.72+uw,x));
  float head=on*(dir>0.?smoothstep(.62-uw,.62+uw,x):1.-smoothstep(.10-uw,.10+uw,x)); LT=max(LT,head*step(.30,h)); AC=max(AC,on*(1.-head)*step(.80,g)); return vec2(on*(.40+.75*h),0.); }
vec2 night(float id,vec2 p){ float B=uStepB,FB=floor(B),fb=B-FB;
  if(id<16.5){ vec2 g=vec2(p.x*9.+1.5,0.); float c=floor(g.x/3.),up=mod(c,2.)*2.-1.; g.y=p.y*6.5-up*B*(.25+.25*step(.5,h1(c+uSeed)))+h1(c*7.3+uSeed)*5.; vec2 i=floor(g),f=abs(fract(g)-.5); float w=fwidth(g.x)*.8,b=(1.-smoothstep(.33-w,.33+w,f.x))*(1.-smoothstep(.36-w,.36+w,f.y));      // columns of windows that slide past each other
    float h=h2(i*1.31+uSeed),n=h2(i*.71+uSeed+floor(B*.5+h)*.37),on=step(1.-uLit,n); float e=abs(g.x-c*3.-1.5); float bar=smoothstep(1.44-w,1.44+w,e); LT=b*on*step(.78,h); AC=b*on*step(h,.14); BK=max(bar,b*(1.-on)*.80); return vec2(mix(.16+.10*step(0.,up),(.55+.55*h)*(.8+.35*uBeat),b*on),0.); }
  if(id<17.5){ vec2 q=rot(.10*sin(B*.3927))*p; float m=max(abs(q.x),abs(q.y)*.78)+1e-4; bool sd=abs(q.x)>abs(q.y)*.78; vec2 g=vec2(.60/m+uGo*.5,((sd?q.y*.78:q.x)/m*.5+.5)*(sd?6.:4.)); vec2 i=floor(g),f=abs(fract(g)-.5); float w=max(fwidth(g.x),fwidth(g.y))*.8; w=min(w,.5);       // the same windows on the four walls of a corridor
    float b=(1.-smoothstep(.30-w,.30+w,f.x))*(1.-smoothstep(.34-w,.34+w,f.y)),h=h2(i+uSeed+(sd?17.:0.)+(q.x+q.y>0.?31.:0.)),on=step(1.-uLit,h2(i*.7+uSeed+floor(B*.5+h)*.31+(q.x>0.?5.:0.))),far=smoothstep(.04,.22,m); b*=1.-smoothstep(.2,.45,w); LT=b*on*step(.80,h)*far; AC=b*on*step(h,.13)*far; BK=b*(1.-on)*.8; return vec2(mix(.20+(sd?.12:0.),.60+.5*h,b*on),0.)*far; }
  if(id<18.5){ vec2 g=rot(.18*sin(B*.19635))*p*vec2(3.4,2.5)+vec2(.5,.35-B*.125); vec2 i=floor(g),f=abs(fract(g)-.5); float h=h2(i+uSeed),o=.10+.32*(.5+.5*cos(3.14159*(B*.5+floor(h*4.)*.5))); float d=max(f.x,f.y*.92),w=fwidth(d); float in_=1.-smoothstep(o-w,o+w,d),ln=1.-smoothstep(.016,.016+w*1.5,abs(d-o)),fr=1.-smoothstep(.014,.014+w*1.5,abs(d-.455));      // a few great shutters that open and close by turns
    float two_=step(.5,h); LT=max(ln,in_*step(.80,h)*step(.5,uLit)); AC=in_*step(h,.20); BK=(1.-two_)*in_*.85; return vec2(max(in_*two_*(.7+.4*h),.22+.45*fr),0.); }
  if(id<19.5){ vec2 q=p; q.y+=.17*sin(q.x*2.7+B*.3927)+.06*sin(q.x*6.1-B*.7854); return trails(q,8.5,1.15,1.); }                                                         // long trails that sway
  if(id<20.5){ float sd=mod(floor(B/8.),2.)*2.-1.; vec2 q=(p-vec2(-sd*.95,-.28+.08*sin(B*.3927)))*vec2(sd,1.); float r=length(q),a=atan(q.y,q.x); return trails(vec2(a*1.15,r-B*.02),9.,1.35,sd); }                       // the same trails around a bend, once on this side and once on the other
  if(id<21.5){ float t=B*.25,s=mix(floor(t)*2.-floor(floor(t)*.5)*4.-1.,floor(t+1.)*2.-floor(floor(t+1.)*.5)*4.-1.,smoothstep(.0,.35,fract(t))); vec2 q=rot(s*.62)*p; return trails(q,5.,.85,-1.); }                      // straight and wide, thrown from one slant to the other
  if(id<24.5){ float odd=mod(FB,2.),E=floor(B*.5)+(odd<.5?fb:1.),O=floor(B*.5)+(odd>.5?fb:0.);                                                                          // stop and go: on one beat one street moves, on the next the other
    if(id<22.5){ vec2 g=vec2(p.x*2.1+.5,p.y*2.1+.15); float w=fwidth(g.x),H=1.-smoothstep(.27-w,.27+w,abs(fract(g.y)-.5)),V=1.-smoothstep(.27-w,.27+w,abs(fract(g.x)-.5)); float lh=mod(floor(g.y),2.)*2.-1.,lv=mod(floor(g.x),2.)*2.-1.; float uh=p.x*1.35-lh*E*.75+h1(floor(g.y)+uSeed)*3.,uv=p.y*1.35-lv*O*.75+h1(floor(g.x)*2.3+uSeed)*3.;
      float ww=fwidth(uh),ch=(1.-smoothstep(.17-w,.17+w,abs(fract(g.y)-.5)))*smoothstep(.45-ww,.45+ww,fract(uh))*smoothstep(1.,1.-ww*2.,fract(uh)),cv=(1.-smoothstep(.17-w,.17+w,abs(fract(g.x)-.5)))*smoothstep(.45-ww,.45+ww,fract(uv))*smoothstep(1.,1.-ww*2.,fract(uv)); cv*=1.-H;
      float hh=h1(floor(uh)*1.9+floor(g.y)*5.1),hv=h1(floor(uv)*2.7+floor(g.x)*3.7); LT=max(ch*step(.82,hh),cv*step(.82,hv)); AC=max(ch*step(hh,.16),cv*step(hv,.16)); BK=max(H,V)*.62*(1.-max(ch,cv)); return vec2(max((.20+.16*mod(floor(g.x+.5)+floor(g.y+.5),2.))*(1.-max(H,V)),max(ch*(.75+.4*hh),cv*(.75+.4*hv))),0.); }
    if(id<23.5){ vec2 q=rot(.7854)*p; vec2 a=two(q.y*2.6+E*.5),b=two(q.x*2.6+O*.5); float x=a.x*b.x; LT=x*step(.82,h2(floor(vec2(q.x*2.6+O*.5+.5,q.y*2.6+E*.5+.5))+uSeed+FB)); return vec2(.10+.42*(a.x+b.x)+.25*x,0.); }          // wide bands on the slant, lit where they cross
    float t=B*.125,tr=floor(t)+smoothstep(0.,.18,fract(t)); vec2 q=abs(rot(tr*.7854)*p); float c=max(min(q.x,q.y),max(q.x,q.y)*.36); vec2 k=two(c*7.5-B*.5); float n=floor(c*7.5-B*.5+.5); LT=k.x*step(.80,h1(n*1.7+uSeed)); AC=k.x*step(h1(n*1.7+uSeed),.14); return vec2(k.x,0.)*smoothstep(.01,.05,c); }                                    // crosses inside crosses
  if(id<25.5){ vec2 q=rot(.7854*floor(B/16.)*2.)*p; float m=max(abs(q.x),abs(q.y)*.74)+1e-4; bool sd=abs(q.x)>abs(q.y)*.74; float z=.50/m+uGo,w=min(.5,fwidth(.50/m)),f=fract(z),i=floor(z),s=(sd?q.y*.74:q.x)/m,sw=fwidth(s); float far=smoothstep(.05,.20,m);                       // a tunnel of rectangles at full speed
    float bar=smoothstep(.0,w*1.5,f)*(1.-smoothstep(.34-w,.34+w,f))*(1.-smoothstep(.2,.5,w)),h=h1(i*1.3+uSeed); float in_=bar*(1.-smoothstep(.80-sw,.80+sw,abs(s))); float rail=1.-smoothstep(.03,.03+sw*1.5,abs(abs(s)-.90)); LT=max(in_*step(.90,h)*step(.86,abs(s)+.06),rail*.9)*far; AC=in_*step(h,.12)*far; return vec2((.18+(sd?.16:0.))+in_*(.22+.26*h),0.)*far; }
  if(id<26.5){ vec2 g=p*2.7+vec2(.5,-B*.25),i=floor(g),f=fract(g)-.5; float h=h2(i+uSeed),tn=step(.70,h2(i*1.3+floor(B*.5)*.37+uSeed))*step(1.,mod(FB,2.)); f=rot(1.5707963*(floor(h*4.)+tn*(B-FB)))*f; vec2 a=abs(f-.5),b=abs(f+.5); float d1=max(a.x,a.y),d2=max(b.x,b.y),d=min(d1,d2),w=fwidth(p.x)*2.7+1e-4; float l=abs(d-.5),l2=min(abs(d-.28),abs(d-.72));       // tracks that turn at a right angle: some pieces swing on the beat
    float k=1.-smoothstep(.075,.075+w*1.5,l),k2=1.-smoothstep(.030,.030+w*1.5,l2); float run=step(.62,fract((i.x+i.y)*.25-B*.25+h*.3)); LT=k2*.9*run; AC=k*step(.86,h2(i*2.1+uSeed+floor(B*.25))); return vec2(max(.12+.10*mod(i.x+i.y,2.),max(k*(.85+.35*tn),k2*.70)),0.); }
  float t=B*.125,j=floor(t); vec2 s=vec2(mod(j,2.)*2.-1.,mod(floor(j*.5),2.)*2.-1.); vec2 q=p*s+vec2(.10,.12); float v=max(q.x,q.y),u=min(q.x,q.y),y=v*5.2-B*.25,l=floor(y),f=abs(fract(y)-.5),h=h1(l*1.9+uSeed),w=fwidth(y); float x=fract(u*1.1+uGo*(.5+.5*h)+h*7.),on=1.-smoothstep(.30-w,.30+w,f),tr=on*smoothstep(.0,.02,x)*(1.-smoothstep(.40,.42,x)); LT=tr*step(.45,h); AC=tr*step(h,.2); return vec2(.08+on*(.42+.38*h)+tr*.4,0.); }       // a bundle of lines that turns the corner, with lights running along it
vec2 pattern(float id,vec2 p){ float B=uStepB,r=length(p)+1e-4,tw=.35+.75*uLv,top=(1.-uHor.y)*uRes.y/min(uRes.x,uRes.y),FB=floor(B); LT=AC=BK=0.;
  if(id>15.5) return night(id,p);
  if(id>5.5){ bool wide=uRes.x>uRes.y; float sd=id>6.5&&id<7.5?-1.:1.; vec2 c=vec2(sd*(wide?.86:.47),wide?.10:min(.46,top*.52)); float R=(wide?.40:clamp(top*.44,.20,.40))*(id>6.5?.80:1.)*(1.+.04*uBeat);      // a great body at one side, half out of the picture
    if(id<6.5){ vec2 q=rot(-.42)*(p-c); float d=length(q),in_=1.-S(R,d); vec2 bg=two(d*3.6-B*.5); bg.x*=.42; LT=starsAt(p,11.,.30)*(1.-in_);                             // a planet with rings; circles leave it on the beat
      float y=q.y/R,x=q.x/R; vec2 bd=two(y*1.9+.22*sin(x*2.6+B*.7854)+.10*sin(x*6.-B*.7854)); float sh=S(1.02,length(q/R-vec2(-.42,.40))); float e=length(vec2(q.x,q.y*3.7))/R,w=fwidth(e)*.8; float ring=cs(1.38,e,w)*(1.-cs(2.35,e,w)),fr=max(1.-in_,step(q.y,0.)); vec2 rg=two(e*3.2-B*.5);
      vec2 k=mix(bg,vec2(.55+.75*bd.x,bd.y),in_); BK=in_*sh*.72; LT=max(LT,(1.-S(.012,abs(d-R)))*(1.-ring*step(q.y,0.))); ring*=fr; k=mix(k,vec2(rg.x*1.1,rg.y),ring); BK*=1.-ring; LT=mix(LT,(1.-rg.x)*.9,ring); AC=ring*rg.x*step(1.75,e); return k; }
    if(id<7.5){ vec2 q=p-c; float d=length(q)/R,a=atan(q.y,q.x)/6.2831853; float ld=log(d*R+.02); vec2 sw=twoW(a*5.+ld*1.7-B*.5,5.*angW(a)+1.7*fwidth(ld)); float hole=1.-S(1.,d); vec2 k=vec2(sw.x*smoothstep(4.6,1.2,d),0.);                 // a black hole: everything winds into it
      float hl=(1.-S(1.10,d))*S(1.,d); LT=max(hl,starsAt(p,9.,.22)*(1.-hole)); vec2 z=rot(.30)*q; float e=length(vec2(z.x,z.y*5.2))/R,w=fwidth(e)*.8,ds=cs(1.25,e,w)*(1.-cs(2.9,e,w))*max(step(z.y,0.),S(1.12,d)); vec2 rg=two(e*2.4+B*.5); BK=hole; k=mix(k,vec2(1.,0.),ds); LT=mix(LT,rg.x*.95,ds); AC=ds*(1.-rg.x); BK*=1.-ds; return k; }
    if(id<8.5){ vec2 q=rot(.50)*(p-c*vec2(.75,1.05)); q.y*=1.75; float d=length(q)/(wide?1.1:clamp(top*1.9,.8,1.6))+.012,a=atan(q.y,q.x)/6.2831853,f=a*2.+log(d)*.72-B*.125; float x=(.5+.5*cos(6.2831853*f))*(1.30-d*.95)+1.1*exp(-d*11.); float w=min(.2,fwidth(x)*.8+1e-4);                       // a spiral galaxy in four flat tones
      vec2 k=vec2(.10+.32*cs(.30,x,w)+.34*cs(.58,x,w)+.44*cs(.86,x,w),0.); LT=max(cs(1.12,x,w),starsAt(p,13.,.20+.35*cs(.3,x,.1))); AC=starsAt(p*1.37+3.,10.,.12*cs(.3,x,.1)); return k; }
    if(id<9.5){ float a=atan(p.y,p.x)/6.2831853,N=54.,aw=angW(a)*N; float i=floor(a*N),fa=abs(fract(a*N)-.5),h=h1(i*1.7+uSeed),g=log(r)*(.55+.35*h)-B*(.25+.25*step(.5,h))+h*7.; float on=step(fract(g),.30+.30*uLv)*(1.-smoothstep(.34-aw,.34+aw,fa))*smoothstep(.05,.16,r);        // the jump: flat rays that shoot past
      vec2 k=vec2(on*(.45+.75*h),0.); LT=on*step(.80,h1(i*3.1+uSeed+floor(g))); AC=on*step(.88,h1(i*5.3+uSeed+floor(g)*2.)); return k; }
    if(id<10.5){ float y=p.y+.050*sin(p.x*8.+B*.7854)+.032*sin(p.x*17.-B*1.5708)+.02*sin(p.x*31.+B*.7854); return two(y*(5.5+2.*uLv)-B*.5); }                                    // stripes that sway
    if(id<11.5){ float n=13.,ix=floor(p.x*n),fx_=abs(fract(p.x*n)-.5),hh=.10+top*(.18+.62*h2(vec2(ix,FB)+uSeed))*(.55+.45*uBeat)*(.65+.35*uLv)*smoothstep(.0,3.,abs(ix+.5)); float seg=.055,yy=abs(p.y)*(p.y<0.?1.6:1.),cell=floor(yy/seg),tp=floor(hh/seg); float bx=(1.-S(.40,fx_))*(1.-S(.40,abs(fract(yy/seg)-.5)));        // bars of sound, block upon block
      float in_=bx*step(cell,tp),cap=bx*step(abs(cell-tp-1.),.1); LT=cap; AC=in_*step(tp-2.5,cell)*step(7.,tp); return vec2(.10*step(.5,fract(ix*.5))+in_*(.45+.55*cell/max(tp,1.)),0.); }
    if(id<12.5){ vec2 g=rot(.7854*.5)*p*4.6+vec2(0.,-B*.25),i=floor(g),f=fract(g)-.5; float h=h2(i+uSeed),tn=step(.62,h2(i*1.3+FB*.37+uSeed)); f=rot(1.5708*(floor(h*4.)+tn*(B-FB)))*f; float d=min(abs(length(f-.5)-.5),abs(length(f+.5)-.5)); float k=1.-S(.17,d); LT=(1.-S(.035,d))*uBeat*.8; return vec2(k*(.75+.35*tn),1.-S(.022,abs(d-.17))); }      // a maze whose pieces turn
    if(id<13.5){ float n=8.5; vec2 g=(floor(p*n)+.5)/n; float x=sin(g.x*5.+B*.7854)+sin(g.y*6.-B*.3927)+sin(length(g)*10.-B*1.5708); x=fract(x*.42+.5); LT=step(.965,h2(g*31.+FB))*uBeat; return vec2(floor(x*5.)/4.*1.05,0.); }                                       // big pixels
    if(id<14.5){ float a=atan(p.y,p.x); a=abs(mod(a+B*.0982,.7853982)-.3926991); vec2 q=r*vec2(cos(a),sin(a)); vec2 u=two(q.x*3.6-B*.5),v2=two(q.y*7.+q.x*1.5+B*.25); return vec2(abs(u.x-v2.x)*smoothstep(.02,.12,r),max(u.y,v2.y)*.6); }                             // a kaleidoscope
    vec2 m=vec2(.24*sin(B*.3927),.16*cos(B*.3927)); vec2 a=two(sqr(p-c*.6-m)*4.4-B*.25),b=two(sqr(p-c*.6+m)*4.4-B*.25); return vec2(abs(a.x-b.x),max(a.y,b.y)*.5); }                  // two families of squares crossing
  if(id<.5){ vec2 q=rot(.35*sin(B*.3927)+tw*.55*log(r+.02))*p; return two(log(sqr(q)+.012)*1.9-B*.5); }                                     // squares inside squares, turning
  if(id<1.5){ float a=atan(p.y,p.x)/6.2831853*10.+tw*1.1*log(r+.03)*(mod(floor(B/8.),2.)*2.-1.)+B*.25; float w=fwidth(a); if(w>5.) a=0.; return two(a)*smoothstep(.02,.14,r); }      // rays that bend
  if(id<2.5){ vec2 q=rot(.12*sin(B*.3927))*p; float m=max(abs(q.x),abs(q.y))+1e-4; bool sd=abs(q.x)>abs(q.y); vec2 g=vec2(.62/m+B*.5,((sd?q.y:q.x)/m*.5+.5)*3.); vec2 i=floor(g),f=fract(g); float h=h2(i+uSeed+(sd?17.:0.)+(q.x+q.y>0.?31.:0.)),far=smoothstep(.05,.2,m); float w=max(fwidth(g.x),fwidth(g.y));
    vec2 e=min(f,1.-f); float ln=1.-smoothstep(.02,.05+w,min(e.x,e.y)); float on=step(.80,h2(i*1.7+floor(B)*.31+uSeed+(sd?5.:0.)))*uBeat; return vec2(step(.5,h)*.75+on*.9,ln*step(w,.3))*far; }                          // a corridor of tiles: some light up on the beat
  if(id<3.5){ float y=abs(p.x)*1.15-p.y*sign(p.y+.0001)*.0-abs(p.y); return two((abs(p.x)*.9+abs(p.y))*mix(3.2,4.2,uLv)-B*.5); }                    // big arrows that open outwards
  if(id<4.5){ vec2 q=rot(.7854+.10*sin(B*.7854))*p; vec2 g=q*3.4+vec2(0.,-B*.25); vec2 a=two(g.x),b=two(g.y); return vec2(abs(a.x-b.x),max(a.y,b.y)*.7); }                            // a chessboard on its corner
  vec2 q=rot(.62)*p; vec2 a=two(q.x*3.+B*.25); float R=.26+.05*uBeat; vec2 c=vec2(0.,.33); float d=sqr(rot(.25*sin(B*.3927))*(p-c)); float k=S(R,d); vec2 b=two(d*7.-B*.5); return mix(b,a*vec2(.7,1.),k); }                       // stripes, and a target made of squares
/** Where the picture stands (mode). 0: hung at the far end. 1: on two sides that start from the edges of the lane; th says how they lean: flat like a plain, open like an arena, or closed over our heads.
 *  2: slanting lines that leave the edges and close in a V above. 3: like 1, with the far picture seen between the two sides. Gives back where on the picture we are (x: along the lane, y: away from its edge)
 *  and how much of it is seen; below zero: the open sky between the sides, and y is how far above them. */
vec3 arena(vec2 p,float mode,float th){ vec2 e=vec2(1.27*uLane,-.12-uEye),q=vec2(abs(p.x),p.y); float s=sin(th),c=cos(th);
  if(mode>1.5&&mode<2.5){ float k=q.y*c-q.x*s,d=q.x*c+q.y*s,C0=e.y*c-e.x*s,D0=e.x*c+e.y*s; return vec3(-(k+.30),d-(k<0.?k/C0*D0:k/c*s),k<0.?1.:.999); }
  float d=q.x*s-q.y*c; if(d<.002) return vec3(0.,.002-d,-1.); float l=(e.x*s-e.y*c)/d,z=l*uFoc; return vec3(.95*log(z/15.),((l*q.x-e.x)*c+(l*q.y-e.y)*s)/8.5,smoothstep(75.,20.,z)); }
/** One colour for everything. P: its four shades. */
vec3 paintIt(vec3 P[4],float id,vec2 p,float m){ vec2 k=pattern(id,p); vec3 c=mix(P[0],P[1],clamp(k.x*uAmp+uBeat*.05*uLv,0.,1.2)); c+=(P[1]*.75+P[2]*.16)*uPop;                       // uPop: a blow lights the whole colour, then it dies c+=(P[2]*.10+P[1]*.55)*k.y*(.35+.65*uLv); c+=P[1]*.35*smoothstep(.35,1.1,length(p));
  c=mix(c,P[3]*(.85+.3*uBeat),AC); c=mix(c,mix(P[2],vec3(1.),.25),LT); c*=1.-BK*.94; vec3 lt=mix(mix(P[2],vec3(1.),.45),P[3],k.x*.55); c*=1.-.90*m; c=mix(c,lt,uInv*(1.-.92*m)); return c; }
void main(){ float mn=min(uRes.x,uRes.y); vec2 p0=(vU-uHor)*uRes/mn,p=rot(uCam.y)*p0/uCam.x; float dn=max(0.,-p0.y),m=exp(-pow(abs(p0.x)/(.19+.40*dn),3.))*smoothstep(.20,-.03,p0.y);      // around the lane it is always dark
  float ed=0.; bool st=false; if(uWallR>0.){ float x=sqr(p0-vec2(0.,uWallC))/uWallR,w=fwidth(x); st=x<1.; ed=(1.-smoothstep(.030+w,.034+w*2.5,abs(x-1.)))+.35*exp(-abs(x-1.)*9.); }                      // before a drop: a square that opens from the far end, with the next setting inside
  else if(uRise>=0.){ float r=arena(p,2.,uDiag).y,w=fwidth(r),R=uRise*1.8; st=r>R; ed=.75*(1.-smoothstep(.010,.010+w*1.5,abs(r-R)))*(1.-uRise); }                      // everywhere else: the new setting grows out of the edges of the lane and pushes the old one away
  vec3 P[4]; float id,mode,th; if(st){ P=uP1; id=uPt.y; mode=uAr.y; th=uSl.y; } else { P=uP0; id=uPt.x; mode=uAr.x; th=uSl.x; }
  float fog=1.,up=9.,sky=0.; vec2 pp=p; if(mode>.5){ vec3 a=arena(p,mode,th); if(a.z<0.){ sky=1.; fog=mode>2.5?.88*smoothstep(.0,.13,a.y):0.; up=a.y; } else { up=a.y; fog=a.z; pp=vec2(a.x,a.y-.02); if(mode<1.5||mode>2.5) m*=.35; } }
  float wu=fwidth(up); vec3 c=paintIt(P,id,pp,m); if(mode>.5){ c=mix(P[0]*.6,c,fog); if(sky>.5) c+=P[1]*.30*exp(-up*7.)*(1.-m); else { float f=fract(uStepB*.5),y=f*1.7; c=mix(c,mix(P[2],vec3(1.),.4),fog*(1.-m)*(1.-f)*(1.-smoothstep(.010,.010+wu*1.5,abs(up-y)))*step(.02,f)); if(mode<1.5||mode>2.5||fog>.9995) c+=(P[1]*.55+P[3]*.15)*fog*(1.-m)*exp(-max(0.,up)*5.)*(.55+.45*uBeat); } }      // the sides are lit from the edges they are born from, and a line of light climbs them
  c*=1.-.94*uHold*(uWallR>0.?(st?0.:1.):1.); c+=vec3(1.)*ed*(1.-.6*m);
  for(int i=0;i<2;i++){ vec4 C=i==0?uCutL:uCutR; if(C.w<.22){ vec2 q=rot(-C.z)*((vU-C.xy)*uRes/mn); float a=C.w/.22,R=.12+.16*a,s=max(abs(q.x),abs(q.y)); c=mix(c,i==0?uHandL:uHandR,(1.-smoothstep(R-.004,R+.004,s))*(1.-a)*.50); } }                                      // a cut throws a flat square of light
  gl_FragColor=vec4(c,1.); }`;

function decor() {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1, 1, 1), A = []; for (const k of ['position', 'normal']) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index);
  for (let i = 0; i < SLOTS; i++) for (const s of [-1, 1]) for (let j = 0; j < EACH; j++) A.push(i - BACK, s, j);
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(A), 3)); g.instanceCount = A.length / 3;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...F }, vertexShader: HEAD + /* glsl */`
    attribute vec3 aI; varying vec3 vP,vN,vS; varying float vF,vK,vH,vW;
    void main(){ float id=mod(uTi+aI.x+512.,512.),z=(uT-aI.x)*uPer,s=aI.y,j=aI.z,h=h1(id*1.37+j*7.1+s*3.3+uSeed),k=h1(id*2.91+j*5.3+s*1.7+uSeed),bar=floor(id/4.),hb=h1(bar*3.7+s*2.1+uSeed); vec3 c,d; float a=0.,on=1.; float up=uMid*.9+uKick*.8;
      if(j<.5){ float top=-1.7+floor(hb*3.)*.55+mod(id,4.)*.42; d=vec3(1.7,9.,uPer*1.002); c=vec3(s*3.75,top-4.5,z); on=abs(uMix.x); }                                   // steps that climb beside us, four by four
      else if(j<1.5){ float bt=6.9-floor(h1(bar*5.1+s+uSeed)*3.)*.6-mod(id,4.)*.35; d=vec3(1.7,9.,uPer*1.002); c=vec3(s*3.75,bt+4.5,z); on=max(0.,uMix.x); }
      else if(j<2.5){ float top=.4+floor(h*5.)*1.1+up*(.5+k); d=vec3(2.1,14.,uPer*1.002); c=vec3(s*(6.4+k*1.2),top-7.,z); on=abs(uMix.y); }                                 // towers farther out: they follow the sound
      else if(j<3.5){ float bt=8.4-floor(k*4.)*1.0-up*(.4+h); d=vec3(2.1,14.,uPer*1.002); c=vec3(s*(6.4+h*1.2),bt+7.,z); on=max(0.,uMix.y); }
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
/** Flat planets that pass by: black discs with a lit border, stripes that slide, now and then a ring. */
function discs() {
  const g = new THREE.InstancedBufferGeometry(), A = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < SLOTS; i++) for (const s of [-1, 1]) A.push(i - BACK, s); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(A), 2)); g.instanceCount = A.length / 2;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...F }, vertexShader: HEAD + /* glsl */`attribute vec2 aI; varying vec2 vQ; varying float vK,vF,vH,vA,vR;
    void main(){ float id=mod(uTi+aI.x+512.,512.),z=(uT-aI.x)*uPer,s=aI.y,h=h1(id*1.91+s*4.3+uSeed),k=h1(id*3.37+s*2.9+uSeed),j=h1(id*5.11+s*7.7+uSeed); float R=.45+1.25*h*h; vQ=position.xy*2.3; vH=j; vR=step(.55,k);
      vec3 p=vec3(rot(-.5+j)*position.xy*2.3*R*(1.+.07*uBeat)+vec2(s*(2.1+R+k*3.0),3.4+j*4.8),z); p.y-=uEye; p.xy=rot(-uCam.y)*p.xy; p.y+=uEye; float d=max(0.,-z); p.y-=uBend.y*d*d; p.x+=uBend.x*d*d; vK=step(uFront,-z); vF=smoothstep(26.,74.,-z); vA=smoothstep(-76.,-56.,z)*smoothstep(7.,3.,z);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(mod(id+(s>0.?1.:0.),2.)>.5) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: HEAD + /* glsl */`varying vec2 vQ; varying float vK,vF,vH,vA,vR; void main(){ vec3 D=vK>.5?uP1[0]:uP0[0],T=vK>.5?uP1[1]:uP0[1],Lg=vK>.5?uP1[2]:uP0[2],A=vK>.5?uP1[3]:uP0[3]; float r=length(vQ),w=fwidth(r)*.9; float in_=1.-smoothstep(1.-w,1.+w,r),e=length(vec2(vQ.x,vQ.y*4.)),ew=fwidth(e)*.9; float ring=vR*smoothstep(1.35-ew,1.35+ew,e)*(1.-smoothstep(2.1-ew,2.1+ew,e))*max(1.-in_,step(vQ.y,0.));
      float a=max(in_,ring); if(a<.01) discard; float y=vQ.y*2.2+.25*sin(vQ.x*3.+uStepB*.7854),yw=fwidth(y),st=smoothstep(.5-yw,.5+yw,abs(fract(y+vH*7.)-.5)*2.); vec3 c=mix(vec3(.012,.008,.022),mix(T,vH>.6?A:T,.8)*(.75+.35*uBeat),st*.9); c*=mix(1.,.35,smoothstep(1.02-w,1.02+w,length(vQ-vec2(-.42,.40))));
      vec3 lit=mix(Lg,vec3(1.),.5); c=mix(c,lit,smoothstep(.90-w,.90+w,r)); c=mix(c,mix(lit,A,step(1.72,e)),ring); c=mix(c,vec3(0.),uInv*.9*step(r,.88)*(1.-ring)); c=mix(c,D*(1.-.9*uHold),vF); gl_FragColor=vec4(c,a*vA); }` })); m.frustumCulled = false; m.renderOrder = 0.3; return m;
}
const GATE = v(new THREE.Vector2(0, 2));
const lane = /* glsl */`float x=q.x/uLane,e=abs(x),qy=(q.y-uTravel)*uPace+uTravel; vec3 Lg=uP0[2],A=uP0[3],T=uP0[1]; if(uFront<900.&&d>uFront){ Lg=uP1[2]; A=uP1[3]; T=uP1[1]; } c=vec3(.010,.007,.018); a=.965; vec2 lw=vec2(fwidth(x),fwidth(qy));
    float far=smoothstep(88.,30.,d),tk=abs(fract(qy/6.+.5)-.5)*6.; tk=1.-smoothstep(.045,.045+lw.y*1.3,tk); float bar=step(.875,fract(qy/24.+.125)); float sq=step(.5,fract(qy/6.))*step(.625,e);
    c+=T*.16*sq*far; c=mix(c,mix(T,Lg,.35),tk*(.35+.35*bar)*far); c=mix(c,mix(T,Lg,.30),(1.-smoothstep(.008,.008+lw.x*1.3,e))*.9*far); c=mix(c,T*.9,(1.-smoothstep(.005,.005+lw.x*1.3,abs(e-.625)))*.6*far);
    float run=fract(qy/24.); c=mix(c,mix(Lg,vec3(1.),.5),smoothstep(1.185-lw.x,1.185+lw.x,e)*max(far,.35)); c+=A*exp(-abs(e-1.18)*14.)*.45*step(e,1.19)*far*(.6+.4*uBeat);
    float hL=uHit.x*step(x,0.)+uHit.y*step(0.,x); c=mix(c,mix(uHandL,uHandR,step(0.,x)),hL*.26*(1.-smoothstep(0.,24.,d))*step(e,1.18)); a*=step(e,1.255)*(1.-smoothstep(60.,90.,d));`;

const quick = (f) => 1 - Math.pow(1 - f, 4), tint = new THREE.Color();
/** mix: steps beside the lane, towers farther out, squares; a number below zero keeps only what rises from the ground, so the sky stays open. */
/** How the sides lean at a given moment. In a rise they climb one step on every beat, until they close over our heads; at a drop they are flung wide open and settle. */
function lean(where, p, t, b, map, L, pulse) {
  const open = L.portrait ? 1.16 : 0.80; if (where === 'piana') return 0.17; if (where === 'diagonali') return open * 0.76;
  if (where === 'sale') { const beats = (p.z - p.a) * map.bpm / 60, n = Math.max(0, (t - p.a) * map.bpm / 60), k = Math.min(1, (Math.floor(n) + quick(n - Math.floor(n))) / Math.max(1, beats - 1)), shut = Math.PI - Math.atan2(2.6 + L.eyeY + 0.12, 1.27 * U.uLane.value); const low = p.was === 'pareti' || p.was === 'dietro' ? open : p.was === 'piana' ? 0.17 : 0.08; return low + (shut - low) * k; }
  return open - (p.type === 'drop' && p.k < 4 && t >= p.a ? 0.42 * Math.exp(-3.2 * (t - p.a)) + 0.05 * pulse : 0);
}
const REGIA = { calmo: ['fondo', 'pareti'], drop: ['pareti', 'diagonali'], dopo: ['dietro', 'fondo'] }, MODE = { fondo: 0, pareti: 1, piana: 1, diagonali: 2, dietro: 3, sale: 3 };
const FLAT = { 1: 3, 2: 4, 17: 16, 25: 26 };      // corridors and rays seen from their centre bend out of shape on the slanting background: there another figure of the same song or family takes their place
export function flash(o) {
  let plan = null, of = null, was = 0, old = 0; const mixes = [0, 0, 0];
  /** Where the picture changes: at every event of the song, and every four bars in between. Around each change some quick colours, one on each beat. */
  const make = (map) => {
    const E = map.events || [], beat = 60 / map.bpm, fast = map.bpm > 160 ? 2 : 1, four = beat * 16, marks = [{ t: 0 }, ...E.filter((e) => e.t > 1 && e.type !== 'fill' && e.type !== 'impact')], P = []; let shape_ = -1;
    marks.forEach((m, i) => { const end = marks[i + 1]?.t ?? map.duration; const hot = m.type === 'drop', each = hot && fast === 1 ? four / 2 : four; for (let t = m.t, k = 0; t < end - each * 0.45 || !k; t += each, k++) { if (!hot || k % 2 === 0) shape_++; P.push({ t, drop: !k && hot, pat: o.pat[shape_ % o.pat.length], type: m.type, k, a: m.t, z: end }); } });
    let calm = 0, hots = 0; P.forEach((p) => { const R = o.regia || REGIA, one_ = (l, n) => l[n % l.length]; if (p.drop) hots++; p.where = p.type === 'drop' ? (p.k < 4 ? one_(R.drop, hots - 1 + (p.k >> 1)) : one_(R.dopo, (p.k >> 1) - 2)) : p.type === 'build' ? 'sale' : one_(R.calmo, calm++); }); P.forEach((p, i) => { p.was = P[i - 1]?.where; });      // quiet parts, rises, drops, what comes after a drop: each has its own setting      // after a drop the colour changes twice as often
    const at = (i) => PAL[o.pal[((i % o.pal.length) + o.pal.length) % o.pal.length]], shots = [];
    P.forEach((p, i) => { const pat = p.pat, end = P[i + 1]?.t ?? map.duration, put = (t, pal, pop, q = {}) => shots.push({ t, pal, pat, pop, from: p.t, end, p, ...q });
      if (p.drop) { put(p.t, at(i + 1), 1, { drop: true }); put(p.t + beat * fast, at(i + 3), 0.8); put(p.t + beat * 2 * fast, at(i + 1), 0.8); put(p.t + beat * 3 * fast, at(i), 1); }
      else { if (i && fast === 1 && p.t - P[i - 1].t > beat * 7) { const was = P[i - 1].pat, f = P[i - 1].t; shots.push({ t: p.t - beat * 2, pal: at(i + 2), pat: was, pop: 0.45, from: f, end: p.t, p: P[i - 1] }, { t: p.t - beat, pal: at(i - 1), pat: was, pop: 0.45, from: f, end: p.t, p: P[i - 1] }); } put(p.t, at(i), i ? 1 : 0); } });
    return shots.sort((a, b) => a.t - b.t);
  };
  const shades = (u, p, age) => { for (let k = 0; k < 4; k++) { tint.set(...rgb(p[k])); if (k < 2) tint.offsetHSL(p[4] / 360 * age, 0, k ? 0.05 * age : 0.015 * age); u.value[k].set(tint.r, tint.g, tint.b); } };
  return {
    look: { fog: '#05030c', fogR: [90, 120], shade: '#ffffff', sun: [0.3, 0.8, 0.5], a: '#ffffff', b: '#ff3fc8', notes: 'contorno', ui: '#0b0616', step: 6, flat: true, bend: 0.00011, dark: true, flash: true },
    build(scene) {
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...U, ...F }, vertexShader: 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: HEAD + SKY })); sky.frustumCulled = false; sky.renderOrder = -100;
      const g = new THREE.Group(); g.name = 'path'; const m = ground({ width: 2.62, y: -0.12, order: 1, transparent: true, far: 105, head: 'uniform vec3 uP0[4],uP1[4]; uniform float uFront;', frag: lane }); Object.assign(m.material.uniforms, F); g.add(m); this.blow = createBlow(F, HEAD); this.blow.mesh.material.uniforms.uMid2 = { value: new THREE.Vector2() }; scene.add(this.blow.mesh); scene.add(sky, decor(), g); if (o.discs) scene.add(discs());
    },
    tick({ map, t, b, S, K, L, light, rh, drop = 'auto', back = 'regia' }) {
      if (of !== map) { of = map; plan = make(map); } let i = 0; while (i + 1 < plan.length && plan[i + 1].t <= t + 0.004) i++; const now = plan[i], next = plan.slice(i + 1).find((q) => q.drop), w = next ? 1 - (next.t - t) / WALL : -1, beat = 60 / map.bpm;
      GATE.value.copy(rh.u.uMid2.value);
      const held = (t - now.from) / Math.max(1, now.end - now.from); shades(F.uP0, now.pal, held); F.uPt.value.x = now.pat; F.uCutL.value = light.cutL; F.uCutR.value = light.cutR;
      if (w > 0) { shades(F.uP1, next.pal, 0); F.uPt.value.y = next.pat; const z = 64 - 66 * w, d = z + 9.5, mn = Math.min(L.w, L.h); F.uFront.value = z; F.uWallR.value = L.f * 3 / d / mn; F.uWallC.value = (rh.u.uMid2.value.y - L.eyeY) * L.f / d / mn; } else { F.uFront.value = 999; F.uWallR.value = 0; }
      // what runs goes on with the music, and runs faster after a drop; the windows light up little by little, go out all together before a drop and come on again with it
      const run = b - was; was = b; if (run > 0 && run < 2) F.uGo.value = (F.uGo.value + run * (o.go || 0.5) * (0.7 + Math.max(0, S.on - 0.6) * 1.6 + 0.3 * K.lv)) % 4096;
      F.uLit.value = next && next.t - t < beat * 2 ? 0.55 * Math.max(0, (next.t - t) / beat - 1) : now.drop ? 0.92 : 0.30 + 0.34 * held + 0.14 * K.lv;
      const f = b - Math.floor(b), age = t - now.t; F.uStepB.value = Math.floor(b) + quick(f); F.uSeed.value = Math.round(now.from * 3.7) % 97; F.uLv.value += (K.lv - F.uLv.value) * 0.1; F.uAmp.value = 0.52 + 0.20 * S.on + 0.16 * K.lv;
      // the falls into the black: a whole beat before a drop, half a beat before the quick colours of a plain change
      const turn = plan[i + 1]; F.uHold.value = next && next.t - t < beat ? S.pull : turn && turn.from === now.from && turn.pop && turn.t - t < beat * 0.5 && age > beat * 2 ? 0.7 * (1 - (turn.t - t) / beat * 2) : 0;
      F.uHold.value = Math.max(F.uHold.value, 0.8 * K.brake);                 // a mistake: the light goes down for a moment
      let hit = now.pop * Math.exp(-(now.t === now.from ? 3 : 4.5) * age); for (const [q, k] of map.bass || []) if (q <= t && t - q < 0.9 && !plan.some((p) => p.pop && Math.abs(p.t - q) < 0.6)) hit = Math.max(hit, k * (0.25 + 0.20 * K.lv) * Math.exp(-5 * (t - q))); const heat = Math.max(0, (S.on - 0.8) * 5), one = Math.floor(b) % 4 === 0, calm = map.bpm > 160 ? b - Math.floor(b / 2) * 2 : f;      // very fast songs light up on every other beat: three times a second is the most
      hit = Math.max(hit, (heat * (one ? 0.55 : 0.36) + 0.10) * (0.65 + 0.35 * K.lv) * Math.exp(-5.5 * calm * beat)); F.uPop.value = hit;      // after a drop the whole colour beats with the music
      let inv = now.drop ? (age < 0.10 ? 1 : Math.exp(-(age - 0.10) * 8)) : 0; for (const e of map.events || []) if (e.type === 'impact' && e.t <= t && t - e.t < 0.6) inv = Math.max(inv, 0.75 * Math.exp(-9 * (t - e.t))); const what = drop === 'auto' ? o.drop || 'negativo' : drop, T = DROPS[what] || DROPS.unico; F.uInv.value = inv; F.uTw.value.set(...(o.tw || [0.62, 0]));
      if (T.mono) { const last = plan.filter((q) => q.drop && q.t <= t).pop(); if (last && t - last.t < T.mono * beat * (map.bpm > 160 ? 2 : 1)) [0.02, 0.22, 0.95, 1].forEach((x, k) => F.uP0.value[k].setScalar(x)); }      // the colour goes, only the notes keep theirs
      const rx = Math.max(L.gridW / 2 + 1.35, 2.65), blow = this.blow.run({ kind: what, t, map, half: [rx, Math.max(rx * (L.portrait ? 1.1 : 0.9), 2.65)], mid: GATE.value }); U.uCam.value.x += 0.045 * blow.hit; F.uPop.value = Math.max(F.uPop.value, 0.45 * blow.pop);
      const spot = (x, p, time) => { const where = back === 'regia' ? p.where : back; F.uAr.value[x] = where === 'sale' && (p.was === 'pareti' || p.was === 'piana') ? 1 : MODE[where] ?? 0; F.uSl.value[x] = lean(where, p, time, b, map, L, Math.exp(-4 * f)); if (MODE[where] === 2) F.uPt.value[x] = FLAT[F.uPt.value[x]] ?? F.uPt.value[x]; return where; };
      F.uFoc.value = L.f / Math.min(L.w, L.h); F.uDiag.value = (L.portrait ? 1.16 : 0.80) * 0.76; F.uRise.value = -1; const here = spot('x', now.p, t), grow = beat * (map.bpm > 160 ? 3 : 1.5);
      if (w > 0) spot('y', next.p, next.t); else if (t - now.from < grow && !now.p.drop) { const before = plan.slice(0, i).filter((q) => q.from < now.from).pop(); if (before && back === 'regia' && before.p.where !== here && now.p.where !== 'sale') { shades(F.uP1, before.pal, 1); F.uPt.value.y = before.pat; spot('y', before.p, t); F.uRise.value = 1 - Math.pow(1 - (t - now.from) / grow, 2); } }
      F.uEye.value = L.eyeY; const far = MODE[here] === 0, jump = Math.abs(t - old) > 0.5; old = t; o.mix.forEach((x, k) => { const to = far ? x : k < 2 ? 0 : x * 0.6; mixes[k] += (to - mixes[k]) * (jump ? 1 : 0.14); if (Math.abs(mixes[k]) < 0.01) mixes[k] = 0; }); F.uMix.value.set(...mixes); for (const k of ['uT', 'uTi', 'uPer']) F[k].value = rh.u[k].value;
      const near = w > 0.72 ? next.pal : now.pal; U.uA.value.set(...rgb(near[2])); U.uB.value.set(...rgb(near[3])); light.brake.value = 0;
    },
  };
}
export { DROPS };
/** Where the picture stands: it changes with the song, or it stays in one place to have a look at it. */
export const BACKS = { regia: { name: 'Cambia da solo' }, fondo: { name: 'Com’è ora' }, pareti: { name: 'Pareti' }, dietro: { name: 'Pareti e sfondo' }, piana: { name: 'Piana' }, diagonali: { name: 'Diagonali' } };
export const scatole = flash({ drop: 'pila', regia: { calmo: ['pareti', 'fondo'], drop: ['fondo', 'pareti'], dopo: ['dietro', 'fondo'] }, pal: ['viola', 'fucsia', 'blu', 'rosso', 'viola', 'verde'], pat: [2, 0, 4, 2, 0, 5], mix: [0, 0, 1] });
export const vortice = flash({ drop: 'unico', regia: { calmo: ['piana', 'fondo'], drop: ['pareti', 'fondo'], dopo: ['diagonali', 'pareti'] }, pal: ['verde', 'viola', 'arancio', 'blu', 'fucsia'], pat: [0, 1, 0, 1, 5], mix: [0, 0, 0.8] });
// the night album: one figure for each song
export const torri = flash({ drop: 'negativo', regia: { calmo: ['fondo', 'piana'], drop: ['pareti', 'dietro'], dopo: ['fondo', 'diagonali'] }, pal: ['insegna', 'metro', 'freno', 'asfalto', 'rosa'], pat: [16, 17, 18], mix: [-1, 0, 0], tw: [0.30, 0], go: 0.5 });
export const scie = flash({ drop: 'niente', regia: { calmo: ['piana', 'fondo'], drop: ['diagonali', 'pareti'], dopo: ['fondo', 'dietro'] }, pal: ['freno', 'insegna', 'gelo', 'rosa', 'metro'], pat: [19, 20, 21, 20], mix: [0, 0, 0.45], tw: [1.0, 0], go: 0.7 });
export const incrocio = flash({ drop: 'incastro', regia: { calmo: ['pareti', 'piana'], drop: ['fondo', 'diagonali'], dopo: ['pareti', 'fondo'] }, pal: ['freno', 'asfalto', 'via', 'lampione', 'asfalto'], pat: [22, 23, 24], mix: [0, 0, 0.35], tw: [0, 2], go: 0.5 });
export const circuito = flash({ drop: 'unico', regia: { calmo: ['piana', 'pareti'], drop: ['dietro', 'diagonali'], dopo: ['pareti', 'fondo'] }, pal: ['metro', 'rosa', 'asfalto', 'insegna', 'gelo'], pat: [25, 26, 27, 25], mix: [0, 0, 0.3], tw: [0, 0], go: 0.42 });
export const frecce = flash({ drop: 'niente', regia: { calmo: ['pareti', 'piana'], drop: ['diagonali', 'fondo'], dopo: ['pareti', 'dietro'] }, pal: ['blu', 'fucsia', 'viola', 'arancio', 'blu', 'rosso'], pat: [3, 4, 3, 2, 3, 1], mix: [1, 0, 0.9] });
// one map for each song: the same rules, other shapes, colours and frames
export const labirinto = flash({ drop: 'niente', regia: { calmo: ['fondo', 'piana'], drop: ['pareti', 'fondo'], dopo: ['diagonali', 'dietro'] }, pal: ['cremisi', 'viola', 'verde', 'arancio', 'indaco'], pat: [12, 13, 14, 12, 15], mix: [0, 0, 1], tw: [0.62, 0] });
export const onde = flash({ drop: 'negativo', regia: { calmo: ['piana', 'pareti'], drop: ['fondo', 'dietro'], dopo: ['pareti', 'fondo'] }, pal: ['fucsia', 'ottanio', 'arancio', 'indaco', 'rosso'], pat: [11, 10, 11, 14], mix: [0, 0, 0.7], tw: [0.25, 0] });
