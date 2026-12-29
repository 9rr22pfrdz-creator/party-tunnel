// Party Tunnel — the figures of the settings: what is drawn on the far picture, on the two sides of the lane or on the slanting
// lines (scenery.js). One GLSL function each; a song uses three or four of them (worlds.js) and its shader holds only those.
//
//   vec2 NAME(vec2 p)   p: place on the picture (the short side of the screen is 1). Seen from the centre: 0,0 is where the lane ends.
//                       On the sides: x runs along the lane, y goes away from its edge.
//   returns             x: how much of the colour (0 dark .. 1 full), y: how much of a thin light line
//   and may add         LT the light shade, AC the accent, BK black (all 0..1)
//
// What they may look at: uFB the beat (a whole number), ufb 0..1 inside the beat (it goes at once, then stands), B = uFB + ufb,
// uBeat 1 on the beat and falling, uGo something that runs with the music, uLit how many lights are on, uSeed one number for each
// shot, uLv how good the streak is.
//
// Readability first: big shapes, two or three tones, nothing thin that trembles. `far` must fade out where the detail gets
// smaller than a pixel. `flat`: which figure takes its place on the slanting lines, when it only makes sense seen from its centre.

/** Shared tools. two(): half and half with clean edges even when the bands are thin, y is the line between the two. */
export const TOOLS = /* glsl */`
#define B uStepB
#define FB uFB
#define fb ufb
const float TAU=6.2831853;
float LT=0.,AC=0.,BK=0.;
float S(float e,float x){ float w=fwidth(x)*.75+1e-5; return smoothstep(e-w,e+w,x); }
float cs(float a,float b,float w){ return smoothstep(a-w,a+w,b); }
vec2 two(float x){ float w=min(.5,fwidth(x)); float f=fract(x),t=abs(f-.5)*2.; float a=smoothstep(.5-w,.5+w,t); a=mix(a,.5,smoothstep(.30,.50,w)); return vec2(a,(1.-smoothstep(.02+w*.6,.04+w*1.8,abs(t-.5)))*(1.-smoothstep(.12,.3,w))); }
/** two() when the slope is known: next to a jump of x fwidth() is wrong. */
float twoW(float x,float w){ w=min(.5,w); float t=abs(fract(x)-.5)*2.; return mix(smoothstep(.5-w,.5+w,t),.5,smoothstep(.30,.50,w)); }
float angW(float a){ return min(fwidth(a),fwidth(fract(a+.5))); }
float sqr(vec2 p){ p=abs(p); return pow(pow(p.x,5.)+pow(p.y,5.),.2); }
/** Long dashes that run: n lines, len how short, dir which way. */
vec2 trails(vec2 q,float n,float len,float dir){ float y=q.y*n,l=floor(y),f=abs(fract(y)-.5),h=h1(l*1.7+uSeed),g=h1(l*3.1+uSeed),w=fwidth(y);
  float u=q.x*len*(.7+.6*g)-dir*uGo*(.35+.55*h)+h*9.,x=fract(u),uw=fwidth(u);
  float on=(1.-smoothstep(.20+.22*g-w,.20+.22*g+w,f))*smoothstep(0.,uw*1.5,x)*(1.-smoothstep(.72-uw,.72+uw,x));
  float head=on*(dir>0.?smoothstep(.62-uw,.62+uw,x):1.-smoothstep(.10-uw,.10+uw,x)); LT=max(LT,head*step(.30,h)); AC=max(AC,on*(1.-head)*step(.80,g)); return vec2(on*(.40+.75*h),0.); }
`;

export const FIGURES = {
  // ---- first screen and big stage -------------------------------------------------------------------------------------
  /** Squares inside squares, turning. */
  boxes: { flat: 'chess', code: /* glsl */`{ float tw=.35+.75*uLv; vec2 q=rot(.35*sin(B*.3927)+tw*.55*log(length(p)+.02))*p; return two(log(sqr(q)+.012)*1.9-B*.5); }` },
  /** A corridor of tiles: some light up on the beat. */
  corridor: { flat: 'chess', code: /* glsl */`{ vec2 q=rot(.12*sin(B*.3927))*p; float m=max(abs(q.x),abs(q.y))+1e-4; bool sd=abs(q.x)>abs(q.y); vec2 g=vec2(.62/m+B*.5,((sd?q.y:q.x)/m*.5+.5)*3.),i=floor(g),f=fract(g);
    float h=h2(i+uSeed+(sd?17.:0.)+(q.x+q.y>0.?31.:0.)),far=smoothstep(.05,.2,m),w=max(fwidth(g.x),fwidth(g.y)); vec2 e=min(f,1.-f); float ln=1.-smoothstep(.02,.05+w,min(e.x,e.y)),on=step(.80,h2(i*1.7+FB*.31+uSeed+(sd?5.:0.)))*uBeat; return vec2(step(.5,h)*.75+on*.9,ln*step(w,.3))*far; }` },
  /** Stripes, and a target made of squares. */
  target: { code: /* glsl */`{ vec2 q=rot(.62)*p,a=two(q.x*3.+B*.25); float R=.26+.05*uBeat,d=sqr(rot(.25*sin(B*.3927))*(p-vec2(0.,.33))); vec2 b=two(d*7.-B*.5); return mix(b,a*vec2(.7,1.),S(R,d)); }` },
  /** Rays that bend, now one way and now the other. */
  rays: { flat: 'acid', code: /* glsl */`{ float r=length(p)+1e-4,tw=.35+.75*uLv,a=atan(p.y,p.x)/TAU*10.+tw*1.1*log(r+.03)*(mod(floor(B/8.),2.)*2.-1.)+B*.25,w=fwidth(a); if(w>5.) a=0.; return two(a)*smoothstep(.02,.14,r); }` },
  /** A whirl of squares in two colours that change places at every quarter. */
  whirl: { flat: 'acid', code: /* glsl */`{ float r=length(p)+1e-4,s=mod(floor(B/8.),2.)*2.-1.; vec2 q=rot(s*(1.15+.35*uLv)*log(r+.03)+B*.0982)*p; vec2 k=two(log(sqr(q)+.012)*2.1-B*.5); float w=(fwidth(q.x)+fwidth(q.y))*.6,x=smoothstep(-w,w,min(abs(q.x),abs(q.y))*sign(q.x*q.y)); return vec2(mix(k.x,1.-k.x,x),k.y*.7)*smoothstep(.02,.12,r); }` },
  /** Lines of level that never stop moving. */
  acid: { code: /* glsl */`{ float x=sin(p.x*4.2+B*.7854)+sin(p.y*5.1-B*.5236+1.3*sin(p.x*3.1))+sin((p.x-p.y)*3.4+B*.3927)+uSeed*.21,y=x*1.25-B*.25; vec2 k=two(y); float n=floor(y+.5); LT=k.x*step(.84,h1(n*1.7+uSeed)); AC=k.x*step(h1(n*1.7+uSeed),.14); return k; }` },
  /** A maze whose pieces turn. */
  maze: { code: /* glsl */`{ vec2 g=rot(.3927)*p*4.6+vec2(0.,-B*.25),i=floor(g),f=fract(g)-.5; float h=h2(i+uSeed),tn=step(.62,h2(i*1.3+FB*.37+uSeed)); f=rot(1.5708*(floor(h*4.)+tn*fb))*f; float d=min(abs(length(f-.5)-.5),abs(length(f+.5)-.5)),k=1.-S(.17,d); LT=(1.-S(.035,d))*uBeat*.8; return vec2(k*(.75+.35*tn),1.-S(.022,abs(d-.17))); }` },
  /** Two families of squares crossing. */
  twins: { code: /* glsl */`{ vec2 m=vec2(.24*sin(B*.3927),.16*cos(B*.3927)),c=vec2(.28,.26); vec2 a=two(sqr(p-c-m)*4.4-B*.25),b=two(sqr(p-c+m)*4.4-B*.25); return vec2(abs(a.x-b.x),max(a.y,b.y)*.5); }` },
  /** Heavy slabs that part in the middle, one row after the other: the light is behind them. */
  slabs: { code: /* glsl */`{ float y=p.y*5.2+.5,i=floor(y),f=abs(fract(y)-.5),wy=fwidth(y),h=h1(i*2.3+uSeed),x=abs(fract(p.x/1.5+.5+.5*mod(i,2.)*step(1.2,abs(p.y)*2.))-.5)*1.5,wx=fwidth(p.x)*.8; float o=.05+.34*(.5+.5*cos(3.14159*(B*.25+.31*i)));
    float in_=smoothstep(o-wx,o+wx,x)*(1.-smoothstep(.45-wy,.45+wy,f)),ed=in_*(1.-smoothstep(.018-wx,.018+wx,x-o)); LT=ed; AC=in_*(1.-ed)*step(h,.16)*(.55+.45*uBeat); BK=(1.-in_)*.0+in_*step(.16,h)*step(h,.50)*.70; return vec2(mix(1.05,.14+.30*mod(i,2.),in_),0.); }` },
  /** Petals that open from the centre: at every beat one of the eight slices lights up. */
  bloom: { flat: 'kaleido', code: /* glsl */`{ float r=length(p)+1e-4,a=atan(p.y,p.x),l=log(r+.012)*1.55-.62*abs(cos(a*4.))-B*.5; vec2 k=two(l); float s=mod(floor(a/TAU*8.+.5)+8.,8.),on=1.-step(.5,abs(s-mod(FB*3.,8.))),up=1.-step(.5,abs(s-mod(FB*3.+4.,8.))); LT=on*k.x*(.35+.65*uBeat); AC=up*k.x; return vec2(k.x*(.72+.28*mod(s,2.)),k.y*.8)*smoothstep(.015,.10,r); }` },
  /** A kaleidoscope. */
  kaleido: { flat: 'shards', code: /* glsl */`{ float r=length(p)+1e-4,a=atan(p.y,p.x); a=abs(mod(a+B*.0982,.7853982)-.3926991); vec2 q=r*vec2(cos(a),sin(a)),u=two(q.x*3.6-B*.5),v=two(q.y*7.+q.x*1.5+B*.25); return vec2(abs(u.x-v.x)*smoothstep(.02,.12,r),max(u.y,v.y)*.6); }` },
  /** A net that a heavy thing in the middle pulls in and twists. */
  well: { flat: 'kaleido', code: /* glsl */`{ float r=length(p)+1e-4,k=.20/(r+.11),s=.35*sin(B*.3927); vec2 q=rot(k*(1.1+s))*p*(1.+1.5*k)*3.1+vec2(0.,-B*.25),i=floor(q),f=abs(fract(q)-.5); float w=max(fwidth(q.x),fwidth(q.y))*.8,m=max(f.x,f.y); w=min(w,.5); float h=h2(i+uSeed),on=step(1.-.55*uLit,h2(i*1.3+floor(B*.5+h)*.37+uSeed));
    float in_=1.-smoothstep(.41-w,.41+w,m),core=1.-smoothstep(.20-w,.20+w,m); LT=in_*on*step(.80,h)*core; AC=in_*on*step(h,.14); return vec2(in_*mix(.16+.12*mod(i.x+i.y,2.),.60+.45*h,on)*(1.-core*(1.-on)*.8),0.); }` },
  /** Broken glass: the pieces come apart on the beat and close again. */
  shards: { code: /* glsl */`{ vec2 q=rot(.5236*(floor(B/4.)+smoothstep(0.,.5,fract(B/4.)*4.)))*(p-vec2(0.,.16)); float id=0.,e=9.; for(int j=0;j<6;j++){ float a=float(j),t=a*1.0472*.5+.55*h1(a*3.7+uSeed),d=dot(q,vec2(cos(t*2.),sin(t*2.)))-(h1(a*5.3+uSeed)-.5)*.62; id=id*2.+step(0.,d); e=min(e,abs(d)); }
    float w=fwidth(p.x)+fwidth(p.y),g=.010+.030*uBeat,in_=smoothstep(g-w,g+w,e),h=h1(id*1.37+uSeed),st=twoW(dot(q,vec2(cos(h*6.),sin(h*6.)))*9.-B*.5,w*9.); LT=in_*max(1.-smoothstep(.006,.006+w*1.5,e-g),step(.86,h)*.62); AC=in_*step(h,.15); BK=max(1.-in_,step(.15,h)*step(h,.30)*.7*in_); return vec2(in_*(.24+.70*h)*mix(1.,.35+.65*st,step(.55,h)*step(h,.72)),0.); }` },
  /** Rows of teeth that slide one against the other. */
  saw: { code: /* glsl */`{ vec2 q=rot(.20)*p*vec2(3.0,2.5); float i=floor(q.y),s=mod(i,2.)*2.-1.,x=q.x+s*B*.5+i*.25,t=abs(fract(x)-.5)*2.,d=fract(q.y)-(.12+.76*t),w=fwidth(q.y)+fwidth(q.x)*1.2,g=.030+.050*uBeat; w=min(w,.4);
    float up=smoothstep(g-w,g+w,d),lo=smoothstep(g-w,g+w,-d),h=h1(floor(x+.5)*1.7+i*3.1+uSeed); LT=max(up,lo)*(1.-smoothstep(.05,.05+w,abs(d)-g))*.9; AC=lo*step(h,.18); BK=(1.-max(up,lo))*.9; return vec2(up*.20+lo*(.62+.40*step(.6,h)),0.); }` },
  /** Blades around the centre, each one a step further than the other. */
  iris: { flat: 'saw', code: /* glsl */`{ float r=length(p)+1e-4,l=log(r+.01),a=atan(p.y,p.x)/TAU*12.-l*1.1+B*.125,w=min(angW(a),1.),i=mod(floor(a),12.),f=abs(fract(a)-.5); float x=l*1.35+i*.5+.17*i-B*.5,k=twoW(x,fwidth(l)*1.35+1e-4),h=h1(i*2.7+floor(x+.5)+uSeed); float ed=smoothstep(.5-w*1.6-.02,.5-w*.6,f); LT=k*step(.86,h); AC=k*step(h,.13); BK=ed*.9; return vec2(k,0.)*smoothstep(.02,.10,r); }` },

  // ---- sunset party: warm, bands and curves ------------------------------------------------------------------------------
  /** Bars of sound, block upon block. */
  bars: { code: /* glsl */`{ float top=(1.-uHor.y)*uRes.y/uUnit,n=13.,ix=floor(p.x*n),fx_=abs(fract(p.x*n)-.5),hh=.10+top*(.18+.62*h2(vec2(ix,FB)+uSeed))*(.55+.45*uBeat)*(.65+.35*uLv)*smoothstep(.0,3.,abs(ix+.5)); float seg=.055,yy=abs(p.y)*(p.y<0.?1.6:1.),cell=floor(yy/seg),tp=floor(hh/seg),bx=(1.-S(.40,fx_))*(1.-S(.40,abs(fract(yy/seg)-.5)));
    float in_=bx*step(cell,tp),cap=bx*step(abs(cell-tp-1.),.1); LT=cap; AC=in_*step(tp-2.5,cell)*step(7.,tp); return vec2(.10*step(.5,fract(ix*.5))+in_*(.45+.55*cell/max(tp,1.)),0.); }` },
  /** Stripes that sway. */
  sway: { code: /* glsl */`{ float y=p.y+.050*sin(p.x*8.+B*.7854)+.032*sin(p.x*17.-B*1.5708)+.02*sin(p.x*31.+B*.7854); return two(y*(5.5+2.*uLv)-B*.5); }` },
  /** Wide arches, the two halves out of step. */
  arches: { flat: 'sway', code: /* glsl */`{ float r=pow(pow(abs(p.x)*1.15,2.6)+pow(abs(p.y),2.6),.3846),w=fwidth(p.x),x=smoothstep(-w,w,p.x+.10*sin(B*.3927)),t=r*5.2-B*.5; vec2 k=two(t); float n=floor(t+.5); LT=k.x*step(.80,h1(n*1.9+uSeed))*(1.-x); AC=(1.-k.x)*step(h1(n*1.9+uSeed),.0); return vec2(mix(k.x,1.-k.x,x),k.y*.7)*smoothstep(.03,.12,r); }` },
  /** Bands that come from the horizon, thin there and wide here, with a gap that slides along them. */
  horizon: { flat: 'slats', code: /* glsl */`{ float y=abs(p.y)+.045,s=.36/y,x=s+B*.5,w=fwidth(s),k=twoW(x,w),n=floor(x+.5),h=h1(n*1.7+uSeed),c=p.x/y*.22,u=fract(c+h+(h-.5)*uGo*.10),cw=fwidth(c); float gap=smoothstep(.0,cw*1.5,u)*(1.-smoothstep(.80-cw,.80+cw,u)); k*=mix(1.,gap,step(.35,h)); LT=k*step(.80,h)*(1.-smoothstep(.2,.5,w)); AC=k*step(h,.13); return vec2(k*(.55+.55*h),0.)*smoothstep(.0,.05,abs(p.y)); }` },
  /** A blind of curved slats: they open and close like a wave. */
  slats: { code: /* glsl */`{ float y=p.y*5.4-B*.25,i=floor(y),f=abs(fract(y)-.5),w=fwidth(y),o=.27+.17*sin(i*1.05-B*.7854+p.x*2.6),h=h1(i*2.1+uSeed); float in_=1.-smoothstep(o-w,o+w,f),ln=in_*smoothstep(o-.055-w,o-.055+w,f); LT=ln*step(.55,h); AC=in_*step(h,.17); return vec2(in_*(.50+.50*h),0.); }` },
  /** Hills behind hills, sliding. */
  ridges: { code: /* glsl */`{ float a=.05,w=fwidth(p.y); for(int j=0;j<7;j++){ float f=float(j),s=mod(f,2.)*2.-1.,x=p.x*(1.5+.22*f)+s*(uGo*.10+B*.10)+f*1.9+uSeed,H=.80-.165*f+(.075+.035*uBeat)*sin(x*2.3)+.040*sin(x*5.3+f),d=H-p.y,ww=w+fwidth(H),in_=smoothstep(-ww,ww,d),ln=1.-smoothstep(.013,.013+ww*1.4,d),on=1.-step(.5,abs(f-1.-mod(FB,4.))); a=mix(a,.16+.36*mod(f,2.)+.05*f,in_); LT=mix(LT,ln,in_); AC=mix(AC,on*(1.-ln)*(.25+.75*uBeat)*.8,in_); }
    return vec2(a,0.); }` },
  /** A dance floor: the lit tiles run across it. */
  dance: { code: /* glsl */`{ vec2 g=p*4.6+vec2(.5,.35),i=floor(g),f=abs(fract(g)-.5); float m=max(f.x,f.y),w=max(fwidth(g.x),fwidth(g.y))*.8,h=h2(i+uSeed),d=mod(floor(B/16.),2.)*2.-1.,run=1.-step(1.,mod(i.x*d+i.y-FB+400.,4.)),on=max(run,step(1.-.30*uLit,h2(i*1.3+FB*.37+uSeed))); w=min(w,.5);
    float in_=1.-smoothstep(.45-w,.45+w,m),sz=.12+.24*uBeat,core=1.-smoothstep(sz-w,sz+w,m); LT=in_*run*core; AC=in_*on*step(h,.17)*(1.-core); return vec2(in_*mix(.15+.09*mod(i.x+i.y,2.),.62+.36*h,on),0.); }` },
  /** The reflections of a mirror ball: little squares that go round, one ring against the other. */
  mirror: { flat: 'dance', code: /* glsl */`{ float r=length(p)+1e-4,N=24.,lr=log(r)*N/TAU,j=floor(lr),s=mod(j,2.)*2.-1.,a=atan(p.y,p.x)/TAU*N,aw=min(angW(a),1.),u=a+s*(B*.25+h1(j*2.3)*7.),i=mod(floor(u),N); vec2 f=abs(vec2(fract(u),fract(lr))-.5); float h=h2(vec2(i,j)+uSeed),t=h2(vec2(i*1.7,j)+FB*.31+uSeed),on=step(1.-.50-.15*uLit,h),z=.20+.17*step(.5,t),w=max(aw,fwidth(lr));
    float in_=on*(1.-smoothstep(z-w,z+w,max(f.x,f.y)))*smoothstep(.05,.16,r); LT=in_*step(.90,h); AC=in_*step(h,.56)*step(.45,h); return vec2(max(.10+.09*step(0.,s),in_*(.45+.65*t)),0.); }` },
  /** A chessboard whose rows swing, one to the left and one to the right. */
  swing: { code: /* glsl */`{ vec2 q=rot(-.32)*p*3.3; float i=floor(q.y+.5),s=mod(i,2.)*2.-1.,x=q.x+s*B*.25+.5*mod(i,2.),k=two(x).x,e=abs(fract(q.y+.5)-.5),w=fwidth(q.y),h=h1(floor(x+.5)*2.7+i*5.1+uSeed); k*=1.-smoothstep(.46-w,.46+w,e); LT=k*step(.86,h); AC=k*step(h,.12); return vec2(k*(.60+.40*h)+.10*step(0.,s),0.); }` },
  /** Bars of many lengths that fall one step at every beat. */
  marimba: { code: /* glsl */`{ float n=9.,c=floor(p.x*n),fx_=abs(fract(p.x*n)-.5),h=h1(c*2.3+uSeed),g=h1(c*4.1+uSeed),v=p.y*.85+B*.125*(1.+step(.6,g))+h*3.,id=floor(v),f=fract(v),w=fwidth(p.y)*.85,l=.28+.44*h1(c*1.7+id*3.3),bx=1.-S(.38,fx_),in_=bx*smoothstep(.0,w*1.5,f)*(1.-smoothstep(l-w,l+w,f)),q=h1(c*3.1+id*1.9);
    LT=in_*(1.-smoothstep(.045-w,.045+w,f)); AC=in_*step(q,.18)*(1.-LT); return vec2(max(.08+.07*mod(c,2.),in_*(.45+.60*q)),0.); }` },
  /** Bands shaped like square waves. */
  meander: { code: /* glsl */`{ float x=p.x*2.3+B*.25,w=fwidth(x),t=abs(fract(x)-.5),q=smoothstep(.25-w,.25+w,t),y=p.y*3.6-B*.25+q*.36,k=twoW(y,fwidth(p.y)*3.6),n=floor(y+.5),h=h1(n*1.9+uSeed),u=(fract(y+.5)-.5); LT=k*step(.12,u)*step(.42,h); AC=k*step(h,.16); return vec2(k*(.55+.45*h),0.); }` },
  /** Long keys, on both sides: at every beat some are struck. */
  keys: { code: /* glsl */`{ float y=p.y*7.5+.5,i=floor(y),f=abs(fract(y)-.5),wy=fwidth(y),wx=fwidth(p.x)*.8,h=h1(i*1.3+uSeed),on=step(.66,h1(i*2.9+FB*.71+uSeed)),x=abs(fract(p.x+.5)-.5),a=.10+.05*on*uBeat,b=a+.16+.16*abs(sin(i*.85+uSeed)); float in_=(1.-smoothstep(.36-wy,.36+wy,f))*smoothstep(a-wx,a+wx,x)*(1.-smoothstep(b-wx,b+wx,x)); LT=in_*max(on*uBeat*.8,step(x,a+.018)*on); AC=in_*on*step(h,.3); return vec2(max(.07+.06*mod(i,2.),in_*mix(.34+.22*h,.95,on)),0.); }` },
  /** Great rollers one behind the other, each with its own stripes. */
  rollers: { code: /* glsl */`{ float a=.06,w=fwidth(p.y); for(int j=0;j<5;j++){ float f=float(j),s=mod(f,2.)*2.-1.,x=p.x*(1.2+.16*f)+s*(uGo*.13+B*.13)+f*2.3+uSeed,H=.84-.25*f+.115*sin(x*2.1)+.030*sin(x*4.7+B*.7854),d=H-p.y,ww=w+fwidth(H),in_=smoothstep(-ww,ww,d),st=twoW(d*7.5+.52,ww*7.5)*exp(-d*3.2),ln=1.-smoothstep(.016,.016+ww*1.4,d); a=mix(a,.12+.10*mod(f,2.)+.95*st,in_); LT=mix(LT,ln,in_); AC=mix(AC,(1.-ln)*st*(1.-step(.5,abs(f-mod(floor(B*.5),5.)))),in_); }
    return vec2(a,0.); }` },
  /** Inside a wave: wide bands that roll around us. */
  barrel: { flat: 'ribbons', code: /* glsl */`{ float r=length(p)+1e-4,a=atan(p.y,p.x),l=log(r+.012)*2.2+.34*sin(a*2.+B*.3927)+.17*sin(a*3.-B*.7854)-B*.5; vec2 k=two(l); float n=floor(l+.5),h=h1(n*2.3+uSeed); LT=k.x*step(.82,h); AC=k.x*step(h,.13); return vec2(k.x*(.62+.38*h),k.y*.8)*smoothstep(.015,.10,r); }` },
  /** A few wide ribbons that cross, one side lighter than the other. */
  ribbons: { code: /* glsl */`{ vec2 bg=two((rot(.5)*p).y*4.-B*.25); float a=.06+.16*bg.x; for(int j=0;j<5;j++){ float f=float(j),s=mod(f,2.)*2.-1.; vec2 q=rot(s*(.55+.10*f))*(p-vec2(0.,.30)); float y=q.y+.10*sin(q.x*3.3+s*B*.3927+f*1.7+uSeed)-(f-2.)*.21,w=fwidth(y)*.9,e=.082-abs(y),in_=smoothstep(-w,w,e),h=h1(f*3.1+uSeed); BK=mix(BK,(1.-in_)*.55*smoothstep(-.05,.0,e),step(-.05,e)); a=mix(a,mix(.42,.98,smoothstep(-w,w,y)),in_); LT=mix(LT,1.-smoothstep(.010,.010+w*1.5,e),in_); AC=mix(AC,step(h,.25)*step(.012,e),in_); BK=mix(BK,0.,in_); }
    return vec2(a,0.); }` },

  // ---- arcade: acid colours, pixels, jerks -------------------------------------------------------------------------------
  /** Big arrows that open outwards. */
  chevrons: { code: /* glsl */`{ return two((abs(p.x)*.9+abs(p.y))*mix(3.2,4.2,uLv)-B*.5); }` },
  /** A chessboard on its corner. */
  chess: { code: /* glsl */`{ vec2 q=rot(.7854+.10*sin(B*.7854))*p,g=q*3.4+vec2(0.,-B*.25),a=two(g.x),b=two(g.y); return vec2(abs(a.x-b.x),max(a.y,b.y)*.7); }` },
  /** Big pixels. */
  pixels: { code: /* glsl */`{ float n=8.5; vec2 g=(floor(p*n)+.5)/n; float x=sin(g.x*5.+B*.7854)+sin(g.y*6.-B*.3927)+sin(length(g)*10.-B*1.5708); x=fract(x*.42+.5); LT=step(.965,h2(g*31.+FB))*uBeat; return vec2(floor(x*5.)/4.*1.05,0.); }` },
  /** A picture in strips: on the beat some slip away, and they are back in place before the next one. */
  glitch: { code: /* glsl */`{ float n=9.,i=floor(p.y*n+.5*h1(floor(B*.5))),h=h1(i*2.3+FB*1.7+uSeed),off=(h-.5)*step(.50,h1(i*3.7+FB*.9+uSeed))*(1.-fb)*.85; vec2 q=vec2(p.x+off,p.y)*2.1+vec2(.5,.15),c=abs(fract(q)-.5),c2=abs(fract(q+vec2(.13+off*.6,0.))-.5); float w=fwidth(p.x)*2.1*2.6,m=max(c.x,c.y)*2.6-B*.25,m2=max(c2.x,c2.y)*2.6-B*.25,k=twoW(m,w),k2=twoW(m2,w),mv=step(.02,abs(off)); float e=abs(fract(p.y*n+.5*h1(floor(B*.5)))-.5),ew=fwidth(p.y*n); LT=mv*smoothstep(.46-ew,.46+ew,e)*.9; AC=k2*(1.-k)*mix(.0,1.,mv); return vec2(k*(.70+.30*mv)+.06,0.); }` },
  /** A picture cut into tiles that are turned the wrong way: one after the other they click into place, and every two bars it starts again. */
  mosaic: { code: /* glsl */`{ vec2 g=p*3.4+vec2(.5,.2),i=floor(g),f=fract(g)-.5; float R=floor(B/8.),h=h2(i+uSeed+R*3.1),b=mod(B,8.)-floor(h*7.),s=clamp(b,0.,1.),w=max(fwidth(g.x),fwidth(g.y)); vec2 k=rot(1.5707963*(1.-s)*(1.+floor(h*31.-floor(h*31./2.)*2.)))*f; vec2 u=(i+k+.5)*.5; float x=abs(u.x-floor(u.x+.5))+u.y,t=twoW(x*2.,w*1.4),e=max(abs(f.x),abs(f.y)); LT=(1.-step(1.,abs(b-.5)*2.))*uBeat*t; AC=t*(1.-s)*step(.72,h); BK=smoothstep(.475-w,.475+w,e)*.85; return vec2(t*mix(.45,.95,s)+.05,0.); }` },
  /** Bars of many widths; the upper half slides one way and the lower half the other. */
  barcode: { code: /* glsl */`{ float c=.10+.42*h1(floor(B*.25)*3.3+uSeed),c0=.10+.42*h1((floor(B*.25)-1.)*3.3+uSeed),y=mix(c0,c,smoothstep(0.,.4,fract(B*.25)*4.)),s=p.y>y?1.:-1.,x=p.x*5.2+s*(uGo*.5+B*.25)+s*3.7,i=floor(x),h=h1(i*1.9+uSeed),z=.16+.30*h,w=fwidth(p.x)*5.2,in_=1.-smoothstep(z-w,z+w,abs(fract(x)-.5)),thin=step(.72,h1(i*3.3+uSeed))*twoW(x*4.,w*4.); float wy=fwidth(p.y); LT=max(in_*step(.88,h),1.-smoothstep(.008,.008+wy*1.5,abs(p.y-y))); AC=in_*step(h,.15); return vec2(max(in_*(.55+.45*h),thin*.4),0.); }` },
  /** Rectangles that stretch and squash, by turns. */
  rubber: { code: /* glsl */`{ vec2 g=rot(.12)*p*2.9+vec2(.5,.15),i=floor(g),f=abs(fract(g)-.5); float c=mod(i.x+i.y,2.)*2.-1.,t=c*cos(1.5708*B),h=h2(i+uSeed),wx=fwidth(g.x)*.9,wy=fwidth(g.y)*.9; vec2 z=vec2(.29+.17*t,.29-.17*t),d=f-z; float in_=(1.-smoothstep(-wx,wx,d.x))*(1.-smoothstep(-wy,wy,d.y)),m=max(d.x,d.y),core=1.-smoothstep(-wx,wx,m+.12); LT=in_*(1.-core)*step(.30,h); AC=in_*core*step(h,.22); return vec2(max(.12+.10*step(0.,c),in_*(.50+.45*step(.5,h))),0.); }` },
  /** A tunnel of rectangles, wide and low, then narrow and tall. */
  elastic: { flat: 'accordion', code: /* glsl */`{ float t=cos(1.5708*B)*.26; vec2 q=abs(p)*vec2(exp(t),exp(-t)); float m=max(q.x,q.y)+1e-4,x=log(m+.012)*2.1-B*.25; vec2 k=two(x); float n=floor(x+.5),h=h1(n*1.7+uSeed),sd=step(q.y,q.x); LT=k.x*step(.84,h); AC=k.x*step(h,.13); return vec2(k.x*(.70+.30*sd)+.05*sd,k.y*.8)*smoothstep(.012,.08,m); }` },
  /** Stripes pressed together and pulled apart, row by row. */
  accordion: { code: /* glsl */`{ float r0=floor(p.y*2.6+.3),s=mod(r0,2.)*2.-1.,x=p.x*4.4+s*.62*sin(p.x*5.2-B*.7854)+r0*.5,k=two(x).x,n=floor(x+.5),h=h1(n*2.1+r0*3.7+uSeed),e=abs(fract(p.y*2.6+.3)-.5),w=fwidth(p.y*2.6); k*=1.-smoothstep(.465-w,.465+w,e); LT=k*step(.86,h); AC=k*step(h,.13); return vec2(k*(.62+.38*h)+.07*step(0.,s),0.); }` },
  /** Sheets of paper: straight edges that slide one over the other. */
  paper: { code: /* glsl */`{ float a=.08,sh=0.,w=fwidth(p.x)+fwidth(p.y); w*=.7; for(int j=0;j<7;j++){ float f=float(j),t=(f*2.39996)+.4*h1(f+uSeed),q=B*.25+f*.37,go=mix(floor(q),floor(q)+1.,smoothstep(0.,.30,fract(q))),o=.44-.045*f+.10*sin(go*1.7+f*2.1),d=dot(p-vec2(0.,.22),vec2(cos(t),sin(t)))-o,in_=smoothstep(-w,w,d); sh=mix(max(sh*.0,.62*smoothstep(-.070,.0,d)),0.,in_); a=mix(a*(1.-sh),.26+.66*fract(f*.41+.2),in_); LT=mix(LT*(1.-sh),1.-smoothstep(.011,.011+w*1.5,d),in_); AC=mix(AC,(1.-step(.5,abs(f-4.)))*step(.011,d),in_); }
    return vec2(a,0.); }` },
  /** A folded sheet: every fold has its light side and its dark one. */
  folds: { code: /* glsl */`{ float x=p.x*1.7+B*.125,t=fract(x),sd=step(.5,t),z=abs(t-.5)*2.,y=p.y*3.4+z*1.25-B*.25,w=fwidth(p.x)*1.7,k=twoW(y,fwidth(p.y)*3.4+w*2.5),n=floor(y+.5),h=h1(n*1.9+uSeed),cr=1.-smoothstep(.010,.010+w*1.5,min(abs(t-.5),min(t,1.-t))); LT=max(cr*.55,k*step(.86,h)*sd); AC=k*step(h,.14); return vec2(k*mix(.52,1.,sd)+.10*sd,0.); }` },
  /** Stripes sliced on the slant: the slices slide and at every other beat the stripes meet again. */
  cuts: { code: /* glsl */`{ vec2 d=vec2(.94,.342),q=p-vec2(0.,.2); float c=dot(q,vec2(-d.y,d.x))*2.7+.5,i=floor(c),s=mod(i,2.)*2.-1.,u=dot(q,d)+s*B*.115,x=(u*.95+dot(q,vec2(-d.y,d.x))*.8)*4.35,w=fwidth(p.x)*5.6,k=twoW(x,w),n=floor(x+.5),h=h1(n*1.7+i*2.9+uSeed),cw=fwidth(c),e=abs(fract(c)-.5); LT=max(smoothstep(.485-cw,.485+cw,e),k*step(.88,h)); AC=k*step(h,.12); return vec2(k*(.64+.36*mod(i,2.)),0.); }` },
  /** A slanting rain of little squares, each with its steps behind. */
  rain: { code: /* glsl */`{ vec2 q=rot(.42)*p; float bg=two(q.x*2.4+B*.25).x,a=.05+.17*bg; for(int j=0;j<2;j++){ float f=float(j); vec2 g=q*(5.2+3.4*f); float c=floor(g.x),hc=h1(c*2.7+f*9.+uSeed); g.y+=uGo*(1.5+1.1*hc)*(1.-.25*f)+hc*17.; float n=floor(g.y),y=fract(g.y),x=abs(fract(g.x)-.5),w=max(fwidth(g.x),fwidth(q.y)*(5.2+3.4*f)),h=h2(vec2(c,n)+uSeed),on=step(.46+.12*f,h),z=.11+.15*fract(h*7.);
      float sq=0.,tl=0.; sq=(1.-smoothstep(z-w,z+w,max(x,abs(y-.24)))); tl=(1.-smoothstep(z*.62-w,z*.62+w,max(x,abs(y-.24-z*2.1))))+(1.-smoothstep(z*.34-w,z*.34+w,max(x,abs(y-.24-z*3.3)))); LT=max(LT,on*sq*step(.70,h)); AC=max(AC,on*sq*step(h,.58)*step(.5,h)*(1.-f)); a=max(a,on*max(sq*(.75+.35*h),tl*.55)); }
    return vec2(a,0.); }` },
  /** Fast lines on the slant. */
  dash: { code: /* glsl */`{ vec2 q=rot(-.7854)*p; vec2 k=trails(q,7.5,1.5,1.); float b=two(q.y*1.25+B*.125).x; return vec2(max(k.x,.06+.13*b),0.); }` },
  /** The jump: flat rays that shoot past. */
  jump: { flat: 'dash', code: /* glsl */`{ float r=length(p)+1e-4,a=atan(p.y,p.x)/TAU,N=54.,aw=angW(a)*N; float i=floor(a*N),fa=abs(fract(a*N)-.5),h=h1(i*1.7+uSeed),g=log(r)*(.55+.35*h)-B*(.25+.25*step(.5,h))+h*7.; float on=step(fract(g),.30+.30*uLv)*(1.-smoothstep(.34-aw,.34+aw,fa))*smoothstep(.05,.16,r); LT=on*step(.80,h1(i*3.1+uSeed+floor(g))); AC=on*step(.88,h1(i*5.3+uSeed+floor(g)*2.)); return vec2(on*(.45+.75*h),0.); }` },

  // ---- night city: black, few neons, grids and straight lines --------------------------------------------------------------
  /** Columns of windows that slide past each other. */
  windows: { code: /* glsl */`{ vec2 g=vec2(p.x*9.+1.5,0.); float c=floor(g.x/3.),up=mod(c,2.)*2.-1.; g.y=p.y*6.5-up*B*(.25+.25*step(.5,h1(c+uSeed)))+h1(c*7.3+uSeed)*5.; vec2 i=floor(g),f=abs(fract(g)-.5); float w=fwidth(g.x)*.8,b=(1.-smoothstep(.33-w,.33+w,f.x))*(1.-smoothstep(.36-w,.36+w,f.y));
    float h=h2(i*1.31+uSeed),n=h2(i*.71+uSeed+floor(B*.5+h)*.37),on=step(1.-uLit,n),e=abs(g.x-c*3.-1.5),bar=smoothstep(1.44-w,1.44+w,e); LT=b*on*step(.78,h); AC=b*on*step(h,.14); BK=max(bar,b*(1.-on)*.80); return vec2(mix(.16+.10*step(0.,up),(.55+.55*h)*(.8+.35*uBeat),b*on),0.); }` },
  /** The same windows on the four walls of a corridor. */
  hallway: { flat: 'windows', code: /* glsl */`{ vec2 q=rot(.10*sin(B*.3927))*p; float m=max(abs(q.x),abs(q.y)*.78)+1e-4; bool sd=abs(q.x)>abs(q.y)*.78; vec2 g=vec2(.60/m+uGo*.5,((sd?q.y*.78:q.x)/m*.5+.5)*(sd?6.:4.)),i=floor(g),f=abs(fract(g)-.5); float w=max(fwidth(g.x),fwidth(g.y))*.8; w=min(w,.5);
    float b=(1.-smoothstep(.30-w,.30+w,f.x))*(1.-smoothstep(.34-w,.34+w,f.y)),h=h2(i+uSeed+(sd?17.:0.)+(q.x+q.y>0.?31.:0.)),on=step(1.-uLit,h2(i*.7+uSeed+floor(B*.5+h)*.31+(q.x>0.?5.:0.))),far=smoothstep(.04,.22,m); b*=1.-smoothstep(.2,.45,w); LT=b*on*step(.80,h)*far; AC=b*on*step(h,.13)*far; BK=b*(1.-on)*.8; return vec2(mix(.20+(sd?.12:0.),.60+.5*h,b*on),0.)*far; }` },
  /** A few great shutters that open and close by turns. */
  shutters: { code: /* glsl */`{ vec2 g=rot(.18*sin(B*.19635))*p*vec2(3.4,2.5)+vec2(.5,.35-B*.125),i=floor(g),f=abs(fract(g)-.5); float h=h2(i+uSeed),o=.10+.32*(.5+.5*cos(3.14159*(B*.5+floor(h*4.)*.5))),d=max(f.x,f.y*.92),w=fwidth(g.x)*.92,in_=1.-smoothstep(o-w,o+w,d),ln=1.-smoothstep(.016,.016+w*1.5,abs(d-o)),fr=1.-smoothstep(.014,.014+w*1.5,abs(d-.455)),t=step(.5,h); LT=max(ln,in_*step(.80,h)*step(.5,uLit)); AC=in_*step(h,.20); BK=(1.-t)*in_*.85; return vec2(max(in_*t*(.7+.4*h),.22+.45*fr),0.); }` },
  /** Long trails that sway. */
  drift: { code: /* glsl */`{ vec2 q=p; q.y+=.17*sin(q.x*2.7+B*.3927)+.06*sin(q.x*6.1-B*.7854); return trails(q,8.5,1.15,1.); }` },
  /** The same trails around a bend, once on this side and once on the other. */
  turn: { code: /* glsl */`{ float sd=mod(floor(B/8.),2.)*2.-1.; vec2 q=(p-vec2(-sd*.95,-.28+.08*sin(B*.3927)))*vec2(sd,1.); return trails(vec2(atan(q.y,q.x)*1.15,length(q)-B*.02),9.,1.35,sd); }` },
  /** Straight and wide, thrown from one slant to the other. */
  skid: { code: /* glsl */`{ float t=B*.25,s=mix(floor(t)*2.-floor(floor(t)*.5)*4.-1.,floor(t+1.)*2.-floor(floor(t+1.)*.5)*4.-1.,smoothstep(.0,.35,fract(t))); return trails(rot(s*.62)*p,5.,.85,-1.); }` },
  /** Streets that cross: on one beat one of them moves, on the next the other. */
  streets: { code: /* glsl */`{ float odd=mod(FB,2.),E=floor(FB*.5)+(odd<.5?fb:1.),O=floor(FB*.5)+(odd>.5?fb:0.); vec2 g=vec2(p.x*2.1+.5,p.y*2.1+.15); float w=fwidth(g.x),H=1.-smoothstep(.27-w,.27+w,abs(fract(g.y)-.5)),V=1.-smoothstep(.27-w,.27+w,abs(fract(g.x)-.5)),lh=mod(floor(g.y),2.)*2.-1.,lv=mod(floor(g.x),2.)*2.-1.,uh=p.x*1.35-lh*E*.75+h1(floor(g.y)+uSeed)*3.,uv=p.y*1.35-lv*O*.75+h1(floor(g.x)*2.3+uSeed)*3.;
    float ww=fwidth(p.x)*1.35,ch=(1.-smoothstep(.17-w,.17+w,abs(fract(g.y)-.5)))*smoothstep(.45-ww,.45+ww,fract(uh))*smoothstep(1.,1.-ww*2.,fract(uh)),cv=(1.-smoothstep(.17-w,.17+w,abs(fract(g.x)-.5)))*smoothstep(.45-ww,.45+ww,fract(uv))*smoothstep(1.,1.-ww*2.,fract(uv)); cv*=1.-H;
    float hh=h1(floor(uh)*1.9+floor(g.y)*5.1),hv=h1(floor(uv)*2.7+floor(g.x)*3.7); LT=max(ch*step(.82,hh),cv*step(.82,hv)); AC=max(ch*step(hh,.16),cv*step(hv,.16)); BK=max(H,V)*.62*(1.-max(ch,cv)); return vec2(max((.20+.16*mod(floor(g.x+.5)+floor(g.y+.5),2.))*(1.-max(H,V)),max(ch*(.75+.4*hh),cv*(.75+.4*hv))),0.); }` },
  /** Wide bands on the slant, lit where they cross. */
  lattice: { code: /* glsl */`{ float odd=mod(FB,2.),E=floor(FB*.5)+(odd<.5?fb:1.),O=floor(FB*.5)+(odd>.5?fb:0.); vec2 q=rot(.7854)*p,a=two(q.y*2.6+E*.5),b=two(q.x*2.6+O*.5); float x=a.x*b.x; LT=x*step(.82,h2(floor(vec2(q.x*2.6+O*.5+.5,q.y*2.6+E*.5+.5))+uSeed+FB)); return vec2(.10+.42*(a.x+b.x)+.25*x,0.); }` },
  /** Crosses inside crosses. */
  crosses: { code: /* glsl */`{ float t=B*.125,tr=floor(t)+smoothstep(0.,.18,fract(t)); vec2 q=abs(rot(tr*.7854)*p); float c=max(min(q.x,q.y),max(q.x,q.y)*.36),x=c*7.5-B*.5; vec2 k=two(x); float n=floor(x+.5); LT=k.x*step(.80,h1(n*1.7+uSeed)); AC=k.x*step(h1(n*1.7+uSeed),.14); return vec2(k.x,0.)*smoothstep(.01,.05,c); }` },
  /** A tunnel of rectangles at full speed. */
  tunnel: { flat: 'tracks', code: /* glsl */`{ vec2 q=rot(.7854*floor(B/16.)*2.)*p; float m=max(abs(q.x),abs(q.y)*.74)+1e-4; bool sd=abs(q.x)>abs(q.y)*.74; float z=.50/m+uGo,w=min(.5,fwidth(.50/m)),f=fract(z),i=floor(z),s=(sd?q.y*.74:q.x)/m,sw=fwidth(s),far=smoothstep(.05,.20,m);
    float bar=smoothstep(.0,w*1.5,f)*(1.-smoothstep(.34-w,.34+w,f))*(1.-smoothstep(.2,.5,w)),h=h1(i*1.3+uSeed),in_=bar*(1.-smoothstep(.80-sw,.80+sw,abs(s))),rail=1.-smoothstep(.03,.03+sw*1.5,abs(abs(s)-.90)); LT=max(in_*step(.90,h)*step(.86,abs(s)+.06),rail*.9)*far; AC=in_*step(h,.12)*far; return vec2((.18+(sd?.16:0.))+in_*(.22+.26*h),0.)*far; }` },
  /** Tracks that turn at a right angle: some pieces swing on the beat. */
  tracks: { code: /* glsl */`{ vec2 g=p*2.7+vec2(.5,-B*.25),i=floor(g),f=fract(g)-.5; float h=h2(i+uSeed),tn=step(.70,h2(i*1.3+floor(B*.5)*.37+uSeed))*step(1.,mod(FB,2.)); f=rot(1.5707963*(floor(h*4.)+tn*fb))*f; vec2 a=abs(f-.5),b=abs(f+.5); float d=min(max(a.x,a.y),max(b.x,b.y)),w=fwidth(p.x)*2.7+1e-4,l=abs(d-.5),l2=min(abs(d-.28),abs(d-.72));
    float k=1.-smoothstep(.075,.075+w*1.5,l),k2=1.-smoothstep(.030,.030+w*1.5,l2),run=step(.62,fract((i.x+i.y)*.25-B*.25+h*.3)); LT=k2*.9*run; AC=k*step(.86,h2(i*2.1+uSeed+floor(B*.25))); return vec2(max(.12+.10*mod(i.x+i.y,2.),max(k*(.85+.35*tn),k2*.70)),0.); }` },
  /** A bundle of lines that turns the corner, with lights running along it. */
  corner: { code: /* glsl */`{ float t=B*.125,j=floor(t); vec2 s=vec2(mod(j,2.)*2.-1.,mod(floor(j*.5),2.)*2.-1.),q=p*s+vec2(.10,.12); float v=max(q.x,q.y),u=min(q.x,q.y),y=v*5.2-B*.25,l=floor(y),f=abs(fract(y)-.5),h=h1(l*1.9+uSeed),w=fwidth(p.x)*5.2,x=fract(u*1.1+uGo*(.5+.5*h)+h*7.),on=1.-smoothstep(.30-w,.30+w,f),tr=on*smoothstep(.0,.02,x)*(1.-smoothstep(.40,.42,x)); LT=tr*step(.45,h); AC=tr*step(h,.2); return vec2(.08+on*(.42+.38*h)+tr*.4,0.); }` },
};

/** The names a world needs: its own figures, and the ones that take their place on the slanting lines. */
export function family(names) {
  const all = [];
  const add = (n) => { if (!all.includes(n)) { all.push(n); if (FIGURES[n].flat) add(FIGURES[n].flat); } };
  names.forEach(add);
  return all;
}
/** The shader text for these figures: pattern(id, p), id = place in the list. */
export const figureCode = (names) => names.map((n) => `vec2 ${n}(vec2 p)${FIGURES[n].code}`).join('\n')
  + `\nvec2 pattern(float id,vec2 p){ LT=AC=BK=0.; ${names.map((n, i) => (i < names.length - 1 ? `if(id<${i}.5) return ${n}(p); ` : `return ${n}(p);`)).join('')} }`;
